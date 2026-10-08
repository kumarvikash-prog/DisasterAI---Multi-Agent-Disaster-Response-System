"""Transactional resolution and resource release workflow."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.modules.assignments import release_assignments_for_incident
from app.modules.audit.service import record_audit
from app.modules.incidents.models import Incident
from app.modules.incidents.repository import get_incident_for_update
from app.modules.incidents.state_machine import assert_transition
from app.modules.resources.repository import get_resources_for_update, set_resource_statuses
from app.shared.enums import ActorType, AuditAction, IncidentStatus, ResourceStatus
from app.shared.time import utcnow


def resolve_incident(
    db: Session, *, incident_id: uuid.UUID, actor_id: uuid.UUID, note: str | None
) -> Incident:
    """Resolve one dispatched incident and release exactly its active assignments."""
    try:
        incident = get_incident_for_update(db, incident_id)
        if incident is None:
            raise NotFoundError(message="Incident not found.")
        assert_transition(IncidentStatus(incident.status), IncidentStatus.RESOLVED, ActorType.USER)
        now = utcnow()
        resource_ids = release_assignments_for_incident(
            db, incident_id=incident_id, released_at=now
        )
        # Lock before status mutation; the sorted repository query fixes lock order.
        get_resources_for_update(db, resource_ids)
        set_resource_statuses(db, resource_ids=resource_ids, status=ResourceStatus.AVAILABLE)
        incident.status = IncidentStatus.RESOLVED.value
        incident.resolution_note = note.strip() if note and note.strip() else None
        incident.resolved_at = now
        incident.version += 1
        record_audit(
            db,
            actor_type=ActorType.USER,
            actor_id=actor_id,
            action=AuditAction.INCIDENT_RESOLVED,
            entity_type="incident",
            entity_id=incident.id,
            incident_id=incident.id,
            details={"note_provided": incident.resolution_note is not None},
        )
        record_audit(
            db,
            actor_type=ActorType.USER,
            actor_id=actor_id,
            action=AuditAction.UNITS_RELEASED,
            entity_type="incident",
            entity_id=incident.id,
            incident_id=incident.id,
            details={"resource_ids": [str(resource_id) for resource_id in resource_ids]},
        )
        db.commit()
        db.refresh(incident)
        return incident
    except Exception:
        db.rollback()
        raise
