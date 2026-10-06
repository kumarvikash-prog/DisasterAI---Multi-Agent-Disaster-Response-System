"""Auth service — business logic for register, login, refresh, logout.

Owns the database transaction for every auth command.
Password and token primitives are imported from core/security.py.
"""

from __future__ import annotations

from datetime import timedelta

from sqlalchemy.orm import Session

from app.core.security import (
    encode_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.modules.auth.errors import (
    EmailAlreadyRegisteredError,
    InactiveUserError,
    InvalidCredentialsError,
    InvalidRefreshTokenError,
)
from app.modules.users import models as user_models
from app.modules.users import repository as user_repo
from app.shared.time import utcnow


def register(
    db: Session,
    *,
    name: str,
    email: str,
    password: str,
) -> tuple[user_models.User, str, str]:
    """Create a new CITIZEN user and issue tokens.

    Returns (user, raw_access_token, raw_refresh_token).
    The caller is responsible for setting cookies and committing.

    Raises:
        EmailAlreadyRegisteredError: if the email is already in use.
    """
    existing = user_repo.get_user_by_email(db, email)
    if existing:
        raise EmailAlreadyRegisteredError()

    password_hash = hash_password(password)
    user = user_repo.create_user(db, name=name, email=email, password_hash=password_hash)

    access_token, refresh_token = _issue_tokens(db, user)
    db.commit()
    db.refresh(user)
    return user, access_token, refresh_token


def login(
    db: Session,
    *,
    email: str,
    password: str,
) -> tuple[user_models.User, str, str]:
    """Verify credentials and issue tokens.

    Returns (user, raw_access_token, raw_refresh_token).
    Uses a dummy bcrypt comparison on unknown email to maintain constant time.

    Raises:
        InvalidCredentialsError: for wrong password or unknown email.
        InactiveUserError: if the account is deactivated.
    """
    user = user_repo.get_user_by_email(db, email)

    # Always run bcrypt to prevent timing oracle on unknown email
    dummy_hash = "$2b$12$dummyhashfortimingnXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"
    candidate_hash = user.password_hash if user else dummy_hash
    password_matches = verify_password(password, candidate_hash)

    if not user or not password_matches:
        raise InvalidCredentialsError()

    if not user.is_active:
        raise InactiveUserError()

    access_token, refresh_token = _issue_tokens(db, user)
    db.commit()
    return user, access_token, refresh_token


def refresh_session(
    db: Session,
    *,
    raw_refresh_token: str,
) -> tuple[user_models.User, str, str]:
    """Validate the refresh token and issue a new access token (no rotation).

    Returns (user, raw_access_token, raw_refresh_token_unchanged).
    Phase 1 uses non-rotating refresh tokens (§8.1).

    Raises:
        InvalidRefreshTokenError: for any invalid/expired/revoked/unknown token.
    """
    token_hash = hash_token(raw_refresh_token)
    record = user_repo.get_refresh_token_by_hash(db, token_hash)

    if not record:
        raise InvalidRefreshTokenError()
    if record.revoked_at is not None:
        raise InvalidRefreshTokenError()
    if record.expires_at < utcnow():
        raise InvalidRefreshTokenError()

    user = user_repo.get_user_by_id(db, record.user_id)
    if not user or not user.is_active:
        raise InvalidRefreshTokenError()

    # Issue a new access token only; refresh token stays the same (no rotation)
    access_token = encode_access_token(str(user.id), user.role)
    return user, access_token, raw_refresh_token


def logout(
    db: Session,
    *,
    raw_refresh_token: str | None,
) -> None:
    """Revoke the refresh token if present. Always returns successfully.

    The caller is responsible for clearing cookies.
    """
    if not raw_refresh_token:
        return
    token_hash = hash_token(raw_refresh_token)
    record = user_repo.get_refresh_token_by_hash(db, token_hash)
    if record and record.revoked_at is None:
        user_repo.revoke_refresh_token(db, record, revoked_at=utcnow())
        db.commit()


# ── Internal helpers ──────────────────────────────────────────────────────────


def _issue_tokens(
    db: Session, user: user_models.User
) -> tuple[str, str]:
    """Create and persist a refresh token; encode an access token.

    Returns (raw_access_token, raw_refresh_token).
    The refresh token hash is stored; the raw token is returned to the caller
    who sets it as an HttpOnly cookie.
    """
    from app.core.config import settings

    raw_refresh = generate_opaque_token()
    token_hash = hash_token(raw_refresh)
    expires_at = utcnow() + timedelta(days=settings.JWT_REFRESH_EXPIRE_DAYS)

    user_repo.create_refresh_token(
        db,
        user_id=user.id,
        token_hash=token_hash,
        expires_at=expires_at,
    )

    raw_access = encode_access_token(str(user.id), user.role)
    return raw_access, raw_refresh
