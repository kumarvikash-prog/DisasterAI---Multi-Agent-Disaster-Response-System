"""Smoke tests for pure units (no I/O required).

Tests:
  - Configuration validation (JWT_SECRET length in production).
  - DATABASE_URL psycopg dialect validator and postgresql:// auto-rewrite (A4).
  - Priority scoring golden examples from §7.2 with exact scores (D10f).
  - Priority boundary tests at 24/25, 49/50, 74/75 (D10f).
  - Haversine distance sanity checks.
  - State machine legal and illegal transitions.
  - AI AnalysisOutput schema validation including count clamping (D14).
  - clamp_counts() and apply_floors() from rules.py (D12).
  - Alembic single-head check (D17).
"""

from __future__ import annotations

import pytest

# ── Config ────────────────────────────────────────────────────────────────────


def test_config_development_does_not_require_long_jwt_secret() -> None:
    """In development mode a short JWT_SECRET must be accepted."""
    import os

    os.environ["ENV"] = "development"
    os.environ["DATABASE_URL"] = (
        "postgresql+psycopg://synthetic_test_user:synthetic_test_pass@localhost:5432/synthetic_test_db"
    )
    os.environ["JWT_SECRET"] = "short"

    from importlib import reload

    import app.core.config as cfg

    reload(cfg)
    settings = cfg.Settings()  # type: ignore[call-arg]
    assert settings.ENV == "development"


def test_config_production_rejects_short_jwt_secret() -> None:
    """In production a JWT_SECRET shorter than 32 chars must raise ValueError."""
    from pydantic import ValidationError

    import app.core.config as cfg

    with pytest.raises((ValueError, ValidationError)):
        cfg.Settings(
            ENV="production",
            DATABASE_URL=(
                "postgresql+psycopg://synthetic_test_user:synthetic_test_pass@localhost:5432/synthetic_test_db"
            ),
            JWT_SECRET="tooshort",
        )


def test_config_database_url_rewrite_postgresql_to_psycopg() -> None:
    """A plain 'postgresql://' URL must be auto-rewritten to 'postgresql+psycopg://'."""
    import app.core.config as cfg

    settings = cfg.Settings(
        DATABASE_URL="postgresql://synthetic_host/synthetic_test_db",
        JWT_SECRET="dev-secret-change-me-in-production-must-be-32-chars",
    )
    assert settings.DATABASE_URL == "postgresql+psycopg://synthetic_host/synthetic_test_db"


def test_config_database_url_psycopg_passed_through() -> None:
    """A correct 'postgresql+psycopg://' URL must pass through unchanged."""
    import app.core.config as cfg

    url = "postgresql+psycopg://synthetic_host/synthetic_test_db"
    settings = cfg.Settings(
        DATABASE_URL=url,
        JWT_SECRET="dev-secret-change-me-in-production-must-be-32-chars",
    )
    assert settings.DATABASE_URL == url


# ── Priority scoring ──────────────────────────────────────────────────────────


def test_priority_score_collapse_critical_exact() -> None:
    """Building collapse + 15 people + CRITICAL + two risk flags = 81 (§7.2 golden example)."""
    from app.modules.triage.priority import compute_priority_score, score_to_level
    from app.shared.enums import HazardType, PriorityLevel, RiskFlag, Urgency

    score = compute_priority_score(
        hazard_types=[HazardType.BUILDING_COLLAPSE],
        people_count=15,
        urgency=Urgency.CRITICAL,
        risk_flags=[RiskFlag.TRAPPED_PEOPLE, RiskFlag.INJURIES],
    )
    assert score == 81, f"expected 81, got {score}"
    assert score_to_level(score) == PriorityLevel.CRITICAL


def test_priority_score_small_fire_low_urgency_exact() -> None:
    """Small fire, no people, LOW urgency = 36 → MEDIUM (§7.2 golden example)."""
    from app.modules.triage.priority import compute_priority_score, score_to_level
    from app.shared.enums import HazardType, PriorityLevel, Urgency

    score = compute_priority_score(
        hazard_types=[HazardType.FIRE],
        people_count=0,
        urgency=Urgency.LOW,
        risk_flags=[],
    )
    assert score == 36, f"expected 36, got {score}"
    assert score_to_level(score) == PriorityLevel.MEDIUM


