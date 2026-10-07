"""Database queries for the incidents and reports module.

All SQL/ORM operations for incidents and reports tables live here.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session, joinedload

from app.modules.incidents.models import Incident, Report
from app.shared.enums import IncidentStatus

# ── Incidents ─────────────────────────────────────────────────────────────────


def create_incident(
    db: Session,
    *,
    code: str | None = None,
    latitude: float,
    longitude: float,
    status: str = IncidentStatus.SUBMITTED.value,
    hazard_types: list[str] | None = None,
    location_text: str | None = None,
    people_count: int | None = None,
    summary: str | None = None,
    urgency: str | None = None,
    risk_flags: list[str] | None = None,
    required_resources: dict[str, Any] | None = None,
    priority_score: int | None = None,
    priority_level: str | None = None,
    needs_manual_review: bool = False,
) -> Incident:
    """Insert a new incident record and flush so id and defaults are generated.

    The caller is responsible for committing the transaction.
    """
    if code is None:
        try:
            seq_val = db.execute(text("SELECT nextval('incident_code_seq')")).scalar_one()
            code = f"INC-{int(seq_val):06d}"
        except Exception:
            # Fallback for SQLite in offline unit tests where PostgreSQL sequence is absent
            count = db.execute(select(func.count()).select_from(Incident)).scalar_one() or 0
            code = f"INC-{int(count) + 1:06d}"

    kwargs: dict[str, Any] = {
        "code": code,
        "latitude": latitude,
        "longitude": longitude,
        "status": status,
        "hazard_types": hazard_types or [],
        "location_text": location_text,
        "people_count": people_count,
        "summary": summary,
        "urgency": urgency,
        "risk_flags": risk_flags or [],
        "required_resources": required_resources or {},
        "priority_score": priority_score,
        "priority_level": priority_level,
        "needs_manual_review": needs_manual_review,
    }

    incident = Incident(**kwargs)
    db.add(incident)
    db.flush()
    return incident


def get_incident_by_id(db: Session, incident_id: uuid.UUID) -> Incident | None:
    """Return an incident by primary key, or None."""
    return db.get(Incident, incident_id)


def get_incident_by_code(db: Session, code: str) -> Incident | None:
    """Return an incident by unique human-readable code (e.g. INC-000001), or None."""
    stmt = select(Incident).where(Incident.code == code)
    return db.execute(stmt).scalars().first()


# ── Reports ───────────────────────────────────────────────────────────────────


def create_report(
    db: Session,
    *,
    incident_id: uuid.UUID,
    user_id: uuid.UUID,
    description: str,
    latitude: float,
    longitude: float,
    idempotency_key: uuid.UUID,
    people_count: int | None = None,
    location_text: str | None = None,
) -> Report:
    """Insert a citizen report and flush so id is generated.

    The caller is responsible for committing the transaction.
    """
    report = Report(
        incident_id=incident_id,
        user_id=user_id,
        description=description.strip(),
        latitude=latitude,
        longitude=longitude,
        idempotency_key=idempotency_key,
        people_count=people_count,
        location_text=location_text,
    )
    db.add(report)
    db.flush()
    return report


def get_report_by_id(db: Session, report_id: uuid.UUID) -> Report | None:
    """Return a report by primary key, or None."""
    stmt = select(Report).options(joinedload(Report.incident)).where(Report.id == report_id)
    return db.execute(stmt).scalars().first()


def get_report_by_user_and_idempotency_key(
    db: Session,
    user_id: uuid.UUID,
    idempotency_key: uuid.UUID,
) -> Report | None:
    """Lookup an existing report by user and idempotency key for idempotent submissions."""
    stmt = (
        select(Report)
        .options(joinedload(Report.incident))
        .where(
            Report.user_id == user_id,
            Report.idempotency_key == idempotency_key,
        )
    )
    return db.execute(stmt).scalars().first()


def list_reports_by_incident_id(
    db: Session,
    incident_id: uuid.UUID,
) -> Sequence[Report]:
    """Return all reports associated with an incident."""
    stmt = select(Report).where(Report.incident_id == incident_id).order_by(Report.created_at.asc())
    return db.execute(stmt).scalars().all()


def list_reports_by_user_id(
    db: Session,
    user_id: uuid.UUID,
) -> Sequence[Report]:
    """Return all reports submitted by a citizen, ordered by newest first."""
    stmt = (
        select(Report)
        .options(joinedload(Report.incident))
        .where(Report.user_id == user_id)
        .order_by(Report.created_at.desc())
    )
    return db.execute(stmt).scalars().all()
