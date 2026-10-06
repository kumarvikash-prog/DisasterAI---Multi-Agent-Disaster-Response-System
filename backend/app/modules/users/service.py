"""Business logic helpers for the users module.

Thin layer — mostly delegates to repository. Auth logic lives in auth/service.py.
"""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.modules.users import repository as user_repo
from app.modules.users.models import User


def get_active_user_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    """Return the user only if they exist and are active."""
    user = user_repo.get_user_by_id(db, user_id)
    if user and user.is_active:
        return user
    return None
