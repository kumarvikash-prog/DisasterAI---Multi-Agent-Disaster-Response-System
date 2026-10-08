"""Pydantic schemas for the resources module.

Used for request validation and API responses.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.shared.enums import ResourceStatus, ResourceType


class ResourcePublic(BaseModel):
    """Public representation of an emergency resource."""

    id: uuid.UUID
    type: ResourceType
    call_sign: str
    home_base_name: str
    home_latitude: float
    home_longitude: float
    status: ResourceStatus
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ResourceTypeCount(BaseModel):
    """Aggregate counts for a single resource type."""

    type: ResourceType
    total: int
    available: int
    assigned: int
    needed: int = 0


class ResourceSummaryResponse(BaseModel):
    """Overall inventory and availability breakdown by resource type."""

    types: list[ResourceTypeCount]
    total_units: int
    total_available: int
    total_assigned: int
    total_needed: int = 0
