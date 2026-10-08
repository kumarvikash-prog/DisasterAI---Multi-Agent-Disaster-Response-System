"""Business logic and services for emergency resources."""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from sqlalchemy.orm import Session

from app.modules.incidents.repository import get_pending_resource_demand
from app.modules.resources import repository
from app.modules.resources.models import Resource
from app.modules.resources.schemas import ResourceSummaryResponse, ResourceTypeCount
from app.shared.enums import ResourceStatus, ResourceType


def get_all_resources(
    db: Session,
    *,
    resource_type: ResourceType | None = None,
    status: ResourceStatus | None = None,
) -> Sequence[Resource]:
    """Fetch all response resources matching optional type/status filters."""
    return repository.list_resources(db, resource_type=resource_type, status=status)


def get_resource_by_id(db: Session, resource_id: uuid.UUID) -> Resource | None:
    """Fetch a single resource by its primary key."""
    return repository.get_resource_by_id(db, resource_id)


def get_resource_summary(db: Session) -> ResourceSummaryResponse:
    """Calculate aggregated inventory and availability counts from the database."""
    counts_by_type = repository.get_resource_summary_counts(db)
    demand_by_type = get_pending_resource_demand(db)

    # Ensure a consistent ordering across all standard resource types
    type_order = [
        ResourceType.AMBULANCE,
        ResourceType.FIRE_TRUCK,
        ResourceType.RESCUE_TEAM,
        ResourceType.MEDICAL_TEAM,
    ]

    type_counts: list[ResourceTypeCount] = []
    total_units = 0
    total_available = 0
    total_assigned = 0
    total_needed = 0

    for r_type in type_order:
        data = counts_by_type.get(r_type.value, {"total": 0, "available": 0, "assigned": 0})
        needed = demand_by_type.get(r_type.value, 0)
        tc = ResourceTypeCount(
            type=r_type,
            total=data["total"],
            available=data["available"],
            assigned=data["assigned"],
            needed=needed,
        )
        type_counts.append(tc)
        total_units += tc.total
        total_available += tc.available
        total_assigned += tc.assigned
        total_needed += needed

    return ResourceSummaryResponse(
        types=type_counts,
        total_units=total_units,
        total_available=total_available,
        total_assigned=total_assigned,
        total_needed=total_needed,
    )
