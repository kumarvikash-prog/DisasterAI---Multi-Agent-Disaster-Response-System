"""Offline authority API coverage for M1.5 recommendation review and edits."""

from __future__ import annotations

import uuid
from collections.abc import Generator
from unittest.mock import patch

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event, select
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.db import Base, get_session
from app.core.security import encode_access_token
from app.modules.incidents.models import Incident
from app.modules.incidents.repository import create_incident, create_report
from app.modules.recommendations.models import Recommendation
from app.modules.recommendations.repository import create_recommendation
from app.modules.resources.models import Resource
from app.modules.resources.repository import create_resource
from app.modules.users.models import User
from app.shared.enums import IncidentStatus, ResourceType, Role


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


@pytest.fixture()
def authority(db_session: Session) -> User:
    user = User(
        name="Authority",
        email="authority-triage@example.com",
        password_hash="x",
        role=Role.AUTHORITY.value,
    )
    db_session.add(user)
    db_session.commit()
    return user


@pytest.fixture()
def api_client(
    app: FastAPI, db_session: Session, authority: User
) -> Generator[TestClient, None, None]:
    def override_session() -> Generator[Session, None, None]:
        yield db_session

    def get_user(_db: Session, user_id: uuid.UUID) -> User | None:
        return db_session.get(User, user_id)

    app.dependency_overrides[get_session] = override_session
    with patch("app.core.deps.get_user_by_id", side_effect=get_user):
        with TestClient(app, raise_server_exceptions=False) as client:
            yield client
    app.dependency_overrides.clear()


def _cookie(authority: User) -> dict[str, str]:
    return {"access_token": encode_access_token(str(authority.id), authority.role)}


def _pending(db: Session, authority: User, *, code: str = "INC-API-001") -> Incident:
    incident = create_incident(
        db,
        code=code,
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
        people_count=None,
        hazard_types=["FIRE"],
        urgency="HIGH",
        risk_flags=[],
        required_resources={"ambulance": 0, "fire_truck": 1, "rescue_team": 0, "medical_team": 0},
    )
    create_report(
        db,
        incident_id=incident.id,
        user_id=authority.id,
        description="A confirmed fire has started in a market building.",
        latitude=23.2,
        longitude=77.4,
        people_count=None,
        idempotency_key=uuid.uuid4(),
    )
    create_resource(
        db,
        type=ResourceType.FIRE_TRUCK.value,
        call_sign="FT-API-1",
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
    )
    db.commit()
    return incident


