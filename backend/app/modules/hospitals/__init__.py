"""Hospitals module public API."""

from __future__ import annotations

from app.modules.hospitals.errors import (
    HospitalCapacityError,
    HospitalNotFoundError,
    StaleHospitalVersionError,
)
from app.modules.hospitals.models import Hospital
from app.modules.hospitals.router import router
from app.modules.hospitals.schemas import HospitalAvailabilityUpdate, HospitalPublic

__all__ = [
    "Hospital",
    "HospitalAvailabilityUpdate",
    "HospitalCapacityError",
    "HospitalNotFoundError",
    "HospitalPublic",
    "StaleHospitalVersionError",
    "router",
]
