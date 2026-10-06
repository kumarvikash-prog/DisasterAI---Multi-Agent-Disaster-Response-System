"""Seed script — inserts default resources and hospitals idempotently.

Run after migrations:
    python scripts/seed.py
    python scripts/seed.py --force  # to reset hospital operational capacity

Uses call_sign / hospital name as the lookup key.
Does NOT overwrite hospital bed counts edited by the authority unless --force is specified.
"""

from __future__ import annotations

import argparse
import logging
import sys
from pathlib import Path

# Ensure backend root is on sys.path when script is run directly
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

from sqlalchemy.orm import Session

from app.core.db import SessionLocal
from app.modules.hospitals.repository import create_hospital, get_hospital_by_name
from app.modules.resources.repository import create_resource, get_resource_by_call_sign
from app.shared.enums import ResourceStatus, ResourceType
from app.shared.time import utcnow

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("seed")

SEED_HOSPITALS = [
    {
        "name": "Central City Hospital",
        "latitude": 23.2599,
        "longitude": 77.4126,
        "total_beds": 120,
        "available_beds": 40,
        "icu_total": 20,
        "icu_available": 6,
    },
    {
        "name": "Lakeview General Hospital",
        "latitude": 23.2380,
        "longitude": 77.4010,
        "total_beds": 80,
        "available_beds": 25,
        "icu_total": 10,
        "icu_available": 3,
    },
    {
        "name": "North Valley Medical Centre",
        "latitude": 23.3000,
        "longitude": 77.4300,
        "total_beds": 60,
        "available_beds": 18,
        "icu_total": 8,
        "icu_available": 2,
    },
    {
        "name": "Railway District Hospital",
        "latitude": 23.2690,
        "longitude": 77.4180,
        "total_beds": 100,
        "available_beds": 30,
        "icu_total": 12,
        "icu_available": 4,
    },
    {
        "name": "East Point Hospital",
        "latitude": 23.2500,
        "longitude": 77.4700,
        "total_beds": 50,
        "available_beds": 15,
        "icu_total": 6,
        "icu_available": 2,
    },
    {
        "name": "West End Trauma Centre",
        "latitude": 23.2400,
        "longitude": 77.3600,
        "total_beds": 70,
        "available_beds": 20,
        "icu_total": 15,
        "icu_available": 5,
    },
]

FIRE_STATIONS = {
    "FS-A": (23.2650, 77.4000),
    "FS-B": (23.2800, 77.4500),
    "FS-C": (23.2300, 77.4300),
    "FS-D": (23.3050, 77.3900),
}


def _build_seed_resources() -> list[dict]:
    """Build the complete list of 24 default emergency resources."""
    resources: list[dict] = []

    # 12 Ambulances: 2 per hospital base
    ambulance_mapping = [
        ("AMB-01", "Central City Hospital", 23.2599, 77.4126),
        ("AMB-02", "Central City Hospital", 23.2599, 77.4126),
        ("AMB-03", "Lakeview General Hospital", 23.2380, 77.4010),
        ("AMB-04", "Lakeview General Hospital", 23.2380, 77.4010),
        ("AMB-05", "North Valley Medical Centre", 23.3000, 77.4300),
        ("AMB-06", "North Valley Medical Centre", 23.3000, 77.4300),
        ("AMB-07", "Railway District Hospital", 23.2690, 77.4180),
        ("AMB-08", "Railway District Hospital", 23.2690, 77.4180),
        ("AMB-09", "East Point Hospital", 23.2500, 77.4700),
        ("AMB-10", "East Point Hospital", 23.2500, 77.4700),
        ("AMB-11", "West End Trauma Centre", 23.2400, 77.3600),
        ("AMB-12", "West End Trauma Centre", 23.2400, 77.3600),
    ]
    for call_sign, base_name, lat, lng in ambulance_mapping:
        resources.append(
            {
                "call_sign": call_sign,
                "type": ResourceType.AMBULANCE.value,
                "home_base_name": base_name,
                "home_latitude": lat,
                "home_longitude": lng,
                "status": ResourceStatus.AVAILABLE.value,
            }
        )

    # 4 Fire Trucks: 1 per fire station
    for idx, (station, coords) in enumerate(FIRE_STATIONS.items(), start=1):
        resources.append(
            {
                "call_sign": f"FT-0{idx}",
                "type": ResourceType.FIRE_TRUCK.value,
                "home_base_name": station,
                "home_latitude": coords[0],
                "home_longitude": coords[1],
                "status": ResourceStatus.AVAILABLE.value,
            }
        )

    # 4 Rescue Teams: 1 per fire station
    for idx, (station, coords) in enumerate(FIRE_STATIONS.items(), start=1):
        resources.append(
            {
                "call_sign": f"RT-0{idx}",
                "type": ResourceType.RESCUE_TEAM.value,
                "home_base_name": station,
                "home_latitude": coords[0],
                "home_longitude": coords[1],
                "status": ResourceStatus.AVAILABLE.value,
            }
        )

    # 4 Medical Teams: at 4 hospital bases
    medical_team_mapping = [
        ("MT-01", "Central City Hospital", 23.2599, 77.4126),
        ("MT-02", "Lakeview General Hospital", 23.2380, 77.4010),
        ("MT-03", "North Valley Medical Centre", 23.3000, 77.4300),
        ("MT-04", "Railway District Hospital", 23.2690, 77.4180),
    ]
    for call_sign, base_name, lat, lng in medical_team_mapping:
        resources.append(
            {
                "call_sign": call_sign,
                "type": ResourceType.MEDICAL_TEAM.value,
                "home_base_name": base_name,
                "home_latitude": lat,
                "home_longitude": lng,
                "status": ResourceStatus.AVAILABLE.value,
            }
        )

    return resources