def test_priority_score_flood_50_people_medium_exact() -> None:
    """Flood + 50 people + MEDIUM urgency = 64 → HIGH (§7.2 golden example)."""
    from app.modules.triage.priority import compute_priority_score, score_to_level
    from app.shared.enums import HazardType, PriorityLevel, Urgency

    score = compute_priority_score(
        hazard_types=[HazardType.FLOOD],
        people_count=50,
        urgency=Urgency.MEDIUM,
        risk_flags=[],
    )
    assert score == 64, f"expected 64, got {score}"
    assert score_to_level(score) == PriorityLevel.HIGH


def test_priority_none_and_zero_give_same_score() -> None:
    """people_count=None and people_count=0 must produce the same score."""
    from app.modules.triage.priority import compute_priority_score
    from app.shared.enums import HazardType, Urgency

    kwargs = {"hazard_types": [HazardType.OTHER], "urgency": Urgency.MEDIUM, "risk_flags": []}
    score_none = compute_priority_score(people_count=None, **kwargs)  # type: ignore[arg-type]
    score_zero = compute_priority_score(people_count=0, **kwargs)  # type: ignore[arg-type]
    assert score_none == score_zero


def test_priority_boundary_24_25() -> None:
    """Score 24 → LOW, score 25 → MEDIUM."""
    from app.modules.triage.priority import score_to_level
    from app.shared.enums import PriorityLevel

    assert score_to_level(24) == PriorityLevel.LOW
    assert score_to_level(25) == PriorityLevel.MEDIUM


def test_priority_boundary_49_50() -> None:
    """Score 49 → MEDIUM, score 50 → HIGH."""
    from app.modules.triage.priority import score_to_level
    from app.shared.enums import PriorityLevel

    assert score_to_level(49) == PriorityLevel.MEDIUM
    assert score_to_level(50) == PriorityLevel.HIGH


def test_priority_boundary_74_75() -> None:
    """Score 74 → HIGH, score 75 → CRITICAL."""
    from app.modules.triage.priority import score_to_level
    from app.shared.enums import PriorityLevel

    assert score_to_level(74) == PriorityLevel.HIGH
    assert score_to_level(75) == PriorityLevel.CRITICAL


def test_priority_score_no_hazards_returns_nonzero() -> None:
    """Even with no hazards the score must be non-negative."""
    from app.modules.triage.priority import compute_priority_score

    score = compute_priority_score(hazard_types=[], people_count=None, urgency=None, risk_flags=[])
    assert 0 <= score <= 100  # noqa: PLR2004


# ── Haversine ─────────────────────────────────────────────────────────────────


def test_haversine_same_point_is_zero() -> None:
    from app.modules.triage.geo import haversine_km

    assert haversine_km(28.0, 77.0, 28.0, 77.0) == 0.0


def test_haversine_is_symmetric() -> None:
    from app.modules.triage.geo import haversine_km

    d1 = haversine_km(28.6, 77.2, 19.1, 72.9)
    d2 = haversine_km(19.1, 72.9, 28.6, 77.2)
    assert abs(d1 - d2) < 0.001


def test_haversine_delhi_mumbai_approx() -> None:
    """Delhi → Mumbai is roughly 1150 km (known value)."""
    from app.modules.triage.geo import haversine_km

    dist = haversine_km(28.6139, 77.2090, 19.0760, 72.8777)
    assert 1100 < dist < 1200  # noqa: PLR2004


# ── State machine ─────────────────────────────────────────────────────────────


def test_state_machine_valid_transition() -> None:
    from app.modules.incidents.state_machine import assert_transition
    from app.shared.enums import IncidentStatus

    assert_transition(IncidentStatus.SUBMITTED, IncidentStatus.ANALYZING)  # must not raise


def test_state_machine_invalid_transition_raises() -> None:
    from app.core.errors import ConflictError
    from app.modules.incidents.state_machine import assert_transition
    from app.shared.enums import IncidentStatus

    with pytest.raises(ConflictError) as exc_info:
        assert_transition(IncidentStatus.SUBMITTED, IncidentStatus.RESOLVED)

    assert exc_info.value.code == "INVALID_STATE_TRANSITION"


def test_state_machine_terminal_state_raises() -> None:
    from app.core.errors import ConflictError
    from app.modules.incidents.state_machine import assert_transition
    from app.shared.enums import IncidentStatus

    with pytest.raises(ConflictError):
        assert_transition(IncidentStatus.RESOLVED, IncidentStatus.SUBMITTED)


# ── AI schemas ────────────────────────────────────────────────────────────────


