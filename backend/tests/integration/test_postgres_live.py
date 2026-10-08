"""Live PostgreSQL verification test suite for M1.4 Part 2.

Exercises real PostgreSQL row-level concurrency, atomic state transitions,
stale incident sweep recovery, and application lifespan startup recovery.
Runs strictly against an isolated throwaway PostgreSQL schema; never uses public schema.
"""

from __future__ import annotations

import os
import threading
import uuid
from collections.abc import Generator
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from pathlib import Path
from unittest.mock import MagicMock, patch

import pytest
from dotenv import dotenv_values
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import Engine
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.core.db import Base
from app.core.errors import ConflictError
from app.main import create_app
from app.modules.assignments.models import Assignment
from app.modules.audit.models import AuditLog
from app.modules.incidents.models import Incident
from app.modules.incidents.repository import (
    claim_incident_for_analysis,
    create_incident,
    finalize_incident_analysis,
)
from app.modules.incidents.schemas import ApproveIncidentRequest, TriageUpdate
from app.modules.recommendations.repository import (
    create_recommendation,
    supersede_active_recommendation,
)
from app.modules.resources.repository import create_resource
from app.modules.users.models import User
from app.modules.workflow.approve import approve_and_dispatch
from app.modules.workflow.recompute_plan import recompute_triage_plan
from app.modules.workflow.resolve import resolve_incident
from app.modules.workflow.sweep import sweep_stuck_incidents
from app.shared.enums import (
    AssignmentStatus,
    AuditAction,
    IncidentStatus,
    ResourceStatus,
    ResourceType,
    Role,
)
from app.shared.time import utcnow

# Mark entire module as live_db
pytestmark = pytest.mark.live_db


