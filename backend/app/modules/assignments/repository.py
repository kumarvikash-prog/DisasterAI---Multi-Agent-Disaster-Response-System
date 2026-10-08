"""Database-only operations for active dispatch assignments."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.assignments.models import Assignment
from app.modules.resources.models import Resource
from app.shared.enums import AssignmentStatus


def create_assignments(
    db: Session,
    *,
    incident_id: uuid.UUID,
    resource_ids: Sequence[uuid.UUID],
    assigned_by: uuid.UUID,
) -> list[Assignment]:
    """Insert ACTIVE assignment rows and flush them in the caller transaction."""
    assignments = [
        Assignment(incident_id=incident_id, resource_id=resource_id, assigned_by=assigned_by)
        for resource_id in resource_ids
    ]
    db.add_all(assignments)
    db.flush()
    return assignments


def list_active_assignments_for_incident(
    db: Session, incident_id: uuid.UUID
) -> Sequence[Assignment]:
    """Return only the dispatch assignments currently owned by this incident."""
    stmt = (
        select(Assignment)
        .where(
            Assignment.incident_id == incident_id,
            Assignment.status == AssignmentStatus.ACTIVE.value,
        )
        .order_by(Assignment.resource_id.asc())
        .with_for_update()
    )
    return db.execute(stmt).scalars().all()


def list_assigned_resources_for_incident(
    db: Session, incident_id: uuid.UUID
) -> list[tuple[Resource, Assignment]]:
    """Return historical and active (Resource, Assignment) pairs for an incident."""
    stmt = (
        select(Resource, Assignment)
        .join(Assignment, Assignment.resource_id == Resource.id)
        .where(Assignment.incident_id == incident_id)
        .order_by(Assignment.assigned_at.asc(), Resource.call_sign.asc())
    )
    rows = db.execute(stmt).all()
    return [(row[0], row[1]) for row in rows]



def release_assignments_for_incident(
    db: Session, *, incident_id: uuid.UUID, released_at: datetime
) -> list[uuid.UUID]:
    """Release and return precisely this incident's formerly active resource IDs."""
    active = list_active_assignments_for_incident(db, incident_id)
    resource_ids = [assignment.resource_id for assignment in active]
    if resource_ids:
        db.execute(
            update(Assignment)
            .where(Assignment.id.in_([assignment.id for assignment in active]))
            .values(status=AssignmentStatus.RELEASED.value, released_at=released_at)
        )
    return resource_ids
