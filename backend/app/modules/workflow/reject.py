"""Transactional authority rejection workflow."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.modules.audit.service import record_audit
from app.modules.incidents.models import Incident
from app.modules.incidents.repository import get_incident_for_update
from app.modules.incidents.state_machine import assert_transition
from app.shared.enums import ActorType, AuditAction, IncidentStatus
from app.shared.time import utcnow


def reject_incident(
    db: Session, *, incident_id: uuid.UUID, actor_id: uuid.UUID, reason: str | None
) -> Incident:
    """Move one pending incident to REJECTED and write its audit entry atomically."""
    try:
        incident = get_incident_for_update(db, incident_id)
        if incident is None:
            raise NotFoundError(message="Incident not found.")
        assert_transition(IncidentStatus(incident.status), IncidentStatus.REJECTED, ActorType.USER)
        clean_reason = reason.strip() if reason and reason.strip() else None
        incident.status = IncidentStatus.REJECTED.value
        incident.reject_reason = clean_reason
        incident.reviewed_by = actor_id
        incident.rejected_at = utcnow()
        incident.version += 1
        record_audit(
            db,
            actor_type=ActorType.USER,
            actor_id=actor_id,
            action=AuditAction.INCIDENT_REJECTED,
            entity_type="incident",
            entity_id=incident.id,
            incident_id=incident.id,
            details={"reason_provided": clean_reason is not None},
        )
        db.commit()
        db.refresh(incident)
        return incident
    except Exception:
        db.rollback()
        raise
