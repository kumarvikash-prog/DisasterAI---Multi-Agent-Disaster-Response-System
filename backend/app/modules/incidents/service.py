"""Domain service for incidents module.

Provides sequence-based incident code generation, status mapping, and report retrieval operations.
"""

from __future__ import annotations

import uuid

import sqlalchemy as sa
from sqlalchemy.orm import Session

from app.core.errors import NotFoundError
from app.modules.incidents.models import Report
from app.modules.incidents.repository import get_report_by_id, list_reports_by_user_id
from app.modules.incidents.schemas import ReportResponse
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
