"""Auth-specific domain exceptions."""

from __future__ import annotations

from app.core.errors import AppError


class InvalidCredentialsError(AppError):
    """Wrong email or password (generic message to avoid oracle attacks)."""

    def __init__(self) -> None:
        super().__init__(
            code="INVALID_CREDENTIALS",
            http_status=401,
            message="Invalid email or password.",
        )


class EmailAlreadyRegisteredError(AppError):
    """Attempted registration with an email that already exists."""

    def __init__(self) -> None:
        super().__init__(
            code="EMAIL_ALREADY_REGISTERED",
            http_status=409,
            message="An account with this email address already exists.",
        )


class InvalidRefreshTokenError(AppError):
    """Refresh token is missing, invalid, expired, or revoked."""

    def __init__(self) -> None:
        super().__init__(
            code="INVALID_REFRESH_TOKEN",
            http_status=401,
            message="Refresh token is missing, invalid, expired, or revoked.",
        )


class InactiveUserError(AppError):
    """The account exists but has been deactivated."""

    def __init__(self) -> None:
        super().__init__(
            code="ACCOUNT_INACTIVE",
            http_status=401,
            message="This account has been deactivated.",
        )


class NotAuthenticatedError(AppError):
    """Request requires authentication but no valid credential was provided."""

    def __init__(self) -> None:
        super().__init__(
            code="NOT_AUTHENTICATED",
            http_status=401,
            message="Authentication required.",
        )


class InsufficientRoleError(AppError):
    """The authenticated user does not have the required role."""

    def __init__(self, required: str) -> None:
        super().__init__(
            code="INSUFFICIENT_ROLE",
            http_status=403,
            message=f"This endpoint requires the {required} role.",
        )


class RateLimitedError(AppError):
    """Too many requests within the rate-limit window."""

    def __init__(self, retry_after: int) -> None:
        super().__init__(
            code="RATE_LIMITED",
            http_status=429,
            message="Too many requests. Please wait before trying again.",
            details={"retry_after_seconds": retry_after},
        )
        self.retry_after = retry_after
