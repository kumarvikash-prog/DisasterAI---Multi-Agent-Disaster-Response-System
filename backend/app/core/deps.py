"""FastAPI dependency functions for authentication and authorisation.

These are reusable building blocks for route-level auth and role enforcement.

Usage:
    @router.get("/protected")
    def endpoint(user: Annotated[User, Depends(require_citizen)]) -> ...:
        ...

Cookie flow:
    The access token is read from the 'access_token' HttpOnly cookie.
    JavaScript cannot read it. The browser sends it automatically on same-origin requests.
"""

from __future__ import annotations

import logging
import uuid
from collections.abc import Callable
from typing import Annotated

from fastapi import Cookie, Depends
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.security import decode_access_token
from app.modules.auth.errors import InsufficientRoleError, NotAuthenticatedError
from app.modules.users.models import User
from app.modules.users.repository import get_user_by_id
from app.shared.enums import Role

logger = logging.getLogger(__name__)


def _resolve_user_from_cookie(
    access_token: str | None,
    db: Session,
) -> User:
    """Decode the access-token cookie and return the active user.

    Raises:
        NotAuthenticatedError: if the token is absent, invalid, or the user is inactive.
    """
    if not access_token:
        raise NotAuthenticatedError()

    try:
        payload = decode_access_token(access_token)
    except InvalidTokenError:
        raise NotAuthenticatedError() from None

    # Validate token type — must be an access token, not a refresh token
    if payload.get("type") != "access":
        raise NotAuthenticatedError()

    try:
        user_id = uuid.UUID(payload["sub"])
    except (KeyError, ValueError):
        raise NotAuthenticatedError() from None

    user = get_user_by_id(db, user_id)
    if not user or not user.is_active:
        raise NotAuthenticatedError()

    return user


def get_current_user(
    db: Annotated[Session, Depends(get_session)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> User | None:
    """Return the authenticated user if the access-token cookie is valid, else None.

    Use this for endpoints that behave differently for authenticated vs anonymous users.
    """
    if not access_token:
        return None
    try:
        return _resolve_user_from_cookie(access_token, db)
    except NotAuthenticatedError:
        return None


def require_authenticated(
    db: Annotated[Session, Depends(get_session)],
    access_token: Annotated[str | None, Cookie()] = None,
) -> User:
    """Require a valid access-token cookie — raises 401 if absent or invalid.

    Use this as the base dependency for any endpoint that requires authentication.
    """
    return _resolve_user_from_cookie(access_token, db)


def require_citizen(
    user: Annotated[User, Depends(require_authenticated)],
) -> User:
    """Require CITIZEN role — raises 403 if the user has a different role."""
    if user.role != Role.CITIZEN:
        raise InsufficientRoleError(required=Role.CITIZEN)
    return user


def require_authority(
    user: Annotated[User, Depends(require_authenticated)],
) -> User:
    """Require AUTHORITY role — raises 403 if the user has a different role."""
    if user.role != Role.AUTHORITY:
        raise InsufficientRoleError(required=Role.AUTHORITY)
    return user


def require_role(role: Role) -> Callable[[User], User]:
    """Factory that returns a dependency for a specific role.

    Usage: Depends(require_role(Role.AUTHORITY))
    """

    def _check(user: Annotated[User, Depends(require_authenticated)]) -> User:
        if user.role != role:
            raise InsufficientRoleError(required=role)
        return user

    return _check
