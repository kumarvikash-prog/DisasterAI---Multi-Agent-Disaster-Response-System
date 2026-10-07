"""Database queries for the audit module.

All SQL/ORM operations for audit_logs live here.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.modules.audit.models import AuditLog


def create_audit_entry(
    db: Session,
    *,
    actor_type: str,
    actor_id: uuid.UUID | None = None,
    action: str,
    entity_type: str,
    entity_id: uuid.UUID,
    incident_id: uuid.UUID | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Insert an audit log entry in the caller's transaction and flush.

    Does NOT commit the session.
    """
    entry = AuditLog(
        actor_type=actor_type,
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        incident_id=incident_id,
        details=details or {},
    )
    db.add(entry)
    db.flush()
    return entry


def get_audit_log_by_id(db: Session, log_id: int) -> AuditLog | None:
    """Look up an audit log by primary key."""
    return db.get(AuditLog, log_id)


def list_audit_logs_for_incident(
    db: Session,
    incident_id: uuid.UUID,
) -> Sequence[AuditLog]:
    """Retrieve audit timeline entries for a given incident in ascending chronological order."""
    stmt = (
        select(AuditLog)
        .where(AuditLog.incident_id == incident_id)
        .order_by(AuditLog.occurred_at.asc(), AuditLog.id.asc())
    )
    return db.execute(stmt).scalars().all()
