"""Unit tests for Resources & Hospitals schemas and Haversine geo calculations.

Runs offline with zero database dependencies.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

import pytest
from pydantic import ValidationError

from app.modules.hospitals.schemas import HospitalAvailabilityUpdate, HospitalPublic
from app.modules.resources.schemas import (
    ResourcePublic,
    ResourceSummaryResponse,
    ResourceTypeCount,
)
from app.modules.triage.geo import haversine_km
from app.shared.enums import ResourceStatus, ResourceType
from triage.geo import haversine_km as top_level_haversine_km

# ── Hospital Availability Validation Tests ────────────────────────────────────


def test_hospital_availability_update_valid_full_capacity() -> None:
    """available_beds == total_beds and icu_available == icu_total is valid."""
    update = HospitalAvailabilityUpdate(
        total_beds=100,
        available_beds=100,
        icu_total=15,
        icu_available=15,
    )
    assert update.total_beds == 100
    assert update.available_beds == 100
    assert update.icu_total == 15
    assert update.icu_available == 15


def test_hospital_availability_update_valid_zero_availability() -> None:
    """available_beds == 0 and icu_available == 0 is valid."""
    update = HospitalAvailabilityUpdate(
        total_beds=50,
        available_beds=0,
        icu_total=10,
        icu_available=0,
    )
    assert update.available_beds == 0
    assert update.icu_available == 0


def test_hospital_availability_update_rejects_available_exceeding_total() -> None:
    """available_beds = total_beds + 1 must raise ValidationError."""
    with pytest.raises(ValidationError) as exc_info:
        HospitalAvailabilityUpdate(
            total_beds=50,
            available_beds=51,
            icu_total=10,
            icu_available=5,
        )
    assert "available_beds (51) cannot exceed total_beds (50)" in str(exc_info.value)


def test_hospital_availability_update_rejects_negative_available_beds() -> None:
    """available_beds = -1 must raise ValidationError (ge=0)."""
    with pytest.raises(ValidationError) as exc_info:
        HospitalAvailabilityUpdate(
            total_beds=50,
            available_beds=-1,
            icu_total=10,
            icu_available=5,
        )
    assert "greater than or equal to 0" in str(exc_info.value)


def test_hospital_availability_update_rejects_icu_exceeding_total() -> None:
    """icu_available = icu_total + 1 must raise ValidationError."""
    with pytest.raises(ValidationError) as exc_info:
        HospitalAvailabilityUpdate(
            total_beds=50,
            available_beds=20,
            icu_total=10,
            icu_available=11,
        )
    assert "icu_available (11) cannot exceed icu_total (10)" in str(exc_info.value)


def test_hospital_availability_update_rejects_negative_icu_available() -> None:
    """icu_available = -1 must raise ValidationError (ge=0)."""
    with pytest.raises(ValidationError) as exc_info:
        HospitalAvailabilityUpdate(
            total_beds=50,
            available_beds=20,
            icu_total=10,
            icu_available=-1,
        )
    assert "greater than or equal to 0" in str(exc_info.value)


def test_hospital_availability_update_with_expected_updated_at() -> None:
    """Timestamp for optimistic concurrency can be provided."""
    ts = datetime(2026, 10, 6, 12, 0, 0, tzinfo=UTC)
    update = HospitalAvailabilityUpdate(
        total_beds=100,
        available_beds=30,
        icu_total=10,
        icu_available=4,
        expected_updated_at=ts,
    )
    assert update.expected_updated_at == ts


def test_hospital_public_schema() -> None:
    """HospitalPublic parses model attributes accurately."""
    hid = uuid.uuid4()
    now = datetime.now(UTC)
    hospital = HospitalPublic(
        id=hid,
        name="Test Hospital",
        latitude=23.25,
        longitude=77.41,
        total_beds=100,
        available_beds=35,
        icu_total=12,
        icu_available=4,
        updated_at=now,
        updated_by=None,
    )
    assert hospital.id == hid
    assert hospital.name == "Test Hospital"
    assert hospital.available_beds == 35


# ── Resource Schemas Tests ───────────────────────────────────────────────────


def test_resource_public_schema() -> None:
    """ResourcePublic serializes correctly."""
    rid = uuid.uuid4()
    now = datetime.now(UTC)
    res = ResourcePublic(
        id=rid,
        type=ResourceType.AMBULANCE,
        call_sign="AMB-01",
        home_base_name="Central City Hospital",
        home_latitude=23.2599,
        home_longitude=77.4126,
        status=ResourceStatus.AVAILABLE,
        created_at=now,
        updated_at=now,
    )
    assert res.id == rid
    assert res.type == ResourceType.AMBULANCE
    assert res.call_sign == "AMB-01"
    assert res.status == ResourceStatus.AVAILABLE


def test_resource_summary_response_consistency() -> None:
    """ResourceSummaryResponse enforces correct aggregation of types."""
    types = [
        ResourceTypeCount(type=ResourceType.AMBULANCE, total=12, available=10, assigned=2),
        ResourceTypeCount(type=ResourceType.FIRE_TRUCK, total=4, available=4, assigned=0),
        ResourceTypeCount(type=ResourceType.RESCUE_TEAM, total=4, available=3, assigned=1),
        ResourceTypeCount(type=ResourceType.MEDICAL_TEAM, total=4, available=4, assigned=0),
    ]
    summary = ResourceSummaryResponse(
        types=types,
        total_units=sum(t.total for t in types),
        total_available=sum(t.available for t in types),
        total_assigned=sum(t.assigned for t in types),
    )
    assert summary.total_units == 24
    assert summary.total_available == 21
    assert summary.total_assigned == 3


# ── Haversine Geo Tests ──────────────────────────────────────────────────────


def test_haversine_same_coordinate_is_zero() -> None:
    """Distance between identical coordinates must be exactly 0.0."""
    assert haversine_km(23.2599, 77.4126, 23.2599, 77.4126) == 0.0
    assert top_level_haversine_km(23.2599, 77.4126, 23.2599, 77.4126) == 0.0


def test_haversine_symmetry() -> None:
    """Distance from A to B must equal distance from B to A."""
    pt1 = (23.2599, 77.4126)  # Central Bhopal
    pt2 = (23.2650, 77.4000)  # FS-A
    d_ab = haversine_km(pt1[0], pt1[1], pt2[0], pt2[1])
    d_ba = haversine_km(pt2[0], pt2[1], pt1[0], pt1[1])
    assert abs(d_ab - d_ba) < 1e-9


def test_haversine_known_city_distance() -> None:
    """Delhi to Mumbai straight-line distance is approximately 1150 km."""
    delhi = (28.6139, 77.2090)
    mumbai = (19.0760, 72.8777)
    dist = haversine_km(delhi[0], delhi[1], mumbai[0], mumbai[1])
    assert 1140.0 < dist < 1160.0


def test_haversine_bhopal_facility_scale() -> None:
    """Facilities in Bhopal are around 1 to 15 km apart."""
    central_hosp = (23.2599, 77.4126)
    west_trauma = (23.2400, 77.3600)
    dist = haversine_km(central_hosp[0], central_hosp[1], west_trauma[0], west_trauma[1])
    assert 4.0 < dist < 8.0