def _resolve_postgres_url() -> str:
    """Return a validated direct PostgreSQL connection URL or fail the test."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        # Check .env to bypass synthetic URL injected by conftest.py for offline tests
        env_path = Path(__file__).resolve().parents[2] / ".env"
        if env_path.exists():
            env_vals = dotenv_values(env_path)
            url = env_vals.get("TEST_DATABASE_URL") or env_vals.get("DATABASE_URL")
    if not url:
        url = os.environ.get("DATABASE_URL")

    if not url or "synthetic_test_user" in url or not url.startswith("postgres"):
        pytest.fail(
            "Live PostgreSQL connection unavailable. A valid PostgreSQL DATABASE_URL "
            "or TEST_DATABASE_URL is required for @pytest.mark.live_db tests."
        )

    # Ensure psycopg 3 dialect for SQLAlchemy
    if url.startswith("postgresql://") and not url.startswith("postgresql+psycopg://"):
        url = "postgresql+psycopg://" + url[len("postgresql://") :]

    # For Neon endpoints, strip transaction pooler (-pooler) to allow session-level search_path
    if "-pooler." in url:
        url = url.replace("-pooler.", ".")
    return url


@pytest.fixture(scope="session")
def postgres_engine() -> Generator[tuple[Engine, str], None, None]:
    """Create a temporary throwaway schema on real PostgreSQL and yield engine + schema name.

    Guarantees isolation by setting the search_path to the temporary schema,
    leaving the production public schema untouched.
    """
    raw_url = _resolve_postgres_url()
    schema_name = f"test_live_m14_{uuid.uuid4().hex[:8]}"

    # Admin connection for DDL schema management
    admin_engine = create_engine(raw_url, pool_pre_ping=True)
    try:
        with admin_engine.connect() as conn:
            conn.execute(text(f"CREATE SCHEMA {schema_name}"))
            conn.commit()
    except Exception as exc:
        pytest.fail(f"Could not connect to live PostgreSQL to create test schema: {exc}")

    # Isolated test engine scoped strictly to the new schema
    test_engine = create_engine(
        raw_url,
        pool_pre_ping=True,
        connect_args={"options": f"-c search_path={schema_name}"},
    )

    try:
        with test_engine.connect() as conn:
            conn.execute(
                text("CREATE SEQUENCE incident_code_seq START WITH 1 INCREMENT BY 1 NO MAXVALUE")
            )
            conn.commit()

        # Build all domain tables within the isolated schema
        Base.metadata.create_all(test_engine)

        # Verify current schema is indeed the throwaway schema
        with test_engine.connect() as conn:
            current_schema = conn.execute(text("SELECT current_schema()")).scalar()
            assert current_schema == schema_name, f"Expected {schema_name}, got {current_schema}"

        yield test_engine, schema_name
    finally:
        test_engine.dispose()
        with admin_engine.connect() as conn:
            conn.execute(text(f"DROP SCHEMA {schema_name} CASCADE"))
            conn.commit()
        admin_engine.dispose()


@pytest.fixture()
def session_factory(
    postgres_engine: tuple[Engine, str],
) -> Generator[sessionmaker[Session], None, None]:
    """Provide a thread-safe Session factory bound to the isolated schema."""
    engine, schema_name = postgres_engine
    factory = sessionmaker(bind=engine, autocommit=False, autoflush=False, expire_on_commit=False)
    yield factory

    # Clean all tables in the isolated schema after each test for clean isolation
    with engine.connect() as conn:
        for table in reversed(Base.metadata.sorted_tables):
            conn.execute(text(f"TRUNCATE TABLE {schema_name}.{table.name} CASCADE"))
        conn.commit()


@pytest.fixture()
def db_session(session_factory: sessionmaker[Session]) -> Generator[Session, None, None]:
    """Single-connection session fixture for individual test assertions."""
    session = session_factory()
    try:
        yield session
    finally:
        session.close()


def _create_test_user(db: Session) -> User:
    """Helper to seed a test user for foreign keys."""
    user = User(
        name="Test Reporter",
        email=f"reporter_{uuid.uuid4().hex[:6]}@example.com",
        password_hash="mockhash",
        role=Role.CITIZEN.value,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _create_authority(db: Session) -> User:
    authority = User(
        name="Dispatch Authority",
        email=f"authority_{uuid.uuid4().hex[:6]}@example.com",
        password_hash="mockhash",
        role=Role.AUTHORITY.value,
    )
    db.add(authority)
    db.commit()
    db.refresh(authority)
    return authority


def _create_pending_dispatch(
    db: Session, *, authority: User, resource_id: uuid.UUID, code: str
) -> tuple[Incident, uuid.UUID]:
    incident = create_incident(
        db,
        code=code,
        latitude=23.25,
        longitude=77.41,
        status=IncidentStatus.PENDING_REVIEW.value,
    )
    recommendation = create_recommendation(
        db,
        incident_id=incident.id,
        plan={"selected_units": [{"id": str(resource_id)}], "hospital": None},
        requested={"ambulance": 1},
        rationale="Live concurrency dispatch plan.",
        source="AI",
    )
    db.commit()
    return incident, recommendation.id


def _create_submitted_incident(db: Session, *, attempts: int = 0) -> Incident:
    """Helper to seed an incident in SUBMITTED state."""
    incident = create_incident(
        db,
        latitude=23.25,
        longitude=77.41,
        status=IncidentStatus.SUBMITTED.value,
    )
    incident.analysis_attempts = attempts
    db.commit()
    db.refresh(incident)
    return incident


def test_recommendation_active_partial_unique_index(db_session: Session) -> None:
    """PostgreSQL must permit history but reject two ACTIVE plans per incident."""
    incident = _create_submitted_incident(db_session)
    create_recommendation(
        db_session,
        incident_id=incident.id,
        plan={},
        requested={},
        rationale="Initial recommendation.",
        source="AI",
    )
    db_session.commit()
    with pytest.raises(IntegrityError):
        create_recommendation(
            db_session,
            incident_id=incident.id,
            plan={},
            requested={},
            rationale="Duplicate active recommendation.",
            source="AI",
        )
        db_session.commit()
    db_session.rollback()
    assert supersede_active_recommendation(db_session, incident.id)
    create_recommendation(
        db_session,
        incident_id=incident.id,
        plan={},
        requested={},
        rationale="Replacement recommendation.",
        source="MANUAL_EDIT",
    )
    db_session.commit()


def test_assignment_active_partial_unique_index(db_session: Session) -> None:
    """PostgreSQL must reject double-booking one resource with two ACTIVE assignments."""
    authority = _create_authority(db_session)
    resource = create_resource(
        db_session,
        type=ResourceType.AMBULANCE.value,
        call_sign="AMB-LIVE-UNIQUE",
        home_base_name="Central",
        home_latitude=23.25,
        home_longitude=77.41,
    )
    first = create_incident(db_session, code="INC-LIVE-ASG-1", latitude=23.25, longitude=77.41)
    second = create_incident(db_session, code="INC-LIVE-ASG-2", latitude=23.25, longitude=77.41)
    db_session.add(
        Assignment(incident_id=first.id, resource_id=resource.id, assigned_by=authority.id)
    )
    db_session.commit()
    db_session.add(
        Assignment(incident_id=second.id, resource_id=resource.id, assigned_by=authority.id)
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_concurrent_approvals_of_shared_resource_have_one_winner(
    session_factory: sessionmaker[Session],
) -> None:
    """Real row locks plus partial unique index prevent dispatch double-booking."""
    setup = session_factory()
    try:
        authority = _create_authority(setup)
        resource = create_resource(
            setup,
            type=ResourceType.AMBULANCE.value,
            call_sign="AMB-LIVE-RACE",
            home_base_name="Central",
            home_latitude=23.25,
            home_longitude=77.41,
        )
        first, first_recommendation_id = _create_pending_dispatch(
            setup, authority=authority, resource_id=resource.id, code="INC-LIVE-RACE-1"
        )
        second, second_recommendation_id = _create_pending_dispatch(
            setup, authority=authority, resource_id=resource.id, code="INC-LIVE-RACE-2"
        )
        attempts = [
            (first.id, first_recommendation_id),
            (second.id, second_recommendation_id),
        ]
    finally:
        setup.close()

    barrier = threading.Barrier(2)
    results: list[str] = []

    def _approve(incident_id: uuid.UUID, recommendation_id: uuid.UUID) -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            approve_and_dispatch(
                session,
                incident_id=incident_id,
                actor_id=authority.id,
                payload=ApproveIncidentRequest(
                    expected_version=1, recommendation_id=recommendation_id
                ),
            )
            results.append("success")
        except ConflictError as exc:
            results.append(exc.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        futures = [
            executor.submit(_approve, incident_id, recommendation_id)
            for incident_id, recommendation_id in attempts
        ]
        for future in futures:
            future.result()

    assert results.count("success") == 1
    assert results.count("UNITS_UNAVAILABLE") == 1
    verify = session_factory()
    try:
        active = (
            verify.execute(
                select(Assignment).where(Assignment.status == AssignmentStatus.ACTIVE.value)
            )
            .scalars()
            .all()
        )
        assert len(active) == 1
        assert verify.get(type(resource), resource.id).status == ResourceStatus.ASSIGNED.value  # type: ignore[union-attr]
    finally:
        verify.close()


def test_concurrent_approvals_of_same_incident_have_one_winner(
    session_factory: sessionmaker[Session],
) -> None:
    """Concurrent duplicate approval creates one dispatch only."""
    setup = session_factory()
    try:
        authority = _create_authority(setup)
        resource = create_resource(
            setup,
            type=ResourceType.AMBULANCE.value,
            call_sign="AMB-LIVE-SAME",
            home_base_name="Central",
            home_latitude=23.25,
            home_longitude=77.41,
        )
        incident, recommendation_id = _create_pending_dispatch(
            setup, authority=authority, resource_id=resource.id, code="INC-LIVE-SAME"
        )
        incident_id = incident.id
    finally:
        setup.close()

    barrier = threading.Barrier(2)
    results: list[str] = []

    def _approve() -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            approve_and_dispatch(
                session,
                incident_id=incident_id,
                actor_id=authority.id,
                payload=ApproveIncidentRequest(
                    expected_version=1, recommendation_id=recommendation_id
                ),
            )
            results.append("success")
        except ConflictError as exc:
            results.append(exc.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        first, second = executor.submit(_approve), executor.submit(_approve)
        first.result()
        second.result()
    assert results.count("success") == 1
    assert results.count("INVALID_STATE_TRANSITION") == 1


def test_concurrent_resolve_releases_resources_once(session_factory: sessionmaker[Session]) -> None:
    """Two resolve commands release the assignment only once."""
    setup = session_factory()
    try:
        authority = _create_authority(setup)
        resource = create_resource(
            setup,
            type=ResourceType.AMBULANCE.value,
            call_sign="AMB-LIVE-RESOLVE",
            home_base_name="Central",
            home_latitude=23.25,
            home_longitude=77.41,
        )
        incident, recommendation_id = _create_pending_dispatch(
            setup, authority=authority, resource_id=resource.id, code="INC-LIVE-RES"
        )
        approve_and_dispatch(
            setup,
            incident_id=incident.id,
            actor_id=authority.id,
            payload=ApproveIncidentRequest(expected_version=1, recommendation_id=recommendation_id),
        )
        incident_id = incident.id
    finally:
        setup.close()

    barrier = threading.Barrier(2)
    results: list[str] = []

    def _resolve() -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            resolve_incident(session, incident_id=incident_id, actor_id=authority.id, note=None)
            results.append("success")
        except ConflictError as exc:
            results.append(exc.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        first, second = executor.submit(_resolve), executor.submit(_resolve)
        first.result()
        second.result()
    assert results.count("success") == 1
    assert results.count("INVALID_STATE_TRANSITION") == 1
    verify = session_factory()
    try:
        assignment = verify.execute(
            select(Assignment).where(Assignment.incident_id == incident_id)
        ).scalar_one()
        assert assignment.status == AssignmentStatus.RELEASED.value
        assert verify.get(type(resource), resource.id).status == ResourceStatus.AVAILABLE.value  # type: ignore[union-attr]
    finally:
        verify.close()


def test_approve_vs_patch_race_has_one_state_change(session_factory: sessionmaker[Session]) -> None:
    """The incident lock prevents a mixed recommendation/assignment state."""
    setup = session_factory()
    try:
        authority = _create_authority(setup)
        resource = create_resource(
            setup,
            type=ResourceType.AMBULANCE.value,
            call_sign="AMB-LIVE-PATCH",
            home_base_name="Central",
            home_latitude=23.25,
            home_longitude=77.41,
        )
        incident, recommendation_id = _create_pending_dispatch(
            setup, authority=authority, resource_id=resource.id, code="INC-LIVE-PATCH"
        )
        incident_id = incident.id
    finally:
        setup.close()

    barrier = threading.Barrier(2)
    results: list[str] = []

    def _approve() -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            approve_and_dispatch(
                session,
                incident_id=incident_id,
                actor_id=authority.id,
                payload=ApproveIncidentRequest(
                    expected_version=1, recommendation_id=recommendation_id
                ),
            )
            results.append("approve")
        except ConflictError as exc:
            results.append(exc.code)
        finally:
            session.close()

    def _patch() -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            recompute_triage_plan(
                session,
                incident_id=incident_id,
                actor_id=authority.id,
                update=TriageUpdate(expected_version=1, people_count=3),
            )
            results.append("patch")
        except ConflictError as exc:
            results.append(exc.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=2) as executor:
        first, second = executor.submit(_approve), executor.submit(_patch)
        first.result()
        second.result()
    assert len([result for result in results if result in {"approve", "patch"}]) == 1


# ── PART 3: Real PostgreSQL Concurrency Tests ────────────────────────────────


def test_concurrent_claim_incident_exactly_one_winner(
    session_factory: sessionmaker[Session],
) -> None:
    """Verify atomic row-level update prevents double-claiming in concurrent transactions."""
    # 1. Arrange: Incident in SUBMITTED state with 0 attempts
    setup_session = session_factory()
    incident = _create_submitted_incident(setup_session, attempts=0)
    incident_id = incident.id
    setup_session.close()

    barrier = threading.Barrier(2)
    results: list[bool] = []
    exceptions: list[Exception] = []

    def _worker_attempt_claim() -> None:
        worker_session = session_factory()
        try:
            # Synchronize thread execution so both hit the DB at the exact same moment
            barrier.wait(timeout=5)
            claimed = claim_incident_for_analysis(worker_session, incident_id, max_attempts=3)
            if claimed:
                worker_session.commit()
            else:
                worker_session.rollback()
            results.append(claimed)
        except Exception as exc:
            exceptions.append(exc)
            worker_session.rollback()
        finally:
            worker_session.close()

    # 2. Act: Run two worker threads simultaneously
    thread1 = threading.Thread(target=_worker_attempt_claim)
    thread2 = threading.Thread(target=_worker_attempt_claim)

    thread1.start()
    thread2.start()

    thread1.join(timeout=10)
    thread2.join(timeout=10)

    # 3. Assert: Race conditions resolved with single winner
    assert not exceptions, f"Unexpected exceptions during claim: {exceptions}"
    assert len(results) == 2
    assert results.count(True) == 1, "Exactly one claim must succeed"
    assert results.count(False) == 1, "Exactly one claim must fail"

    # Verify final state in real PostgreSQL
    verify_session = session_factory()
    persisted = verify_session.get(Incident, incident_id)
    assert persisted is not None
    assert persisted.status == IncidentStatus.ANALYZING.value
    assert persisted.analysis_attempts == 1
    verify_session.close()


def test_high_concurrency_multi_worker_claim_race(
    session_factory: sessionmaker[Session],
) -> None:
    """Verify row-level lock safety across 8 concurrent workers racing for one incident."""
    setup_session = session_factory()
    incident = _create_submitted_incident(setup_session, attempts=0)
    incident_id = incident.id
    setup_session.close()

    worker_count = 8
    barrier = threading.Barrier(worker_count)
    results: list[bool] = []

    def _worker() -> None:
        session = session_factory()
        try:
            barrier.wait(timeout=10)
            claimed = claim_incident_for_analysis(session, incident_id, max_attempts=3)
            if claimed:
                session.commit()
            else:
                session.rollback()
            results.append(claimed)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=worker_count) as executor:
        futures = [executor.submit(_worker) for _ in range(worker_count)]
        for f in futures:
            f.result()

    assert results.count(True) == 1, "Exactly one worker must win the claim among 8"
    assert results.count(False) == worker_count - 1

    verify_session = session_factory()
    persisted = verify_session.get(Incident, incident_id)
    assert persisted is not None
    assert persisted.status == IncidentStatus.ANALYZING.value
    assert persisted.analysis_attempts == 1
    verify_session.close()


def test_finalization_status_guard_against_moved_incident(
    session_factory: sessionmaker[Session],
) -> None:
    """Verify finalize_incident_analysis fails safely if incident was moved from ANALYZING."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=0)
    incident_id = incident.id

    # Worker 1 claims incident
    claimed = claim_incident_for_analysis(session, incident_id, max_attempts=3)
    session.commit()
    assert claimed is True

    # Simulate an external recovery/sweep moving incident back to SUBMITTED
    external_session = session_factory()
    ext_incident = external_session.get(Incident, incident_id)
    assert ext_incident is not None
    ext_incident.status = IncidentStatus.SUBMITTED.value
    external_session.commit()
    external_session.close()

    # Worker 1 tries to finalize its stale ownership
    finalized = finalize_incident_analysis(
        session,
        incident_id=incident_id,
        hazard_types=["FIRE"],
        urgency="HIGH",
        risk_flags=[],
        required_resources={"fire_truck": 1},
        summary="Late analysis",
        needs_manual_review=False,
    )
    session.commit()
    session.close()

    # Must return False because status is no longer ANALYZING
    assert finalized is False


