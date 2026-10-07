"""Offline unit tests for M1.3 Part 1 — Incident state machine, models, sequence, and repositories.

Runs completely offline without external database dependencies.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from unittest.mock import MagicMock

import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base
from app.modules.audit.repository import list_audit_logs_for_incident
from app.modules.audit.service import record, record_audit
from app.modules.incidents.models import Incident, Report
from app.modules.incidents.repository import (
    create_incident,
    create_report,
    get_incident_by_code,
    get_incident_by_id,
    get_report_by_user_and_idempotency_key,
    list_reports_by_incident_id,
    list_reports_by_user_id,
)
from app.modules.incidents.service import format_incident_code, generate_incident_code
from app.modules.incidents.state_machine import (
    InvalidStateTransitionError,
    assert_transition,
    can_transition,
    transition,
)
from app.shared.enums import ActorType, AuditAction, IncidentStatus

# ── State Machine Tests ───────────────────────────────────────────────────────


def test_state_machine_all_legal_transitions() -> None:
    """Every transition defined in the specification must succeed."""
    legal_transitions: list[tuple[IncidentStatus, IncidentStatus]] = [
        (IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING),
        (IncidentStatus.ANALYZING, IncidentStatus.PENDING_REVIEW),
        (IncidentStatus.ANALYZING, IncidentStatus.SUBMITTED),
        (IncidentStatus.SUBMITTED, IncidentStatus.SUBMITTED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.DISPATCHED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.REJECTED),
        (IncidentStatus.DISPATCHED, IncidentStatus.RESOLVED),
    ]

    for current, target in legal_transitions:
        assert can_transition(current, target) is True
        result = transition(current, target)
        assert result == target


def test_state_machine_actor_enforcement() -> None:
    """Transitions must be permitted only for the assigned actor types."""
    # System-owned transitions
    assert (
        can_transition(IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING, ActorType.SYSTEM) is True
    )
    assert (
        can_transition(IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING, ActorType.USER) is False
    )
    with pytest.raises(InvalidStateTransitionError) as exc:
        assert_transition(IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING, ActorType.USER)
    assert "not permitted to trigger transition" in str(exc.value)

    assert (
        can_transition(IncidentStatus.ANALYZING, IncidentStatus.PENDING_REVIEW, ActorType.SYSTEM)
        is True
    )
    assert (
        can_transition(IncidentStatus.ANALYZING, IncidentStatus.PENDING_REVIEW, ActorType.AI)
        is False
    )

    assert (
        can_transition(IncidentStatus.ANALYZING, IncidentStatus.SUBMITTED, ActorType.SYSTEM) is True
    )
    assert (
        can_transition(IncidentStatus.SUBMITTED, IncidentStatus.SUBMITTED, ActorType.SYSTEM) is True
    )

    # User/Authority-owned transitions
    assert (
        can_transition(IncidentStatus.PENDING_REVIEW, IncidentStatus.DISPATCHED, ActorType.USER)
        is True
    )
    assert (
        can_transition(IncidentStatus.PENDING_REVIEW, IncidentStatus.DISPATCHED, ActorType.SYSTEM)
        is False
    )

    assert (
        can_transition(IncidentStatus.PENDING_REVIEW, IncidentStatus.REJECTED, ActorType.USER)
        is True
    )
    assert (
        can_transition(IncidentStatus.PENDING_REVIEW, IncidentStatus.REJECTED, ActorType.SYSTEM)
        is False
    )

    assert (
        can_transition(IncidentStatus.DISPATCHED, IncidentStatus.RESOLVED, ActorType.USER) is True
    )
    assert (
        can_transition(IncidentStatus.DISPATCHED, IncidentStatus.RESOLVED, ActorType.SYSTEM)
        is False
    )


def test_state_machine_invalid_transitions() -> None:
    """Illegal transitions must raise InvalidStateTransitionError."""
    illegal_transitions: list[tuple[IncidentStatus, IncidentStatus]] = [
        (IncidentStatus.SUBMITTED, IncidentStatus.DISPATCHED),
        (IncidentStatus.SUBMITTED, IncidentStatus.RESOLVED),
        (IncidentStatus.SUBMITTED, IncidentStatus.REJECTED),
        (IncidentStatus.ANALYZING, IncidentStatus.DISPATCHED),
        (IncidentStatus.ANALYZING, IncidentStatus.RESOLVED),
        (IncidentStatus.ANALYZING, IncidentStatus.REJECTED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.SUBMITTED),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.ANALYZING),
        (IncidentStatus.PENDING_REVIEW, IncidentStatus.RESOLVED),
        (IncidentStatus.DISPATCHED, IncidentStatus.SUBMITTED),
        (IncidentStatus.DISPATCHED, IncidentStatus.ANALYZING),
        (IncidentStatus.DISPATCHED, IncidentStatus.PENDING_REVIEW),
        (IncidentStatus.DISPATCHED, IncidentStatus.REJECTED),
    ]

    for current, target in illegal_transitions:
        assert can_transition(current, target) is False
        with pytest.raises(InvalidStateTransitionError) as exc_info:
            assert_transition(current, target)
        assert exc_info.value.code == "INVALID_STATE_TRANSITION"
        assert (
            f"Cannot transition from {current.value!r} to {target.value!r}"
            in exc_info.value.message
        )


def test_state_machine_terminal_states_cannot_transition() -> None:
    """Terminal states (RESOLVED, REJECTED) cannot transition out to any state."""
    terminals: list[IncidentStatus] = [IncidentStatus.RESOLVED, IncidentStatus.REJECTED]
    for terminal in terminals:
        for target in IncidentStatus:
            assert can_transition(terminal, target) is False
            with pytest.raises(InvalidStateTransitionError) as exc_info:
                assert_transition(terminal, target)
            assert exc_info.value.code == "INVALID_STATE_TRANSITION"
            assert "terminal state" in exc_info.value.message


# ── Incident Code Formatting and Sequence Tests ───────────────────────────────


def test_format_incident_code() -> None:
    """Sequence numbers format correctly with zero padding."""
    assert format_incident_code(1) == "INC-000001"
    assert format_incident_code(42) == "INC-000042"
    assert format_incident_code(12345) == "INC-012345"
    assert format_incident_code(999999) == "INC-999999"
    assert format_incident_code(1000000) == "INC-1000000"


def test_format_incident_code_rejects_negative() -> None:
    """Negative sequence values raise ValueError."""
    with pytest.raises(ValueError):
        format_incident_code(-1)


def test_generate_incident_code_calls_sequence() -> None:
    """generate_incident_code executes the sequence query on the session."""
    mock_db = MagicMock(spec=Session)
    mock_execute_result = MagicMock()
    mock_execute_result.scalar_one.return_value = 7
    mock_db.execute.return_value = mock_execute_result

    code = generate_incident_code(mock_db)
    assert code == "INC-000007"
    mock_db.execute.assert_called_once()
    called_sql = str(mock_db.execute.call_args[0][0])
    assert "nextval('incident_code_seq')" in called_sql


# ── Model Attributes and Aliases ──────────────────────────────────────────────


def test_incident_model_attributes_and_synonyms() -> None:
    """Incident model provides lat/lng synonyms and priority_override property."""
    incident = Incident(
        latitude=23.2599,
        longitude=77.4126,
        status=IncidentStatus.SUBMITTED.value,
        priority_override_level="CRITICAL",
    )
    assert incident.lat == 23.2599
    assert incident.lng == 77.4126
    assert incident.priority_override == "CRITICAL"

    # Test synonym setters
    incident.lat = 24.0
    incident.lng = 78.0
    assert incident.latitude == 24.0
    assert incident.longitude == 78.0

    incident.priority_override = "HIGH"
    assert incident.priority_override_level == "HIGH"


def test_report_model_attributes_and_synonyms() -> None:
    """Report model provides lat/lng synonyms."""
    report = Report(
        incident_id=uuid.uuid4(),
        user_id=uuid.uuid4(),
        description="Emergency explosion on 3rd floor",
        latitude=23.25,
        longitude=77.41,
        idempotency_key=uuid.uuid4(),
    )
    assert report.lat == 23.25
    assert report.lng == 77.41

    report.lat = 23.5
    report.lng = 77.5
    assert report.latitude == 23.5
    assert report.longitude == 77.5


# ── Offline SQLite In-Memory Database Tests ───────────────────────────────────


@pytest.fixture()
def in_memory_session() -> Generator[Session, None, None]:
    """Provide a clean in-memory SQLite database session."""
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    session_factory = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = session_factory()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


def test_incident_repository_crud(in_memory_session: Session) -> None:
    """create_incident and get_incident queries behave correctly."""
    db = in_memory_session

    incident = create_incident(
        db,
        code="INC-000001",
        latitude=23.2599,
        longitude=77.4126,
        location_text="Bhopal Junction",
        people_count=15,
        status=IncidentStatus.SUBMITTED.value,
    )
    assert incident.id is not None
    assert incident.version == 1
    assert incident.code == "INC-000001"

    found_by_id = get_incident_by_id(db, incident.id)
    assert found_by_id is not None
    assert found_by_id.code == "INC-000001"
    assert found_by_id.people_count == 15

    found_by_code = get_incident_by_code(db, "INC-000001")
    assert found_by_code is not None
    assert found_by_code.id == incident.id

    assert get_incident_by_code(db, "INC-999999") is None


def test_report_repository_idempotency_lookup(in_memory_session: Session) -> None:
    """Report repository retrieves existing report by (user_id, idempotency_key)."""
    db = in_memory_session

    inc = create_incident(
        db,
        code="INC-000002",
        latitude=23.2599,
        longitude=77.4126,
    )
    user_id = uuid.uuid4()
    key1 = uuid.uuid4()
    key2 = uuid.uuid4()

    # Create first report
    report1 = create_report(
        db,
        incident_id=inc.id,
        user_id=user_id,
        description="Gas cylinder exploded, immediate assistance required.",
        latitude=23.2599,
        longitude=77.4126,
        idempotency_key=key1,
        people_count=4,
    )
    assert report1.id is not None

    # Idempotency lookup by user + key1 must return report1
    found = get_report_by_user_and_idempotency_key(db, user_id=user_id, idempotency_key=key1)
    assert found is not None
    assert found.id == report1.id
    assert found.description == "Gas cylinder exploded, immediate assistance required."

    # Idempotency lookup with different key must return None
    assert get_report_by_user_and_idempotency_key(db, user_id=user_id, idempotency_key=key2) is None

    # Lookup with different user must return None
    other_user = uuid.uuid4()
    assert (
        get_report_by_user_and_idempotency_key(db, user_id=other_user, idempotency_key=key1) is None
    )

    # List reports
    inc_reports = list_reports_by_incident_id(db, inc.id)
    assert len(inc_reports) == 1
    assert inc_reports[0].id == report1.id

    user_reports = list_reports_by_user_id(db, user_id)
    assert len(user_reports) == 1
    assert user_reports[0].id == report1.id


def test_audit_record_within_caller_transaction(in_memory_session: Session) -> None:
    """Audit logging creates entries in the caller's transaction without independent commit."""
    db = in_memory_session

    inc_id = uuid.uuid4()
    report_id = uuid.uuid4()
    user_id = uuid.uuid4()

    # Record audit entry using record_audit
    entry = record_audit(
        db,
        actor_type=ActorType.USER,
        actor_id=user_id,
        action=AuditAction.REPORT_SUBMITTED,
        entity_type="Report",
        entity_id=report_id,
        incident_id=inc_id,
        details={"location": "Test Area", "people_count": 2},
    )

    assert entry.id is not None
    assert entry.action == AuditAction.REPORT_SUBMITTED.value
    assert entry.actor_type == ActorType.USER.value
    assert entry.incident_id == inc_id

    # Also test record convenience alias
    entry2 = record(
        db,
        actor_type=ActorType.SYSTEM,
        action=AuditAction.ANALYSIS_STARTED,
        entity_type="Incident",
        entity_id=inc_id,
        incident_id=inc_id,
        details={"attempt": 1},
    )
    assert entry2.id is not None

    logs = list_audit_logs_for_incident(db, inc_id)
    assert len(logs) == 2
    assert logs[0].action == AuditAction.REPORT_SUBMITTED.value
    assert logs[1].action == AuditAction.ANALYSIS_STARTED.value


def test_audit_rolls_back_with_parent_transaction(in_memory_session: Session) -> None:
    """If the parent transaction rolls back, audit logs must also be rolled back."""
    db = in_memory_session

    inc_id = uuid.uuid4()
    report_id = uuid.uuid4()

    # Record inside transaction
    record_audit(
        db,
        actor_type=ActorType.USER,
        action=AuditAction.REPORT_SUBMITTED,
        entity_type="Report",
        entity_id=report_id,
        incident_id=inc_id,
        details={"test": True},
    )

    # Rollback caller transaction
    db.rollback()

    # Assert audit log was rolled back
    logs = list_audit_logs_for_incident(db, inc_id)
    assert len(logs) == 0
