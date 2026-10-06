"""Auth module public API.

Only symbols exported here may be imported by other modules.
"""

from __future__ import annotations

from app.modules.auth.router import router
from app.modules.auth.schemas import AuthResponse, UserResponse

__all__ = ["router", "AuthResponse", "UserResponse"]
