"""Integration tests for frontend static serving and SPA routing.

Validates the single Render Web Service architecture:
  1. /api/v1/health returns API JSON.
  2. Unknown API routes (/api/v1/*, /api/*) return 404 and are NEVER intercepted by SPA.
  3. / returns index.html when frontend build exists.
  4. SPA routes (/login, /authority/incidents/123) return index.html.
  5. Static assets under /assets/* return file contents or 404 on missing assets.
  6. Root static files return file contents or 404 on missing assets with extensions.
  7. Path traversal attempts cannot escape the frontend build directory.
  8. Missing frontend build directory degrades gracefully without crashing the app.
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def mock_dist(tmp_path: Path) -> Path:
    """Create a temporary mock frontend build directory for isolated testing."""
    dist_dir = tmp_path / "frontend_dist"
    dist_dir.mkdir()

    index_html = dist_dir / "index.html"
    index_html.write_text(
        "<!DOCTYPE html><html><head><title>DisasterAI</title></head>"
        "<body><div id='root'>Mock React App</div></body></html>"
    )

    vite_svg = dist_dir / "vite.svg"
    vite_svg.write_text("<svg xmlns='http://www.w3.org/2000/svg'><text>vite</text></svg>")

    assets_dir = dist_dir / "assets"
    assets_dir.mkdir()
    app_js = assets_dir / "index-mock.js"
    app_js.write_text("console.log('mock frontend bundle');")

    return dist_dir


@pytest.fixture
def mock_client(mock_dist: Path) -> TestClient:
    """Return a TestClient configured with the mock frontend build directory."""
    app = create_app(frontend_dist_dir=mock_dist)
    return TestClient(app, raise_server_exceptions=False)


def test_health_still_returns_api_json(mock_client: TestClient) -> None:
    """API health check must always return JSON and never be intercepted by SPA fallback."""
    response = mock_client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert "timestamp" in data


def test_unknown_api_routes_do_not_return_index_html(mock_client: TestClient) -> None:
    """CRITICAL: Missing /api/v1/* endpoints must 404 and NEVER return index.html."""
    response = mock_client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert "<!DOCTYPE html>" not in response.text
    assert "Mock React App" not in response.text
    assert response.json()["error"]["code"] == "NOT_FOUND"

    # Specific check for /api/v1/nope
    nope_response = mock_client.get("/api/v1/nope")
    assert nope_response.status_code == 404
    assert "<!DOCTYPE html>" not in nope_response.text
    assert nope_response.json()["error"]["code"] == "NOT_FOUND"
    assert nope_response.json()["error"]["message"] == "Not found."

    # Non-GET to missing API route must also 404 (not 405 from SPA catch-all)
    post_response = mock_client.post(
        "/api/v1/does-not-exist",
        json={},
        headers={"X-Requested-With": "fetch"},
    )
    assert post_response.status_code == 404
    assert "<!DOCTYPE html>" not in post_response.text
    assert post_response.json()["error"]["code"] == "NOT_FOUND"

    # Root /api route must also not return index.html
    api_root_response = mock_client.get("/api/unknown")
    assert api_root_response.status_code == 404
    assert "<!DOCTYPE html>" not in api_root_response.text
    assert api_root_response.json()["error"]["code"] == "NOT_FOUND"


def test_root_returns_index_html(mock_client: TestClient) -> None:
    """GET / must return the React index.html with appropriate security headers."""
    response = mock_client.get("/")
    assert response.status_code == 200
    assert "text/html" in response.headers.get("content-type", "")
    assert "Mock React App" in response.text
    assert response.headers.get("referrer-policy") == "strict-origin-when-cross-origin"


@pytest.mark.parametrize(
    "route",
    [
        "/login",
        "/register",
        "/citizen/report",
        "/authority",
        "/authority/incidents",
        "/authority/incidents/123",
        "/nested/spa/deep/link",
    ],
)
def test_spa_browser_routes_return_index_html(mock_client: TestClient, route: str) -> None:
    """Client-side browser routes must return index.html so React Router takes over."""
    response = mock_client.get(route)
    assert response.status_code == 200
    assert "text/html" in response.headers.get("content-type", "")
    assert "Mock React App" in response.text


def test_static_asset_served(mock_client: TestClient) -> None:
    """Static assets under /assets/* must be served directly."""
    response = mock_client.get("/assets/index-mock.js")
    assert response.status_code == 200
    assert "mock frontend bundle" in response.text

    # Missing assets must return 404, not index.html
    missing = mock_client.get("/assets/missing-asset.js")
    assert missing.status_code == 404
    assert "Mock React App" not in missing.text


def test_root_static_file_served(mock_client: TestClient) -> None:
    """Existing root static files (e.g. vite.svg, favicon.ico) must be served directly."""
    response = mock_client.get("/vite.svg")
    assert response.status_code == 200
    assert "<svg" in response.text

    # Missing static files with extensions must 404, not return HTML
    missing = mock_client.get("/missing-favicon.ico")
    assert missing.status_code == 404
    assert "Mock React App" not in missing.text


def test_path_traversal_cannot_escape_dist(mock_client: TestClient) -> None:
    """Path traversal attempts must fail with 404 and never leak files outside frontend/dist."""
    # Encoded path traversal attempts must be rejected with 404
    encoded_traversals = [
        "/%2e%2e/%2e%2e/etc/passwd",
        "/%2e%2e/backend/app/main.py",
        "/assets/%2e%2e/%2e%2e/etc/passwd",
    ]
    for path in encoded_traversals:
        response = mock_client.get(path)
        assert response.status_code == 404
        assert "root:" not in response.text
        assert "create_app" not in response.text

    # Requesting system paths must never leak external file contents
    system_paths = ["/etc/passwd", "/../../etc/passwd"]
    for path in system_paths:
        response = mock_client.get(path)
        assert "root:" not in response.text


def test_frontend_disabled_gracefully_when_dist_missing(tmp_path: Path) -> None:
    """When frontend dist directory does not exist, app still starts and handles API requests."""
    empty_dist = tmp_path / "does_not_exist"
    app = create_app(frontend_dist_dir=empty_dist)
    client = TestClient(app, raise_server_exceptions=False)

    # API endpoints must work normally
    health_resp = client.get("/api/v1/health")
    assert health_resp.status_code == 200
    assert health_resp.json()["status"] == "ok"

    # Root route returns 404 since no frontend is mounted
    root_resp = client.get("/")
    assert root_resp.status_code == 404
