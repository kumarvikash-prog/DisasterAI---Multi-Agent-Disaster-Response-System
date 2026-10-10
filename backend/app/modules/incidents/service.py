"""Domain service for incidents module.

Provides sequence-based incident code generation, status mapping, and report retrieval operations.
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.ai.models import AIAnalysis
from app.modules.assignments import list_assigned_resources_for_incident
from app.modules.audit.repository import list_audit_logs_for_incident
from app.modules.incidents.models import Incident, Report
from app.modules.incidents.repository import (
    get_incident_counts,
    get_incident_for_authority,
    get_report_by_id,
    list_incidents_for_authority,
    list_reports_by_user_id,
    requeue_manual_review_incident,
)
from app.modules.incidents.schemas import (
    AuthorityAssignedResourceResponse,
    AuthorityIncidentListItemResponse,
    AuthorityIncidentResponse,
    AuthorityRecommendationResponse,
    AuthorityTimelineEntry,
    IncidentStatsResponse,
    ReportResponse,
)
from app.modules.recommendations.repository import get_active_recommendation
from app.shared.enums import IncidentStatus, PriorityLevel

_CITIZEN_STATUS_MAP: dict[str, str] = {
    IncidentStatus.SUBMITTED.value: "Under Review",
    IncidentStatus.ANALYZING.value: "Under Review",
    IncidentStatus.PENDING_REVIEW.value: "Under Review",
    IncidentStatus.DISPATCHED.value: "Dispatched",
    IncidentStatus.RESOLVED.value: "Resolved",
    IncidentStatus.REJECTED.value: "Not Confirmed",
}


def map_citizen_status(status: IncidentStatus | str) -> str:
    """Map internal incident lifecycle state to citizen-friendly status label."""
    status_str = status.value if isinstance(status, IncidentStatus) else str(status)
    return _CITIZEN_STATUS_MAP.get(status_str, "Under Review")


def format_incident_code(seq_val: int) -> str:
    """Format an integer sequence value into the human-readable INC-XXXXXX pattern."""
    if seq_val < 0:
        raise ValueError(f"Sequence value must be non-negative: {seq_val}")
    return f"INC-{seq_val:06d}"


def generate_incident_code(db: Session) -> str:
    """Fetch the next value from PostgreSQL incident_code_seq and return formatted code.

    Guarantees thread-safe and transaction-safe uniqueness under concurrent requests.
    """
    seq_val = db.execute(sa.text("SELECT nextval('incident_code_seq')")).scalar_one()
    return format_incident_code(int(seq_val))


def build_report_response(report: Report, db: Session | None = None) -> ReportResponse:
    """Construct a validated ReportResponse DTO from an ORM report model."""
    incident = report.incident
    incident_code = incident.code if incident else "UNKNOWN"
    raw_status = incident.status if incident else IncidentStatus.SUBMITTED.value
    citizen_status = map_citizen_status(raw_status)

    response_resources: dict[str, int] | None = None
    if (
        db is not None
        and incident is not None
        and incident.status in {IncidentStatus.DISPATCHED.value, IncidentStatus.RESOLVED.value}
    ):
        assigned = list_assigned_resources_for_incident(db, incident.id)
        if assigned:
            counts: dict[str, int] = {}
            for res, _ in assigned:
                counts[res.type] = counts.get(res.type, 0) + 1
            response_resources = counts

    return ReportResponse(
        id=report.id,
        incident_id=report.incident_id,
        incident_code=incident_code,
        status=raw_status,
        citizen_status=citizen_status,
        reject_reason=incident.reject_reason if incident else None,
        resolution_note=incident.resolution_note if incident else None,
        response_resources=response_resources,
        description=report.description,
        people_count=report.people_count,
        latitude=report.latitude,
        longitude=report.longitude,
        location_text=report.location_text,
        created_at=report.created_at,
    )


def list_citizen_reports(db: Session, user_id: uuid.UUID) -> list[ReportResponse]:
    """Retrieve all reports created by the given citizen, newest first."""
    reports = list_reports_by_user_id(db, user_id=user_id)
    return [build_report_response(r, db) for r in reports]


def get_citizen_report(db: Session, report_id: uuid.UUID, user_id: uuid.UUID) -> ReportResponse:
    """Retrieve a single report belonging to the citizen.

    Raises:
        NotFoundError: If the report does not exist OR belongs to another user (anti-leakage).
    """
    report = get_report_by_id(db, report_id=report_id)
    if report is None or report.user_id != user_id:
        raise NotFoundError(message="Report not found.")

    return build_report_response(report, db)


def build_authority_incident_list_item(incident: Incident) -> AuthorityIncidentListItemResponse:
    """Convert one incident for lightweight queue presentation without nested subqueries."""
    full_description = incident.reports[0].description if incident.reports else None
    return AuthorityIncidentListItemResponse(
        id=incident.id,
        code=incident.code,
        status=incident.status,
        hazard_types=incident.hazard_types,
        urgency=incident.urgency,
        risk_flags=incident.risk_flags,
        required_resources=incident.required_resources,
        summary=incident.summary,
        description=full_description or incident.summary,
        people_count=incident.people_count,
        location_text=incident.location_text,
        latitude=incident.latitude,
        longitude=incident.longitude,
        needs_manual_review=incident.needs_manual_review,
        analysis_attempts=incident.analysis_attempts,
        destination_hospital_id=incident.destination_hospital_id,
        reject_reason=incident.reject_reason,
        resolution_note=incident.resolution_note,
        created_at=incident.created_at,
        priority_score=incident.priority_score,
        priority_level=incident.priority_level,
        priority_override_level=incident.priority_override_level,
        priority_override_reason=incident.priority_override_reason,
        effective_priority_level=incident.priority_override_level or incident.priority_level,
        version=incident.version,
    )


def build_authority_incident_response(incident: Incident) -> AuthorityIncidentResponse:
    """Convert one incident without exposing report identity or AI provider data."""
    base = build_authority_incident_list_item(incident)
    return AuthorityIncidentResponse(**base.model_dump())


def _recommendation_response(
    db: Session, incident_id: uuid.UUID
) -> AuthorityRecommendationResponse | None:
    recommendation = get_active_recommendation(db, incident_id)
    if recommendation is None:
        return None
    plan = recommendation.plan
    selected = plan.get("selected_units", [])
    shortfalls = plan.get("shortfalls", {})
    warnings = plan.get("warnings", [])
    return AuthorityRecommendationResponse(
        id=recommendation.id,
        status=recommendation.status,
        requested=recommendation.requested,
        selected_units=selected if isinstance(selected, list) else [],
        shortfalls=shortfalls if isinstance(shortfalls, dict) else {},
        warnings=warnings if isinstance(warnings, list) else [],
        hospital=plan.get("hospital") if isinstance(plan.get("hospital"), dict) else None,
        rationale=recommendation.rationale,
        source=recommendation.source,
        created_at=recommendation.created_at,
    )


def _latest_analysis_status(db: Session, incident_id: uuid.UUID) -> str | None:
    stmt = (
        sa.select(AIAnalysis.status)
        .where(AIAnalysis.incident_id == incident_id)
        .order_by(AIAnalysis.created_at.desc())
        .limit(1)
    )
    return db.execute(stmt).scalar_one_or_none()


def _with_authority_detail(db: Session, incident: Incident) -> AuthorityIncidentResponse:
    response = build_authority_incident_response(incident)
    response.recommendation = _recommendation_response(db, incident.id)
    response.analysis_status = _latest_analysis_status(db, incident.id)
    assigned = list_assigned_resources_for_incident(db, incident.id)
    response.assigned_resources = [
        AuthorityAssignedResourceResponse(
            id=res.id,
            call_sign=res.call_sign,
            type=res.type,
            status=asg.status,
        )
        for res, asg in assigned
    ]
    logs = list_audit_logs_for_incident(db, incident.id)
    sorted_logs = sorted(logs, key=lambda entry: (entry.occurred_at, entry.id), reverse=True)
    response.timeline = [
        AuthorityTimelineEntry(
            action=entry.action,
            actor_type=entry.actor_type,
            occurred_at=entry.occurred_at,
            details=entry.details,
        )
        for entry in sorted_logs
    ]
    return response


def list_authority_incidents(
    db: Session,
    *,
    status: str | None = None,
    priority: PriorityLevel | str | None = None,
    hazard: str | None = None,
    offset: int = 0,
    limit: int = 50,
) -> list[AuthorityIncidentListItemResponse]:
    """Read the authority incident queue with SQL pagination and lightweight projections."""
    priority_value = priority.value if isinstance(priority, PriorityLevel) else priority
    incidents = list_incidents_for_authority(
        db, status=status, priority=priority_value, hazard=hazard, offset=offset, limit=limit
    )
    return [build_authority_incident_list_item(incident) for incident in incidents]


def get_authority_incident(db: Session, incident_id: uuid.UUID) -> AuthorityIncidentResponse:
    """Read one authority-visible incident or return the standard 404."""
    incident = get_incident_for_authority(db, incident_id)
    if incident is None:
        raise NotFoundError(message="Incident not found.")
    return _with_authority_detail(db, incident)


def requeue_authority_analysis(db: Session, incident_id: uuid.UUID) -> None:
    """Authorize only a manual-review incident for a fresh bounded analysis cycle."""
    incident = get_incident_for_authority(db, incident_id)
    if incident is None:
        raise NotFoundError(message="Incident not found.")
    if not requeue_manual_review_incident(db, incident_id):
        raise ConflictError(
            code="ANALYSIS_NOT_ELIGIBLE",
            message="Only manual-review incidents pending review can be reanalyzed.",
        )
    db.commit()


def get_incident_stats(db: Session) -> IncidentStatsResponse:
    """Compute dashboard counters from a single aggregation query."""
    counts = get_incident_counts(db)
    return IncidentStatsResponse(
        active=counts["active"],
        critical=counts["critical"],
        dispatched=counts["dispatched"],
        resolved=counts["resolved"],
    )
