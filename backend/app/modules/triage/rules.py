"""Triage rules — weights, thresholds, floors, and fallback table.

All magic numbers live here. Changing a number → re-run the golden-example tests.
This module is imported by priority.py, allocation.py, and the test suite.
"""

from __future__ import annotations

from app.shared.enums import HazardType, PriorityLevel, ResourceType, RiskFlag, Urgency

# ── Priority score weights (must sum to 1.0) ──────────────────────────────────
WEIGHT_HAZARD: float = 0.35
WEIGHT_PEOPLE: float = 0.30
WEIGHT_URGENCY: float = 0.25
WEIGHT_RISK: float = 0.10

# ── Hazard weights ────────────────────────────────────────────────────────────
HAZARD_WEIGHTS: dict[HazardType, float] = {
    HazardType.BUILDING_COLLAPSE: 0.90,
    HazardType.EARTHQUAKE: 0.90,
    HazardType.FIRE: 0.85,
    HazardType.FLOOD: 0.75,
    HazardType.LANDSLIDE: 0.70,
    HazardType.ROAD_ACCIDENT: 0.60,
    HazardType.OTHER: 0.40,
}

# Bonus per additional hazard type (added to the highest single-hazard weight, capped at 1.0)
HAZARD_MULTI_BONUS: float = 0.05

# ── Urgency weights ───────────────────────────────────────────────────────────
URGENCY_WEIGHTS: dict[Urgency, float] = {
    Urgency.LOW: 0.25,
    Urgency.MEDIUM: 0.50,
    Urgency.HIGH: 0.75,
    Urgency.CRITICAL: 1.00,
}

# ── People factor ─────────────────────────────────────────────────────────────
# log10(1 + 100) ≈ 2.004 → people_factor reaches 1.0 at 100 people
PEOPLE_LOG_DENOMINATOR: int = 101

# ── Risk factor ───────────────────────────────────────────────────────────────
RISK_FLAG_STEP: float = 0.34  # per flag; three flags → capped at 1.0

# ── Priority level thresholds ─────────────────────────────────────────────────
LEVEL_THRESHOLDS: dict[PriorityLevel, int] = {
    PriorityLevel.CRITICAL: 75,
    PriorityLevel.HIGH: 50,
    PriorityLevel.MEDIUM: 25,
    PriorityLevel.LOW: 0,
}

# ── Allocation ────────────────────────────────────────────────────────────────
MAX_UNITS_PER_TYPE: int = 10  # hard clamp applied to LLM-suggested counts
DEFAULT_SPEED_KMH: float = 40.0  # assumed average speed for ETA calculation (§7.4)
MIN_ETA_MINUTES: int = 1  # minimum ETA even for on-site resources

# ── Sanity FLOORS — applied to LLM output AFTER clamping ─────────────────────
# These ensure the LLM never produces a structurally nonsensical plan.
# Triggers on hazard type or risk flag; minimum count is the floor, never reduces.
# Format: list of (trigger, {ResourceType: min_count})
SANITY_FLOORS: list[tuple[HazardType | RiskFlag, dict[ResourceType, int]]] = [
    (HazardType.FIRE, {ResourceType.FIRE_TRUCK: 1}),
    (HazardType.EARTHQUAKE, {ResourceType.RESCUE_TEAM: 1}),
    (RiskFlag.TRAPPED_PEOPLE, {ResourceType.RESCUE_TEAM: 1}),
    (HazardType.BUILDING_COLLAPSE, {ResourceType.RESCUE_TEAM: 1}),
    (RiskFlag.INJURIES, {ResourceType.AMBULANCE: 1}),
]

# ── FALLBACK resource table — used ONLY when AI analysis failed ───────────────
# The authority sets hazards manually; this provides a sane starting counts dict.
FALLBACK_RESOURCES: dict[HazardType, dict[ResourceType, int]] = {
    HazardType.FIRE: {ResourceType.FIRE_TRUCK: 1},
    HazardType.BUILDING_COLLAPSE: {ResourceType.RESCUE_TEAM: 1, ResourceType.AMBULANCE: 1},
    HazardType.EARTHQUAKE: {
        ResourceType.RESCUE_TEAM: 1,
        ResourceType.AMBULANCE: 1,
        ResourceType.MEDICAL_TEAM: 1,
    },
    HazardType.FLOOD: {ResourceType.RESCUE_TEAM: 1},
    HazardType.LANDSLIDE: {ResourceType.RESCUE_TEAM: 1},
    HazardType.ROAD_ACCIDENT: {ResourceType.AMBULANCE: 1},
    HazardType.OTHER: {},
}


def clamp_counts(counts: dict[ResourceType, int]) -> dict[ResourceType, int]:
    """Clamp every count to 0 … MAX_UNITS_PER_TYPE.

    Any count above the max is silently reduced; negative counts become 0.
    This is applied to LLM output before floors are checked.
    """
    return {rt: max(0, min(MAX_UNITS_PER_TYPE, v)) for rt, v in counts.items()}


def apply_floors(
    counts: dict[ResourceType, int],
    hazard_types: list[HazardType],
    risk_flags: list[RiskFlag],
) -> dict[ResourceType, int]:
    """Apply SANITY_FLOORS to counts — never reduces, only raises to the floor.

    Each floor entry is checked in order; if its trigger (hazard or risk flag)
    is present, every resource type in its dict is raised to at least the floor value.
    """
    result = dict(counts)
    active_triggers: set[HazardType | RiskFlag] = set(hazard_types) | set(risk_flags)
    for trigger, floors in SANITY_FLOORS:
        if trigger in active_triggers:
            for rt, min_count in floors.items():
                result[rt] = max(result.get(rt, 0), min_count)
    return result
