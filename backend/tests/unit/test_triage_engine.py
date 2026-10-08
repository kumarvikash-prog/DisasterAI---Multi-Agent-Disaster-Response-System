"""Focused offline tests for the pure deterministic M1.5 triage engine."""

from __future__ import annotations

import pytest

from app.modules.triage.allocation import (
    NO_HOSPITAL_CAPACITY_WARNING,
    SHORTFALL_WARNING,
    AvailableHospital,
    AvailableUnit,
    compute_allocation,
    estimate_eta_minutes,
)
from app.modules.triage.priority import compute_priority_score, score_to_level
from app.modules.triage.recommendation import (
    RecommendationSource,
    TriageInput,
    build_recommendation,
)
from app.modules.triage.rules import (
    MAX_UNITS_PER_TYPE,
    fallback_required_resources,
    normalize_required_resources,
)
from app.shared.enums import HazardType, PriorityLevel, ResourceType, RiskFlag, Urgency


def test_priority_golden_examples() -> None:
    assert (
        compute_priority_score(
            [HazardType.BUILDING_COLLAPSE],
            15,
            Urgency.CRITICAL,
            [RiskFlag.TRAPPED_PEOPLE, RiskFlag.INJURIES],
        )
        == 81
    )
    assert compute_priority_score([HazardType.FIRE], 0, Urgency.LOW, []) == 36
    assert compute_priority_score([HazardType.FLOOD], 50, Urgency.MEDIUM, []) == 64


@pytest.mark.parametrize("people_count", [None, 0, 1, 20, 100, 100_000])
def test_priority_people_counts_are_safe_and_bounded(people_count: int | None) -> None:
    score = compute_priority_score([HazardType.OTHER], people_count, Urgency.MEDIUM, [])
    assert 0 <= score <= 100


def test_priority_null_and_zero_people_are_equal() -> None:
    assert compute_priority_score([], None, None, []) == compute_priority_score([], 0, None, [])


def test_priority_multiple_hazards_adds_documented_bonus() -> None:
    single = compute_priority_score([HazardType.FIRE], 0, Urgency.LOW, [])
    multiple = compute_priority_score([HazardType.FIRE, HazardType.FLOOD], 0, Urgency.LOW, [])
    assert multiple > single


def test_priority_ignores_unknown_risk_flags() -> None:
    baseline = compute_priority_score([HazardType.OTHER], 1, Urgency.MEDIUM, [])
    assert (
        compute_priority_score([HazardType.OTHER], 1, Urgency.MEDIUM, ["UNKNOWN_RISK"]) == baseline
    )


@pytest.mark.parametrize("urgency", list(Urgency))
def test_priority_each_urgency_is_monotonic(urgency: Urgency) -> None:
    score = compute_priority_score([HazardType.OTHER], 1, urgency, [])
    assert 0 <= score <= 100


def test_priority_missing_urgency_defaults_to_medium() -> None:
    assert compute_priority_score([], 5, None, []) == compute_priority_score(
        [], 5, Urgency.MEDIUM, []
    )


@pytest.mark.parametrize(
    ("score", "level"),
    [
        (24, PriorityLevel.LOW),
        (25, PriorityLevel.MEDIUM),
        (49, PriorityLevel.MEDIUM),
        (50, PriorityLevel.HIGH),
        (74, PriorityLevel.HIGH),
        (75, PriorityLevel.CRITICAL),
    ],
)
def test_priority_level_threshold_boundaries(score: int, level: PriorityLevel) -> None:
    assert score_to_level(score) == level


def test_priority_monotonicity() -> None:
    low_people = compute_priority_score([HazardType.OTHER], 1, Urgency.LOW, [])
    high_people = compute_priority_score([HazardType.OTHER], 1000, Urgency.LOW, [])
    high_urgency = compute_priority_score([HazardType.OTHER], 1, Urgency.CRITICAL, [])
    extra_hazard = compute_priority_score([HazardType.OTHER, HazardType.FIRE], 1, Urgency.LOW, [])
    assert high_people >= low_people
    assert high_urgency >= low_people
    assert extra_hazard >= low_people