def seed_database(db: Session, *, force: bool = False) -> tuple[int, int]:
    """Idempotently seed hospitals and resources into the database.

    Args:
        db: Active SQLAlchemy session.
        force: If True, reset hospital capacities and resource locations even if they exist.

    Returns:
        (hospitals_seeded_or_updated, resources_seeded_or_updated)
    """
    h_count = 0
    for h_data in SEED_HOSPITALS:
        existing = get_hospital_by_name(db, h_data["name"])
        if existing is None:
            create_hospital(
                db,
                name=h_data["name"],
                latitude=h_data["latitude"],
                longitude=h_data["longitude"],
                total_beds=h_data["total_beds"],
                available_beds=h_data["available_beds"],
                icu_total=h_data["icu_total"],
                icu_available=h_data["icu_available"],
            )
            h_count += 1
        elif force:
            existing.latitude = h_data["latitude"]
            existing.longitude = h_data["longitude"]
            existing.total_beds = h_data["total_beds"]
            existing.available_beds = h_data["available_beds"]
            existing.icu_total = h_data["icu_total"]
            existing.icu_available = h_data["icu_available"]
            existing.updated_at = utcnow()
            db.flush()
            h_count += 1

    r_count = 0
    seed_resources = _build_seed_resources()
    for r_data in seed_resources:
        existing_r = get_resource_by_call_sign(db, r_data["call_sign"])
        if existing_r is None:
            create_resource(
                db,
                type=r_data["type"],
                call_sign=r_data["call_sign"],
                home_base_name=r_data["home_base_name"],
                home_latitude=r_data["home_latitude"],
                home_longitude=r_data["home_longitude"],
                status=r_data["status"],
            )
            r_count += 1
        elif force:
            existing_r.type = r_data["type"]
            existing_r.home_base_name = r_data["home_base_name"]
            existing_r.home_latitude = r_data["home_latitude"]
            existing_r.home_longitude = r_data["home_longitude"]
            existing_r.status = r_data["status"]
            existing_r.updated_at = utcnow()
            db.flush()
            r_count += 1

    db.commit()
    return h_count, r_count


def main() -> None:
    """CLI entrypoint for running the seed script."""
    parser = argparse.ArgumentParser(description="Seed initial resources and hospitals.")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Force overwrite existing hospitals and resources with default seed values.",
    )
    args = parser.parse_args()

    logger.info("Starting seed process (force=%s)...", args.force)
    with SessionLocal() as db:
        h_count, r_count = seed_database(db, force=args.force)
        logger.info(
            "Seed completed successfully: %d hospitals, %d resources created or refreshed.",
            h_count,
            r_count,
        )


if __name__ == "__main__":
    main()
