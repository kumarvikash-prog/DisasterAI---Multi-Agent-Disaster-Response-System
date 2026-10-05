"""Spike router — Phase 0 deployment verification endpoints (§11.8).

Mounted ONLY when FEATURE_SPIKE=true. Delete this file and its import in main.py
after the cookie round-trip spike is verified.

Endpoints:
  POST /api/v1/_spike/set-cookie  — sets a test cookie
  GET  /api/v1/_spike/whoami      — echoes the test cookie back
"""

from __future__ import annotations

from fastapi import APIRouter, Cookie, Response

from app.core.config import settings

spike_router = APIRouter(prefix="/_spike", tags=["spike"])

_SPIKE_COOKIE_NAME = "spike_test"


@spike_router.post("/set-cookie", summary="[Spike] Set a test cookie")
def set_spike_cookie(response: Response) -> dict[str, str]:
    """Set a test HttpOnly cookie to verify same-origin cookie round-trip in deployment."""
    response.set_cookie(
        key=_SPIKE_COOKIE_NAME,
        value="hello-from-backend",
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite="lax",
        path="/api",
    )
    return {"status": "cookie set", "cookie_name": _SPIKE_COOKIE_NAME}


@spike_router.get("/whoami", summary="[Spike] Read back the test cookie")
def whoami(
    spike_test: str | None = Cookie(default=None, alias=_SPIKE_COOKIE_NAME),
) -> dict[str, str | None]:
    """Return the test cookie value — proves the browser sent it back on same-origin requests."""
    return {"spike_test_cookie": spike_test}
