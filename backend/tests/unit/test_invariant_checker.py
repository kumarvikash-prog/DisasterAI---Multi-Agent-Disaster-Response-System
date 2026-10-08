"""Offline coverage for the read-only M1.6 invariant checker."""

from __future__ import annotations

import uuid
from collections.abc import Generator

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.modules.assignments.models import Assignment
from app.modules.incidents.repository import create_incident
from app.modules.resources.repository import create_resource
from app.modules.users.models import User
from app.shared.enums import IncidentStatus, ResourceStatus, ResourceType, Role


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


def _authority(db: Session) -> User:
    user = User(
        name="Invariant Authority",
        email=f"invariant-{uuid.uuid4()}@example.com",
        password_hash="x",
        role=Role.AUTHORITY.value,
    )
    db.add(user)
    db.flush()
    return user


def test_invariant_checker_accepts_consistent_dispatched_data(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import check_invariants

    authority = _authority(db_session)
    incident = create_incident(
        db_session,
        code="INC-INV-001",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.DISPATCHED.value,
    )
    resource = create_resource(
        db_session,
        type=ResourceType.AMBULANCE.value,
        call_sign="AMB-INV-1",
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
        status=ResourceStatus.ASSIGNED.value,
    )
    db_session.add(
        Assignment(incident_id=incident.id, resource_id=resource.id, assigned_by=authority.id)
    )
    db_session.commit()
    monkeypatch.setattr(check_invariants, "SessionLocal", lambda: db_session)

    assert check_invariants.find_violations() == []


def test_invariant_checker_reports_assigned_resource_without_assignment(
    db_session: Session, monkeypatch: pytest.MonkeyPatch
) -> None:
    from scripts import check_invariants

    _authority(db_session)
    create_resource(
        db_session,
        type=ResourceType.AMBULANCE.value,
        call_sign="AMB-INV-2",
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
        status=ResourceStatus.ASSIGNED.value,
    )
    db_session.commit()
    monkeypatch.setattr(check_invariants, "SessionLocal", lambda: db_session)

    violations = check_invariants.find_violations()
    assert len(violations) == 1
    assert "ASSIGNED but has 0 ACTIVE assignments" in violations[0]
