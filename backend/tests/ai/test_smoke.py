"""AI pipeline smoke tests — uses a fake/stub LLM, never calls real Gemini.

These tests verify:
  - AnalysisOutput schema rejects invalid enum values.
  - AnalysisOutput schema clamps resource counts above MAX_UNITS_PER_TYPE to 10 (D14).
"""

from __future__ import annotations

import pytest


def test_analysis_output_rejects_unknown_hazard() -> None:
    from pydantic import ValidationError

    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import Urgency

    with pytest.raises(ValidationError):
        AnalysisOutput(
            hazard_types=["VOLCANO"],  # type: ignore[list-item]  # not a valid HazardType
            urgency=Urgency.HIGH,
            risk_flags=[],
            required_resources=ResourceCounts(
                ambulance=1, fire_truck=0, rescue_team=0, medical_team=0
            ),
            summary="Unknown hazard type should be rejected.",
        )


def test_analysis_output_count_above_max_is_clamped_to_ten() -> None:
    """A count of 11 is silently clamped to 10 — not rejected (D14)."""
    from app.modules.ai.schemas import AnalysisOutput, ResourceCounts
    from app.shared.enums import HazardType, Urgency

    output = AnalysisOutput(
        hazard_types=[HazardType.FLOOD],
        urgency=Urgency.MEDIUM,
        risk_flags=[],
        required_resources=ResourceCounts(
            ambulance=11,  # exceeds max — should become 10
            fire_truck=0,
            rescue_team=0,
            medical_team=0,
        ),
        summary="Count above max should be clamped to 10.",
    )
    assert output.required_resources.ambulance == 10, "11 should be clamped to 10"
