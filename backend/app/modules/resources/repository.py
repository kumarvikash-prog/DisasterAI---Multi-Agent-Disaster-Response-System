"""Database queries for the resources module.

All SQL/ORM operations for the resources table live here.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.modules.resources.models import Resource
from app.shared.enums import ResourceStatus, ResourceType


def list_resources(
    db: Session,
    *,
    resource_type: ResourceType | str | None = None,
    status: ResourceStatus | str | None = None,
) -> Sequence[Resource]:
    """Return all resources, optionally filtered by type or status."""
    stmt = select(Resource).order_by(Resource.call_sign.asc())
    if resource_type is not None:
        type_val = (
            resource_type.value if isinstance(resource_type, ResourceType) else resource_type
        )
        stmt = stmt.where(Resource.type == type_val)
    if status is not None:
        status_val = status.value if isinstance(status, ResourceStatus) else status
        stmt = stmt.where(Resource.status == status_val)
    return db.execute(stmt).scalars().all()


def get_resource_by_id(db: Session, resource_id: uuid.UUID) -> Resource | None:
    """Return a resource by its primary key, or None."""
    return db.get(Resource, resource_id)


def get_resource_by_call_sign(db: Session, call_sign: str) -> Resource | None:
    """Return a resource by unique call_sign, or None."""
    stmt = select(Resource).where(Resource.call_sign == call_sign)
    return db.execute(stmt).scalars().first()


def create_resource(
    db: Session,
    *,
    type: str,
    call_sign: str,
    home_base_name: str,
    home_latitude: float,
    home_longitude: float,
    status: str = ResourceStatus.AVAILABLE.value,
) -> Resource:
    """Insert a new resource record and flush."""
    resource = Resource(
        type=type,
        call_sign=call_sign,
        home_base_name=home_base_name,
        home_latitude=home_latitude,
        home_longitude=home_longitude,
        status=status,
    )
    db.add(resource)
    db.flush()
    return resource


def get_resource_summary_counts(db: Session) -> dict[str, dict[str, int]]:
    """Compute aggregated resource counts directly from the database table.

    Returns a mapping of resource type to a dict with total, available, and assigned counts.
    """
    stmt = select(
        Resource.type,
        Resource.status,
        func.count(Resource.id).label("count"),
    ).group_by(Resource.type, Resource.status)

    rows = db.execute(stmt).all()

    summary: dict[str, dict[str, int]] = {
        rt.value: {"total": 0, "available": 0, "assigned": 0} for rt in ResourceType
    }

    for r_type, r_status, count in rows:
        if r_type not in summary:
            summary[r_type] = {"total": 0, "available": 0, "assigned": 0}
        summary[r_type]["total"] += count
        if r_status == ResourceStatus.AVAILABLE.value:
            summary[r_type]["available"] += count
        elif r_status == ResourceStatus.ASSIGNED.value:
            summary[r_type]["assigned"] += count

    return summary
