"""Business logic and services for hospitals."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import UTC

from sqlalchemy.orm import Session

from app.modules.hospitals import repository
from app.modules.hospitals.errors import (
    HospitalCapacityError,
    HospitalNotFoundError,
    StaleHospitalVersionError,
)
from app.modules.hospitals.models import Hospital
from app.modules.hospitals.schemas import HospitalAvailabilityUpdate


def get_all_hospitals(db: Session) -> Sequence[Hospital]:
    """Fetch all hospital facilities ordered by name."""
    return repository.list_hospitals(db)


def get_hospital_by_id(db: Session, hospital_id: uuid.UUID) -> Hospital:
    """Fetch a hospital by primary key or raise HospitalNotFoundError."""
    hospital = repository.get_hospital_by_id(db, hospital_id)
    if hospital is None:
        raise HospitalNotFoundError(hospital_id=hospital_id)
    return hospital


def update_hospital_availability(
    db: Session,
    hospital_id: uuid.UUID,
    payload: HospitalAvailabilityUpdate,
    authority_user_id: uuid.UUID | None = None,
) -> Hospital:
    """Update hospital capacity numbers with optimistic concurrency enforcement."""
    hospital = repository.get_hospital_by_id(db, hospital_id)
    if hospital is None:
        raise HospitalNotFoundError(hospital_id=hospital_id)

    # Invariant validation
    if payload.available_beds < 0 or payload.available_beds > payload.total_beds:
        raise HospitalCapacityError(
            f"available_beds ({payload.available_beds}) must be between 0 and "
            f"total_beds ({payload.total_beds})."
        )
    if payload.icu_available < 0 or payload.icu_available > payload.icu_total:
        raise HospitalCapacityError(
            f"icu_available ({payload.icu_available}) must be between 0 and "
            f"icu_total ({payload.icu_total})."
        )

    # Optimistic concurrency check
    if payload.expected_updated_at is not None:
        expected = payload.expected_updated_at
        if expected.tzinfo is None:
            expected = expected.replace(tzinfo=UTC)
        else:
            expected = expected.astimezone(UTC)

        current = hospital.updated_at
        if current.tzinfo is None:
            current = current.replace(tzinfo=UTC)
        else:
            current = current.astimezone(UTC)

        # Allow up to 1ms tolerance for floating point / serialization precision
        if abs((current - expected).total_seconds()) > 0.001:
            raise StaleHospitalVersionError(hospital_id=hospital_id)

    updated_hospital = repository.update_hospital_availability(
        db,
        hospital,
        total_beds=payload.total_beds,
        available_beds=payload.available_beds,
        icu_total=payload.icu_total,
        icu_available=payload.icu_available,
        updated_by=authority_user_id,
    )
    db.commit()
    db.refresh(updated_hospital)
    return updated_hospital
