"""FastAPI application factory.

Creates and configures the FastAPI app instance:
  - JSON structured logging
  - Middleware (request-id, CSRF, body-size, security headers)
  - Exception handlers (AppError, validation, CSRF, 500 catch-all)
  - API router mounted at /api/v1
  - Health endpoints
  - Spike router (only when FEATURE_SPIKE=true; removed after Phase 0)
  - Production React SPA serving from frontend/dist (assets + index.html fallback)
"""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.errors import (
    AppError,
    CsrfHeaderMissingError,
    app_error_handler,
    csrf_error_handler,
    http_exception_handler,
    unhandled_exception_handler,
    validation_error_handler,
)
from app.core.frontend import mount_frontend
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.modules import api_router


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Application lifespan hook.

    Startup: configure logging, run startup sweep (added in M1.4).
    Shutdown: nothing to clean up for a sync app.
    """
    configure_logging(level="DEBUG" if settings.ENV == "development" else "INFO")
    # TODO(M1.4): run workflow.sweep.sweep_stuck_incidents() here
    yield


def create_app(frontend_dist_dir: Path | str | None = None) -> FastAPI:
    """Construct and return the FastAPI application.

    Separating creation from the module-level scope allows importing the factory
    in tests without side effects.
    """
    # Docs are served only outside production (A6 / §3.4)
    _docs_url = "/api/v1/docs" if settings.docs_enabled else None
    _redoc_url = "/api/v1/redoc" if settings.docs_enabled else None
    _openapi_url = "/api/v1/openapi.json"  # always available for gen:api

    app = FastAPI(
        title="DisasterAI",
        description=(
            "Multi-Agent Disaster Response System API. "
            "Citizens report emergencies; AI analyses and prioritises; "
            "authority reviews and dispatches."
        ),
        version="0.0.1",
        docs_url=_docs_url,
        redoc_url=_redoc_url,
        openapi_url=_openapi_url,
        lifespan=_lifespan,
    )

    # ── Middleware ────────────────────────────────────────────────────────────
    app.add_middleware(RequestContextMiddleware)

    # ── Exception handlers ────────────────────────────────────────────────────
    app.add_exception_handler(AppError, app_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(RequestValidationError, validation_error_handler)  # type: ignore[arg-type]
    app.add_exception_handler(StarletteHTTPException, http_exception_handler)  # type: ignore[arg-type]
    app.add_exception_handler(CsrfHeaderMissingError, csrf_error_handler)
    app.add_exception_handler(Exception, unhandled_exception_handler)

    # ── API router ────────────────────────────────────────────────────────────
    app.include_router(api_router, prefix="/api/v1")

    # ── Spike router (Phase 0 only; delete after §11.8) ──────────────────────
    if settings.FEATURE_SPIKE:
        from app.modules.spike import spike_router  # noqa: PLC0415

        app.include_router(spike_router, prefix="/api/v1")

    # ── Frontend static serving (when production build exists) ───────────────
    mount_frontend(app, dist_dir=frontend_dist_dir)

    return app


# Module-level app instance used by uvicorn: ``uvicorn app.main:app``
app = create_app()
