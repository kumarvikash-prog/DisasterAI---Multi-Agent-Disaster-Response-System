"""Database queries for the incidents and reports module.

All SQL/ORM operations for incidents and reports tables live here.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import any_, case, cast, func, literal, select, text, update, String
from sqlalchemy.orm import Session, joinedload

from app.modules.incidents.models import Incident, Report
from app.shared.enums import IncidentStatus, PriorityLevel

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


def get_incident_for_update(db: Session, incident_id: uuid.UUID) -> Incident | None:
    """Lock an incident for a single recompute transaction where supported."""
    stmt = select(Incident).where(Incident.id == incident_id).with_for_update()
    return db.execute(stmt).scalars().first()


def get_incident_by_code(db: Session, code: str) -> Incident | None:
    """Return an incident by unique human-readable code (e.g. INC-000001), or None."""
    stmt = select(Incident).where(Incident.code == code)
    return db.execute(stmt).scalars().first()


def list_incidents_for_authority(
    db: Session,
    *,
    status: str | None = None,
    priority: str | None = None,
    hazard: str | None = None,
    offset: int = 0,
    limit: int = 50,
) -> Sequence[Incident]:
    """Return the authority queue with report data loaded for safe presentation."""
    effective_priority = func.coalesce(Incident.priority_override_level, Incident.priority_level)
    priority_rank = case(
        (effective_priority == "CRITICAL", 4),
        (effective_priority == "HIGH", 3),
        (effective_priority == "MEDIUM", 2),
        (effective_priority == "LOW", 1),
        else_=0,
    )
    stmt = (
        select(Incident)
        .options(joinedload(Incident.reports))
        .order_by(priority_rank.desc(), Incident.created_at.asc(), Incident.id.asc())
    )
    if status is not None:
        stmt = stmt.where(Incident.status == status)
    if priority is not None:
        stmt = stmt.where(effective_priority == priority)
    if hazard is not None:
        # PostgreSQL supports native ANY() on array, SQLite uses string cast
        dialect_name = db.get_bind().dialect.name
        if dialect_name == "postgresql":
            stmt = stmt.where(literal(hazard) == any_(Incident.hazard_types))
        else:
            stmt = stmt.where(cast(Incident.hazard_types, String).like(f'%"{hazard}"%'))
    stmt = stmt.offset(offset).limit(limit)
    return db.execute(stmt).unique().scalars().all()


def get_incident_for_authority(db: Session, incident_id: uuid.UUID) -> Incident | None:
    """Return a single authority-visible incident and its reports."""
    stmt = select(Incident).options(joinedload(Incident.reports)).where(Incident.id == incident_id)
    return db.execute(stmt).unique().scalars().first()


def requeue_manual_review_incident(db: Session, incident_id: uuid.UUID) -> bool:
    """Allow an authority-requested fresh analysis only from manual review."""
    result = db.execute(
        update(Incident)
        .where(
            Incident.id == incident_id,
            Incident.status == IncidentStatus.PENDING_REVIEW.value,
            Incident.needs_manual_review.is_(True),
        )
        .values(
            status=IncidentStatus.SUBMITTED.value,
            needs_manual_review=False,
            analysis_attempts=0,
        )
    )
    return result.rowcount == 1


def claim_incident_for_analysis(db: Session, incident_id: uuid.UUID, *, max_attempts: int) -> bool:
    """Atomically claim one eligible incident without a read-then-write race."""
    result = db.execute(
        update(Incident)
        .where(
            Incident.id == incident_id,
            Incident.status == IncidentStatus.SUBMITTED.value,
            Incident.analysis_attempts < max_attempts,
        )
        .values(
            status=IncidentStatus.ANALYZING.value,
            analysis_attempts=Incident.analysis_attempts + 1,
        )
    )
    return result.rowcount == 1


def load_analysis_input(
    db: Session, incident_id: uuid.UUID
) -> tuple[str, int | None, str | None] | None:
    """Load only the report fields permitted to enter the AI engine."""
    stmt = (
        select(Report.description, Report.people_count, Report.location_text)
        .where(Report.incident_id == incident_id)
        .order_by(Report.created_at.asc())
        .limit(1)
    )
    row = db.execute(stmt).one_or_none()
    return None if row is None else (row[0], row[1], row[2])


def finalize_incident_analysis(
    db: Session,
    *,
    incident_id: uuid.UUID,
    hazard_types: list[str] | None,
    urgency: str | None,
    risk_flags: list[str] | None,
    required_resources: dict[str, Any] | None,
    summary: str | None,
    needs_manual_review: bool,
    priority_score: int | None = None,
    priority_level: str | None = None,
) -> bool:
    """Move ANALYZING to PENDING_REVIEW only if this worker still owns the state."""
    values: dict[str, Any] = {
        "status": IncidentStatus.PENDING_REVIEW.value,
        "needs_manual_review": needs_manual_review,
    }
    if hazard_types is not None:
        values.update(
            {
                "hazard_types": hazard_types,
                "urgency": urgency,
                "risk_flags": risk_flags or [],
                "required_resources": required_resources or {},
                "summary": summary,
            }
        )
    if priority_score is not None and priority_level is not None:
        values.update({"priority_score": priority_score, "priority_level": priority_level})
    result = db.execute(
        update(Incident)
        .where(Incident.id == incident_id, Incident.status == IncidentStatus.ANALYZING.value)
        .values(**values)
    )
    return result.rowcount == 1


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


# ── Dashboard aggregates ──────────────────────────────────────────────────────


def get_incident_counts(db: Session) -> dict[str, int]:
    """Compute incident counts for the authority dashboard.

    Groups by status and effective priority to derive:
      active   = PENDING_REVIEW + DISPATCHED
      critical = effective priority CRITICAL across non-terminal statuses
      dispatched, resolved as direct status counts
    """
    effective_priority = func.coalesce(Incident.priority_override_level, Incident.priority_level)
    rows = db.execute(
        select(
            Incident.status,
            effective_priority.label("eff_priority"),
            func.count(Incident.id).label("count"),
        ).group_by(Incident.status, effective_priority)
    ).all()

    _ACTIVE = {IncidentStatus.PENDING_REVIEW.value, IncidentStatus.DISPATCHED.value}
    _NON_TERMINAL = {
        IncidentStatus.SUBMITTED.value,
        IncidentStatus.ANALYZING.value,
        IncidentStatus.PENDING_REVIEW.value,
        IncidentStatus.DISPATCHED.value,
    }

    counts = {"active": 0, "critical": 0, "dispatched": 0, "resolved": 0}
    for status, eff_priority, count in rows:
        if status in _ACTIVE:
            counts["active"] += count
        if status == IncidentStatus.DISPATCHED.value:
            counts["dispatched"] += count
        if status == IncidentStatus.RESOLVED.value:
            counts["resolved"] += count
        if status in _NON_TERMINAL and eff_priority == PriorityLevel.CRITICAL.value:
            counts["critical"] += count
    return counts


def get_pending_resource_demand(db: Session) -> dict[str, int]:
    """Sum required_resources across all PENDING_REVIEW incidents.

    Returns a dict of resource_type → total requested count that the
    resource summary can use to compute shortage indicators.
    """
    stmt = select(Incident.required_resources).where(
        Incident.status == IncidentStatus.PENDING_REVIEW.value,
        Incident.required_resources.isnot(None),
    )
    rows = db.execute(stmt).scalars().all()

    demand: dict[str, int] = {}
    for resources in rows:
        if isinstance(resources, dict):
            for r_type, r_count in resources.items():
                key = str(r_type).strip().upper()
                demand[key] = demand.get(key, 0) + (int(r_count) if r_count else 0)
    return demand
