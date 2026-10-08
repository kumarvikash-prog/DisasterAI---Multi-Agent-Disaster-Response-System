"""API integration tests for Resources & Hospitals endpoints.

All offline — runs against an in-memory SQLite database via FastAPI
dependency overrides for `get_session` and `get_current_user` / auth cookies.
Zero network or external database dependencies.
"""

from __future__ import annotations

import uuid
from collections.abc import Generator
from contextlib import contextmanager
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_session
from app.core.security import encode_access_token
from app.modules.hospitals.models import Hospital
from app.modules.resources.models import Resource
from app.modules.users.models import User
from app.shared.enums import ResourceStatus, Role
from scripts.seed import seed_database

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
        # Populate with standard seed data
        seed_database(session)
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(engine)


@pytest.fixture()
def test_users(db_session: Session) -> dict[str, User]:
    """Create mock authority and citizen users in the test database."""
    auth_user = User(
        id=uuid.uuid4(),
        name="Authority Chief",
        email="chief@disaster.gov",
        password_hash="mockhash",
        role=Role.AUTHORITY.value,
        is_active=True,
    )
    citizen_user = User(
        id=uuid.uuid4(),
        name="John Citizen",
        email="john@citizen.org",
        password_hash="mockhash",
        role=Role.CITIZEN.value,
        is_active=True,
    )
    db_session.add_all([auth_user, citizen_user])
    db_session.commit()
    return {"authority": auth_user, "citizen": citizen_user}


@pytest.fixture()
def api_client(
    app: FastAPI,
    db_session: Session,
    test_users: dict[str, User],
) -> Generator[TestClient, None, None]:
    """TestClient wired with in-memory DB and user lookup dependencies."""

    def _override_get_session() -> Generator[Session, None, None]:
        yield db_session

    def _fake_resolve_user(token: str | None, db: Session) -> User | None:
        if not token:
            return None
        from app.core.security import decode_access_token

        try:
            payload = decode_access_token(token)
            uid = uuid.UUID(payload["sub"])
            return db.get(User, uid)
        except Exception:
            return None

    app.dependency_overrides[get_session] = _override_get_session

    with patch_user_lookup(test_users):
        with TestClient(app, raise_server_exceptions=False) as client:
            yield client

    app.dependency_overrides.clear()


@contextmanager
def patch_user_lookup(users: dict[str, User]) -> Generator[None, None, None]:
    """Mock get_user_by_id in deps so JWT sub can resolve to User object."""
    user_map = {u.id: u for u in users.values()}

    def _mock_get_user(db: Session, uid: uuid.UUID) -> User | None:
        return user_map.get(uid)

    with patch("app.core.deps.get_user_by_id", side_effect=_mock_get_user):
        yield


CSRF_HEADER = {"X-Requested-With": "fetch"}


def _auth_cookie(user: User) -> dict[str, str]:
    """Generate access_token cookie for the specified user."""
    token = encode_access_token(str(user.id), user.role)
    return {"access_token": token}


# ── Authorization Tests (Citizen 403, Anonymous 401) ─────────────────────────


def test_anonymous_access_denied(api_client: TestClient, db_session: Session) -> None:
    """Unauthenticated access to all resources and hospitals routes returns 401."""
    # Resources
    r = api_client.get("/api/v1/resources")
    assert r.status_code == 401
    assert r.json()["error"]["code"] == "NOT_AUTHENTICATED"

    r = api_client.get("/api/v1/resources/summary")
    assert r.status_code == 401

    # Hospitals
    r = api_client.get("/api/v1/hospitals")
    assert r.status_code == 401

    hosp = db_session.query(Hospital).first()
    assert hosp is not None
    r = api_client.put(
        f"/api/v1/hospitals/{hosp.id}/availability",
        json={"total_beds": 100, "available_beds": 50, "icu_total": 10, "icu_available": 5},
        headers=CSRF_HEADER,
    )
    assert r.status_code == 401


