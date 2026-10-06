"""Geo utility shim re-exporting haversine_km from app.modules.triage.geo."""

from __future__ import annotations

from app.modules.triage.geo import haversine_km

__all__ = ["haversine_km"]
