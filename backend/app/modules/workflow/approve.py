"""Atomic authority approval and dispatch workflow for M1.6."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError, ServiceUnavailableError
from app.modules.assignments import create_assignments
from app.modules.assignments.errors import (
    EmptyPlanError,
    StaleRecommendationError,
    UnitsUnavailableError,
)
from app.modules.audit.service import record_audit
from app.modules.incidents.models import Incident
from app.modules.incidents.repository import get_incident_for_update
from app.modules.incidents.schemas import ApproveIncidentRequest
from app.modules.incidents.state_machine import assert_transition
from app.modules.recommendations.repository import (
    get_active_recommendation_for_update,
    update_recommendation_status,
)
from app.modules.resources.repository import get_resources_for_update, set_resource_statuses
from app.shared.enums import (
    ActorType,
    AuditAction,
    IncidentStatus,
    RecommendationStatus,
    ResourceStatus,
)
from app.shared.time import utcnow

_RETRYABLE_SQLSTATES = {"40P01", "40001"}


def _selected_resource_ids(plan: dict[str, Any]) -> list[uuid.UUID]:
    selected = plan.get("selected_units")
    if not isinstance(selected, list) or not selected:
        raise EmptyPlanError()
    try:
        resource_ids = [uuid.UUID(str(unit["id"])) for unit in selected if isinstance(unit, dict)]
    except (KeyError, ValueError, TypeError) as exc:
        raise EmptyPlanError() from exc
    if len(resource_ids) != len(selected) or len(set(resource_ids)) != len(resource_ids):
        raise EmptyPlanError()
    return resource_ids


def _destination_hospital_id(plan: dict[str, Any]) -> uuid.UUID | None:
    hospital = plan.get("hospital")
    if not isinstance(hospital, dict) or hospital.get("id") is None:
        return None
    try:
        return uuid.UUID(str(hospital["id"]))
    except (ValueError, TypeError) as exc:
        raise StaleRecommendationError() from exc


def approve_incident(
    db: Session, *, incident_id: uuid.UUID, actor_id: uuid.UUID, payload: ApproveIncidentRequest
) -> tuple[Incident, list[uuid.UUID]]:
    """Lock and validate the incident and selected ACTIVE recommendation."""
    incident = get_incident_for_update(db, incident_id)
    if incident is None:
        raise NotFoundError(message="Incident not found.")
    assert_transition(IncidentStatus(incident.status), IncidentStatus.DISPATCHED, ActorType.USER)
    if incident.version != payload.expected_version:
        raise ConflictError(
            code="STALE_VERSION", message="Incident changed. Refresh and try again."
        )
    recommendation = get_active_recommendation_for_update(
        db, incident_id, payload.recommendation_id
    )
    if recommendation is None:
        raise StaleRecommendationError()
    resource_ids = _selected_resource_ids(recommendation.plan)
    return incident, resource_ids


def dispatch_units(
    db: Session,
    *,
    incident: Incident,
    resource_ids: Sequence[uuid.UUID],
    actor_id: uuid.UUID,
    recommendation_id: uuid.UUID,
) -> Incident:
    """Lock units, assign them, and atomically dispatch the already validated incident."""
    resources = list(get_resources_for_update(db, resource_ids))
    by_id = {resource.id: resource for resource in resources}
    missing_or_unavailable = [
        by_id[resource_id].call_sign if resource_id in by_id else str(resource_id)
        for resource_id in resource_ids
        if resource_id not in by_id or by_id[resource_id].status != ResourceStatus.AVAILABLE.value
    ]
    if missing_or_unavailable:
        raise UnitsUnavailableError(missing_or_unavailable)

    recommendation = get_active_recommendation_for_update(db, incident.id, recommendation_id)
    if recommendation is None:
        raise StaleRecommendationError()
    now = utcnow()
    create_assignments(db, incident_id=incident.id, resource_ids=resource_ids, assigned_by=actor_id)
    set_resource_statuses(db, resource_ids=resource_ids, status=ResourceStatus.ASSIGNED)
    incident.status = IncidentStatus.DISPATCHED.value
    incident.destination_hospital_id = _destination_hospital_id(recommendation.plan)
    incident.reviewed_by = actor_id
    incident.dispatched_at = now
    incident.version += 1
    if not update_recommendation_status(
        db, recommendation.id, status=RecommendationStatus.APPROVED
    ):
        raise StaleRecommendationError()
    record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=actor_id,
        action=AuditAction.INCIDENT_APPROVED,
        entity_type="incident",
        entity_id=incident.id,
        incident_id=incident.id,
        details={
            "recommendation_id": str(recommendation.id),
            "dispatched_units": len(resource_ids),
        },
    )
    record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=actor_id,
        action=AuditAction.UNITS_ASSIGNED,
        entity_type="incident",
        entity_id=incident.id,
        incident_id=incident.id,
        details={"resource_ids": [str(resource_id) for resource_id in resource_ids]},
    )
    return incident


def _is_retryable(error: OperationalError) -> bool:
    return getattr(error.orig, "sqlstate", None) in _RETRYABLE_SQLSTATES


def approve_and_dispatch(
    db: Session, *, incident_id: uuid.UUID, actor_id: uuid.UUID, payload: ApproveIncidentRequest
) -> Incident:
    """Approve and dispatch, retrying one DB serialization conflict."""
    for attempt in range(2):
        try:
            incident, resource_ids = approve_incident(
                db, incident_id=incident_id, actor_id=actor_id, payload=payload
            )
            dispatched = dispatch_units(
                db,
                incident=incident,
                resource_ids=resource_ids,
                actor_id=actor_id,
                recommendation_id=payload.recommendation_id,
            )
            db.commit()
            db.refresh(dispatched)
            return dispatched
        except IntegrityError as exc:
            db.rollback()
            # The partial unique index is the final cross-transaction backstop.
            raise UnitsUnavailableError([]) from exc
        except OperationalError as exc:
            db.rollback()
            if attempt == 0 and _is_retryable(exc):
                continue
            if _is_retryable(exc):
                raise ServiceUnavailableError(
                    "Dispatch is temporarily contended. Please retry."
                ) from exc
            raise
        except Exception:
            db.rollback()
            raise
    raise ServiceUnavailableError("Dispatch is temporarily contended. Please retry.")