# ── PART 4: Real PostgreSQL Recovery Tests ───────────────────────────────────


def test_stale_analyzing_incident_below_max_attempts_is_requeued(
    session_factory: sessionmaker[Session],
) -> None:
    """Stale incident in ANALYZING with attempts < MAX is reset to SUBMITTED and requeued."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=1)
    incident.status = IncidentStatus.ANALYZING.value
    # Set created_at to 15 minutes ago (well past default 5 minute sweep threshold)
    stale_time = utcnow() - timedelta(minutes=15)
    incident.created_at = stale_time
    session.commit()
    incident_id = incident.id
    session.close()

    mock_runner = MagicMock()

    with patch.object(settings, "SWEEP_ENABLED", True):
        requeued_ids = sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_runner,
        )

    assert incident_id in requeued_ids
    mock_runner.assert_called_once_with(incident_id)

    # Verify database updates in PostgreSQL
    verify_session = session_factory()
    recovered = verify_session.get(Incident, incident_id)
    assert recovered is not None
    assert recovered.status == IncidentStatus.SUBMITTED.value
    assert recovered.analysis_attempts == 1  # Not incremented by sweep

    # Verify audit log in PostgreSQL
    audit_entry = verify_session.execute(
        select(AuditLog).where(
            AuditLog.incident_id == incident_id,
            AuditLog.action == AuditAction.SWEEP_REQUEUED.value,
        )
    ).scalar_one_or_none()
    assert audit_entry is not None
    assert audit_entry.details == {"analysis_attempts": 1}
    verify_session.close()


def test_stale_submitted_incident_below_max_attempts_is_requeued(
    session_factory: sessionmaker[Session],
) -> None:
    """Stale incident stuck in SUBMITTED (worker died before claim) is re-triggered."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=0)
    incident.created_at = utcnow() - timedelta(minutes=15)
    session.commit()
    incident_id = incident.id
    session.close()

    mock_runner = MagicMock()

    with patch.object(settings, "SWEEP_ENABLED", True):
        requeued_ids = sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_runner,
        )

    assert incident_id in requeued_ids
    mock_runner.assert_called_once_with(incident_id)


