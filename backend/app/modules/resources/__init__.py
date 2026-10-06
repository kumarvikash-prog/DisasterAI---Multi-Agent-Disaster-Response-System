"""Resources module public API."""

from __future__ import annotations

from app.modules.resources.models import Resource
from app.modules.resources.router import router
from app.modules.resources.schemas import (
    ResourcePublic,
    ResourceSummaryResponse,
    ResourceTypeCount,
)

__all__ = [
    "Resource",
    "ResourcePublic",
    "ResourceSummaryResponse",
    "ResourceTypeCount",
    "router",
]
