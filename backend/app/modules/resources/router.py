"""Resources router — GET /resources, GET /resources/summary.

Authority-only endpoints for monitoring emergency vehicle and responder fleet.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_session
from app.core.deps import require_authority
from app.modules.resources import service
from app.modules.resources.schemas import ResourcePublic, ResourceSummaryResponse
from app.shared.enums import ResourceStatus, ResourceType

router = APIRouter()


@router.get("", response_model=list[ResourcePublic])
def list_resources(
    _user: Annotated[object, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
    resource_type: Annotated[ResourceType | None, Query(alias="type")] = None,
    status: Annotated[ResourceStatus | None, Query()] = None,
) -> list[ResourcePublic]:
    """List emergency resources with optional filtering by type and status."""
    resources = service.get_all_resources(db, resource_type=resource_type, status=status)
    return [ResourcePublic.model_validate(r) for r in resources]


@router.get("/summary", response_model=ResourceSummaryResponse)
def get_resources_summary(
    _user: Annotated[object, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> ResourceSummaryResponse:
    """Retrieve aggregate counts across all resource types and availability states."""
    return service.get_resource_summary(db)
