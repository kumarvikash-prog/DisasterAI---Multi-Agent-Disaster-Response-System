"""Audit logging service.

Records immutable audit entries within the caller's active database transaction.
Never commits independently or opens a separate session.
"""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy.orm import Session

from app.modules.audit.models import AuditLog
from app.modules.audit.repository import create_audit_entry
from app.shared.enums import ActorType, AuditAction


def record_audit(
    db: Session,
    *,
    actor_type: ActorType | str,
    action: AuditAction | str,
    entity_type: str,
    entity_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
    incident_id: uuid.UUID | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Record an audit trail entry within the caller's current transaction.

    Flushes the entry to populate generated columns, but does NOT commit.
    """
    actor_type_val = actor_type.value if isinstance(actor_type, ActorType) else str(actor_type)
    action_val = action.value if isinstance(action, AuditAction) else str(action)

    return create_audit_entry(
        db,
        actor_type=actor_type_val,
        actor_id=actor_id,
        action=action_val,
        entity_type=entity_type,
        entity_id=entity_id,
        incident_id=incident_id,
        details=details or {},
    )


def record(
    db: Session,
    *,
    actor_type: ActorType | str,
    action: AuditAction | str,
    entity_type: str,
    entity_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
    incident_id: uuid.UUID | None = None,
    details: dict[str, Any] | None = None,
) -> AuditLog:
    """Convenience alias for record_audit."""
    return record_audit(
        db,
        actor_type=actor_type,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        actor_id=actor_id,
        incident_id=incident_id,
        details=details,
    )