def test_patch_triage_creates_detail_recommendation_and_increments_version(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incident = _pending(db_session, authority)
    response = api_client.patch(
        f"/api/v1/incidents/{incident.id}/triage",
        json={"expected_version": 1, "people_count": 10},
        headers={"X-Requested-With": "fetch"},
        cookies=_cookie(authority),
    )
    assert response.status_code == 200
    body = response.json()
    assert body["version"] == 2
    assert body["priority_score"] is not None
    assert body["recommendation"]["status"] == "ACTIVE"
    assert body["recommendation"]["selected_units"][0]["call_sign"] == "FT-API-1"
    assert body["people_count"] == 10


def test_stale_patch_does_not_create_second_active_plan(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incident = _pending(db_session, authority)
    headers = {"X-Requested-With": "fetch"}
    first = api_client.patch(
        f"/api/v1/incidents/{incident.id}/triage",
        json={"expected_version": 1, "people_count": 2},
        headers=headers,
        cookies=_cookie(authority),
    )
    assert first.status_code == 200
    stale = api_client.patch(
        f"/api/v1/incidents/{incident.id}/triage",
        json={"expected_version": 1, "people_count": 99},
        headers=headers,
        cookies=_cookie(authority),
    )
    assert stale.status_code == 409
    assert stale.json()["error"]["code"] == "STALE_VERSION"
    assert len(db_session.execute(select(Recommendation)).scalars().all()) == 1


def test_patch_validation_and_state_guards(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incident = _pending(db_session, authority)
    headers = {"X-Requested-With": "fetch"}
    invalid = api_client.patch(
        f"/api/v1/incidents/{incident.id}/triage",
        json={
            "expected_version": 1,
            "required_resources": {
                "ambulance": 11,
                "fire_truck": 0,
                "rescue_team": 0,
                "medical_team": 0,
            },
        },
        headers=headers,
        cookies=_cookie(authority),
    )
    assert invalid.status_code == 422
    incident.status = IncidentStatus.ANALYZING.value
    db_session.commit()
    state = api_client.patch(
        f"/api/v1/incidents/{incident.id}/triage",
        json={"expected_version": 1},
        headers=headers,
        cookies=_cookie(authority),
    )
    assert state.status_code == 409
    assert state.json()["error"]["code"] == "INVALID_STATE_TRANSITION"


def test_authority_list_filters_and_preserves_unknown_people(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incident = _pending(db_session, authority)
    response = api_client.get(
        "/api/v1/incidents?status=PENDING_REVIEW&hazard=FIRE", cookies=_cookie(authority)
    )
    assert response.status_code == 200
    body = response.json()
    assert body[0]["id"] == str(incident.id)
    assert body[0]["people_count"] is None


def test_authority_dispatch_reject_and_resolve_commands(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incident = _pending(db_session, authority)
    resource = db_session.execute(select(Resource)).scalar_one()
    recommendation = create_recommendation(
        db_session,
        incident_id=incident.id,
        plan={"selected_units": [{"id": str(resource.id), "call_sign": resource.call_sign}]},
        requested={"fire_truck": 1},
        rationale="Dispatch the nearby truck.",
        source="AI",
    )
    db_session.commit()
    headers = {"X-Requested-With": "fetch"}

    approved = api_client.post(
        f"/api/v1/incidents/{incident.id}/approve",
        json={"expected_version": 1, "recommendation_id": str(recommendation.id)},
        headers=headers,
        cookies=_cookie(authority),
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "DISPATCHED"
    assert db_session.get(Resource, resource.id).status == "ASSIGNED"  # type: ignore[union-attr]
    assert len(approved.json()["assigned_resources"]) == 1
    assert approved.json()["assigned_resources"][0]["call_sign"] == resource.call_sign
    assert approved.json()["assigned_resources"][0]["status"] == "ACTIVE"

    resolved = api_client.post(
        f"/api/v1/incidents/{incident.id}/resolve",
        json={"note": "Scene clear."},
        headers=headers,
        cookies=_cookie(authority),
    )
    assert resolved.status_code == 200
    assert resolved.json()["status"] == "RESOLVED"
    assert resolved.json()["resolution_note"] == "Scene clear."
    # Historical assigned resources remain visible with RELEASED status
    assert len(resolved.json()["assigned_resources"]) == 1
    assert resolved.json()["assigned_resources"][0]["call_sign"] == resource.call_sign
    assert resolved.json()["assigned_resources"][0]["status"] == "RELEASED"
    assert db_session.get(Resource, resource.id).status == "AVAILABLE"  # type: ignore[union-attr]
    # Timeline is ordered newest-first
    resolved_timeline = resolved.json()["timeline"]
    assert len(resolved_timeline) >= 2
    actions = [entry["action"] for entry in resolved_timeline]
    assert actions[0] in ("UNITS_RELEASED", "INCIDENT_RESOLVED")

    rejected = create_incident(
        db_session,
        code="INC-API-002",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
    )
    db_session.commit()
    rejection = api_client.post(
        f"/api/v1/incidents/{rejected.id}/reject",
        headers=headers,
        cookies=_cookie(authority),
    )
    assert rejection.status_code == 200
    assert rejection.json()["status"] == "REJECTED"
    assert rejection.json()["reject_reason"] is None
    assert rejection.json()["timeline"][0]["action"] == "INCIDENT_REJECTED"


def test_citizen_report_resolution_and_response_resources(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    citizen = User(
        name="Citizen",
        email="citizen-ux@example.com",
        password_hash="x",
        role=Role.CITIZEN.value,
    )
    db_session.add(citizen)
    db_session.commit()

    incident = create_incident(
        db_session,
        code="INC-CIT-001",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
    )
    report = create_report(
        db_session,
        incident_id=incident.id,
        user_id=citizen.id,
        description="Smoke coming from shop roof.",
        latitude=23.2,
        longitude=77.4,
        people_count=2,
        idempotency_key=uuid.uuid4(),
    )
    resource = create_resource(
        db_session,
        call_sign="AMB-99",
        type=ResourceType.AMBULANCE.value,
        home_base_name="Central",
        home_latitude=23.2,
        home_longitude=77.4,
    )
    db_session.commit()

    # 1. While PENDING_REVIEW: response_resources and resolution_note are None
    resp_pending = api_client.get(f"/api/v1/reports/{report.id}", cookies=_cookie(citizen))
    assert resp_pending.status_code == 200
    assert resp_pending.json()["citizen_status"] == "Under Review"
    assert resp_pending.json()["response_resources"] is None
    assert resp_pending.json()["resolution_note"] is None

    # 2. Dispatch incident: citizen receives safe aggregated resources (no call_signs or IDs)
    recommendation = create_recommendation(
        db_session,
        incident_id=incident.id,
        plan={"selected_units": [{"id": str(resource.id), "call_sign": resource.call_sign}]},
        requested={"ambulance": 1},
        rationale="Send ambulance.",
        source="AI",
    )
    db_session.commit()
    headers = {"X-Requested-With": "fetch"}
    api_client.post(
        f"/api/v1/incidents/{incident.id}/approve",
        json={"expected_version": 1, "recommendation_id": str(recommendation.id)},
        headers=headers,
        cookies=_cookie(authority),
    )

    resp_dispatched = api_client.get(f"/api/v1/reports/{report.id}", cookies=_cookie(citizen))
    assert resp_dispatched.status_code == 200
    assert resp_dispatched.json()["citizen_status"] == "Dispatched"
    assert resp_dispatched.json()["response_resources"] == {"AMBULANCE": 1}
    assert "AMB-99" not in str(resp_dispatched.json())
    assert resp_dispatched.json()["resolution_note"] is None

    # 3. Resolve incident: citizen receives resolution_note and keeps historical response_resources
    api_client.post(
        f"/api/v1/incidents/{incident.id}/resolve",
        json={"note": "Evacuation complete and area secured."},
        headers=headers,
        cookies=_cookie(authority),
    )

    resp_resolved = api_client.get(f"/api/v1/reports/{report.id}", cookies=_cookie(citizen))
    assert resp_resolved.status_code == 200
    assert resp_resolved.json()["citizen_status"] == "Resolved"
    assert resp_resolved.json()["resolution_note"] == "Evacuation complete and area secured."
    assert resp_resolved.json()["response_resources"] == {"AMBULANCE": 1}

    # 4. Rejection with reason: reject_reason exposed to citizen, no response_resources
    incident_rej = create_incident(
        db_session,
        code="INC-CIT-002",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
    )
    report_rej = create_report(
        db_session,
        incident_id=incident_rej.id,
        user_id=citizen.id,
        description="False report.",
        latitude=23.2,
        longitude=77.4,
        people_count=None,
        idempotency_key=uuid.uuid4(),
    )
    db_session.commit()
    api_client.post(
        f"/api/v1/incidents/{incident_rej.id}/reject",
        json={"reason": "False alarm confirmed by patrol."},
        headers=headers,
        cookies=_cookie(authority),
    )

    resp_rej = api_client.get(f"/api/v1/reports/{report_rej.id}", cookies=_cookie(citizen))
    assert resp_rej.status_code == 200
    assert resp_rej.json()["citizen_status"] == "Not Confirmed"
    assert resp_rej.json()["reject_reason"] == "False alarm confirmed by patrol."
    assert resp_rej.json()["resolution_note"] is None
    assert resp_rej.json()["response_resources"] is None


def test_incident_stats_endpoint(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    inc1 = create_incident(
        db_session,
        code="INC-STAT-1",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.PENDING_REVIEW.value,
        priority_level="CRITICAL",
    )
    inc2 = create_incident(
        db_session,
        code="INC-STAT-2",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.DISPATCHED.value,
        priority_level="HIGH",
    )
    inc3 = create_incident(
        db_session,
        code="INC-STAT-3",
        latitude=23.2,
        longitude=77.4,
        status=IncidentStatus.RESOLVED.value,
        priority_level="CRITICAL",
    )
    db_session.commit()

    resp = api_client.get("/api/v1/incidents/stats", cookies=_cookie(authority))
    assert resp.status_code == 200
    data = resp.json()
    assert data["active"] == 2
    assert data["critical"] == 1
    assert data["dispatched"] == 1
    assert data["resolved"] == 1


def test_authority_list_pagination_filters_and_ordering(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    incidents = []
    configs = [
        ("INC-PAGE-1", 90.0, ["FIRE"], IncidentStatus.PENDING_REVIEW.value),
        ("INC-PAGE-2", 80.0, ["FLOOD"], IncidentStatus.PENDING_REVIEW.value),
        ("INC-PAGE-3", 70.0, ["FIRE"], IncidentStatus.DISPATCHED.value),
        ("INC-PAGE-4", 60.0, ["FLOOD"], IncidentStatus.PENDING_REVIEW.value),
        ("INC-PAGE-5", 50.0, ["FIRE"], IncidentStatus.PENDING_REVIEW.value),
    ]
    for code, score, hazards, status in configs:
        inc = create_incident(
            db_session,
            code=code,
            latitude=23.2,
            longitude=77.4,
            status=status,
            hazard_types=hazards,
        )
        inc.priority_score = score
        create_report(
            db_session,
            incident_id=inc.id,
            user_id=authority.id,
            description=f"Report description for {code}",
            latitude=23.2,
            longitude=77.4,
            people_count=1,
            idempotency_key=uuid.uuid4(),
        )
        incidents.append(inc)
    db_session.commit()

    page1 = api_client.get("/api/v1/incidents?limit=2&offset=0", cookies=_cookie(authority)).json()
    assert len(page1) == 2
    assert page1[0]["code"] == "INC-PAGE-1"
    assert page1[1]["code"] == "INC-PAGE-2"
    assert page1[0]["description"] == "Report description for INC-PAGE-1"
    assert "recommendation" not in page1[0]
    assert "timeline" not in page1[0]

    page2 = api_client.get("/api/v1/incidents?limit=2&offset=2", cookies=_cookie(authority)).json()
    assert len(page2) == 2
    assert page2[0]["code"] == "INC-PAGE-3"
    assert page2[1]["code"] == "INC-PAGE-4"

    page3 = api_client.get("/api/v1/incidents?limit=2&offset=4", cookies=_cookie(authority)).json()
    assert len(page3) == 1
    assert page3[0]["code"] == "INC-PAGE-5"

    floods = api_client.get("/api/v1/incidents?hazard=FLOOD", cookies=_cookie(authority)).json()
    assert len(floods) == 2
    assert {item["code"] for item in floods} == {"INC-PAGE-2", "INC-PAGE-4"}

    dispatched = api_client.get("/api/v1/incidents?status=DISPATCHED", cookies=_cookie(authority)).json()
    assert len(dispatched) == 1
    assert dispatched[0]["code"] == "INC-PAGE-3"


def test_authority_list_query_count_does_not_scale_with_incident_count(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    for i in range(8):
        inc = create_incident(
            db_session,
            code=f"INC-SCALE-{i}",
            latitude=23.2,
            longitude=77.4,
            status=IncidentStatus.PENDING_REVIEW.value,
            hazard_types=["FIRE"],
        )
        create_report(
            db_session,
            incident_id=inc.id,
            user_id=authority.id,
            description=f"Description {i}",
            latitude=23.2,
            longitude=77.4,
            people_count=1,
            idempotency_key=uuid.uuid4(),
        )
        create_recommendation(
            db_session,
            incident_id=inc.id,
            plan={"selected_units": []},
            requested={"fire_truck": 1},
            rationale="Automated triage recommendation.",
            source="AI",
        )
    db_session.commit()

    query_count = 0

    def query_listener(conn, cursor, statement, parameters, context, executemany):
        nonlocal query_count
        # Ignore savepoint and transaction control if any
        if not statement.strip().upper().startswith(("PRAGMA", "BEGIN", "COMMIT", "ROLLBACK")):
            query_count += 1

    engine = db_session.get_bind()
    event.listen(engine, "before_cursor_execute", query_listener)
    try:
        response = api_client.get("/api/v1/incidents?limit=8", cookies=_cookie(authority))
        assert response.status_code == 200
        assert len(response.json()) == 8
        # Verifies O(1) query complexity: 1 auth lookup + 1 joinedload incident query
        assert query_count <= 2
    finally:
        event.remove(engine, "before_cursor_execute", query_listener)


def test_authority_incident_detail_preserves_full_modal_fields(
    api_client: TestClient, db_session: Session, authority: User
) -> None:
    from app.modules.ai.models import AIAnalysis

    inc = _pending(db_session, authority, code="INC-DETAIL-001")
    resource = db_session.execute(select(Resource)).scalar_one()
    create_recommendation(
        db_session,
        incident_id=inc.id,
        plan={"selected_units": [{"id": str(resource.id), "call_sign": resource.call_sign}]},
        requested={"fire_truck": 1},
        rationale="Detailed action plan.",
        source="AI",
    )
    analysis = AIAnalysis(
        incident_id=inc.id,
        status="SUCCESS",
        provider="gemini",
        model="gemini-1.5-flash",
        prompt_version="1.0",
        input_snapshot={},
        output={},
    )
    db_session.add(analysis)
    db_session.commit()

    detail_resp = api_client.get(f"/api/v1/incidents/{inc.id}", cookies=_cookie(authority))
    assert detail_resp.status_code == 200
    detail = detail_resp.json()

    assert detail["id"] == str(inc.id)
    assert detail["code"] == "INC-DETAIL-001"
    assert detail["status"] == IncidentStatus.PENDING_REVIEW.value
    assert detail["recommendation"] is not None
    assert detail["recommendation"]["rationale"] == "Detailed action plan."
    assert "timeline" in detail
    assert "assigned_resources" in detail
    assert detail["analysis_status"] == "SUCCESS"


