"""Domain service for incidents module.

Provides sequence-based incident code generation, status mapping, and report retrieval operations.
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.core.errors import ConflictError, NotFoundError
from app.modules.incidents.models import Incident, Report
from app.modules.incidents.repository import (
    get_incident_for_authority,
    get_report_by_id,
    list_incidents_for_authority,
    list_reports_by_user_id,
    requeue_manual_review_incident,
)
from app.modules.incidents.schemas import AuthorityIncidentResponse, ReportResponse
from app.shared.enums import IncidentStatus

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


def build_report_response(report: Report) -> ReportResponse:
    """Construct a validated ReportResponse DTO from an ORM report model."""
    incident = report.incident
    incident_code = incident.code if incident else "UNKNOWN"
    raw_status = incident.status if incident else IncidentStatus.SUBMITTED.value
    citizen_status = map_citizen_status(raw_status)

    return ReportResponse(
        id=report.id,
        incident_id=report.incident_id,
        incident_code=incident_code,
        status=raw_status,
        citizen_status=citizen_status,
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
    return [build_report_response(r) for r in reports]


def get_citizen_report(db: Session, report_id: uuid.UUID, user_id: uuid.UUID) -> ReportResponse:
    """Retrieve a single report belonging to the citizen.

    Raises:
        NotFoundError: If the report does not exist OR belongs to another user (anti-leakage).
    """
    report = get_report_by_id(db, report_id=report_id)
    if report is None or report.user_id != user_id:
        raise NotFoundError(message="Report not found.")

    return build_report_response(report)


def build_authority_incident_response(incident: Incident) -> AuthorityIncidentResponse:
    """Convert one incident without exposing report identity or AI provider data."""
    full_description = incident.reports[0].description if incident.reports else None
    return AuthorityIncidentResponse(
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
        needs_manual_review=incident.needs_manual_review,
        analysis_attempts=incident.analysis_attempts,
        created_at=incident.created_at,
    )


def list_authority_incidents(db: Session) -> list[AuthorityIncidentResponse]:
    """Read the authority incident queue."""
    return [build_authority_incident_response(i) for i in list_incidents_for_authority(db)]


def get_authority_incident(db: Session, incident_id: uuid.UUID) -> AuthorityIncidentResponse:
    """Read one authority-visible incident or return the standard 404."""
    incident = get_incident_for_authority(db, incident_id)
    if incident is None:
        raise NotFoundError(message="Incident not found.")
    return build_authority_incident_response(incident)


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
