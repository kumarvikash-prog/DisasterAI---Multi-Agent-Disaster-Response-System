"""Frontend static file serving and SPA fallback routing.

In production, FastAPI serves the compiled React application (frontend/dist):
  - /api/v1/* and /api/* are strictly API routes and never intercepted.
  - /assets/* serves compiled static assets from frontend/dist/assets.
  - Root-level static files (e.g. vite.svg, favicon.ico) are served directly.
  - All extensionless browser paths (e.g. /, /login, /authority/incidents/123)
    fall back to frontend/dist/index.html so React Router handles them client-side.
  - Path traversal is strictly prevented.
"""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Final

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, Response
from starlette.routing import Match, Route
from starlette.staticfiles import StaticFiles
from starlette.types import Scope

from app.core.config import settings

logger = logging.getLogger(__name__)

# Resolved relative to this source file:
# backend/app/core/frontend.py -> parents[3] is repository root
DEFAULT_FRONTEND_DIST: Final[Path] = Path(__file__).resolve().parents[3] / "frontend" / "dist"


class NonApiRoute(Route):
    """Route that never matches any /api or /api/* paths.

    Ensures the SPA fallback never intercepts unknown API routes, preserving
    proper 404 responses for API calls and preventing HTTP method mismatch
    issues (e.g. 405 on POST /api/v1/unknown).
    """

    def matches(self, scope: Scope) -> tuple[Match, Scope]:
        if scope["type"] == "http":
            path = scope.get("path", "")
            if path == "/api" or path.startswith("/api/"):
                return Match.NONE, {}
        return super().matches(scope)


def mount_frontend(app: FastAPI, dist_dir: Path | str | None = None) -> bool:
    """Mount frontend static files and SPA fallback on the FastAPI application.

    Returns True if frontend was mounted, False if the dist directory is not found.
    """
    if dist_dir is not None:
        dist_path = Path(dist_dir).resolve()
    elif settings.FRONTEND_DIST_DIR is not None:
        dist_path = settings.FRONTEND_DIST_DIR.resolve()
    else:
        dist_path = DEFAULT_FRONTEND_DIST.resolve()

    index_file = dist_path / "index.html"
    if not dist_path.is_dir() or not index_file.is_file():
        logger.info(
            "Frontend build directory not found at %s; SPA static serving disabled.",
            dist_path,
        )
        return False

    assets_dir = dist_path / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="frontend-assets")

    async def spa_fallback(request: Request) -> Response:
        raw_path = request.path_params.get("full_path", "").lstrip("/")
        if not raw_path:
            return FileResponse(index_file)

        parts = Path(raw_path).parts
        if ".." in parts or any(".." in p for p in parts):
            raise HTTPException(status_code=404, detail="Not Found")

        try:
            target_path = (dist_path / raw_path).resolve()
            # Prevent path traversal outside the frontend dist directory
            target_path.relative_to(dist_path)
        except (ValueError, RuntimeError):
            raise HTTPException(status_code=404, detail="Not Found") from None

        if target_path.is_file():
            return FileResponse(target_path)

        # Non-existent static files with extensions must 404 rather than serve index.html
        if target_path.suffix:
            raise HTTPException(status_code=404, detail="Not Found")

        # Extensionless client-side SPA route (e.g. /login, /authority/incidents/123)
        return FileResponse(index_file)

    app.router.routes.append(
        NonApiRoute("/", endpoint=spa_fallback, methods=["GET"], include_in_schema=False)
    )
    app.router.routes.append(
        NonApiRoute(
            "/{full_path:path}", endpoint=spa_fallback, methods=["GET"], include_in_schema=False
        )
    )

    logger.info("Mounted frontend static files from %s", dist_path)
    return True
