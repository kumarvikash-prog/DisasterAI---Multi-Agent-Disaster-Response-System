"""Pure, deterministic resource allocation recommendations for M1.5."""

from __future__ import annotations

import math
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, field

from app.modules.triage.geo import haversine_km
from app.modules.triage.rules import DEFAULT_SPEED_KMH, MIN_ETA_MINUTES, clamp_counts
from app.shared.enums import ResourceType

SHORTFALL_WARNING = "SHORTFALL"
NO_HOSPITAL_CAPACITY_WARNING = "NO_HOSPITAL_CAPACITY"


@dataclass(frozen=True)
class AvailableUnit:
    """A resource snapshot supplied by the later workflow/repository layer."""

    id: str
    type: ResourceType
    call_sign: str
    latitude: float
    longitude: float
    is_available: bool = True


@dataclass(frozen=True)
class AvailableHospital:
    """A hospital-capacity snapshot supplied by the later workflow layer."""

    id: str
    name: str
    latitude: float
    longitude: float
    available_beds: int


@dataclass
class AllocationPlan:
    """A recommendation only; this type never reserves or dispatches resources."""

    units: list[dict[str, object]] = field(default_factory=list)
    hospital: dict[str, object] | None = None
    shortfall: dict[str, int] = field(default_factory=dict)
    warnings: list[str] = field(default_factory=list)


def estimate_eta_minutes(distance_km: float) -> int:
    """Return a straight-line estimated ETA, rounded up with a one-minute floor."""
    return max(MIN_ETA_MINUTES, math.ceil(distance_km / DEFAULT_SPEED_KMH * 60))


def _unit_distance(incident_lat: float, incident_lng: float, unit: AvailableUnit) -> float:
    return haversine_km(incident_lat, incident_lng, unit.latitude, unit.longitude)


def compute_allocation(
    incident_lat: float,
    incident_lng: float,
    required: Mapping[ResourceType, int] | Mapping[str, int],
    available_units: Sequence[AvailableUnit],
    available_hospitals: Sequence[AvailableHospital],
) -> AllocationPlan:
    """Produce a deterministic allocation and hospital recommendation.

    Inputs are snapshots. This function does not write to a database, mutate an
    input, reserve a resource, or change an incident's status.
    """
    normalized_required = clamp_counts(required)
    plan = AllocationPlan()

    for resource_type in ResourceType:
        count = normalized_required[resource_type]
        if count == 0:
            continue
        candidates = [
            unit for unit in available_units if unit.is_available and unit.type == resource_type
        ]
        candidates.sort(
            key=lambda unit: (
                _unit_distance(incident_lat, incident_lng, unit),
                unit.call_sign,
                unit.id,
            )
        )
        selected = candidates[:count]
        missing = count - len(selected)
        if missing:
            plan.shortfall[resource_type.value] = missing
            if SHORTFALL_WARNING not in plan.warnings:
                plan.warnings.append(SHORTFALL_WARNING)

        for unit in selected:
            raw_distance_km = _unit_distance(incident_lat, incident_lng, unit)
            plan.units.append(
                {
                    "id": unit.id,
                    "type": unit.type.value,
                    "call_sign": unit.call_sign,
                    "distance_km": round(raw_distance_km, 2),
                    "eta_minutes": estimate_eta_minutes(raw_distance_km),
                    "estimate": True,
                }
            )

    if normalized_required[ResourceType.AMBULANCE] > 0:
        hospitals = [hospital for hospital in available_hospitals if hospital.available_beds >= 1]
        if hospitals:
            hospitals.sort(
                key=lambda hospital: (
                    haversine_km(
                        incident_lat,
                        incident_lng,
                        hospital.latitude,
                        hospital.longitude,
                    ),
                    hospital.name,
                    hospital.id,
                )
            )
            selected_hospital = hospitals[0]
            raw_distance_km = haversine_km(
                incident_lat,
                incident_lng,
                selected_hospital.latitude,
                selected_hospital.longitude,
            )
            plan.hospital = {
                "id": selected_hospital.id,
                "name": selected_hospital.name,
                "distance_km": round(raw_distance_km, 2),
                "available_beds": selected_hospital.available_beds,
            }
        else:
            plan.warnings.append(NO_HOSPITAL_CAPACITY_WARNING)

    return plan
