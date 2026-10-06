"""Triage package shim re-exporting modules.triage."""

from __future__ import annotations

from app.modules.triage.geo import haversine_km

__all__ = ["haversine_km"]
