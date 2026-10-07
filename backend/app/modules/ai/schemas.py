"""AI module — Pydantic schemas for LLM input/output.

``AnalysisOutput`` is the ONLY thing the LLM produces.
It is validated against this model before being stored.
People count is NOT produced by the model — it comes from the citizen form.
"""

from __future__ import annotations

import re

from pydantic import BaseModel, Field, StrictInt, field_validator, model_validator

from app.core.config import settings
from app.shared.enums import HazardType, RiskFlag, Urgency

_URL_PATTERN = re.compile(r"(?:https?://|www\.)", re.IGNORECASE)
_INSTRUCTION_PATTERN = re.compile(
    r"\b(?:ignore|disregard|follow|obey|dispatch|evacuate|click|send)\b.*\b"
    r"(?:instruction|command|order|everything|all units)\b",
    re.IGNORECASE,
)


class ResourceCounts(BaseModel):
    """Required response unit counts suggested by the LLM.

    Any count above MAX_UNITS_PER_TYPE is silently clamped down (not rejected),
    so a misbehaving model cannot blow past operational limits.
    """

    ambulance: StrictInt = Field(ge=0)
    fire_truck: StrictInt = Field(ge=0)
    rescue_team: StrictInt = Field(ge=0)
    medical_team: StrictInt = Field(ge=0)

    @model_validator(mode="after")
    def clamp_to_max(self) -> ResourceCounts:
        """Silently clamp each count to the configured safe maximum."""
        maximum = settings.MAX_UNITS_PER_TYPE
        self.ambulance = min(self.ambulance, maximum)
        self.fire_truck = min(self.fire_truck, maximum)
        self.rescue_team = min(self.rescue_team, maximum)
        self.medical_team = min(self.medical_team, maximum)
        return self


class AnalysisOutput(BaseModel):
    """Validated output of the AI analysis agent.

    Hazard types: 1–4 values, deduplicated.
    Resource counts: ≥ 0 each; values above the configured maximum are clamped.
    Summary: ≤ 300 characters, English plain text without URLs or instructions.
    Unknown enum values are rejected (strict parsing via StrEnum).
    """

    model_config = {"extra": "forbid", "str_strip_whitespace": True}

    hazard_types: list[HazardType] = Field(
        min_length=1,
        max_length=4,
        description="Detected hazard types; deduplicated; unknown values are rejected.",
    )
    urgency: Urgency
    risk_flags: list[RiskFlag]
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
        cleaned = "".join(c for c in v if c >= " ").strip()
        if not cleaned:
            raise ValueError("summary must not be empty")
        if _URL_PATTERN.search(cleaned):
            raise ValueError("summary must not contain URLs")
        if _INSTRUCTION_PATTERN.search(cleaned):
            raise ValueError("summary must not contain instructions")
        if not cleaned.isascii():
            raise ValueError("summary must be English plain text")
        return cleaned
