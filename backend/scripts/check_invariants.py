"""Read-only M1.6 data-integrity checker safe to run against production."""

from __future__ import annotations

from sqlalchemy import select

from app.core.db import SessionLocal
from app.modules.assignments.models import Assignment
from app.modules.incidents.models import Incident
from app.modules.resources.models import Resource
from app.shared.enums import AssignmentStatus, IncidentStatus, ResourceStatus


def find_violations() -> list[str]:
    """Return every checked invariant violation without changing database state."""
    db = SessionLocal()
    try:
        resources = db.execute(select(Resource)).scalars().all()
        assignments = (
            db.execute(select(Assignment).where(Assignment.status == AssignmentStatus.ACTIVE.value))
            .scalars()
            .all()
        )
        incidents = (
            db.execute(
                select(Incident).where(
                    Incident.status.in_(
                        [
                            IncidentStatus.DISPATCHED.value,
                            IncidentStatus.RESOLVED.value,
                            IncidentStatus.REJECTED.value,
                        ]
                    )
                )
            )
            .scalars()
            .all()
        )
    finally:
        db.close()

    assignments_by_resource: dict[object, list[Assignment]] = {}
    assignments_by_incident: dict[object, list[Assignment]] = {}
    for assignment in assignments:
        assignments_by_resource.setdefault(assignment.resource_id, []).append(assignment)
        assignments_by_incident.setdefault(assignment.incident_id, []).append(assignment)

    violations: list[str] = []
    for resource in resources:
        active = assignments_by_resource.get(resource.id, [])
        if resource.status == ResourceStatus.ASSIGNED.value and len(active) != 1:
            violations.append(
                f"resource {resource.call_sign} is ASSIGNED but has "
                f"{len(active)} ACTIVE assignments"
            )
        if active and resource.status != ResourceStatus.ASSIGNED.value:
            violations.append(
                f"resource {resource.call_sign} has an ACTIVE assignment but is {resource.status}"
            )
        if len(active) > 1:
            violations.append(f"resource {resource.call_sign} has {len(active)} ACTIVE assignments")

    for incident in incidents:
        active = assignments_by_incident.get(incident.id, [])
        if incident.status == IncidentStatus.DISPATCHED.value and not active:
            violations.append(f"incident {incident.code} is DISPATCHED with no ACTIVE assignments")
        if (
            incident.status in {IncidentStatus.RESOLVED.value, IncidentStatus.REJECTED.value}
            and active
        ):
            violations.append(
                f"incident {incident.code} is {incident.status} with ACTIVE assignments"
            )
    return violations


def main() -> int:
    violations = find_violations()
    if not violations:
        print("Invariant check passed: no violations found.")  # noqa: T201
        return 0
    print("Invariant violations:")  # noqa: T201
    for violation in violations:
        print(f"- {violation}")  # noqa: T201
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
