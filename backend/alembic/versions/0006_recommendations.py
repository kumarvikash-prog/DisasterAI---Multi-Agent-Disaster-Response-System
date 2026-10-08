"""M1.5 Part 2 — advisory triage recommendation records.

Revision ID: 0006
Revises: 0005
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    op.create_table(
        "recommendations",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("incident_id", sa.UUID(), nullable=False),
        sa.Column("status", sa.String(12), nullable=False, server_default="ACTIVE"),
        sa.Column("plan", postgresql.JSONB(), nullable=False),
        sa.Column("requested", postgresql.JSONB(), nullable=False),
        sa.Column("rationale", sa.Text(), nullable=False),
        sa.Column("source", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("id", name="pk_recommendations"),
        sa.ForeignKeyConstraint(
            ["incident_id"], ["incidents.id"], name="fk_recommendations_incident_id_incidents", ondelete="CASCADE"
        ),
        sa.CheckConstraint("status IN ('ACTIVE', 'SUPERSEDED', 'APPROVED')", name="ck_recommendations_status"),
        sa.CheckConstraint("source IN ('AI', 'MANUAL_EDIT')", name="ck_recommendations_source"),
    )
    op.create_index("ix_recommendations_incident_id", "recommendations", ["incident_id"])
    op.create_index(
        "uq_recommendations_active_incident",
        "recommendations",
        ["incident_id"],
        unique=True,
        postgresql_where=sa.text("status = 'ACTIVE'"),
    )


def downgrade() -> None:
    op.drop_index("uq_recommendations_active_incident", table_name="recommendations")
    op.drop_index("ix_recommendations_incident_id", table_name="recommendations")
    op.drop_table("recommendations")
