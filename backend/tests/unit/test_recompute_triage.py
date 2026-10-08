"""Offline M1.5 workflow tests for advisory recommendation persistence."""

from __future__ import annotations

from collections.abc import Generator

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.core.errors import ConflictError
from app.modules.audit.models import AuditLog
from app.modules.incidents.repository import create_incident
from app.modules.incidents.schemas import TriageResourceCounts, TriageUpdate
from app.modules.recommendations.models import Recommendation
from app.modules.recommendations.repository import (
    create_recommendation,
    get_active_recommendation,
)
from app.modules.resources.repository import create_resource
from app.modules.users.models import User
from app.modules.workflow.recompute_plan import recompute_triage_plan
from app.shared.enums import (
    AuditAction,
    HazardType,
    IncidentStatus,
    PriorityLevel,
    ResourceType,
    Role,
    Urgency,
)


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, autocommit=False)()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


def _pending_incident(db: Session):
    incident = create_incident(
        db,
        code="INC-150001",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
        people_count=1,
        hazard_types=[HazardType.FIRE.value],
        urgency=Urgency.LOW.value,
        risk_flags=[],
        required_resources={"ambulance": 0, "fire_truck": 0, "rescue_team": 0, "medical_team": 0},
    )
    user = User(
        name="Authority",
        email="authority@example.com",
        password_hash="x",
        role=Role.AUTHORITY.value,
    )
    db.add(user)
    create_resource(
        db,
        type=ResourceType.FIRE_TRUCK.value,
        call_sign="F-1",
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
    )
    db.commit()
    return incident, user


def _update(version: int, **values: object) -> TriageUpdate:
    payload: dict[str, object] = {"expected_version": version}
    payload.update(values)
    return TriageUpdate(**payload)


def test_recompute_creates_active_recommendation_and_persists_priority(db_session: Session) -> None:
    incident, authority = _pending_incident(db_session)
    recommendation = recompute_triage_plan(
        db_session,
        incident_id=incident.id,
        actor_id=authority.id,
        update=_update(1),
    )
    db_session.expire_all()
    updated = db_session.get(type(incident), incident.id)
    assert updated is not None
    assert updated.priority_score is not None
    assert updated.priority_level is not None
    assert updated.version == 2
    assert recommendation.status == "ACTIVE"
    assert recommendation.source == "MANUAL_EDIT"
    assert recommendation.requested["FIRE_TRUCK"] == 1
    assert get_active_recommendation(db_session, incident.id) is not None
    actions = set(db_session.execute(select(AuditLog.action)).scalars())
    assert AuditAction.INCIDENT_EDITED.value in actions
    assert AuditAction.RECOMMENDATION_CREATED.value in actions


def test_recompute_supersedes_previous_active_recommendation(db_session: Session) -> None:
    incident, authority = _pending_incident(db_session)
    first = recompute_triage_plan(
        db_session, incident_id=incident.id, actor_id=authority.id, update=_update(1)
    )
    second = recompute_triage_plan(
        db_session,
        incident_id=incident.id,
        actor_id=authority.id,
        update=_update(2, people_count=100),
    )
    history = (
        db_session.execute(select(Recommendation).order_by(Recommendation.created_at))
        .scalars()
        .all()
    )
    assert len(history) == 2
    assert first.id != second.id
    assert {row.status for row in history} == {"ACTIVE", "SUPERSEDED"}
    assert get_active_recommendation(db_session, incident.id).id == second.id  # type: ignore[union-attr]


def test_stale_version_does_not_overwrite_active_recommendation(db_session: Session) -> None:
    incident, authority = _pending_incident(db_session)
    first = recompute_triage_plan(
        db_session, incident_id=incident.id, actor_id=authority.id, update=_update(1)
    )
    with pytest.raises(ConflictError) as exc_info:
        recompute_triage_plan(
            db_session,
            incident_id=incident.id,
            actor_id=authority.id,
            update=_update(1, people_count=99),
        )
    assert exc_info.value.code == "STALE_VERSION"
    active = get_active_recommendation(db_session, incident.id)
    assert active is not None and active.id == first.id


@pytest.mark.parametrize(
    "state",
    [
        IncidentStatus.SUBMITTED,
        IncidentStatus.ANALYZING,
        IncidentStatus.DISPATCHED,
        IncidentStatus.RESOLVED,
        IncidentStatus.REJECTED,
    ],
)
def test_recompute_rejects_non_pending_states(db_session: Session, state: IncidentStatus) -> None:
    incident, authority = _pending_incident(db_session)
    incident.status = state.value
    db_session.commit()
    with pytest.raises(ConflictError) as exc_info:
        recompute_triage_plan(
            db_session, incident_id=incident.id, actor_id=authority.id, update=_update(1)
        )
    assert exc_info.value.code == "INVALID_STATE_TRANSITION"


def test_priority_override_survives_recompute(db_session: Session) -> None:
    incident, authority = _pending_incident(db_session)
    recompute_triage_plan(
        db_session,
        incident_id=incident.id,
        actor_id=authority.id,
        update=_update(
            1,
            priority_override_level=PriorityLevel.CRITICAL,
            priority_override_reason="Field commander escalation.",
        ),
    )
    recompute_triage_plan(
        db_session,
        incident_id=incident.id,
        actor_id=authority.id,
        update=_update(2, people_count=20),
    )
    db_session.refresh(incident)
    assert incident.priority_override_level == PriorityLevel.CRITICAL.value
    assert incident.priority_override_reason == "Field commander escalation."


def test_partial_unique_index_allows_history_but_rejects_two_active(db_session: Session) -> None:
    incident, _authority = _pending_incident(db_session)
    create_recommendation(
        db_session,
        incident_id=incident.id,
        plan={},
        requested={},
        rationale="First.",
        source="AI",
    )
    db_session.commit()
    with pytest.raises(IntegrityError):
        create_recommendation(
            db_session,
            incident_id=incident.id,
            plan={},
            requested={},
            rationale="Second.",
            source="AI",
        )
        db_session.commit()
    db_session.rollback()


def test_manual_counts_are_strict_and_override_reason_is_required() -> None:
    with pytest.raises(ValueError):
        TriageResourceCounts(ambulance=-1, fire_truck=0, rescue_team=0, medical_team=0)
    with pytest.raises(ValueError):
        TriageUpdate(expected_version=1, priority_override_level=PriorityLevel.HIGH)