def test_stale_incident_at_max_attempts_routed_to_manual_review(
    session_factory: sessionmaker[Session],
) -> None:
    """Incident that exhausted its attempt budget is moved to PENDING_REVIEW + manual review."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=3)
    incident.status = IncidentStatus.ANALYZING.value
    incident.created_at = utcnow() - timedelta(minutes=15)
    session.commit()
    incident_id = incident.id
    session.close()

    mock_runner = MagicMock()

    with patch.object(settings, "SWEEP_ENABLED", True):
        requeued_ids = sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_runner,
        )

    assert incident_id not in requeued_ids
    mock_runner.assert_not_called()

    # Verify terminal status in PostgreSQL
    verify_session = session_factory()
    exhausted = verify_session.get(Incident, incident_id)
    assert exhausted is not None
    assert exhausted.status == IncidentStatus.PENDING_REVIEW.value
    assert exhausted.needs_manual_review is True

    # Verify audit record
    audit_entry = verify_session.execute(
        select(AuditLog).where(
            AuditLog.incident_id == incident_id,
            AuditLog.action == AuditAction.ANALYSIS_FAILED.value,
        )
    ).scalar_one_or_none()
    assert audit_entry is not None
    assert audit_entry.details == {"error_code": "ATTEMPTS_EXHAUSTED"}
    verify_session.close()


def test_recent_analyzing_incident_not_swept(
    session_factory: sessionmaker[Session],
) -> None:
    """Active in-flight incident (created < 5 mins ago) is left untouched by sweep."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=1)
    incident.status = IncidentStatus.ANALYZING.value
    incident.created_at = utcnow() - timedelta(minutes=1)
    session.commit()
    incident_id = incident.id
    session.close()

    mock_runner = MagicMock()

    with patch.object(settings, "SWEEP_ENABLED", True):
        requeued_ids = sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_runner,
        )

    assert incident_id not in requeued_ids
    mock_runner.assert_not_called()

    verify_session = session_factory()
    active = verify_session.get(Incident, incident_id)
    assert active is not None
    assert active.status == IncidentStatus.ANALYZING.value
    assert active.needs_manual_review is False
    verify_session.close()


