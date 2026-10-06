"""SQLAlchemy models for the resources module.

Tables: resources.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Float, Index, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base
from app.shared.enums import ResourceStatus
from app.shared.time import utcnow


class Resource(Base):
    """Emergency response unit (vehicle or team)."""

    __tablename__ = "resources"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    type: Mapped[str] = mapped_column(String(20), nullable=False)
    call_sign: Mapped[str] = mapped_column(String(30), nullable=False, unique=True)
    home_base_name: Mapped[str] = mapped_column(String(100), nullable=False)
    home_latitude: Mapped[float] = mapped_column(Float, nullable=False)
    home_longitude: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(
        String(12), nullable=False, default=ResourceStatus.AVAILABLE.value
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow
    )

    __table_args__ = (
        CheckConstraint(
            "type IN ('AMBULANCE', 'FIRE_TRUCK', 'RESCUE_TEAM', 'MEDICAL_TEAM')",
            name="ck_resources_type",
        ),
        CheckConstraint(
            "status IN ('AVAILABLE', 'ASSIGNED')",
            name="ck_resources_status",
        ),
        CheckConstraint(
            "home_latitude >= -90.0 AND home_latitude <= 90.0",
            name="ck_resources_latitude",
        ),
        CheckConstraint(
            "home_longitude >= -180.0 AND home_longitude <= 180.0",
            name="ck_resources_longitude",
        ),
        Index("ix_resources_type_status", "type", "status"),
    )
