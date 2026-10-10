"""Pydantic schemas for the incidents and citizen reporting module."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field, field_validator, model_validator

from app.shared.enums import HazardType, PriorityLevel, RiskFlag, Urgency


class ReportCreate(BaseModel):
    """POST /reports request body."""

    model_config = {"extra": "forbid"}

    description: str = Field(..., description="Report description (10-2000 chars after trimming)")
    latitude: float = Field(..., ge=-90.0, le=90.0, description="Latitude between -90 and 90")
    longitude: float = Field(..., ge=-180.0, le=180.0, description="Longitude between -180 and 180")
    people_count: int | None = Field(
        default=None,
        description="Optional people affected (0 to 100,000). None if blank, preserved if 0.",
    )
    location_text: str | None = Field(
        default=None,
        max_length=300,
        description="Optional human-readable landmark or address.",
    )

    @field_validator("description")
    @classmethod
    def validate_description(cls, v: str) -> str:
        trimmed = v.strip()
        if len(trimmed) < 10:
            raise ValueError("Description must be at least 10 characters (excluding whitespace).")
        if len(trimmed) > 2000:
            raise ValueError("Description must not exceed 2000 characters.")
        return trimmed

    @field_validator("people_count", mode="before")
    @classmethod
    def validate_people_count(cls, v: Any) -> int | None:
        if v is None or v == "":
            return None
        if isinstance(v, float) and not v.is_integer():
            raise ValueError("People count must be an integer, not a decimal.")
        if isinstance(v, str) and "." in v:
            raise ValueError("People count must be an integer, not a decimal.")
        try:
            val = int(v)
        except (ValueError, TypeError):
            raise ValueError("People count must be an integer.") from None

        if val < 0 or val > 100_000:
            raise ValueError("People count must be between 0 and 100,000.")
        return val


class ReportResponse(BaseModel):
    """Citizen-visible report representation with incident linkage."""

    id: uuid.UUID
    incident_id: uuid.UUID
    incident_code: str
    status: str
    citizen_status: str
    reject_reason: str | None = None
    resolution_note: str | None = None
    response_resources: dict[str, int] | None = None
    description: str
    people_count: int | None = None
    latitude: float
    longitude: float
    location_text: str | None = None
    created_at: datetime

    model_config = {"from_attributes": True}


class AuthorityAssignedResourceResponse(BaseModel):
    """Resource assigned to an incident, safe for operational review."""

    id: uuid.UUID
    call_sign: str
    type: str
    status: str

    model_config = {"from_attributes": True}


class AuthorityIncidentListItemResponse(BaseModel):
    """Safe analysis data needed by the authority incident queue table."""

    id: uuid.UUID
    code: str
    status: str
    hazard_types: list[str]
    urgency: str | None
    risk_flags: list[str]
    required_resources: dict[str, int]
    summary: str | None
    description: str | None = None
    people_count: int | None
    location_text: str | None
    latitude: float
    longitude: float
    needs_manual_review: bool
    analysis_attempts: int
    created_at: datetime
    priority_score: int | None = None
    priority_level: str | None = None
    priority_override_level: str | None = None
    priority_override_reason: str | None = None
    effective_priority_level: str | None = None
    version: int = 1
    destination_hospital_id: uuid.UUID | None = None
    reject_reason: str | None = None
    resolution_note: str | None = None

    model_config = {"from_attributes": True}


class AuthorityRecommendationResponse(BaseModel):
    """Current advisory recommendation safe for authority review."""

    id: uuid.UUID
    status: str
    requested: dict[str, int]
    selected_units: list[dict[str, Any]]
    shortfalls: dict[str, int]
    warnings: list[str]
    hospital: dict[str, Any] | None
    rationale: str
    source: str
    created_at: datetime


class AuthorityTimelineEntry(BaseModel):
    """Safe append-only audit data presented to an authority in time order."""

    action: str
    actor_type: str
    occurred_at: datetime
    details: dict[str, Any]


class AuthorityIncidentResponse(AuthorityIncidentListItemResponse):
    """Safe analysis data needed by the authority incident detail view."""

    recommendation: AuthorityRecommendationResponse | None = None
    analysis_status: str | None = None
    assigned_resources: list[AuthorityAssignedResourceResponse] = Field(default_factory=list)
    timeline: list[AuthorityTimelineEntry] = Field(default_factory=list)



class TriageResourceCounts(BaseModel):
    """Strict authority-entered counts; unlike AI input, invalid values are rejected."""

    model_config = {"extra": "forbid"}

    ambulance: int = Field(ge=0, le=10)
    fire_truck: int = Field(ge=0, le=10)
    rescue_team: int = Field(ge=0, le=10)
    medical_team: int = Field(ge=0, le=10)


class TriageUpdate(BaseModel):
    """Authority edit request, guarded by an explicit optimistic-lock version."""

    model_config = {"extra": "forbid"}

    expected_version: int = Field(ge=1)
    people_count: int | None = Field(default=None, ge=0, le=100_000)
    hazard_types: list[HazardType] | None = None
    urgency: Urgency | None = None
    risk_flags: list[RiskFlag] | None = None
    required_resources: TriageResourceCounts | None = None
    priority_override_level: PriorityLevel | None = None
    priority_override_reason: str | None = Field(default=None, max_length=300)

    @model_validator(mode="after")
    def validate_override_reason(self) -> TriageUpdate:
        if self.priority_override_level is not None:
            if self.priority_override_reason is None or not self.priority_override_reason.strip():
                raise ValueError("priority_override_reason is required when overriding priority.")
        return self


class ApproveIncidentRequest(BaseModel):
    """Authority confirmation of a specific active recommendation version."""

    model_config = {"extra": "forbid"}

    expected_version: int = Field(ge=1)
    recommendation_id: uuid.UUID


class RejectIncidentRequest(BaseModel):
    """Optional plain-text authority reason for rejecting a report."""

    model_config = {"extra": "forbid"}

    reason: str | None = Field(default=None, max_length=300)


class ResolveIncidentRequest(BaseModel):
    """Optional plain-text authority note when resolving a dispatched incident."""

    model_config = {"extra": "forbid"}

    note: str | None = Field(default=None, max_length=500)


class IncidentStatsResponse(BaseModel):
    """Aggregate incident counts for the authority dashboard.

    active   = PENDING_REVIEW + DISPATCHED
    critical = effective priority CRITICAL across non-terminal statuses
    """

    active: int
    critical: int
    dispatched: int
    resolved: int
