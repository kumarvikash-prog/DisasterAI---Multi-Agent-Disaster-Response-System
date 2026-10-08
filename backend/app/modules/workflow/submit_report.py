"""Report submission workflow.

Coordinates atomic creation of Incident + Report + AuditLog within a single database transaction,
with idempotency protection and concurrency conflict resolution.
"""

from __future__ import annotations

import logging
import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.modules.audit.service import record_audit
from app.modules.incidents.repository import (
    create_incident,
    create_report,
    get_report_by_user_and_idempotency_key,
)
from app.modules.incidents.schemas import ReportCreate, ReportResponse
from app.modules.incidents.service import build_report_response, map_citizen_status
from app.modules.users.models import User
from app.shared.enums import ActorType, AuditAction, IncidentStatus

logger = logging.getLogger(__name__)


def submit_report_workflow(
    db: Session,
    *,
    user: User,
    data: ReportCreate,
    idempotency_key: uuid.UUID,
) -> ReportResponse:
    """Submit a citizen emergency report idempotently.

    1. Checks if a report with (user.id, idempotency_key) already exists.
       If so, returns the existing report without creating duplicates.
    2. Atomically creates Incident (SUBMITTED, version 1) + Report + AuditLog (REPORT_SUBMITTED).
    3. Handles database-level unique constraint collision for concurrent requests with the same key.
    4. Rolls back completely on failure so no orphaned rows remain.
    """
    # 1. Idempotency pre-check
    existing_report = get_report_by_user_and_idempotency_key(
        db, user_id=user.id, idempotency_key=idempotency_key
    )
    if existing_report is not None:
        logger.info(
            "Idempotent report submission: returning existing report %s for user %s",
            existing_report.id,
            user.id,
        )
        return build_report_response(existing_report)

    # 2. Atomic creation of Incident, Report, and AuditLog in one transaction
    try:
        incident = create_incident(
            db,
            latitude=data.latitude,
            longitude=data.longitude,
            status=IncidentStatus.SUBMITTED.value,
            location_text=data.location_text,
            people_count=data.people_count,
            summary=data.description[:500],
        )

        report = create_report(
            db,
            incident_id=incident.id,
            user_id=user.id,
            description=data.description,
            latitude=data.latitude,
            longitude=data.longitude,
            idempotency_key=idempotency_key,
            people_count=data.people_count,
            location_text=data.location_text,
        )

        record_audit(
            db,
            actor_type=ActorType.USER,
            action=AuditAction.REPORT_SUBMITTED,
            entity_type="report",
            entity_id=report.id,
            actor_id=user.id,
            incident_id=incident.id,
            details={
                "report_id": str(report.id),
                "idempotency_key": str(idempotency_key),
                "people_count": data.people_count,
            },
        )

        db.commit()
    except IntegrityError:
        db.rollback()
        # Database-level race resolution if two identical requests passed the pre-check concurrently
        existing = get_report_by_user_and_idempotency_key(
            db, user_id=user.id, idempotency_key=idempotency_key
        )
        if existing is not None:
            return build_report_response(existing)
        raise
    except Exception:
        db.rollback()
        raise

    return ReportResponse(
        id=report.id,
        incident_id=incident.id,
        incident_code=incident.code,
        status=incident.status,
        citizen_status=map_citizen_status(incident.status),
        description=report.description,
        people_count=report.people_count,
        latitude=report.latitude,
        longitude=report.longitude,
        location_text=report.location_text,
        created_at=report.created_at,
    )
