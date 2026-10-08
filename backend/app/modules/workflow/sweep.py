"""Recovery for stale analysis work; deliberately no periodic scheduler."""

from __future__ import annotations

import uuid
from collections.abc import Callable
from datetime import timedelta

from sqlalchemy import or_, select, update
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import SessionLocal
from app.modules.audit.service import record_audit
from app.modules.incidents.models import Incident
from app.modules.workflow.run_analysis import run_analysis
from app.shared.enums import ActorType, AuditAction, IncidentStatus
from app.shared.time import utcnow


def sweep_stuck_incidents(
    *,
    session_factory: Callable[[], Session] = SessionLocal,
    runner: Callable[[uuid.UUID], bool] = run_analysis,
) -> list[uuid.UUID]:
    """Requeue stale work below the attempt ceiling and manual-review the rest."""
    if not settings.sweep_enabled:
        return []
    cutoff = utcnow() - timedelta(minutes=settings.SWEEP_STALE_MINUTES)
    db = session_factory()
    try:
        stale = (
            db.execute(
                select(Incident).where(
                    Incident.created_at <= cutoff,
                    or_(
                        Incident.status == IncidentStatus.SUBMITTED.value,
                        Incident.status == IncidentStatus.ANALYZING.value,
                    ),
                )
            )
            .scalars()
            .all()
        )
        requeued: list[uuid.UUID] = []
        for incident in stale:
            if incident.analysis_attempts >= settings.MAX_ANALYSIS_ATTEMPTS:
                incident.status = IncidentStatus.PENDING_REVIEW.value
                incident.needs_manual_review = True
                record_audit(
                    db,
                    actor_type=ActorType.SYSTEM,
                    action=AuditAction.ANALYSIS_FAILED,
                    entity_type="incident",
                    entity_id=incident.id,
                    incident_id=incident.id,
                    details={"error_code": "ATTEMPTS_EXHAUSTED"},
                )
            else:
                db.execute(
                    update(Incident)
                    .where(Incident.id == incident.id)
                    .values(status=IncidentStatus.SUBMITTED.value)
                )
                requeued.append(incident.id)
                record_audit(
                    db,
                    actor_type=ActorType.SYSTEM,
                    action=AuditAction.SWEEP_REQUEUED,
                    entity_type="incident",
                    entity_id=incident.id,
                    incident_id=incident.id,
                    details={"analysis_attempts": incident.analysis_attempts},
                )
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
    for incident_id in requeued:
        runner(incident_id)
    return requeued
