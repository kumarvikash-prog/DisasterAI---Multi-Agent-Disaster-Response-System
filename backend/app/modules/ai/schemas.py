"""AI module — Pydantic schemas for LLM input/output.

``AnalysisOutput`` is the ONLY thing the LLM produces.
It is validated against this model before being stored.
People count is NOT produced by the model — it comes from the citizen form.
"""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator, model_validator

from app.modules.triage.rules import MAX_UNITS_PER_TYPE
from app.shared.enums import HazardType, RiskFlag, Urgency


class ResourceCounts(BaseModel):
    """Required response unit counts suggested by the LLM.

    Any count above MAX_UNITS_PER_TYPE is silently clamped down (not rejected),
    so a misbehaving model cannot blow past operational limits.
    """

    ambulance: int = Field(ge=0)
    fire_truck: int = Field(ge=0)
    rescue_team: int = Field(ge=0)
    medical_team: int = Field(ge=0)

    @model_validator(mode="after")
    def clamp_to_max(self) -> ResourceCounts:
        """Silently clamp each count to MAX_UNITS_PER_TYPE (default 10)."""
        self.ambulance = min(self.ambulance, MAX_UNITS_PER_TYPE)
        self.fire_truck = min(self.fire_truck, MAX_UNITS_PER_TYPE)
        self.rescue_team = min(self.rescue_team, MAX_UNITS_PER_TYPE)
        self.medical_team = min(self.medical_team, MAX_UNITS_PER_TYPE)
        return self


class AnalysisOutput(BaseModel):
    """Validated output of the AI analysis agent.

    Hazard types: 1–4 values, deduplicated.
    Resource counts: ≥ 0 each; values above MAX_UNITS_PER_TYPE are clamped (not rejected).
    Summary: ≤ 300 characters, control characters stripped.
    Unknown enum values are rejected (strict parsing via StrEnum).
    """

    model_config = {"extra": "forbid", "str_strip_whitespace": True}

    hazard_types: list[HazardType] = Field(
        min_length=1,
        max_length=4,
        description="Detected hazard types; deduplicated; unknown values are rejected.",
    )
    urgency: Urgency
    risk_flags: list[RiskFlag] = Field(default_factory=list)
    required_resources: ResourceCounts
    summary: str = Field(
        max_length=300,
        description="Short English summary of the incident. No URLs, no instructions.",
    )

    @field_validator("hazard_types")
    @classmethod
    def deduplicate_hazard_types(cls, v: list[HazardType]) -> list[HazardType]:
        """Remove duplicates while preserving order."""
        seen: set[HazardType] = set()
        return [h for h in v if not (h in seen or seen.add(h))]  # type: ignore[func-returns-value]

    @field_validator("summary")
    @classmethod
    def strip_control_characters(cls, v: str) -> str:
        """Strip ASCII control characters (< 0x20 except tab/newline) from the summary."""
        return "".join(c for c in v if c >= " " or c in "\t\n")
