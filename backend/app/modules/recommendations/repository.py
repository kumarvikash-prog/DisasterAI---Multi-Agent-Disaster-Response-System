"""Database-only access functions for M1.5 recommendations."""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.modules.recommendations.models import Recommendation
from app.shared.enums import RecommendationStatus


def create_recommendation(
    db: Session,
    *,
    incident_id: uuid.UUID,
    plan: dict[str, Any],
    requested: dict[str, Any],
    rationale: str,
    source: str,
) -> Recommendation:
    """Add one ACTIVE recommendation and flush it within the caller transaction."""
    recommendation = Recommendation(
        incident_id=incident_id,
        status=RecommendationStatus.ACTIVE.value,
        plan=plan,
        requested=requested,
        rationale=rationale,
        source=source,
    )
    db.add(recommendation)
    db.flush()
    return recommendation


def get_recommendation_by_id(db: Session, recommendation_id: uuid.UUID) -> Recommendation | None:
    """Retrieve one recommendation by its primary key."""
    return db.get(Recommendation, recommendation_id)


def get_active_recommendation(db: Session, incident_id: uuid.UUID) -> Recommendation | None:
    """Retrieve the current advisory recommendation for an incident."""
    stmt = select(Recommendation).where(
        Recommendation.incident_id == incident_id,
        Recommendation.status == RecommendationStatus.ACTIVE.value,
    )
    return db.execute(stmt).scalars().first()


def get_active_recommendation_for_update(
    db: Session, incident_id: uuid.UUID, recommendation_id: uuid.UUID
) -> Recommendation | None:
    """Lock one current recommendation selected by an approving authority."""
    stmt = (
        select(Recommendation)
        .where(
            Recommendation.id == recommendation_id,
            Recommendation.incident_id == incident_id,
            Recommendation.status == RecommendationStatus.ACTIVE.value,
        )
        .with_for_update()
    )
    return db.execute(stmt).scalars().first()


def list_recommendations_for_incident(
    db: Session, incident_id: uuid.UUID
) -> Sequence[Recommendation]:
    """Retrieve immutable recommendation history, newest first."""
    stmt = (
        select(Recommendation)
        .where(Recommendation.incident_id == incident_id)
        .order_by(Recommendation.created_at.desc())
    )
    return db.execute(stmt).scalars().all()


def supersede_active_recommendation(db: Session, incident_id: uuid.UUID) -> bool:
    """Mark the current ACTIVE row SUPERSEDED without altering historical data."""
    result = db.execute(
        update(Recommendation)
        .where(
            Recommendation.incident_id == incident_id,
            Recommendation.status == RecommendationStatus.ACTIVE.value,
        )
        .values(status=RecommendationStatus.SUPERSEDED.value)
    )
    return result.rowcount > 0


def update_recommendation_status(
    db: Session, recommendation_id: uuid.UUID, *, status: RecommendationStatus | str
) -> bool:
    """Update recommendation lifecycle status for a later workflow step."""
    value = status.value if isinstance(status, RecommendationStatus) else status
    result = db.execute(
        update(Recommendation).where(Recommendation.id == recommendation_id).values(status=value)
    )
    return result.rowcount == 1
