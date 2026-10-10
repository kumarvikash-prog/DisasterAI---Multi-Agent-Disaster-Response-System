"""Authority-only incident analysis endpoints for M1.4."""

from __future__ import annotations

import time
import uuid
from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Query, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_session
from app.core.deps import require_authority
from app.modules.incidents.schemas import (
    ApproveIncidentRequest,
    AuthorityIncidentListItemResponse,
    AuthorityIncidentResponse,
    IncidentStatsResponse,
    RejectIncidentRequest,
    ResolveIncidentRequest,
    TriageUpdate,
)
from app.modules.incidents.service import (
    get_authority_incident,
    get_incident_stats,
    list_authority_incidents,
    requeue_authority_analysis,
)
from app.modules.users.models import User
from app.modules.workflow.approve import approve_and_dispatch
from app.modules.workflow.recompute_plan import recompute_triage_plan
from app.modules.workflow.reject import reject_incident
from app.modules.workflow.resolve import resolve_incident
from app.modules.workflow.run_analysis import run_analysis
from app.modules.workflow.sweep import sweep_stuck_incidents

router = APIRouter()
_last_sweep_at = 0.0


def _schedule_opportunistic_sweep(background_tasks: BackgroundTasks) -> None:
    """At most one authority-triggered stale-work recovery per minute."""
    global _last_sweep_at
    if settings.sweep_enabled and time.monotonic() - _last_sweep_at >= 60:
        _last_sweep_at = time.monotonic()
        background_tasks.add_task(sweep_stuck_incidents)


@router.get("", response_model=list[AuthorityIncidentListItemResponse])
def list_incidents(
    background_tasks: BackgroundTasks,
    _authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    hazard: str | None = Query(default=None),
    offset: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
) -> list[AuthorityIncidentListItemResponse]:
    """List safe analysis results for the authority queue."""
    _schedule_opportunistic_sweep(background_tasks)
    return list_authority_incidents(
        db, status=status_filter, priority=priority, hazard=hazard, offset=offset, limit=limit
    )


@router.get("/stats", response_model=IncidentStatsResponse)
def get_incident_statistics(
    _authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> IncidentStatsResponse:
    """Aggregate incident counters for the authority dashboard."""
    return get_incident_stats(db)


@router.get("/{incident_id}", response_model=AuthorityIncidentResponse)
def get_incident(
    incident_id: uuid.UUID,
    _authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> AuthorityIncidentResponse:
    return get_authority_incident(db, incident_id)


@router.patch("/{incident_id}/triage", response_model=AuthorityIncidentResponse)
def update_triage(
    incident_id: uuid.UUID,
    payload: TriageUpdate,
    authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> AuthorityIncidentResponse:
    """Replace the advisory plan after an authority-controlled triage edit."""
    recompute_triage_plan(db, incident_id=incident_id, actor_id=authority.id, update=payload)
    return get_authority_incident(db, incident_id)


@router.post("/{incident_id}/approve", response_model=AuthorityIncidentResponse)
def approve_incident(
    incident_id: uuid.UUID,
    payload: ApproveIncidentRequest,
    authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> AuthorityIncidentResponse:
    """Atomically approve one current plan and dispatch its selected units."""
    approve_and_dispatch(db, incident_id=incident_id, actor_id=authority.id, payload=payload)
    return get_authority_incident(db, incident_id)


@router.post("/{incident_id}/reject", response_model=AuthorityIncidentResponse)
def reject_authority_incident(
    incident_id: uuid.UUID,
    authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
    payload: RejectIncidentRequest | None = None,
) -> AuthorityIncidentResponse:
    """Reject a pending incident with an optional authority reason."""
    reject_incident(
        db,
        incident_id=incident_id,
        actor_id=authority.id,
        reason=payload.reason if payload is not None else None,
    )
    return get_authority_incident(db, incident_id)


@router.post("/{incident_id}/resolve", response_model=AuthorityIncidentResponse)
def resolve_authority_incident(
    incident_id: uuid.UUID,
    authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
    payload: ResolveIncidentRequest | None = None,
) -> AuthorityIncidentResponse:
    """Resolve a dispatched incident and release only its active assignments."""
    resolve_incident(
        db,
        incident_id=incident_id,
        actor_id=authority.id,
        note=payload.note if payload is not None else None,
    )
    return get_authority_incident(db, incident_id)


@router.post("/{incident_id}/reanalyze", status_code=status.HTTP_202_ACCEPTED)
def reanalyze_incident(
    incident_id: uuid.UUID,
    background_tasks: BackgroundTasks,
    _authority: Annotated[User, Depends(require_authority)],
    db: Annotated[Session, Depends(get_session)],
) -> dict[str, str]:
    """Queue a new authority-authorized analysis after the requeue has committed."""
    requeue_authority_analysis(db, incident_id)
    background_tasks.add_task(run_analysis, incident_id)
    return {"status": "scheduled"}
