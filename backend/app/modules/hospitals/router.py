"""Hospitals router — GET /hospitals, PUT /hospitals/{id}/availability.

Authority-only endpoints for viewing and updating facility bed capacities.
"""

from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Path
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.deps import require_authority
from app.modules.hospitals import service
from app.modules.hospitals.schemas import HospitalAvailabilityUpdate, HospitalPublic

router = APIRouter()


@router.get("", response_model=list[HospitalPublic])
def list_hospitals(
    _user: Annotated[object, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> list[HospitalPublic]:
    """List all hospital facilities and their current capacity."""
    hospitals = service.get_all_hospitals(db)
    return [HospitalPublic.model_validate(h) for h in hospitals]


@router.put("/{hospital_id}/availability", response_model=HospitalPublic)
def update_hospital_availability(
    hospital_id: Annotated[uuid.UUID, Path(alias="hospital_id")],
    payload: HospitalAvailabilityUpdate,
    user: Annotated[object, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> HospitalPublic:
    """Update bed and ICU availability for a specific hospital facility."""
    updated = service.update_hospital_availability(
        db,
        hospital_id=hospital_id,
        payload=payload,
        authority_user_id=getattr(user, "id", None),
    )
    return HospitalPublic.model_validate(updated)
