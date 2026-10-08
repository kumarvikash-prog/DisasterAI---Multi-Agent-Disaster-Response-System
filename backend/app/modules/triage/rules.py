"""Pure, deterministic M1.5 triage rules and resource normalization."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from types import MappingProxyType

from app.shared.enums import HazardType, PriorityLevel, ResourceType, RiskFlag, Urgency

WEIGHT_HAZARD: float = 0.35
WEIGHT_PEOPLE: float = 0.30
WEIGHT_URGENCY: float = 0.25
WEIGHT_RISK: float = 0.10

HAZARD_WEIGHTS: Mapping[HazardType, float] = MappingProxyType(
    {
        HazardType.BUILDING_COLLAPSE: 0.90,
        HazardType.EARTHQUAKE: 0.90,
        HazardType.FIRE: 0.85,
        HazardType.FLOOD: 0.75,
        HazardType.LANDSLIDE: 0.70,
        HazardType.ROAD_ACCIDENT: 0.60,
        HazardType.OTHER: 0.40,
    }
)
HAZARD_MULTI_BONUS: float = 0.05

URGENCY_WEIGHTS: Mapping[Urgency, float] = MappingProxyType(
    {
        Urgency.LOW: 0.25,
        Urgency.MEDIUM: 0.50,
        Urgency.HIGH: 0.75,
        Urgency.CRITICAL: 1.00,
    }
)
PEOPLE_LOG_DENOMINATOR: int = 101
RISK_FLAG_STEP: float = 0.34
LEVEL_THRESHOLDS: Mapping[PriorityLevel, int] = MappingProxyType(
    {
        PriorityLevel.CRITICAL: 75,
        PriorityLevel.HIGH: 50,
        PriorityLevel.MEDIUM: 25,
        PriorityLevel.LOW: 0,
    }
)

MAX_UNITS_PER_TYPE: int = 10
DEFAULT_SPEED_KMH: float = 40.0
MIN_ETA_MINUTES: int = 1

FALLBACK_RESOURCES: Mapping[HazardType, Mapping[ResourceType, int]] = MappingProxyType(
    {
        HazardType.FIRE: MappingProxyType({ResourceType.FIRE_TRUCK: 1}),
        HazardType.BUILDING_COLLAPSE: MappingProxyType(
            {ResourceType.RESCUE_TEAM: 1, ResourceType.AMBULANCE: 1}
        ),
        HazardType.EARTHQUAKE: MappingProxyType(
            {
                ResourceType.RESCUE_TEAM: 1,
                ResourceType.AMBULANCE: 1,
                ResourceType.MEDICAL_TEAM: 1,
            }
        ),
        HazardType.FLOOD: MappingProxyType({ResourceType.RESCUE_TEAM: 1}),
        HazardType.LANDSLIDE: MappingProxyType({ResourceType.RESCUE_TEAM: 1}),
        HazardType.ROAD_ACCIDENT: MappingProxyType({ResourceType.AMBULANCE: 1}),
        HazardType.OTHER: MappingProxyType({}),
    }
)


def _resource_type(value: object) -> ResourceType | None:
    if not isinstance(value, str):
        return None
    try:
        return ResourceType(value.upper())
    except ValueError:
        return None


def _hazard_type(value: object) -> HazardType | None:
    if not isinstance(value, str):
        return None
    try:
        return HazardType(value)
    except ValueError:
        return None


def _risk_flag(value: object) -> RiskFlag | None:
    if not isinstance(value, str):
        return None
    try:
        return RiskFlag(value)
    except ValueError:
        return None


def clamp_counts(
    counts: Mapping[ResourceType, int] | Mapping[str, int],
) -> dict[ResourceType, int]:
    """Return every resource count clamped to the inclusive 0..10 range."""
    result = {resource_type: 0 for resource_type in ResourceType}
    for raw_type, raw_count in counts.items():
        resource_type = _resource_type(raw_type)
        if resource_type is not None:
            result[resource_type] = max(0, min(MAX_UNITS_PER_TYPE, raw_count))
    return result


def apply_floors(
    counts: Mapping[ResourceType, int] | Mapping[str, int],
    hazard_types: Sequence[HazardType | str],
    risk_flags: Sequence[RiskFlag | str],
    *,
    people_count: int | None = None,
) -> dict[ResourceType, int]:
    """Apply documented minimum-resource rules without reducing a count."""
    result = clamp_counts(counts)
    hazards = {hazard for raw in hazard_types if (hazard := _hazard_type(raw)) is not None}
    known_risks = {risk for raw in risk_flags if (risk := _risk_flag(raw)) is not None}

    if HazardType.FIRE in hazards:
        result[ResourceType.FIRE_TRUCK] = max(result[ResourceType.FIRE_TRUCK], 1)
    if HazardType.BUILDING_COLLAPSE in hazards or HazardType.EARTHQUAKE in hazards:
        result[ResourceType.RESCUE_TEAM] = max(result[ResourceType.RESCUE_TEAM], 1)
    if RiskFlag.TRAPPED_PEOPLE in known_risks:
        result[ResourceType.RESCUE_TEAM] = max(result[ResourceType.RESCUE_TEAM], 1)
    if RiskFlag.INJURIES in known_risks and (people_count or 0) >= 1:
        result[ResourceType.AMBULANCE] = max(result[ResourceType.AMBULANCE], 1)
    return result


def normalize_required_resources(
    counts: Mapping[ResourceType, int] | Mapping[str, int],
    hazard_types: Sequence[HazardType | str],
    risk_flags: Sequence[RiskFlag | str],
    people_count: int | None,
) -> dict[ResourceType, int]:
    """Clamp AI counts, then apply deterministic safety floors."""
    return apply_floors(counts, hazard_types, risk_flags, people_count=people_count)


def fallback_required_resources(
    hazard_types: Sequence[HazardType | str],
) -> dict[ResourceType, int]:
    """Return AI-failure fallback requirements.

    Multiple hazards combine by maximum per resource rather than addition. The
    table describes minimum starting needs, so this avoids arbitrary inflation.
    """
    result = {resource_type: 0 for resource_type in ResourceType}
    for raw_hazard in hazard_types:
        hazard = _hazard_type(raw_hazard)
        if hazard is not None:
            for resource_type, count in FALLBACK_RESOURCES[hazard].items():
                result[resource_type] = max(result[resource_type], count)
    return result
