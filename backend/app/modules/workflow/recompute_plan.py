"""Transactional M1.5 authority triage recomputation workflow."""

from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.audit.service import record_audit
from app.modules.hospitals.repository import list_hospitals
from app.modules.incidents.repository import get_incident_for_update
from app.modules.incidents.schemas import TriageUpdate
from app.modules.recommendations.models import Recommendation
from app.modules.recommendations.repository import (
    create_recommendation,
    supersede_active_recommendation,
)
from app.modules.resources.repository import list_resources
from app.modules.triage import (
    AvailableHospital,
    AvailableUnit,
    RecommendationSource,
    TriageInput,
    build_recommendation,
)
from app.shared.enums import ActorType, AuditAction, IncidentStatus, ResourceStatus, ResourceType


def _snapshots(db: Session) -> tuple[list[AvailableUnit], list[AvailableHospital]]:
    units = [
        AvailableUnit(
            id=str(resource.id),
            type=ResourceType(resource.type),
            call_sign=resource.call_sign,
            latitude=resource.home_latitude,
            longitude=resource.home_longitude,
            is_available=resource.status == ResourceStatus.AVAILABLE.value,
        )
        for resource in list_resources(db)
    ]
    hospitals = [
        AvailableHospital(
            id=str(hospital.id),
            name=hospital.name,
            latitude=hospital.latitude,
            longitude=hospital.longitude,
            available_beds=hospital.available_beds,
        )
        for hospital in list_hospitals(db)
    ]
    return units, hospitals


def recompute_triage_plan(
    db: Session,
    *,
    incident_id: uuid.UUID,
    actor_id: uuid.UUID,
    update: TriageUpdate,
) -> Recommendation:
    """Apply authority edits and atomically replace the ACTIVE advisory plan."""
    incident = get_incident_for_update(db, incident_id)
    if incident is None:
        raise NotFoundError(message="Incident not found.")
    if incident.status != IncidentStatus.PENDING_REVIEW.value:
        raise ConflictError(
            code="INVALID_STATE_TRANSITION",
            message="Triage may only be edited while an incident is pending review.",
        )
    if incident.version != update.expected_version:
        raise ConflictError(
            code="STALE_VERSION",
            message=(
                "This incident was changed by another authority session. Refresh and try again."
            ),
        )

    fields = update.model_fields_set
    if "people_count" in fields:
        incident.people_count = update.people_count
    if "hazard_types" in fields and update.hazard_types is not None:
        incident.hazard_types = [hazard.value for hazard in update.hazard_types]
    if "urgency" in fields:
        incident.urgency = update.urgency.value if update.urgency is not None else None
    if "risk_flags" in fields and update.risk_flags is not None:
        incident.risk_flags = [risk.value for risk in update.risk_flags]
    if "required_resources" in fields and update.required_resources is not None:
        incident.required_resources = update.required_resources.model_dump()
    if "priority_override_level" in fields:
        incident.priority_override_level = (
            update.priority_override_level.value if update.priority_override_level else None
        )
        incident.priority_override_reason = (
            update.priority_override_reason.strip() if update.priority_override_reason else None
        )
    elif "priority_override_reason" in fields and incident.priority_override_level is not None:
        incident.priority_override_reason = (
            update.priority_override_reason.strip() if update.priority_override_reason else None
        )

    units, hospitals = _snapshots(db)
    use_fallback = incident.needs_manual_review and "required_resources" not in fields
    recommendation = build_recommendation(
        TriageInput(
            latitude=incident.latitude,
            longitude=incident.longitude,
            people_count=incident.people_count,
            hazard_types=incident.hazard_types,
            urgency=incident.urgency,
            risk_flags=incident.risk_flags,
            required_resources=incident.required_resources,
            analysis_failed=use_fallback,
            priority_override_level=incident.priority_override_level,
        ),
        units,
        hospitals,
        source=RecommendationSource.MANUAL_EDIT,
    )
    incident.priority_score = recommendation.priority_score
    incident.priority_level = recommendation.priority_level.value
    incident.required_resources = recommendation.requested_resources
    incident.needs_manual_review = False

    superseded = supersede_active_recommendation(db, incident_id)
    created = create_recommendation(
        db,
        incident_id=incident_id,
        plan={
            "selected_units": recommendation.selected_units,
            "shortfalls": recommendation.shortfalls,
            "warnings": recommendation.warnings,
            "hospital": recommendation.hospital,
            "effective_priority_level": recommendation.effective_priority_level.value,
        },
        requested=recommendation.requested_resources,
        rationale=recommendation.rationale,
        source=recommendation.source.value,
    )
    incident.version += 1
    record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=actor_id,
        action=AuditAction.INCIDENT_EDITED,
        entity_type="incident",
        entity_id=incident_id,
        incident_id=incident_id,
        details={"version": incident.version, "changed_fields": sorted(fields)},
    )
    record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=actor_id,
        action=AuditAction.PRIORITY_COMPUTED,
        entity_type="incident",
        entity_id=incident_id,
        incident_id=incident_id,
        details={
            "priority_score": recommendation.priority_score,
            "priority_level": recommendation.priority_level.value,
        },
    )
    if incident.priority_override_level is not None and "priority_override_level" in fields:
        record_audit(
            db,
            actor_type=ActorType.USER,
            actor_id=actor_id,
            action=AuditAction.PRIORITY_OVERRIDDEN,
            entity_type="incident",
            entity_id=incident_id,
            incident_id=incident_id,
            details={"priority_override_level": incident.priority_override_level},
        )
    if superseded:
        record_audit(
            db,
            actor_type=ActorType.USER,
            actor_id=actor_id,
            action=AuditAction.RECOMMENDATION_SUPERSEDED,
            entity_type="recommendation",
            entity_id=created.id,
            incident_id=incident_id,
            details={"replacement_id": str(created.id)},
        )
    record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=actor_id,
        action=AuditAction.RECOMMENDATION_CREATED,
        entity_type="recommendation",
        entity_id=created.id,
        incident_id=incident_id,
        details={
            "source": RecommendationSource.MANUAL_EDIT.value,
            "warnings": recommendation.warnings,
        },
    )
    db.commit()
    return created
