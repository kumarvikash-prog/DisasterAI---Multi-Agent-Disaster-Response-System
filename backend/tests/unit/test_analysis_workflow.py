"""Offline M1.4 Part 2 workflow tests using the Part 1 fake graph boundary."""

from __future__ import annotations

import uuid
from collections.abc import Generator
from unittest.mock import patch

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.modules.ai.models import AIAnalysis
from app.modules.audit.models import AuditLog
from app.modules.incidents.repository import create_incident, create_report
from app.modules.recommendations.models import Recommendation
from app.modules.users.models import User
from app.modules.workflow.run_analysis import run_analysis
from app.shared.enums import AnalysisStatus, AuditAction, IncidentStatus, Role


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    engine = create_engine(
        "sqlite:///:memory:", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    Base.metadata.create_all(engine)
    factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = factory()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


def _incident_with_report(db: Session):
    user = User(
        name="Citizen", email="citizen@example.com", password_hash="x", role=Role.CITIZEN.value
    )
    db.add(user)
    db.flush()
    incident = create_incident(db, code="INC-900001", latitude=23.2, longitude=77.4, people_count=8)
    create_report(
        db,
        incident_id=incident.id,
        user_id=user.id,
        description="There is a fire near the market and people are trapped.",
        latitude=23.2,
        longitude=77.4,
        idempotency_key=uuid.uuid4(),
        people_count=8,
        location_text="Market",
    )
    db.commit()
    return incident


def _success_state() -> dict[str, object]:
    return {
        "route": "success",
        "input_snapshot": {"text_length": 55, "people_count": 8, "suspicious_input": False},
        "output": {
            "hazard_types": ["FIRE"],
            "urgency": "HIGH",
            "risk_flags": ["INJURIES"],
            "required_resources": {
                "ambulance": 1,
                "fire_truck": 1,
                "rescue_team": 0,
                "medical_team": 0,
            },
            "summary": "Fire reported near the market with people requiring help.",
        },
    }


def test_successful_workflow_persists_validated_analysis_and_audit(db_session: Session) -> None:
    incident = _incident_with_report(db_session)
    incident_id = incident.id
    with patch("app.modules.workflow.run_analysis.analyze_report", return_value=_success_state()):
        assert run_analysis(incident_id, session_factory=lambda: db_session) is True

    db_session.expire_all()
    updated = db_session.get(type(incident), incident_id)
    assert updated.status == IncidentStatus.PENDING_REVIEW.value
    assert updated.needs_manual_review is False
    assert updated.hazard_types == ["FIRE"]
    analysis = db_session.execute(select(AIAnalysis)).scalar_one()
    assert analysis.status == AnalysisStatus.SUCCESS.value
    recommendation = db_session.execute(select(Recommendation)).scalar_one()
    assert recommendation.status == "ACTIVE"
    assert recommendation.source == "AI"
    assert recommendation.requested["FIRE_TRUCK"] >= 1
    assert updated.priority_score is not None
    assert updated.priority_level is not None
    assert "description" not in analysis.input_snapshot
    actions = set(db_session.execute(select(AuditLog.action)).scalars())
    assert {AuditAction.ANALYSIS_STARTED.value, AuditAction.ANALYSIS_COMPLETED.value} <= actions


def test_failure_workflow_reaches_manual_review(db_session: Session) -> None:
    incident = _incident_with_report(db_session)
    incident_id = incident.id
    failure = {
        "route": "failure",
        "error_code": "TIMEOUT",
        "input_snapshot": {"text_length": 55, "people_count": 8, "suspicious_input": True},
    }
    with patch("app.modules.workflow.run_analysis.analyze_report", return_value=failure):
        assert run_analysis(incident_id, session_factory=lambda: db_session) is True

    db_session.expire_all()
    updated = db_session.get(type(incident), incident_id)
    assert updated.status == IncidentStatus.PENDING_REVIEW.value
    assert updated.needs_manual_review is True
    analysis = db_session.execute(select(AIAnalysis)).scalar_one()
    assert analysis.status == AnalysisStatus.FAILED.value
    assert analysis.error_code == "TIMEOUT"
    assert AuditAction.ANALYSIS_FAILED.value in set(
        db_session.execute(select(AuditLog.action)).scalars()
    )
    assert db_session.execute(select(Recommendation)).scalars().all() == []


def test_second_worker_cannot_claim_an_already_analyzing_incident(db_session: Session) -> None:
    incident = _incident_with_report(db_session)
    incident_id = incident.id
    with patch("app.modules.workflow.run_analysis.analyze_report", return_value=_success_state()):
        assert run_analysis(incident_id, session_factory=lambda: db_session) is True
        assert run_analysis(incident_id, session_factory=lambda: db_session) is False
    assert db_session.execute(select(AIAnalysis)).scalars().all().__len__() == 1


def test_graph_initialization_exception_is_persisted_as_manual_review(db_session: Session) -> None:
    incident = _incident_with_report(db_session)
    incident_id = incident.id
    with patch(
        "app.modules.workflow.run_analysis.analyze_report",
        side_effect=RuntimeError("provider init"),
    ):
        assert run_analysis(incident_id, session_factory=lambda: db_session) is True

    db_session.expire_all()
    updated = db_session.get(type(incident), incident_id)
    assert updated.status == IncidentStatus.PENDING_REVIEW.value
    assert updated.needs_manual_review is True
    analysis = db_session.execute(select(AIAnalysis)).scalar_one()
    assert analysis.status == AnalysisStatus.FAILED.value
    assert analysis.error_code == "AI_INITIALIZATION_FAILED"
