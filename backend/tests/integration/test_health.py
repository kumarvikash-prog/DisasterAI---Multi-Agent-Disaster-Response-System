"""Integration tests for the health endpoints.

Tests:
  1. GET /api/v1/health returns 200 WITHOUT opening a database session.
  2. Unknown API route returns the standard error envelope.
  3. POST without X-Requested-With: fetch returns 403 CSRF_HEADER_MISSING.
  4. B7: A background task attached to a response runs after the response when
     BaseHTTPMiddleware is in use (known failure mode in some Starlette versions).
"""

from __future__ import annotations

import threading
from unittest.mock import patch

from fastapi.testclient import TestClient
from starlette.background import BackgroundTask
from starlette.requests import Request
from starlette.responses import JSONResponse


def test_health_returns_200(client: TestClient) -> None:
    """Health endpoint must respond 200 and include 'status': 'ok'."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert "timestamp" in body


def test_response_security_headers(client: TestClient) -> None:
    """Responses must carry security headers including strict-origin-when-cross-origin."""
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.headers.get("x-content-type-options") == "nosniff"
    assert response.headers.get("x-frame-options") == "DENY"
    assert response.headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert "x-request-id" in response.headers


def test_health_head_returns_200(client: TestClient) -> None:
    """HEAD /api/v1/health must respond 200 without opening a database session (UptimeRobot)."""
    with patch("app.core.db.SessionLocal") as mock_session_factory:
        response = client.head("/api/v1/health")
        assert response.status_code == 200
        mock_session_factory.assert_not_called()


def test_health_does_not_open_database_session(client: TestClient) -> None:
    """The liveness probe must NEVER open a database session.

    This keeps Neon asleep and ensures the endpoint works even when the DB is down.
    """
    with patch("app.core.db.SessionLocal") as mock_session_factory:
        response = client.get("/api/v1/health")
        assert response.status_code == 200
        mock_session_factory.assert_not_called()


def test_unknown_route_returns_standard_error_envelope(client: TestClient) -> None:
    """Routes not registered must return 404 wrapped in the standard error envelope."""
    response = client.get("/api/v1/this-route-does-not-exist")
    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["message"] == "Not found."
    assert body["error"]["details"] == {}
    assert "request_id" in body["error"]
    assert response.headers.get("x-request-id") == body["error"]["request_id"]


def test_unknown_api_v1_nope_returns_standard_error_envelope(client: TestClient) -> None:
    """GET /api/v1/nope must return 404 with §5.5 standard error envelope."""
    response = client.get("/api/v1/nope")
    assert response.status_code == 404
    body = response.json()
    assert "error" in body
    assert body["error"]["code"] == "NOT_FOUND"
    assert body["error"]["message"] == "Not found."
    assert body["error"]["details"] == {}
    assert "request_id" in body["error"]
    assert response.headers.get("x-request-id") == body["error"]["request_id"]


def test_post_without_csrf_header_returns_403(client: TestClient) -> None:
    """Every non-GET request without X-Requested-With: fetch must return 403."""
    # /health POST doesn't exist, but CSRF check runs first
    response = client.post("/api/v1/health", json={})
    assert response.status_code == 403
    body = response.json()
    assert body["error"]["code"] == "CSRF_HEADER_MISSING"


def test_post_with_csrf_header_passes_csrf_check(client: TestClient) -> None:
    """With CSRF header present, request passes CSRF gate (may fail for other reasons)."""
    response = client.post(
        "/api/v1/health",
        json={},
        headers={"X-Requested-With": "fetch"},
    )
    # The route doesn't exist (405 or 404) but CSRF check passed, so NOT 403
    assert response.status_code != 403


def test_request_id_header_present(client: TestClient) -> None:
    """Every response must include the X-Request-ID header."""
    response = client.get("/api/v1/health")
    assert "x-request-id" in response.headers


def test_background_task_runs_through_base_http_middleware() -> None:
    """B7: BackgroundTasks must complete after the response when BaseHTTPMiddleware is used.

    BaseHTTPMiddleware has a known issue in some Starlette versions where background
    tasks are swallowed. This test proves our current setup is unaffected.
    """
    from app.main import create_app

    completed: list[str] = []
    lock = threading.Lock()

    test_app = create_app()

    # All types used in the route signature must be importable at module scope
    # (they are — Request and JSONResponse are imported at the top of this file).
    @test_app.get("/api/v1/_test/bg")
    def _endpoint_with_background(request: Request) -> JSONResponse:
        def _task() -> None:
            with lock:
                completed.append("done")

        return JSONResponse({"status": "scheduled"}, background=BackgroundTask(_task))

    with TestClient(test_app) as c:
        response = c.get("/api/v1/_test/bg")

    assert response.status_code == 200
    assert response.json()["status"] == "scheduled"
    assert completed == ["done"], (
        "BackgroundTask did not run — BaseHTTPMiddleware may be swallowing background tasks. "
        "Rewrite as a pure ASGI middleware if this assertion fails."
    )
