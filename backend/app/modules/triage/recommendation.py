"""Composition of pure M1.5 triage decisions into a persistence-ready result."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from enum import StrEnum
from typing import TypeVar

from app.modules.triage.allocation import (
    AllocationPlan,
    AvailableHospital,
    AvailableUnit,
    compute_allocation,
)
from app.modules.triage.priority import compute_priority_score, score_to_level
from app.modules.triage.rules import fallback_required_resources, normalize_required_resources
from app.shared.enums import HazardType, PriorityLevel, ResourceType, RiskFlag, Urgency

EnumT = TypeVar("EnumT", bound=StrEnum)


class RecommendationSource(StrEnum):
    """The provenance of a plan; persistence is deliberately deferred to Part 2."""

    AI = "AI"
    MANUAL_EDIT = "MANUAL_EDIT"


@dataclass(frozen=True)
class TriageInput:
    """Plain-data snapshot required by the deterministic triage engine."""

    latitude: float
    longitude: float
    people_count: int | None
    hazard_types: Sequence[HazardType | str]
    urgency: Urgency | str | None
    risk_flags: Sequence[RiskFlag | str]
    required_resources: Mapping[ResourceType, int] | Mapping[str, int]
    analysis_failed: bool = False
    priority_override_level: PriorityLevel | str | None = None


@dataclass(frozen=True)
class TriageRecommendation:
    """A deterministic recommendation suitable for a future JSON persistence layer."""

    priority_score: int
    priority_level: PriorityLevel
    effective_priority_level: PriorityLevel
    requested_resources: dict[str, int]
    selected_units: list[dict[str, object]]
    shortfalls: dict[str, int]
    warnings: list[str]
    hospital: dict[str, object] | None
    rationale: str
    source: RecommendationSource


def _effective_priority(
    computed: PriorityLevel, override: PriorityLevel | str | None
) -> PriorityLevel:
    if override is None:
        return computed
    try:
        return PriorityLevel(override)
    except ValueError:
        return computed


def _known_values(values: Sequence[EnumT | str], enum_type: type[EnumT]) -> list[str]:
    known: set[EnumT] = set()
    for value in values:
        try:
            known.add(enum_type(value))
        except ValueError:
            continue
    return sorted(value.value for value in known)


def _rationale(
    triage_input: TriageInput,
    priority_score: int,
    priority: PriorityLevel,
    effective_priority: PriorityLevel,
    requested: dict[str, int],
    plan: AllocationPlan,
) -> str:
    hazards = ", ".join(_known_values(triage_input.hazard_types, HazardType)) or "none"
    risks = ", ".join(_known_values(triage_input.risk_flags, RiskFlag)) or "none"
    people = "unknown" if triage_input.people_count is None else str(triage_input.people_count)
    resources = (
        ", ".join(
            f"{resource_type}={count}" for resource_type, count in requested.items() if count > 0
        )
        or "none"
    )
    selected = (
        ", ".join(
            f"{unit['call_sign']} ({unit['distance_km']} km, "
            f"ETA {unit['eta_minutes']} min estimate)"
            for unit in plan.units
        )
        or "none"
    )
    hospital = "none"
    if plan.hospital is not None:
        hospital = f"{plan.hospital['name']} ({plan.hospital['distance_km']} km)"
    warnings = ", ".join(plan.warnings) or "none"
    override_note = ""
    if effective_priority != priority:
        override_note = f" Effective priority is {effective_priority.value} due to override."
    return (
        f"Computed priority {priority.value} (score {priority_score}) from hazards {hazards}, "
        f"people {people}, urgency {triage_input.urgency or Urgency.MEDIUM}, "
        f"and risk flags {risks}. "
        f"Requested resources: {resources}. Selected units: {selected}. Hospital: {hospital}. "
        f"Warnings: {warnings}.{override_note}"
    )


def build_recommendation(
    triage_input: TriageInput,
    available_units: Sequence[AvailableUnit],
    available_hospitals: Sequence[AvailableHospital],
    *,
    source: RecommendationSource = RecommendationSource.AI,
) -> TriageRecommendation:
    """Return the complete pure M1.5 triage recommendation for a data snapshot."""
    priority_score = compute_priority_score(
        triage_input.hazard_types,
        triage_input.people_count,
        triage_input.urgency,
        triage_input.risk_flags,
    )
    priority_level = score_to_level(priority_score)
    effective_priority = _effective_priority(priority_level, triage_input.priority_override_level)
    requirements = (
        fallback_required_resources(triage_input.hazard_types)
        if triage_input.analysis_failed
        else normalize_required_resources(
            triage_input.required_resources,
            triage_input.hazard_types,
            triage_input.risk_flags,
            triage_input.people_count,
        )
    )
    requested = {resource_type.value: requirements[resource_type] for resource_type in ResourceType}
    plan = compute_allocation(
        triage_input.latitude,
        triage_input.longitude,
        requirements,
        available_units,
        available_hospitals,
    )
    return TriageRecommendation(
        priority_score=priority_score,
        priority_level=priority_level,
        effective_priority_level=effective_priority,
        requested_resources=requested,
        selected_units=plan.units,
        shortfalls=plan.shortfall,
        warnings=plan.warnings,
        hospital=plan.hospital,
        rationale=_rationale(
            triage_input,
            priority_score,
            priority_level,
            effective_priority,
            requested,
            plan,
        ),
        source=source,
    )
