"""Pydantic schemas for the hospitals module.

Used for hospital inventory display and capacity updates.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class HospitalPublic(BaseModel):
    """Public representation of a hospital facility and its capacity."""

    id: uuid.UUID
    name: str
    latitude: float
    longitude: float
    total_beds: int
    available_beds: int
    icu_total: int
    icu_available: int
    updated_at: datetime
    updated_by: uuid.UUID | None

    model_config = ConfigDict(from_attributes=True)


class HospitalAvailabilityUpdate(BaseModel):
    """Payload for updating hospital bed and ICU capacity."""

    total_beds: int = Field(..., ge=0, description="Total standard bed capacity")
    available_beds: int = Field(..., ge=0, description="Available standard bed count")
    icu_total: int = Field(..., ge=0, description="Total ICU bed capacity")
    icu_available: int = Field(..., ge=0, description="Available ICU bed count")
    expected_updated_at: datetime | None = Field(
        default=None,
        description="Timestamp for optimistic concurrency control",
    )

    model_config = ConfigDict(extra="forbid")

    @model_validator(mode="after")
    def validate_capacity_bounds(self) -> HospitalAvailabilityUpdate:
        if self.available_beds > self.total_beds:
            raise ValueError(
                f"available_beds ({self.available_beds}) cannot exceed "
                f"total_beds ({self.total_beds})."
            )
        if self.icu_available > self.icu_total:
            raise ValueError(
                f"icu_available ({self.icu_available}) cannot exceed "
                f"icu_total ({self.icu_total})."
            )
        return self