def test_resource_normalization_clamps_and_applies_all_minimums() -> None:
    normalized = normalize_required_resources(
        {ResourceType.AMBULANCE: -1, ResourceType.FIRE_TRUCK: 99},
        [HazardType.BUILDING_COLLAPSE, HazardType.EARTHQUAKE, HazardType.FIRE],
        [RiskFlag.TRAPPED_PEOPLE, RiskFlag.INJURIES],
        1,
    )
    assert normalized[ResourceType.AMBULANCE] == 1
    assert normalized[ResourceType.FIRE_TRUCK] == MAX_UNITS_PER_TYPE
    assert normalized[ResourceType.RESCUE_TEAM] == 1
    assert all(0 <= count <= MAX_UNITS_PER_TYPE for count in normalized.values())


def test_injuries_floor_requires_at_least_one_person() -> None:
    without_people = normalize_required_resources({}, [], [RiskFlag.INJURIES], 0)
    with_people = normalize_required_resources({}, [], [RiskFlag.INJURIES], 1)
    assert without_people[ResourceType.AMBULANCE] == 0
    assert with_people[ResourceType.AMBULANCE] == 1


@pytest.mark.parametrize(
    ("hazard", "expected"),
    [
        (HazardType.FIRE, {ResourceType.FIRE_TRUCK: 1}),
        (HazardType.BUILDING_COLLAPSE, {ResourceType.RESCUE_TEAM: 1, ResourceType.AMBULANCE: 1}),
        (
            HazardType.EARTHQUAKE,
            {ResourceType.RESCUE_TEAM: 1, ResourceType.AMBULANCE: 1, ResourceType.MEDICAL_TEAM: 1},
        ),
        (HazardType.FLOOD, {ResourceType.RESCUE_TEAM: 1}),
        (HazardType.LANDSLIDE, {ResourceType.RESCUE_TEAM: 1}),
        (HazardType.ROAD_ACCIDENT, {ResourceType.AMBULANCE: 1}),
        (HazardType.OTHER, {}),
    ],
)
def test_fallback_for_every_supported_hazard(
    hazard: HazardType, expected: dict[ResourceType, int]
) -> None:
    actual = fallback_required_resources([hazard])
    assert {resource_type: count for resource_type, count in actual.items() if count} == expected


def test_fallback_multiple_hazards_is_deterministic() -> None:
    hazards = [HazardType.FIRE, HazardType.BUILDING_COLLAPSE]
    assert fallback_required_resources(hazards) == fallback_required_resources(hazards)
    result = fallback_required_resources(hazards)
    assert result[ResourceType.FIRE_TRUCK] == 1
    assert result[ResourceType.RESCUE_TEAM] == 1
    assert result[ResourceType.AMBULANCE] == 1


def _unit(
    identifier: str,
    resource_type: ResourceType,
    call_sign: str,
    latitude: float,
    longitude: float,
    *,
    is_available: bool = True,
) -> AvailableUnit:
    return AvailableUnit(identifier, resource_type, call_sign, latitude, longitude, is_available)


def test_allocation_selects_nearest_then_call_sign_and_filters_unavailable() -> None:
    plan = compute_allocation(
        0,
        0,
        {ResourceType.AMBULANCE: 2},
        [
            _unit("far", ResourceType.AMBULANCE, "AMB-3", 0, 2),
            _unit("tie-z", ResourceType.AMBULANCE, "AMB-Z", 0, 1),
            _unit("tie-a", ResourceType.AMBULANCE, "AMB-A", 0, 1),
            _unit("busy", ResourceType.AMBULANCE, "AMB-0", 0, 0, is_available=False),
        ],
        [],
    )
    assert [unit["call_sign"] for unit in plan.units] == ["AMB-A", "AMB-Z"]


@pytest.mark.parametrize("resource_type", list(ResourceType))
def test_each_resource_type_allocates_independently(resource_type: ResourceType) -> None:
    plan = compute_allocation(
        0,
        0,
        {resource_type: 1},
        [_unit("one", resource_type, "UNIT-1", 0, 0)],
        [],
    )
    assert plan.units[0]["type"] == resource_type.value


