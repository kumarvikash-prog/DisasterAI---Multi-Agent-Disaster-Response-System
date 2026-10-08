"""SQLAlchemy models for incidents and reports modules.

Tables: incidents, reports.
"""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship, synonym
from sqlalchemy.types import JSON

from app.core.db import Base
from app.shared.enums import IncidentStatus
from app.shared.time import utcnow


class Incident(Base):
    """Core emergency incident entity managed by the triage workflow."""

    __tablename__ = "incidents"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(
        String(16),
        unique=True,
        nullable=False,
    )
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default=IncidentStatus.SUBMITTED.value,
    )
    hazard_types: Mapped[list[str]] = mapped_column(
        JSON().with_variant(ARRAY(Text()), "postgresql"),
        nullable=False,
        default=list,
    )
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_text: Mapped[str | None] = mapped_column(String(300), nullable=True)
    people_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    summary: Mapped[str | None] = mapped_column(String(500), nullable=True)
    urgency: Mapped[str | None] = mapped_column(String(10), nullable=True)
    risk_flags: Mapped[list[str]] = mapped_column(
        JSON().with_variant(ARRAY(Text()), "postgresql"),
        nullable=False,
        default=list,
    )
    required_resources: Mapped[dict[str, Any]] = mapped_column(
        JSON().with_variant(JSONB, "postgresql"),
        nullable=False,
        default=dict,
    )
    priority_score: Mapped[int | None] = mapped_column(SmallInteger, nullable=True)
    priority_level: Mapped[str | None] = mapped_column(String(10), nullable=True)
    priority_override_level: Mapped[str | None] = mapped_column(String(10), nullable=True)
    priority_override_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    needs_manual_review: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    analysis_attempts: Mapped[int] = mapped_column(SmallInteger, nullable=False, default=0)
    destination_hospital_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("hospitals.id", ondelete="SET NULL"),
        nullable=True,
    )
    reject_reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    resolution_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reviewed_by: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    dispatched_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rejected_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    lat = synonym("latitude")
    lng = synonym("longitude")

    @property
    def priority_override(self) -> str | None:
        return self.priority_override_level

    @priority_override.setter
    def priority_override(self, val: str | None) -> None:
        self.priority_override_level = val

    reports: Mapped[list[Report]] = relationship(
        "Report", back_populates="incident", cascade="all, delete-orphan"
    )
    destination_hospital = relationship("Hospital", foreign_keys=[destination_hospital_id])
    reviewer = relationship("User", foreign_keys=[reviewed_by])
    audit_logs = relationship("AuditLog", back_populates="incident")
    recommendations = relationship(
        "Recommendation", back_populates="incident", cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('SUBMITTED', 'ANALYZING', 'PENDING_REVIEW', "
            "'DISPATCHED', 'RESOLVED', 'REJECTED')",
            name="ck_incidents_status",
        ),
        CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_incidents_latitude",
        ),
        CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_incidents_longitude",
        ),
        CheckConstraint(
            "people_count IS NULL OR (people_count >= 0 AND people_count <= 100000)",
            name="ck_incidents_people_count",
        ),
        CheckConstraint(
            "priority_score IS NULL OR (priority_score >= 0 AND priority_score <= 100)",
            name="ck_incidents_priority_score",
        ),
        CheckConstraint(
            "urgency IS NULL OR urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_urgency",
        ),
        CheckConstraint(
            "priority_level IS NULL OR priority_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_priority_level",
        ),
        CheckConstraint(
            "priority_override_level IS NULL OR "
            "priority_override_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_priority_override_level",
        ),
        Index("ix_incidents_created_at", "created_at"),
        Index(
            "ix_incidents_status_priority_created",
            "status",
            text("priority_score DESC"),
            "created_at",
        ),
    )


class Report(Base):
    """Citizen report attached to an incident."""

    __tablename__ = "reports"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    incident_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
    )
    description: Mapped[str] = mapped_column(Text, nullable=False)
    people_count: Mapped[int | None] = mapped_column(Integer, nullable=True)
    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    location_text: Mapped[str | None] = mapped_column(String(300), nullable=True)
    idempotency_key: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    lat = synonym("latitude")
    lng = synonym("longitude")

    incident: Mapped[Incident] = relationship("Incident", back_populates="reports")
    user = relationship("User", foreign_keys=[user_id])

    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "idempotency_key",
            name="uq_reports_user_id_idempotency_key",
        ),
        CheckConstraint(
            "length(trim(description)) >= 10 AND length(description) <= 2000",
            name="ck_reports_description_length",
        ),
        CheckConstraint(
            "people_count IS NULL OR (people_count >= 0 AND people_count <= 100000)",
            name="ck_reports_people_count",
        ),
        CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_reports_latitude",
        ),
        CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_reports_longitude",
        ),
        Index("ix_reports_incident_id", "incident_id"),
        Index("ix_reports_user_id_created_at", "user_id", "created_at"),
    )


# Register the string-based relationship target whenever incident models load.
from app.modules.recommendations.models import Recommendation as Recommendation  # noqa: E402, F401
