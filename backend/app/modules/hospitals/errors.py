"""Domain exceptions for the hospitals module."""

from __future__ import annotations

import uuid

from app.core.errors import AppError


class HospitalNotFoundError(AppError):
    """Raised when a hospital primary key does not exist."""

    def __init__(self, hospital_id: uuid.UUID | str) -> None:
        super().__init__(
            code="HOSPITAL_NOT_FOUND",
            http_status=404,
            message="Hospital not found.",
            details={"hospital_id": str(hospital_id)},
        )


class StaleHospitalVersionError(AppError):
    """Raised when an update conflicts with a newer version in the database."""

    def __init__(self, hospital_id: uuid.UUID | str) -> None:
        super().__init__(
            code="STALE_VERSION",
            http_status=409,
            message=(
                "Hospital has been modified by another authority. "
                "Please refresh and try again."
            ),
            details={"hospital_id": str(hospital_id)},
        )


class HospitalCapacityError(AppError):
    """Raised when available bed or ICU capacity exceeds total capacity."""

    def __init__(self, message: str) -> None:
        super().__init__(
            code="INVALID_CAPACITY",
            http_status=422,
            message=message,
        )