def test_analysis_output_valid() -> None:
    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import HazardType, RiskFlag, Urgency

    output = AnalysisOutput(
        hazard_types=[HazardType.FIRE],
        urgency=Urgency.HIGH,
        risk_flags=[RiskFlag.INJURIES],
        required_resources=ResourceCounts(ambulance=2, fire_truck=1, rescue_team=0, medical_team=1),
        summary="Large fire reported at the market.",
    )
    assert output.urgency == Urgency.HIGH


def test_analysis_output_deduplicates_hazards() -> None:
    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import HazardType, Urgency

    output = AnalysisOutput(
        hazard_types=[HazardType.FIRE, HazardType.FIRE],
        urgency=Urgency.LOW,
        risk_flags=[],
        required_resources=ResourceCounts(ambulance=0, fire_truck=1, rescue_team=0, medical_team=0),
        summary="Duplicate hazard types should be deduplicated.",
    )
    assert len(output.hazard_types) == 1


def test_analysis_output_summary_too_long_fails() -> None:
    from pydantic import ValidationError

    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import HazardType, Urgency

    with pytest.raises(ValidationError):
        AnalysisOutput(
            hazard_types=[HazardType.OTHER],
            urgency=Urgency.LOW,
            risk_flags=[],
            required_resources=ResourceCounts(
                ambulance=0, fire_truck=0, rescue_team=0, medical_team=0
            ),
            summary="x" * 301,  # exceeds 300 char limit
        )


def test_analysis_output_count_above_max_is_clamped_not_rejected() -> None:
    """A count of 11 must be silently clamped to 10, not cause a ValidationError (D14)."""
    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import HazardType, Urgency

    output = AnalysisOutput(
        hazard_types=[HazardType.FIRE],
        urgency=Urgency.HIGH,
        risk_flags=[],
        required_resources=ResourceCounts(
            ambulance=11, fire_truck=0, rescue_team=0, medical_team=0
        ),
        summary="Test clamping.",
    )
    assert output.required_resources.ambulance == 10, "11 should be clamped to 10"


# ── Rules: clamp_counts and apply_floors ──────────────────────────────────────


def test_clamp_counts_reduces_above_max() -> None:
    """clamp_counts() must reduce any count above MAX_UNITS_PER_TYPE."""
    from app.modules.triage.rules import MAX_UNITS_PER_TYPE, clamp_counts
    from app.shared.enums import ResourceType

    result = clamp_counts({ResourceType.AMBULANCE: 15, ResourceType.FIRE_TRUCK: 0})
    assert result[ResourceType.AMBULANCE] == MAX_UNITS_PER_TYPE
    assert result[ResourceType.FIRE_TRUCK] == 0


def test_clamp_counts_negatives_become_zero() -> None:
    from app.modules.triage.rules import clamp_counts
    from app.shared.enums import ResourceType

    result = clamp_counts({ResourceType.RESCUE_TEAM: -3})
    assert result[ResourceType.RESCUE_TEAM] == 0


def test_apply_floors_raises_count_to_floor() -> None:
    """apply_floors() must never reduce a count, only raise it to the minimum."""
    from app.modules.triage.rules import apply_floors
    from app.shared.enums import HazardType, ResourceType, RiskFlag

    counts = {ResourceType.FIRE_TRUCK: 0, ResourceType.RESCUE_TEAM: 0}
    result = apply_floors(
        counts,
        hazard_types=[HazardType.FIRE],
        risk_flags=[RiskFlag.TRAPPED_PEOPLE],
    )
    assert result[ResourceType.FIRE_TRUCK] >= 1  # FIRE floor
    assert result[ResourceType.RESCUE_TEAM] >= 1  # TRAPPED_PEOPLE floor


def test_apply_floors_does_not_reduce_existing_count() -> None:
    """apply_floors() must not lower a count that is already above the floor."""
    from app.modules.triage.rules import apply_floors
    from app.shared.enums import HazardType, ResourceType

    counts = {ResourceType.FIRE_TRUCK: 5}
    result = apply_floors(counts, hazard_types=[HazardType.FIRE], risk_flags=[])
    assert result[ResourceType.FIRE_TRUCK] == 5


# ── Alembic single-head check (D17) ──────────────────────────────────────────


def test_alembic_has_exactly_one_head() -> None:
    """There must be exactly one Alembic revision head at all times."""
    import os

    from alembic.config import Config
    from alembic.script import ScriptDirectory

    alembic_ini = os.path.join(os.path.dirname(__file__), "..", "..", "alembic.ini")
    cfg = Config(alembic_ini)
    script = ScriptDirectory.from_config(cfg)
    heads = script.get_heads()
    assert len(heads) == 1, f"Expected 1 Alembic head, found {len(heads)}: {heads}"
