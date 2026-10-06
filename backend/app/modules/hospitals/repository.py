"""Database queries for the hospitals module.

All SQL/ORM operations for the hospitals table live here.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.hospitals.models import Hospital
from app.shared.time import utcnow


def list_hospitals(db: Session) -> Sequence[Hospital]:
    """Return all hospitals ordered by name."""
    stmt = select(Hospital).order_by(Hospital.name.asc())
    return db.execute(stmt).scalars().all()


def get_hospital_by_id(db: Session, hospital_id: uuid.UUID) -> Hospital | None:
    """Return a hospital by primary key, or None."""
    return db.get(Hospital, hospital_id)


def get_hospital_by_name(db: Session, name: str) -> Hospital | None:
    """Return a hospital by unique name, or None."""
    stmt = select(Hospital).where(Hospital.name == name)
    return db.execute(stmt).scalars().first()


def create_hospital(
    db: Session,
    *,
    name: str,
    latitude: float,
    longitude: float,
    total_beds: int,
    available_beds: int,
    icu_total: int,
    icu_available: int,
    updated_by: uuid.UUID | None = None,
) -> Hospital:
    """Insert a new hospital record and flush."""
    hospital = Hospital(
        name=name,
        latitude=latitude,
        longitude=longitude,
        total_beds=total_beds,
        available_beds=available_beds,
        icu_total=icu_total,
        icu_available=icu_available,
        updated_by=updated_by,
    )
    db.add(hospital)
    db.flush()
    return hospital


def update_hospital_availability(
    db: Session,
    hospital: Hospital,
    *,
    total_beds: int,
    available_beds: int,
    icu_total: int,
    icu_available: int,
    updated_by: uuid.UUID | None = None,
) -> Hospital:
    """Update hospital capacity fields and flush."""
    hospital.total_beds = total_beds
    hospital.available_beds = available_beds
    hospital.icu_total = icu_total
    hospital.icu_available = icu_available
    hospital.updated_by = updated_by
    hospital.updated_at = utcnow()
    db.flush()
    return hospital
