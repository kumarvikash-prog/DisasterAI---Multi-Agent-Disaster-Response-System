"""Modules package: assembles all module routers into a single API router."""

from __future__ import annotations

from fastapi import APIRouter

from app.modules.auth.router import router as auth_router
from app.modules.health import router as health_router
from app.modules.hospitals.router import router as hospitals_router
from app.modules.incidents.authority_router import router as incidents_router
from app.modules.incidents.router import router as reports_router
from app.modules.resources.router import router as resources_router

api_router = APIRouter()

# ── Health (always first — no auth, no DB for /health) ───────────────────────
api_router.include_router(health_router, tags=["health"])

# ── Auth (M1.1) ───────────────────────────────────────────────────────────────
api_router.include_router(auth_router, prefix="/auth", tags=["auth"])

# ── Phase 1 module routers ───────────────────────────────────────────────────
api_router.include_router(resources_router, prefix="/resources", tags=["resources"])
api_router.include_router(hospitals_router, prefix="/hospitals", tags=["hospitals"])
api_router.include_router(reports_router, prefix="/reports", tags=["reports"])
api_router.include_router(incidents_router, prefix="/incidents", tags=["incidents"])