def test_finalized_incident_not_swept_even_if_old(
    session_factory: sessionmaker[Session],
) -> None:
    """Incident that already transitioned to terminal/reviewed status is ignored by sweep."""
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=1)
    incident.status = IncidentStatus.PENDING_REVIEW.value
    incident.needs_manual_review = False
    incident.created_at = utcnow() - timedelta(minutes=30)
    session.commit()
    incident_id = incident.id
    session.close()

    mock_runner = MagicMock()

    with patch.object(settings, "SWEEP_ENABLED", True):
        requeued_ids = sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_runner,
        )

    assert incident_id not in requeued_ids
    mock_runner.assert_not_called()


# ── PART 5: Restart / Startup Recovery Verification ──────────────────────────


def test_fastapi_startup_lifespan_triggers_stuck_recovery(
    session_factory: sessionmaker[Session],
) -> None:
    """Verify application startup lifespan automatically executes sweep recovery in PostgreSQL."""
    # 1. Arrange: Stale stuck incident in real PostgreSQL
    session = session_factory()
    incident = _create_submitted_incident(session, attempts=1)
    incident.status = IncidentStatus.ANALYZING.value
    incident.created_at = utcnow() - timedelta(minutes=15)
    session.commit()
    incident_id = incident.id
    session.close()

    mock_run_analysis = MagicMock()

    # Wrap sweep_stuck_incidents so the lifespan startup call uses our live test schema
    def _test_sweep_with_isolated_db() -> list[uuid.UUID]:
        return sweep_stuck_incidents(
            session_factory=session_factory,
            runner=mock_run_analysis,
        )

    # 2. Act: Boot FastAPI application with lifespan active and SWEEP_ENABLED=True
    app = create_app()

    with (
        patch(
            "app.modules.workflow.sweep.sweep_stuck_incidents",
            side_effect=_test_sweep_with_isolated_db,
        ),
        patch.object(settings, "SWEEP_ENABLED", True),
    ):
        with TestClient(app) as client:
            # Client lifespan enters, triggering startup sweep
            health_resp = client.get("/api/v1/health")
            assert health_resp.status_code == 200

    # 3. Assert: The startup lifespan invoked sweep and recovered the stuck incident
    mock_run_analysis.assert_called_once_with(incident_id)

    verify_session = session_factory()
    recovered = verify_session.get(Incident, incident_id)
    assert recovered is not None
    assert recovered.status == IncidentStatus.SUBMITTED.value
    verify_session.close()
