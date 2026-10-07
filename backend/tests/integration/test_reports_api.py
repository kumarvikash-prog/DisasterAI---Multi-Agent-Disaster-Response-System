"""API integration tests for Citizen Reports endpoints (M1.3 Part 2).

All offline — runs against an in-memory SQLite database via FastAPI
dependency overrides for `get_session` and auth cookies.
Zero external network or database dependencies.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.db import Base, get_session
from app.core.security import encode_access_token
from app.modules.audit.models import AuditLog
from app.modules.incidents import router as incidents_router_module
from app.modules.incidents.models import Incident, Report
from app.modules.incidents.service import map_citizen_status
from app.modules.users.models import User
from app.shared.enums import ActorType, AuditAction, IncidentStatus, Role

# ── In-Memory Database Fixture ────────────────────────────────────────────────


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    """Create a fresh in-memory SQLite database for each test run."""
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


@pytest.fixture()
def test_users(db_session: Session) -> dict[str, User]:
    """Create mock citizen and authority users."""
    citizen_1 = User(
        id=uuid.uuid4(),
        name="Citizen One",
        email="citizen1@example.com",
        password_hash="mockhash",
        role=Role.CITIZEN.value,
        is_active=True,
    )
    citizen_2 = User(
        id=uuid.uuid4(),
        name="Citizen Two",
        email="citizen2@example.com",
        password_hash="mockhash",
        role=Role.CITIZEN.value,
        is_active=True,
    )
    authority = User(
        id=uuid.uuid4(),
        name="Authority Chief",
        email="chief@disaster.gov",
        password_hash="mockhash",
        role=Role.AUTHORITY.value,
        is_active=True,
    )
    db_session.add_all([citizen_1, citizen_2, authority])
    db_session.commit()
    return {"citizen1": citizen_1, "citizen2": citizen_2, "authority": authority}


@pytest.fixture()
def api_client(
    app: FastAPI,
    db_session: Session,
    test_users: dict[str, User],
) -> Generator[TestClient, None, None]:
    """TestClient wired with in-memory DB and user lookup dependencies."""

    def _override_get_session() -> Generator[Session, None, None]:
        yield db_session

    user_map = {u.id: u for u in test_users.values()}

    def _mock_get_user(db: Session, uid: uuid.UUID) -> User | None:
        return user_map.get(uid)

    app.dependency_overrides[get_session] = _override_get_session

    with (
        patch("app.core.deps.get_user_by_id", side_effect=_mock_get_user),
        TestClient(app, raise_server_exceptions=False) as client,
    ):
        yield client

    app.dependency_overrides.clear()


def _auth_cookie(user: User) -> dict[str, str]:
    """Generate access_token cookie for authentication."""
    token = encode_access_token(str(user.id), user.role)
    return {"access_token": token}


# ── Report Submission Tests ───────────────────────────────────────────────────


def test_submit_report_success(
    api_client: TestClient,
    db_session: Session,
    test_users: dict[str, User],
) -> None:
    """Successful report creation returns 201, creates Incident (SUBMITTED, v1),
    Report, and AuditLog.
    """
    citizen = test_users["citizen1"]
    idempotency_key = str(uuid.uuid4())

    payload = {
        "description": "Severe fire breaking out near residential complex market.",
        "people_count": 5,
        "latitude": 23.2599,
        "longitude": 77.4126,
        "location_text": "Sector 3, MP Nagar, Bhopal",
    }
    headers = {
        "Idempotency-Key": idempotency_key,
        "X-Requested-With": "fetch",
    }

    resp = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(citizen),
    )

    assert resp.status_code == 201
    body = resp.json()
    assert "id" in body
    assert "incident_id" in body
    assert body["incident_code"].startswith("INC-")
    assert body["status"] == IncidentStatus.SUBMITTED.value
    assert body["citizen_status"] == "Under Review"
    assert body["description"] == payload["description"]
    assert body["people_count"] == 5
    assert body["latitude"] == 23.2599
    assert body["longitude"] == 77.4126
    assert body["location_text"] == "Sector 3, MP Nagar, Bhopal"

    # Verify DB Incident
    incident = db_session.get(Incident, uuid.UUID(body["incident_id"]))
    assert incident is not None
    assert incident.status == IncidentStatus.SUBMITTED.value
    assert incident.version == 1
    assert incident.code == body["incident_code"]

    # Verify DB Report
    report = db_session.get(Report, uuid.UUID(body["id"]))
    assert report is not None
    assert report.user_id == citizen.id
    assert report.incident_id == incident.id
    assert report.idempotency_key == uuid.UUID(idempotency_key)

    # Verify DB AuditLog (action REPORT_SUBMITTED)
    audit = (
        db_session.execute(select(AuditLog).where(AuditLog.incident_id == incident.id))
        .scalars()
        .first()
    )
    assert audit is not None
    assert audit.action == AuditAction.REPORT_SUBMITTED.value
    assert audit.actor_type == ActorType.USER.value
    assert audit.actor_id == citizen.id
    assert audit.entity_type == "report"
    assert audit.entity_id == report.id


def test_submit_report_idempotency_same_key_returns_same_result(
    api_client: TestClient,
    db_session: Session,
    test_users: dict[str, User],
) -> None:
    """Submitting the exact same report twice with identical Idempotency-Key
    returns same report without duplicates.
    """
    citizen = test_users["citizen1"]
    idempotency_key = str(uuid.uuid4())

    payload = {
        "description": "Flash flood entering basement area rapidly.",
        "people_count": 12,
        "latitude": 23.2599,
        "longitude": 77.4126,
    }
    headers = {
        "Idempotency-Key": idempotency_key,
        "X-Requested-With": "fetch",
    }

    # First request
    resp1 = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp1.status_code == 201
    body1 = resp1.json()

    # Second request (retry / re-submission)
    resp2 = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp2.status_code in (200, 201)
    body2 = resp2.json()

    assert body1["id"] == body2["id"]
    assert body1["incident_id"] == body2["incident_id"]
    assert body1["incident_code"] == body2["incident_code"]

    # Verify only ONE incident, ONE report, and ONE audit log exist in DB
    incident_count = len(db_session.execute(select(Incident)).scalars().all())
    report_count = len(db_session.execute(select(Report)).scalars().all())
    audit_count = len(db_session.execute(select(AuditLog)).scalars().all())

    assert incident_count == 1
    assert report_count == 1
    assert audit_count == 1


def test_submit_report_idempotency_scoped_to_user(
    api_client: TestClient,
    db_session: Session,
    test_users: dict[str, User],
) -> None:
    """Idempotency-Key is scoped to the user; another user with same key creates their own report.
    """
    citizen1 = test_users["citizen1"]
    citizen2 = test_users["citizen2"]
    shared_key = str(uuid.uuid4())

    payload = {
        "description": "Chemical gas leak observed near train tracks.",
        "latitude": 23.2599,
        "longitude": 77.4126,
    }
    headers = {
        "Idempotency-Key": shared_key,
        "X-Requested-With": "fetch",
    }

    resp1 = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(citizen1),
    )
    assert resp1.status_code == 201

    resp2 = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(citizen2),
    )
    assert resp2.status_code == 201

    assert resp1.json()["id"] != resp2.json()["id"]
    assert resp1.json()["incident_id"] != resp2.json()["incident_id"]


# ── Validation Tests ──────────────────────────────────────────────────────────


def test_submit_report_validation_rules(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Comprehensive validation checks for description, people_count, and coordinates."""
    citizen = test_users["citizen1"]
    headers = {
        "Idempotency-Key": str(uuid.uuid4()),
        "X-Requested-With": "fetch",
    }

    # 1. Description < 10 chars
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "Short", "latitude": 23.2, "longitude": 77.4},
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 2. Description whitespace only
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "             ", "latitude": 23.2, "longitude": 77.4},
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 3. Description > 2000 chars
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "A" * 2001, "latitude": 23.2, "longitude": 77.4},
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 4. people_count negative
    resp = api_client.post(
        "/api/v1/reports",
        json={
            "description": "Valid description text",
            "people_count": -5,
            "latitude": 23.2,
            "longitude": 77.4,
        },
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 5. people_count decimal
    resp = api_client.post(
        "/api/v1/reports",
        json={
            "description": "Valid description text",
            "people_count": 3.5,
            "latitude": 23.2,
            "longitude": 77.4,
        },
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 6. people_count > 100000
    resp = api_client.post(
        "/api/v1/reports",
        json={
            "description": "Valid description text",
            "people_count": 100001,
            "latitude": 23.2,
            "longitude": 77.4,
        },
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 7. latitude invalid
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "Valid description text", "latitude": 91.5, "longitude": 77.4},
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # 8. longitude invalid
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "Valid description text", "latitude": 23.2, "longitude": 185.0},
        headers=headers,
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422


def test_submit_report_special_text_and_people_count_zero(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Accepts Hindi, emojis, HTML as plain text, and preserves people_count=0 vs None."""
    citizen = test_users["citizen1"]

    # Test people_count: 0 (must be 0, not null)
    resp0 = api_client.post(
        "/api/v1/reports",
        json={
            "description": "यहाँ बहुत भयंकर आग लगी है 🚨🔥 emergency help needed!",
            "people_count": 0,
            "latitude": 23.25,
            "longitude": 77.41,
        },
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp0.status_code == 201
    assert resp0.json()["people_count"] == 0
    assert "यहाँ बहुत भयंकर आग लगी है" in resp0.json()["description"]

    # Test people_count: None/omitted (must be null)
    resp_none = api_client.post(
        "/api/v1/reports",
        json={
            "description": (
                "<script>alert('xss')</script> HTML text should be stored as plain text."
            ),
            "latitude": 23.25,
            "longitude": 77.41,
        },
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp_none.status_code == 201
    assert resp_none.json()["people_count"] is None
    assert "<script>" in resp_none.json()["description"]


# ── Headers, Security & Auth Tests ─────────────────────────────────────────────


def test_submit_report_requires_idempotency_key(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Missing or non-UUID Idempotency-Key header returns 422."""
    citizen = test_users["citizen1"]
    payload = {
        "description": "Emergency incident description",
        "latitude": 23.2,
        "longitude": 77.4,
    }

    # Missing header
    resp = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers={"X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 422

    # Invalid non-UUID header
    resp_invalid = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers={"Idempotency-Key": "not-a-valid-uuid", "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp_invalid.status_code == 422


def test_submit_report_requires_csrf_header(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Non-GET request without X-Requested-With: fetch returns 403 CSRF_HEADER_MISSING."""
    citizen = test_users["citizen1"]
    resp = api_client.post(
        "/api/v1/reports",
        json={"description": "Emergency incident description", "latitude": 23.2, "longitude": 77.4},
        headers={"Idempotency-Key": str(uuid.uuid4())},  # No X-Requested-With
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "CSRF_HEADER_MISSING"


def test_submit_report_auth_enforcement(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Requires authentication (401) and CITIZEN role (403 for AUTHORITY)."""
    payload = {
        "description": "Emergency incident description",
        "latitude": 23.2,
        "longitude": 77.4,
    }
    headers = {
        "Idempotency-Key": str(uuid.uuid4()),
        "X-Requested-With": "fetch",
    }

    # Unauthenticated
    resp_unauth = api_client.post("/api/v1/reports", json=payload, headers=headers)
    assert resp_unauth.status_code == 401
    assert resp_unauth.json()["error"]["code"] == "NOT_AUTHENTICATED"

    # Authority role user
    authority = test_users["authority"]
    resp_auth = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers=headers,
        cookies=_auth_cookie(authority),
    )
    assert resp_auth.status_code == 403
    assert resp_auth.json()["error"]["code"] == "INSUFFICIENT_ROLE"


def test_submit_report_rate_limiting(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Exceeding REPORT_RATE_LIMIT_PER_HOUR (5) returns 429 RATE_LIMITED."""
    citizen = test_users["citizen1"]
    incidents_router_module._report_limiter.reset(f"user:{citizen.id}")

    payload = {
        "description": "Emergency incident description",
        "latitude": 23.2,
        "longitude": 77.4,
    }

    # First 5 calls succeed
    for _ in range(5):
        resp = api_client.post(
            "/api/v1/reports",
            json=payload,
            headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
            cookies=_auth_cookie(citizen),
        )
        assert resp.status_code == 201

    # 6th call hits rate limit
    resp_blocked = api_client.post(
        "/api/v1/reports",
        json=payload,
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp_blocked.status_code == 429
    assert resp_blocked.json()["error"]["code"] == "RATE_LIMITED"
    assert "retry_after_seconds" in resp_blocked.json()["error"]["details"]

    # Reset limiter for other tests
    incidents_router_module._report_limiter.reset(f"user:{citizen.id}")


def test_submit_report_body_too_large(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Request body exceeding 100 KiB returns 413 BODY_TOO_LARGE."""
    citizen = test_users["citizen1"]
    huge_text = "x" * (settings.MAX_BODY_SIZE_BYTES + 500)

    resp = api_client.post(
        "/api/v1/reports",
        json={"description": huge_text, "latitude": 23.2, "longitude": 77.4},
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen),
    )
    assert resp.status_code == 413
    assert resp.json()["error"]["code"] == "BODY_TOO_LARGE"


# ── Ownership & Retrieval Tests ────────────────────────────────────────────────


def test_list_and_get_reports_ownership_isolation(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Citizens can only view their own reports. User B accessing User A's report gets 404
    (no leak).
    """
    citizen1 = test_users["citizen1"]
    citizen2 = test_users["citizen2"]

    # Create report for citizen 1
    resp1 = api_client.post(
        "/api/v1/reports",
        json={
            "description": "Citizen 1 emergency report details",
            "latitude": 23.2,
            "longitude": 77.4,
        },
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen1),
    )
    assert resp1.status_code == 201
    report1_id = resp1.json()["id"]

    # Create report for citizen 2
    resp2 = api_client.post(
        "/api/v1/reports",
        json={
            "description": "Citizen 2 emergency report details",
            "latitude": 23.3,
            "longitude": 77.5,
        },
        headers={"Idempotency-Key": str(uuid.uuid4()), "X-Requested-With": "fetch"},
        cookies=_auth_cookie(citizen2),
    )
    assert resp2.status_code == 201
    report2_id = resp2.json()["id"]

    # GET /mine for Citizen 1 returns only Report 1
    mine_c1 = api_client.get("/api/v1/reports/mine", cookies=_auth_cookie(citizen1))
    assert mine_c1.status_code == 200
    ids_c1 = [r["id"] for r in mine_c1.json()]
    assert report1_id in ids_c1
    assert report2_id not in ids_c1

    # GET /mine for Citizen 2 returns only Report 2
    mine_c2 = api_client.get("/api/v1/reports/mine", cookies=_auth_cookie(citizen2))
    assert mine_c2.status_code == 200
    ids_c2 = [r["id"] for r in mine_c2.json()]
    assert report2_id in ids_c2
    assert report1_id not in ids_c2

    # Citizen 1 can retrieve Report 1
    get_c1 = api_client.get(f"/api/v1/reports/{report1_id}", cookies=_auth_cookie(citizen1))
    assert get_c1.status_code == 200
    assert get_c1.json()["id"] == report1_id

    # Citizen 2 trying to retrieve Citizen 1's report receives 404 NOT FOUND (never 403)
    leak_check = api_client.get(f"/api/v1/reports/{report1_id}", cookies=_auth_cookie(citizen2))
    assert leak_check.status_code == 404
    assert leak_check.json()["error"]["code"] == "NOT_FOUND"

    # Nonexistent UUID also returns 404
    nonexistent = api_client.get(f"/api/v1/reports/{uuid.uuid4()}", cookies=_auth_cookie(citizen1))
    assert nonexistent.status_code == 404


def test_citizen_status_mapping_helper() -> None:
    """Verify citizen-visible status mappings."""
    assert map_citizen_status(IncidentStatus.SUBMITTED) == "Under Review"
    assert map_citizen_status(IncidentStatus.ANALYZING) == "Under Review"
    assert map_citizen_status(IncidentStatus.PENDING_REVIEW) == "Under Review"
    assert map_citizen_status(IncidentStatus.DISPATCHED) == "Dispatched"
    assert map_citizen_status(IncidentStatus.RESOLVED) == "Resolved"
    assert map_citizen_status(IncidentStatus.REJECTED) == "Not Confirmed"
    assert map_citizen_status("UNKNOWN") == "Under Review"


def test_transaction_rollback_on_failure(
    db_session: Session,
    test_users: dict[str, User],
) -> None:
    """If audit recording fails after creating incident and report, rollback leaves
    0 orphan records.
    """
    from app.modules.incidents.schemas import ReportCreate
    from app.modules.workflow.submit_report import submit_report_workflow

    citizen = test_users["citizen1"]
    key = uuid.uuid4()
    data = ReportCreate(
        description="Emergency explosion test rollback",
        latitude=23.25,
        longitude=77.41,
    )

    with (
        patch(
            "app.modules.workflow.submit_report.record_audit",
            side_effect=RuntimeError("Audit disk error"),
        ),
        pytest.raises(RuntimeError, match="Audit disk error"),
    ):
        submit_report_workflow(db_session, user=citizen, data=data, idempotency_key=key)

    # Verify atomic rollback: no incident, no report, no audit log
    incidents = db_session.execute(select(Incident)).scalars().all()
    reports = db_session.execute(select(Report)).scalars().all()
    audits = db_session.execute(select(AuditLog)).scalars().all()

    assert len(incidents) == 0
    assert len(reports) == 0
    assert len(audits) == 0


def test_concurrency_race_condition_handling(
    db_session: Session,
    test_users: dict[str, User],
) -> None:
    """Simulates IntegrityError race on idempotency constraint and verifies safe resolution."""
    from app.modules.incidents.schemas import ReportCreate
    from app.modules.workflow.submit_report import submit_report_workflow

    citizen = test_users["citizen1"]
    key = uuid.uuid4()
    data = ReportCreate(
        description="Emergency fire race test",
        latitude=23.25,
        longitude=77.41,
    )

    # First normal submission
    first_res = submit_report_workflow(db_session, user=citizen, data=data, idempotency_key=key)

    # Simulate race: pre-check returns None (as if concurrent), but commit fails with IntegrityError
    with patch(
        "app.modules.workflow.submit_report.get_report_by_user_and_idempotency_key",
        side_effect=[None, db_session.get(Report, first_res.id)],
    ):
        second_res = submit_report_workflow(
            db_session, user=citizen, data=data, idempotency_key=key
        )

    assert second_res.id == first_res.id
    assert second_res.incident_id == first_res.incident_id
