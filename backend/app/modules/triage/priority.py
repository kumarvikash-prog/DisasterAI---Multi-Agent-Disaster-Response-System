"""Deterministic priority scoring for the pure M1.5 triage domain."""

from __future__ import annotations

import math
from collections.abc import Sequence

from app.modules.triage.rules import (
    HAZARD_MULTI_BONUS,
    HAZARD_WEIGHTS,
    LEVEL_THRESHOLDS,
    PEOPLE_LOG_DENOMINATOR,
    RISK_FLAG_STEP,
    URGENCY_WEIGHTS,
    WEIGHT_HAZARD,
    WEIGHT_PEOPLE,
    WEIGHT_RISK,
    WEIGHT_URGENCY,
)
from app.shared.enums import HazardType, PriorityLevel, RiskFlag, Urgency


def _known_hazards(values: Sequence[HazardType | str]) -> set[HazardType]:
    known: set[HazardType] = set()
    for value in values:
        try:
            known.add(HazardType(value))
        except ValueError:
            continue
    return known


def _hazard_factor(hazard_types: Sequence[HazardType | str]) -> float:
    """Highest known hazard plus 0.05 per additional distinct known hazard."""
    hazards = _known_hazards(hazard_types)
    if not hazards:
        return HAZARD_WEIGHTS[HazardType.OTHER]
    return min(
        1.0,
        max(HAZARD_WEIGHTS[hazard] for hazard in hazards) + HAZARD_MULTI_BONUS * (len(hazards) - 1),
    )


def _people_factor(people_count: int | None) -> float:
    if people_count is None or people_count <= 0:
        return 0.0
    return min(1.0, math.log10(1 + people_count) / math.log10(PEOPLE_LOG_DENOMINATOR))


def _urgency_factor(urgency: Urgency | str | None) -> float:
    try:
        return URGENCY_WEIGHTS[Urgency(urgency or Urgency.MEDIUM)]
    except ValueError:
        return URGENCY_WEIGHTS[Urgency.MEDIUM]


def _risk_factor(risk_flags: Sequence[RiskFlag | str]) -> float:
    known: set[RiskFlag] = set()
    for value in risk_flags:
        try:
            known.add(RiskFlag(value))
        except ValueError:
            continue
    return min(1.0, RISK_FLAG_STEP * len(known))


def compute_priority_score(
    hazard_types: Sequence[HazardType | str],
    people_count: int | None,
    urgency: Urgency | str | None,
    risk_flags: Sequence[RiskFlag | str],
) -> int:
    """Compute the bounded 0..100 M1.5 score without consulting an LLM."""
    score = 100 * (
        WEIGHT_HAZARD * _hazard_factor(hazard_types)
        + WEIGHT_PEOPLE * _people_factor(people_count)
        + WEIGHT_URGENCY * _urgency_factor(urgency)
        + WEIGHT_RISK * _risk_factor(risk_flags)
    )
    return max(0, min(100, round(score)))


def score_to_level(score: int) -> PriorityLevel:
    """Map a numeric score to LOW, MEDIUM, HIGH, or CRITICAL."""
    if score >= LEVEL_THRESHOLDS[PriorityLevel.CRITICAL]:
        return PriorityLevel.CRITICAL
    if score >= LEVEL_THRESHOLDS[PriorityLevel.HIGH]:
        return PriorityLevel.HIGH
    if score >= LEVEL_THRESHOLDS[PriorityLevel.MEDIUM]:
        return PriorityLevel.MEDIUM
    return PriorityLevel.LOW
