"""Auth router — POST /auth/register, /login, /refresh, /logout, GET /auth/me.

Cookie rules (§8.1):
  access_token  — HttpOnly; Secure (prod); SameSite=Lax; Path=/api
  refresh_token — HttpOnly; Secure (prod); SameSite=Lax; Path=/api/v1/auth

Rate limiting is applied before calling the service:
  - Login:    5 attempts/minute  per IP+email
  - Register: 10 attempts/hour   per IP
"""

from __future__ import annotations

import logging
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_session
from app.core.deps import _resolve_user_from_cookie
from app.core.rate_limit import RateLimiter
from app.modules.auth import service as auth_service
from app.modules.auth.errors import InvalidRefreshTokenError, RateLimitedError
from app.modules.auth.schemas import AuthResponse, LoginRequest, RegisterRequest, UserResponse

logger = logging.getLogger(__name__)

router = APIRouter()

# ── Rate limiters (in-memory, single-process — documented limit) ──────────────
_login_limiter = RateLimiter(
    max_calls=settings.LOGIN_RATE_PER_MINUTE,
    window_seconds=60,
)
_register_limiter = RateLimiter(
    max_calls=settings.REGISTER_RATE_PER_HOUR,
    window_seconds=3600,
)


def _client_ip(request: Request) -> str:
    """Best-effort client IP extraction (behind Render's proxy)."""
    forwarded_for = request.headers.get("X-Forwarded-For")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _set_auth_cookies(response: Response, *, access_token: str, refresh_token: str) -> None:
    """Attach both HttpOnly auth cookies to the response."""
    secure = settings.COOKIE_SECURE
    response.set_cookie(
        key="access_token",
        value=access_token,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/api",
        max_age=settings.JWT_ACCESS_EXPIRE_MINUTES * 60,
    )
    response.set_cookie(
        key="refresh_token",
        value=refresh_token,
        httponly=True,
        secure=secure,
        samesite="lax",
        path="/api/v1/auth",
        max_age=settings.JWT_REFRESH_EXPIRE_DAYS * 24 * 3600,
    )


def _clear_auth_cookies(response: Response) -> None:
    """Remove both auth cookies from the client."""
    response.delete_cookie("access_token", path="/api", samesite="lax")
    response.delete_cookie("refresh_token", path="/api/v1/auth", samesite="lax")


# ── Endpoints ─────────────────────────────────────────────────────────────────


@router.post("/register", response_model=AuthResponse, status_code=201)
def register(
    body: RegisterRequest,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_session)],
) -> AuthResponse:
    """Create a new CITIZEN account and log in immediately.

    Extra fields in the body (e.g. 'role') are rejected with 422.
    """
    ip = _client_ip(request)
    if not _register_limiter.allow(ip):
        raise RateLimitedError(retry_after=_register_limiter.retry_after(ip))

    user, access_token, refresh_token = auth_service.register(
        db,
        name=body.name,
        email=str(body.email),
        password=body.password,
    )
    _set_auth_cookies(response, access_token=access_token, refresh_token=refresh_token)
    logger.info("user registered", extra={"user_id": str(user.id)})
    return AuthResponse(user=UserResponse.model_validate(user))


@router.post("/login", response_model=AuthResponse)
def login(
    body: LoginRequest,
    request: Request,
    response: Response,
    db: Annotated[Session, Depends(get_session)],
) -> AuthResponse:
    """Authenticate with email and password, set auth cookies."""
    ip = _client_ip(request)
    limit_key = f"{ip}:{str(body.email).lower()}"
    if not _login_limiter.allow(limit_key):
        raise RateLimitedError(retry_after=_login_limiter.retry_after(limit_key))

    user, access_token, refresh_token = auth_service.login(
        db,
        email=str(body.email),
        password=body.password,
    )
    _set_auth_cookies(response, access_token=access_token, refresh_token=refresh_token)
    logger.info("user logged in", extra={"user_id": str(user.id)})
    return AuthResponse(user=UserResponse.model_validate(user))


@router.post("/refresh", response_model=AuthResponse)
def refresh(
    response: Response,
    db: Annotated[Session, Depends(get_session)],
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> AuthResponse:
    """Issue a new access token using a valid refresh-token cookie.

    Reads the 'refresh_token' HttpOnly cookie; returns 401 if absent or invalid.
    """
    if not refresh_token:
        raise InvalidRefreshTokenError()

    user, access_token, raw_refresh = auth_service.refresh_session(
        db, raw_refresh_token=refresh_token
    )
    _set_auth_cookies(response, access_token=access_token, refresh_token=raw_refresh)
    return AuthResponse(user=UserResponse.model_validate(user))


@router.post("/logout")
def logout(
    db: Annotated[Session, Depends(get_session)],
    refresh_token: Annotated[str | None, Cookie()] = None,
) -> Response:
    """Revoke the refresh token and clear both auth cookies. Always returns 204."""
    auth_service.logout(db, raw_refresh_token=refresh_token)
    # Build a bare 204 response and delete cookies on it directly
    resp = Response(status_code=204)
    _clear_auth_cookies(resp)
    return resp


@router.get("/me", response_model=UserResponse)
def me(
    db: Annotated[Session, Depends(get_session)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> UserResponse:
    """Return the current authenticated user's public information.

    Reads the 'access_token' HttpOnly cookie. Returns 401 if absent/invalid.
    """
    user = _resolve_user_from_cookie(access_token, db)
    return UserResponse.model_validate(user)