def test_citizen_access_forbidden(
    api_client: TestClient,
    test_users: dict[str, User],
    db_session: Session,
) -> None:
    """CITIZEN role access to authority routes returns HTTP 403."""
    cookie = _auth_cookie(test_users["citizen"])

    # Resources
    r = api_client.get("/api/v1/resources", cookies=cookie)
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "INSUFFICIENT_ROLE"

    r = api_client.get("/api/v1/resources/summary", cookies=cookie)
    assert r.status_code == 403

    # Hospitals
    r = api_client.get("/api/v1/hospitals", cookies=cookie)
    assert r.status_code == 403

    hosp = db_session.query(Hospital).first()
    assert hosp is not None
    r = api_client.put(
        f"/api/v1/hospitals/{hosp.id}/availability",
        json={"total_beds": 100, "available_beds": 50, "icu_total": 10, "icu_available": 5},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 403
    assert r.json()["error"]["code"] == "INSUFFICIENT_ROLE"


# ── Resources API Tests ───────────────────────────────────────────────────────


def test_list_resources_as_authority(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """AUTHORITY can list all 24 seeded response units."""
    cookie = _auth_cookie(test_users["authority"])
    r = api_client.get("/api/v1/resources", cookies=cookie)
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 24
    call_signs = [item["call_sign"] for item in data]
    assert "AMB-01" in call_signs
    assert "FT-01" in call_signs
    assert "RT-01" in call_signs
    assert "MT-01" in call_signs


def test_list_resources_filtered(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Filter resources by type and status query parameters."""
    cookie = _auth_cookie(test_users["authority"])

    # Filter by type: AMBULANCE
    r = api_client.get("/api/v1/resources?type=AMBULANCE", cookies=cookie)
    assert r.status_code == 200
    ambulances = r.json()
    assert len(ambulances) == 12
    assert all(a["type"] == "AMBULANCE" for a in ambulances)

    # Filter by type: FIRE_TRUCK
    r = api_client.get("/api/v1/resources?type=FIRE_TRUCK", cookies=cookie)
    assert r.status_code == 200
    assert len(r.json()) == 4

    # Filter by status: AVAILABLE
    r = api_client.get("/api/v1/resources?status=AVAILABLE", cookies=cookie)
    assert r.status_code == 200
    assert len(r.json()) == 24


def test_resources_summary_calculation(
    api_client: TestClient,
    test_users: dict[str, User],
    db_session: Session,
) -> None:
    """Summary counts match manually counted database rows accurately."""
    cookie = _auth_cookie(test_users["authority"])

    # Manually mark 2 ambulances and 1 rescue team as ASSIGNED
    amb1 = db_session.query(Resource).filter_by(call_sign="AMB-01").first()
    amb2 = db_session.query(Resource).filter_by(call_sign="AMB-02").first()
    rt1 = db_session.query(Resource).filter_by(call_sign="RT-01").first()
    assert amb1 and amb2 and rt1
    amb1.status = ResourceStatus.ASSIGNED.value
    amb2.status = ResourceStatus.ASSIGNED.value
    rt1.status = ResourceStatus.ASSIGNED.value
    db_session.commit()

    r = api_client.get("/api/v1/resources/summary", cookies=cookie)
    assert r.status_code == 200
    data = r.json()

    assert data["total_units"] == 24
    assert data["total_assigned"] == 3
    assert data["total_available"] == 21

    type_counts = {t["type"]: t for t in data["types"]}
    assert type_counts["AMBULANCE"]["total"] == 12
    assert type_counts["AMBULANCE"]["available"] == 10
    assert type_counts["AMBULANCE"]["assigned"] == 2

    assert type_counts["FIRE_TRUCK"]["total"] == 4
    assert type_counts["FIRE_TRUCK"]["available"] == 4
    assert type_counts["FIRE_TRUCK"]["assigned"] == 0

    assert type_counts["RESCUE_TEAM"]["total"] == 4
    assert type_counts["RESCUE_TEAM"]["available"] == 3
    assert type_counts["RESCUE_TEAM"]["assigned"] == 1

    assert type_counts["MEDICAL_TEAM"]["total"] == 4
    assert type_counts["MEDICAL_TEAM"]["available"] == 4
    assert type_counts["MEDICAL_TEAM"]["assigned"] == 0
    assert type_counts["AMBULANCE"]["needed"] == 0
    assert data["total_needed"] == 0


def test_resources_summary_demand_calculation(
    api_client: TestClient,
    test_users: dict[str, User],
    db_session: Session,
) -> None:
    """Summary counts include needed resources from PENDING_REVIEW incidents."""
    cookie = _auth_cookie(test_users["authority"])
    from app.modules.incidents.models import Incident
    from app.shared.enums import IncidentStatus

    inc = Incident(
        code="INC-DEMAND-1",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
        required_resources={"AMBULANCE": 3, "fire_truck": 2},
    )
    db_session.add(inc)
    db_session.commit()

    r = api_client.get("/api/v1/resources/summary", cookies=cookie)
    assert r.status_code == 200
    data = r.json()

    assert data["total_needed"] == 5
    type_counts = {t["type"]: t for t in data["types"]}
    assert type_counts["AMBULANCE"]["needed"] == 3
    assert type_counts["FIRE_TRUCK"]["needed"] == 2
    assert type_counts["RESCUE_TEAM"]["needed"] == 0
    assert type_counts["MEDICAL_TEAM"]["needed"] == 0



# ── Hospitals API & Boundary Tests ───────────────────────────────────────────


def test_list_hospitals_as_authority(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """AUTHORITY can view the list of 6 seeded hospital facilities."""
    cookie = _auth_cookie(test_users["authority"])
    r = api_client.get("/api/v1/hospitals", cookies=cookie)
    assert r.status_code == 200
    data = r.json()
    assert len(data) == 6
    names = [h["name"] for h in data]
    assert "Central City Hospital" in names
    assert "Lakeview General Hospital" in names


def test_update_hospital_boundary_values(
    api_client: TestClient,
    test_users: dict[str, User],
    db_session: Session,
) -> None:
    """Test boundary conditions for hospital capacity updates."""
    cookie = _auth_cookie(test_users["authority"])
    hosp = db_session.query(Hospital).filter_by(name="Central City Hospital").first()
    assert hosp is not None
    url = f"/api/v1/hospitals/{hosp.id}/availability"

    # Boundary 1: available_beds == total_beds (Valid)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": 120, "icu_total": 20, "icu_available": 20},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 200
    assert r.json()["available_beds"] == 120

    # Boundary 2: available_beds == 0 (Valid)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": 0, "icu_total": 20, "icu_available": 0},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 200
    assert r.json()["available_beds"] == 0

    # Boundary 3: available_beds == total_beds + 1 (Invalid -> 422)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": 121, "icu_total": 20, "icu_available": 5},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 422

    # Boundary 4: available_beds == -1 (Invalid -> 422)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": -1, "icu_total": 20, "icu_available": 5},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 422

    # Boundary 5: icu_available == icu_total + 1 (Invalid -> 422)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": 40, "icu_total": 20, "icu_available": 21},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 422

    # Boundary 6: icu_available == -1 (Invalid -> 422)
    r = api_client.put(
        url,
        json={"total_beds": 120, "available_beds": 40, "icu_total": 20, "icu_available": -1},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 422


def test_update_hospital_not_found(
    api_client: TestClient,
    test_users: dict[str, User],
) -> None:
    """Updating a non-existent hospital ID returns 404."""
    cookie = _auth_cookie(test_users["authority"])
    bad_id = uuid.uuid4()
    r = api_client.put(
        f"/api/v1/hospitals/{bad_id}/availability",
        json={"total_beds": 100, "available_beds": 50, "icu_total": 10, "icu_available": 5},
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "HOSPITAL_NOT_FOUND"


# ── Optimistic Concurrency Test ───────────────────────────────────────────────


def test_optimistic_concurrency_control(
    api_client: TestClient,
    test_users: dict[str, User],
    db_session: Session,
) -> None:
    """Concurrent updates with stale expected_updated_at receive 409 STALE_VERSION.

    Flow:
    1. Read hospital state (timestamp T0).
    2. Tab A updates hospital with expected_updated_at = T0 -> succeeds (200).
       Hospital updated_at becomes T1.
    3. Tab B attempts to update using stale expected_updated_at = T0.
       Must receive HTTP 409 Conflict.
    4. Tab B refreshes with expected_updated_at = T1 -> succeeds (200).
    """
    cookie = _auth_cookie(test_users["authority"])
    hosp = db_session.query(Hospital).filter_by(name="Lakeview General Hospital").first()
    assert hosp is not None

    # Step 1: Read hospital
    get_res = api_client.get("/api/v1/hospitals", cookies=cookie)
    assert get_res.status_code == 200
    hosp_data = next(h for h in get_res.json() if h["id"] == str(hosp.id))
    t0_str = hosp_data["updated_at"]

    # Step 2: Tab A updates successfully
    payload_a = {
        "total_beds": 80,
        "available_beds": 30,
        "icu_total": 10,
        "icu_available": 5,
        "expected_updated_at": t0_str,
    }
    res_a = api_client.put(
        f"/api/v1/hospitals/{hosp.id}/availability",
        json=payload_a,
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert res_a.status_code == 200
    t1_str = res_a.json()["updated_at"]
    assert res_a.json()["available_beds"] == 30

    # Step 3: Tab B attempts update with stale T0
    payload_b = {
        "total_beds": 80,
        "available_beds": 35,
        "icu_total": 10,
        "icu_available": 4,
        "expected_updated_at": t0_str,
    }
    res_b = api_client.put(
        f"/api/v1/hospitals/{hosp.id}/availability",
        json=payload_b,
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert res_b.status_code == 409
    body_b = res_b.json()
    assert body_b["error"]["code"] == "STALE_VERSION"
    assert "another authority" in body_b["error"]["message"]

    # Step 4: Tab B uses refreshed T1
    payload_b_refreshed = {
        "total_beds": 80,
        "available_beds": 35,
        "icu_total": 10,
        "icu_available": 4,
        "expected_updated_at": t1_str,
    }
    res_b_ok = api_client.put(
        f"/api/v1/hospitals/{hosp.id}/availability",
        json=payload_b_refreshed,
        cookies=cookie,
        headers=CSRF_HEADER,
    )
    assert res_b_ok.status_code == 200
    assert res_b_ok.json()["available_beds"] == 35


# ── Seed Idempotency & Operational Preservation Tests ─────────────────────────


def test_seed_idempotency_and_preservation(db_session: Session) -> None:
    """Running seed twice maintains same row counts; manual edits preserved."""
    # Already seeded once in db_session fixture
    initial_h_count = db_session.query(Hospital).count()
    initial_r_count = db_session.query(Resource).count()
    assert initial_h_count == 6
    assert initial_r_count == 24

    # Run seed a second time without force
    h_added, r_added = seed_database(db_session, force=False)
    assert h_added == 0
    assert r_added == 0
    assert db_session.query(Hospital).count() == 6
    assert db_session.query(Resource).count() == 24

    # Simulate operational edit by authority
    hosp = db_session.query(Hospital).filter_by(name="Central City Hospital").first()
    assert hosp is not None
    hosp.available_beds = 11
    hosp.icu_available = 1
    db_session.commit()

    # Re-running seed without force preserves the authority's numbers
    seed_database(db_session, force=False)
    hosp_after = db_session.query(Hospital).filter_by(name="Central City Hospital").first()
    assert hosp_after is not None
    assert hosp_after.available_beds == 11
    assert hosp_after.icu_available == 1

    # Re-running seed with --force resets back to initial plan defaults
    seed_database(db_session, force=True)
    hosp_reset = db_session.query(Hospital).filter_by(name="Central City Hospital").first()
    assert hosp_reset is not None
    assert hosp_reset.available_beds == 40
    assert hosp_reset.icu_available == 6
