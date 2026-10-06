"""M1.2 — resources and hospitals tables.

Creates:
  - resources table with status/type CHECK constraints and (type, status) index
  - hospitals table with bed/ICU capacity CHECK constraints and foreign key to users

Downgrade drops both tables and associated indexes/constraints.
This migration MUST run after 0002.
"""

from __future__ import annotations

import sqlalchemy as sa

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    """Create resources and hospitals tables."""
    op.create_table(
        "resources",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("type", sa.String(20), nullable=False),
        sa.Column("call_sign", sa.String(30), nullable=False),
        sa.Column("home_base_name", sa.String(100), nullable=False),
        sa.Column("home_latitude", sa.Float(), nullable=False),
        sa.Column("home_longitude", sa.Float(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="AVAILABLE"),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id", name="pk_resources"),
        sa.UniqueConstraint("call_sign", name="uq_resources_call_sign"),
        sa.CheckConstraint(
            "type IN ('AMBULANCE', 'FIRE_TRUCK', 'RESCUE_TEAM', 'MEDICAL_TEAM')",
            name="ck_resources_type",
        ),
        sa.CheckConstraint(
            "status IN ('AVAILABLE', 'ASSIGNED')",
            name="ck_resources_status",
        ),
        sa.CheckConstraint(
            "home_latitude >= -90.0 AND home_latitude <= 90.0",
            name="ck_resources_latitude",
        ),
        sa.CheckConstraint(
            "home_longitude >= -180.0 AND home_longitude <= 180.0",
            name="ck_resources_longitude",
        ),
    )
    op.create_index(
        "ix_resources_type_status",
        "resources",
        ["type", "status"],
    )

    op.create_table(
        "hospitals",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("total_beds", sa.Integer(), nullable=False),
        sa.Column("available_beds", sa.Integer(), nullable=False),
        sa.Column("icu_total", sa.Integer(), nullable=False),
        sa.Column("icu_available", sa.Integer(), nullable=False),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("updated_by", sa.UUID(), nullable=True),
        sa.PrimaryKeyConstraint("id", name="pk_hospitals"),
        sa.UniqueConstraint("name", name="uq_hospitals_name"),
        sa.ForeignKeyConstraint(
            ["updated_by"],
            ["users.id"],
            name="fk_hospitals_updated_by_users",
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "available_beds >= 0 AND available_beds <= total_beds",
            name="ck_hospitals_beds",
        ),
        sa.CheckConstraint(
            "icu_available >= 0 AND icu_available <= icu_total",
            name="ck_hospitals_icu",
        ),
        sa.CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_hospitals_latitude",
        ),
        sa.CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_hospitals_longitude",
        ),
    )


def downgrade() -> None:
    """Drop hospitals and resources tables."""
    op.drop_table("hospitals")
    op.drop_index("ix_resources_type_status", table_name="resources")
    op.drop_table("resources")
