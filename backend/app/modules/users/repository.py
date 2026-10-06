"""Database queries for the users module.

All SQL/ORM operations for the users and refresh_tokens tables live here.
Services call these functions; routers never touch models directly.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.users.models import RefreshToken, User


def get_user_by_email(db: Session, email: str) -> User | None:
    """Return a user whose normalised email matches, or None."""
    stmt = select(User).where(func.lower(User.email) == email.lower())
    return db.execute(stmt).scalars().first()


def get_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    """Return a user by primary key, or None."""
    return db.get(User, user_id)


def create_user(
    db: Session,
    *,
    name: str,
    email: str,
    password_hash: str,
    role: str = "CITIZEN",
) -> User:
    """Insert a new user and flush so the id is populated.

    The caller is responsible for committing the transaction.
    """
    user = User(
        name=name,
        email=email.lower(),  # normalise on write
        password_hash=password_hash,
        role=role,
    )
    db.add(user)
    db.flush()
    return user


def set_user_active(db: Session, user_id: uuid.UUID, *, active: bool) -> None:
    """Activate or deactivate a user account."""
    user = db.get(User, user_id)
    if user:
        user.is_active = active
        db.flush()


# ── Refresh tokens ────────────────────────────────────────────────────────────


def create_refresh_token(
    db: Session,
    *,
    user_id: uuid.UUID,
    token_hash: str,
    expires_at: datetime,
) -> RefreshToken:
    """Persist a hashed refresh token and flush."""
    rt = RefreshToken(user_id=user_id, token_hash=token_hash, expires_at=expires_at)
    db.add(rt)
    db.flush()
    return rt


def get_refresh_token_by_hash(db: Session, token_hash: str) -> RefreshToken | None:
    """Look up a refresh-token record by its SHA-256 hash."""
    stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    return db.execute(stmt).scalars().first()


def revoke_refresh_token(db: Session, token: RefreshToken, revoked_at: datetime) -> None:
    """Mark the token as revoked (sets revoked_at)."""
    token.revoked_at = revoked_at
    db.flush()


def revoke_all_user_tokens(db: Session, user_id: uuid.UUID, revoked_at: datetime) -> None:
    """Revoke all active refresh tokens for a user (e.g. on deactivation)."""
    stmt = select(RefreshToken).where(
        RefreshToken.user_id == user_id,
        RefreshToken.revoked_at.is_(None),
    )
    tokens = db.execute(stmt).scalars().all()
    for tok in tokens:
        tok.revoked_at = revoked_at
    db.flush()
