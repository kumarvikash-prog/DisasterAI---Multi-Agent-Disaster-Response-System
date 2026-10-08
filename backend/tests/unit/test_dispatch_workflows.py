"""Offline M1.6 approval, rejection, and resolution workflow coverage."""

from __future__ import annotations

import uuid
from collections.abc import Generator
from typing import Any

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.core.errors import ConflictError
from app.modules.assignments.models import Assignment
from app.modules.audit.models import AuditLog
from app.modules.incidents.repository import create_incident
from app.modules.incidents.schemas import ApproveIncidentRequest
from app.modules.recommendations.repository import create_recommendation
from app.modules.resources.models import Resource
from app.modules.resources.repository import create_resource
from app.modules.users.models import User
from app.modules.workflow.approve import approve_and_dispatch
from app.modules.workflow.reject import reject_incident
from app.modules.workflow.resolve import resolve_incident
from app.shared.enums import (
    AssignmentStatus,
    AuditAction,
    IncidentStatus,
    RecommendationStatus,
    ResourceStatus,
    ResourceType,
    Role,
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


def _authority(db: Session) -> User:
    authority = User(
        name="Dispatch Authority",
        email=f"dispatch-{uuid.uuid4()}@example.com",
        password_hash="x",
        role=Role.AUTHORITY.value,
    )
    db.add(authority)
    db.flush()
    return authority


def _pending_with_plan(
    db: Session, authority: User, *, selected_resources: list[Resource], code: str = "INC-160001"
) -> tuple[Any, Any]:
    incident = create_incident(
        db,
        code=code,
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
        required_resources={},
    )
    recommendation = create_recommendation(
        db,
        incident_id=incident.id,
        plan={
            "selected_units": [
                {"id": str(resource.id), "call_sign": resource.call_sign}
                for resource in selected_resources
            ],
            "hospital": None,
        },
        requested={},
        rationale="Test dispatch plan.",
        source="AI",
    )
    db.commit()
    return incident, recommendation


def _resource(db: Session, call_sign: str) -> Resource:
    resource = create_resource(
        db,
        type=ResourceType.AMBULANCE.value,
        call_sign=call_sign,
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
    )
    db.flush()
    return resource


def _approve(db: Session, authority: User, incident: Any, recommendation: Any) -> Any:
    return approve_and_dispatch(
        db,
        incident_id=incident.id,
        actor_id=authority.id,
        payload=ApproveIncidentRequest(
            expected_version=incident.version, recommendation_id=recommendation.id
        ),
    )


def test_approve_creates_assignments_marks_units_and_approves_plan(db_session: Session) -> None:
    authority = _authority(db_session)
    ambulance = _resource(db_session, "AMB-160-1")
    fire = create_resource(
        db_session,
        type=ResourceType.FIRE_TRUCK.value,
        call_sign="FIRE-160-1",
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
    )
    incident, recommendation = _pending_with_plan(
        db_session, authority, selected_resources=[ambulance, fire]
    )

    dispatched = _approve(db_session, authority, incident, recommendation)

    assert dispatched.status == IncidentStatus.DISPATCHED.value
    assert dispatched.version == 2
    assert db_session.get(Resource, ambulance.id).status == ResourceStatus.ASSIGNED.value  # type: ignore[union-attr]
    assert db_session.get(Resource, fire.id).status == ResourceStatus.ASSIGNED.value  # type: ignore[union-attr]
    assert (
        db_session.get(type(recommendation), recommendation.id).status
        == RecommendationStatus.APPROVED.value
    )  # type: ignore[union-attr]
    assignments = db_session.execute(select(Assignment)).scalars().all()
    assert {assignment.resource_id for assignment in assignments} == {ambulance.id, fire.id}
    assert {assignment.status for assignment in assignments} == {AssignmentStatus.ACTIVE.value}
    actions = set(db_session.execute(select(AuditLog.action)).scalars())
    assert AuditAction.INCIDENT_APPROVED.value in actions
    assert AuditAction.UNITS_ASSIGNED.value in actions


def test_approve_state_version_empty_and_unavailable_guards(db_session: Session) -> None:
    authority = _authority(db_session)
    resource = _resource(db_session, "AMB-160-2")
    incident, recommendation = _pending_with_plan(
        db_session, authority, selected_resources=[resource]
    )

    with pytest.raises(ConflictError) as stale:
        approve_and_dispatch(
            db_session,
            incident_id=incident.id,
            actor_id=authority.id,
            payload=ApproveIncidentRequest(
                expected_version=99, recommendation_id=recommendation.id
            ),
        )
    assert stale.value.code == "STALE_VERSION"

    resource.status = ResourceStatus.ASSIGNED.value
    db_session.commit()
    with pytest.raises(ConflictError) as unavailable:
        _approve(db_session, authority, incident, recommendation)
    assert unavailable.value.code == "UNITS_UNAVAILABLE"

    resource.status = ResourceStatus.AVAILABLE.value
    recommendation.plan = {"selected_units": []}
    db_session.commit()
    with pytest.raises(Exception) as empty:
        _approve(db_session, authority, incident, recommendation)
    assert getattr(empty.value, "code", None) == "EMPTY_PLAN"


def test_approve_reject_and_resolve_enforce_incident_state(db_session: Session) -> None:
    authority = _authority(db_session)
    resource = _resource(db_session, "AMB-160-STATE")
    incident, recommendation = _pending_with_plan(
        db_session, authority, selected_resources=[resource]
    )

    reject_incident(db_session, incident_id=incident.id, actor_id=authority.id, reason=None)
    with pytest.raises(ConflictError) as rejected_approval:
        _approve(db_session, authority, incident, recommendation)
    assert rejected_approval.value.code == "INVALID_STATE_TRANSITION"
    with pytest.raises(ConflictError) as rejected_resolve:
        resolve_incident(db_session, incident_id=incident.id, actor_id=authority.id, note=None)
    assert rejected_resolve.value.code == "INVALID_STATE_TRANSITION"

    dispatchable_resource = _resource(db_session, "AMB-160-DOUBLE")
    dispatchable, active_plan = _pending_with_plan(
        db_session, authority, selected_resources=[dispatchable_resource], code="INC-160007"
    )
    _approve(db_session, authority, dispatchable, active_plan)
    with pytest.raises(ConflictError) as second_approval:
        _approve(db_session, authority, dispatchable, active_plan)
    assert second_approval.value.code == "INVALID_STATE_TRANSITION"

    pending_resource = _resource(db_session, "AMB-160-PENDING")
    pending, _pending_plan = _pending_with_plan(
        db_session, authority, selected_resources=[pending_resource], code="INC-160008"
    )
    with pytest.raises(ConflictError) as pending_resolve:
        resolve_incident(db_session, incident_id=pending.id, actor_id=authority.id, note=None)
    assert pending_resolve.value.code == "INVALID_STATE_TRANSITION"


def test_approve_is_state_safe_and_rolls_back_assignment_failure(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    authority = _authority(db_session)
    resource = _resource(db_session, "AMB-160-3")
    incident, recommendation = _pending_with_plan(
        db_session, authority, selected_resources=[resource]
    )

    def fail_assignment(*_args: object, **_kwargs: object) -> list[Assignment]:
        raise RuntimeError("injected assignment failure")

    monkeypatch.setattr("app.modules.workflow.approve.create_assignments", fail_assignment)
    with pytest.raises(RuntimeError, match="injected"):
        _approve(db_session, authority, incident, recommendation)
    db_session.expire_all()
    assert db_session.get(type(incident), incident.id).status == IncidentStatus.PENDING_REVIEW.value  # type: ignore[union-attr]
    assert db_session.get(Resource, resource.id).status == ResourceStatus.AVAILABLE.value  # type: ignore[union-attr]
    assert db_session.execute(select(Assignment)).scalars().all() == []


def test_reject_and_resolve_are_state_safe_and_release_only_own_units(db_session: Session) -> None:
    authority = _authority(db_session)
    rejected_resource = _resource(db_session, "AMB-160-4")
    rejected, rejected_plan = _pending_with_plan(
        db_session, authority, selected_resources=[rejected_resource], code="INC-160004"
    )
    result = reject_incident(
        db_session, incident_id=rejected.id, actor_id=authority.id, reason="Not verifiable."
    )
    assert result.status == IncidentStatus.REJECTED.value
    assert result.reject_reason == "Not verifiable."
    with pytest.raises(ConflictError):
        reject_incident(db_session, incident_id=rejected.id, actor_id=authority.id, reason=None)

    first_resource = _resource(db_session, "AMB-160-5")
    second_resource = _resource(db_session, "AMB-160-6")
    first, first_plan = _pending_with_plan(
        db_session, authority, selected_resources=[first_resource], code="INC-160005"
    )
    second, second_plan = _pending_with_plan(
        db_session, authority, selected_resources=[second_resource], code="INC-160006"
    )
    _approve(db_session, authority, first, first_plan)
    _approve(db_session, authority, second, second_plan)

    resolved = resolve_incident(
        db_session, incident_id=first.id, actor_id=authority.id, note="Scene clear."
    )
    assert resolved.status == IncidentStatus.RESOLVED.value
    assert db_session.get(Resource, first_resource.id).status == ResourceStatus.AVAILABLE.value  # type: ignore[union-attr]
    assert db_session.get(Resource, second_resource.id).status == ResourceStatus.ASSIGNED.value  # type: ignore[union-attr]
    first_assignment = db_session.execute(
        select(Assignment).where(Assignment.incident_id == first.id)
    ).scalar_one()
    second_assignment = db_session.execute(
        select(Assignment).where(Assignment.incident_id == second.id)
    ).scalar_one()
    assert first_assignment.status == AssignmentStatus.RELEASED.value
    assert second_assignment.status == AssignmentStatus.ACTIVE.value
    with pytest.raises(ConflictError):
        resolve_incident(db_session, incident_id=first.id, actor_id=authority.id, note=None)
    with pytest.raises(ConflictError):
        reject_incident(db_session, incident_id=second.id, actor_id=authority.id, reason=None)