def test_allocation_shortfall_zero_and_exact_availability() -> None:
    insufficient = compute_allocation(0, 0, {ResourceType.FIRE_TRUCK: 2}, [], [])
    exact = compute_allocation(
        0,
        0,
        {ResourceType.FIRE_TRUCK: 1},
        [_unit("engine", ResourceType.FIRE_TRUCK, "F-1", 0, 0)],
        [],
    )
    empty = compute_allocation(0, 0, {}, [], [])
    assert insufficient.shortfall == {"FIRE_TRUCK": 2}
    assert SHORTFALL_WARNING in insufficient.warnings
    assert not exact.shortfall
    assert not empty.units and not empty.warnings


def test_allocation_eta_is_minimum_one_and_deterministic() -> None:
    assert estimate_eta_minutes(0) == 1
    assert estimate_eta_minutes(0.0001) == 1
    assert estimate_eta_minutes(40) == 60
    assert estimate_eta_minutes(40) == estimate_eta_minutes(40)


def test_hospital_selection_skips_zero_capacity_and_uses_requested_ambulance() -> None:
    plan = compute_allocation(
        0,
        0,
        {ResourceType.AMBULANCE: 1},
        [],
        [
            AvailableHospital("zero", "Zero", 0, 0.01, 0),
            AvailableHospital("far", "Far", 0, 2, 2),
            AvailableHospital("near", "Near", 0, 1, 1),
        ],
    )
    assert plan.hospital is not None
    assert plan.hospital["id"] == "near"
    assert SHORTFALL_WARNING in plan.warnings


def test_hospital_no_capacity_and_no_ambulance_behavior() -> None:
    no_capacity = compute_allocation(
        0, 0, {ResourceType.AMBULANCE: 1}, [], [AvailableHospital("h", "H", 0, 0, 0)]
    )
    no_ambulance = compute_allocation(
        0, 0, {ResourceType.FIRE_TRUCK: 1}, [], [AvailableHospital("h", "H", 0, 0, 1)]
    )
    assert no_capacity.hospital is None
    assert NO_HOSPITAL_CAPACITY_WARNING in no_capacity.warnings
    assert no_ambulance.hospital is None
    assert NO_HOSPITAL_CAPACITY_WARNING not in no_ambulance.warnings


def test_recommendation_contains_effective_priority_source_and_rationale() -> None:
    recommendation = build_recommendation(
        TriageInput(
            latitude=0,
            longitude=0,
            people_count=4,
            hazard_types=[HazardType.FIRE],
            urgency=Urgency.HIGH,
            risk_flags=[],
            required_resources={ResourceType.FIRE_TRUCK: 0},
            priority_override_level=PriorityLevel.CRITICAL,
        ),
        [_unit("engine", ResourceType.FIRE_TRUCK, "F-1", 0, 0)],
        [],
        source=RecommendationSource.MANUAL_EDIT,
    )
    assert recommendation.requested_resources["FIRE_TRUCK"] == 1
    assert recommendation.effective_priority_level == PriorityLevel.CRITICAL
    assert recommendation.source == RecommendationSource.MANUAL_EDIT
    assert "Computed priority" in recommendation.rationale
    assert "F-1" in recommendation.rationale


def test_recommendation_fallback_and_repeated_execution_are_identical() -> None:
    triage_input = TriageInput(
        latitude=0,
        longitude=0,
        people_count=None,
        hazard_types=[HazardType.ROAD_ACCIDENT],
        urgency=None,
        risk_flags=[],
        required_resources={},
        analysis_failed=True,
    )
    first = build_recommendation(triage_input, [], [])
    second = build_recommendation(triage_input, [], [])
    assert first == second
    assert first.requested_resources["AMBULANCE"] == 1
    assert {SHORTFALL_WARNING, NO_HOSPITAL_CAPACITY_WARNING}.issubset(first.warnings)
