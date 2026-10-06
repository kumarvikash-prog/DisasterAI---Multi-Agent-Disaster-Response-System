"""Pydantic request and response schemas for the auth endpoints.

extra=\"forbid\" on every input schema: an unexpected field (e.g. \"role\" in
register) is rejected with 422 rather than silently ignored.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field, field_validator


class RegisterRequest(BaseModel):
    """POST /auth/register — create a new CITIZEN account."""

    model_config = {"extra": "forbid"}

    name: str = Field(..., min_length=1, max_length=100, description="Display name")
    email: EmailStr = Field(..., description="Email address (normalised to lowercase)")
    password: str = Field(..., min_length=8, description="Password (8–72 bytes UTF-8)")

    @field_validator("password")
    @classmethod
    def password_max_72_bytes(cls, v: str) -> str:
        """Reject passwords that would be silently truncated by bcrypt."""
        if len(v.encode("utf-8")) > 72:  # noqa: PLR2004
            raise ValueError(
                "Password must not exceed 72 bytes (UTF-8). "
                "Passwords longer than 72 bytes are a security risk with bcrypt."
            )
        return v

    @field_validator("name")
    @classmethod
    def name_not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Name must not be blank.")
        return v.strip()


class LoginRequest(BaseModel):
    """POST /auth/login — authenticate with email and password."""

    model_config = {"extra": "forbid"}

    email: EmailStr
    password: str = Field(..., min_length=1)


class UserResponse(BaseModel):
    """Safe user representation returned by /me and register/login responses."""

    id: uuid.UUID
    name: str
    email: str
    role: str
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    """Returned on successful register or login.

    The actual access token and refresh token are set as HttpOnly cookies.
    This body just confirms success and echoes the user's safe fields.
    """

    user: UserResponse
