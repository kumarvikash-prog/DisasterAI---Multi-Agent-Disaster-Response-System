"""M1.3 — incidents, reports, and audit_logs tables.

Creates:
  - incidents table with code sequence default, optimistic concurrency version, and indexes
  - reports table with user idempotency unique constraint and field length checks
  - audit_logs table (append-only)
  - PostgreSQL trigger and function preventing UPDATE and DELETE on audit_logs

Downgrade drops the trigger, function, audit_logs, reports, and incidents tables.
This migration MUST run after 0003.
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | None = None
depends_on: str | None = None


def upgrade() -> None:
    # Ensure incident code sequence exists
    op.execute(
        sa.text(
            "CREATE SEQUENCE IF NOT EXISTS incident_code_seq START WITH 1 INCREMENT BY 1 NO MAXVALUE"
        )
    )

    # 1. Incidents table
    op.create_table(
        "incidents",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column(
            "code",
            sa.String(16),
            nullable=False,
            server_default=sa.text("'INC-' || lpad(nextval('incident_code_seq')::text, 6, '0')"),
        ),
        sa.Column("status", sa.String(24), nullable=False, server_default="SUBMITTED"),
        sa.Column(
            "hazard_types",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("location_text", sa.String(300), nullable=True),
        sa.Column("people_count", sa.Integer(), nullable=True),
        sa.Column("summary", sa.String(500), nullable=True),
        sa.Column("urgency", sa.String(10), nullable=True),
        sa.Column(
            "risk_flags",
            postgresql.ARRAY(sa.Text()),
            nullable=False,
            server_default=sa.text("'{}'::text[]"),
        ),
        sa.Column(
            "required_resources",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.Column("priority_score", sa.SmallInteger(), nullable=True),
        sa.Column("priority_level", sa.String(10), nullable=True),
        sa.Column("priority_override_level", sa.String(10), nullable=True),
        sa.Column("priority_override_reason", sa.String(300), nullable=True),
        sa.Column("needs_manual_review", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            "analysis_attempts",
            sa.SmallInteger(),
            nullable=False,
            server_default=sa.text("0"),
        ),
        sa.Column("destination_hospital_id", sa.UUID(), nullable=True),
        sa.Column("reject_reason", sa.String(300), nullable=True),
        sa.Column("resolution_note", sa.String(500), nullable=True),
        sa.Column("reviewed_by", sa.UUID(), nullable=True),
        sa.Column("dispatched_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("resolved_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("rejected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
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
        sa.PrimaryKeyConstraint("id", name="pk_incidents"),
        sa.UniqueConstraint("code", name="uq_incidents_code"),
        sa.ForeignKeyConstraint(
            ["destination_hospital_id"],
            ["hospitals.id"],
            name="fk_incidents_destination_hospital_id_hospitals",
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["reviewed_by"],
            ["users.id"],
            name="fk_incidents_reviewed_by_users",
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "status IN ('SUBMITTED', 'ANALYZING', 'PENDING_REVIEW', 'DISPATCHED', 'RESOLVED', 'REJECTED')",
            name="ck_incidents_status",
        ),
        sa.CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_incidents_latitude",
        ),
        sa.CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_incidents_longitude",
        ),
        sa.CheckConstraint(
            "people_count IS NULL OR (people_count >= 0 AND people_count <= 100000)",
            name="ck_incidents_people_count",
        ),
        sa.CheckConstraint(
            "priority_score IS NULL OR (priority_score >= 0 AND priority_score <= 100)",
            name="ck_incidents_priority_score",
        ),
        sa.CheckConstraint(
            "urgency IS NULL OR urgency IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_urgency",
        ),
        sa.CheckConstraint(
            "priority_level IS NULL OR priority_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_priority_level",
        ),
        sa.CheckConstraint(
            "priority_override_level IS NULL OR priority_override_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')",
            name="ck_incidents_priority_override_level",
        ),
    )

    op.create_index(
        "ix_incidents_created_at",
        "incidents",
        ["created_at"],
    )
    op.execute(
        sa.text(
            "CREATE INDEX ix_incidents_status_priority_created ON incidents (status, priority_score DESC, created_at)"
        )
    )

    # 2. Reports table
    op.create_table(
        "reports",
        sa.Column("id", sa.UUID(), nullable=False),
        sa.Column("incident_id", sa.UUID(), nullable=False),
        sa.Column("user_id", sa.UUID(), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("people_count", sa.Integer(), nullable=True),
        sa.Column("latitude", sa.Float(), nullable=False),
        sa.Column("longitude", sa.Float(), nullable=False),
        sa.Column("location_text", sa.String(300), nullable=True),
        sa.Column("idempotency_key", sa.UUID(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.PrimaryKeyConstraint("id", name="pk_reports"),
        sa.ForeignKeyConstraint(
            ["incident_id"],
            ["incidents.id"],
            name="fk_reports_incident_id_incidents",
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["user_id"],
            ["users.id"],
            name="fk_reports_user_id_users",
            ondelete="CASCADE",
        ),
        sa.UniqueConstraint(
            "user_id",
            "idempotency_key",
            name="uq_reports_user_id_idempotency_key",
        ),
        sa.CheckConstraint(
            "length(trim(description)) >= 10 AND length(description) <= 2000",
            name="ck_reports_description_length",
        ),
        sa.CheckConstraint(
            "people_count IS NULL OR (people_count >= 0 AND people_count <= 100000)",
            name="ck_reports_people_count",
        ),
        sa.CheckConstraint(
            "latitude >= -90.0 AND latitude <= 90.0",
            name="ck_reports_latitude",
        ),
        sa.CheckConstraint(
            "longitude >= -180.0 AND longitude <= 180.0",
            name="ck_reports_longitude",
        ),
    )

    op.create_index(
        "ix_reports_incident_id",
        "reports",
        ["incident_id"],
    )
    op.create_index(
        "ix_reports_user_id_created_at",
        "reports",
        ["user_id", "created_at"],
    )

    # 3. Audit logs table
    op.create_table(
        "audit_logs",
        sa.Column(
            "id",
            sa.BigInteger(),
            sa.Identity(always=False),
            nullable=False,
        ),
        sa.Column(
            "occurred_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.text("now()"),
        ),
        sa.Column("actor_type", sa.String(10), nullable=False),
        sa.Column("actor_id", sa.UUID(), nullable=True),
        sa.Column("action", sa.String(40), nullable=False),
        sa.Column("entity_type", sa.String(30), nullable=False),
        sa.Column("entity_id", sa.UUID(), nullable=False),
        sa.Column("incident_id", sa.UUID(), nullable=True),
        sa.Column(
            "details",
            postgresql.JSONB(),
            nullable=False,
            server_default=sa.text("'{}'::jsonb"),
        ),
        sa.PrimaryKeyConstraint("id", name="pk_audit_logs"),
        sa.ForeignKeyConstraint(
            ["incident_id"],
            ["incidents.id"],
            name="fk_audit_logs_incident_id_incidents",
            ondelete="SET NULL",
        ),
        sa.CheckConstraint(
            "actor_type IN ('USER', 'AI', 'SYSTEM')",
            name="ck_audit_logs_actor_type",
        ),
    )

    op.create_index(
        "ix_audit_logs_incident_id",
        "audit_logs",
        ["incident_id"],
    )
    op.create_index(
        "ix_audit_logs_occurred_at",
        "audit_logs",
        ["occurred_at"],
    )

    # 4. Trigger preventing UPDATE or DELETE on audit_logs
    op.execute(
        sa.text(
            """
            CREATE OR REPLACE FUNCTION audit_logs_prevent_modification()
            RETURNS TRIGGER AS $$
            BEGIN
                RAISE EXCEPTION 'audit_logs is append-only: UPDATE and DELETE operations are prohibited';
            END;
            $$ LANGUAGE plpgsql;
            """
        )
    )
    op.execute(
        sa.text(
            """
            CREATE TRIGGER trg_audit_logs_append_only
            BEFORE UPDATE OR DELETE ON audit_logs
            FOR EACH ROW EXECUTE FUNCTION audit_logs_prevent_modification();
            """
        )
    )


def downgrade() -> None:
    op.execute(sa.text("DROP TRIGGER IF EXISTS trg_audit_logs_append_only ON audit_logs"))
    op.execute(sa.text("DROP FUNCTION IF EXISTS audit_logs_prevent_modification()"))
    op.drop_index("ix_audit_logs_occurred_at", table_name="audit_logs")
    op.drop_index("ix_audit_logs_incident_id", table_name="audit_logs")
    op.drop_table("audit_logs")
    op.drop_index("ix_reports_user_id_created_at", table_name="reports")
    op.drop_index("ix_reports_incident_id", table_name="reports")
    op.drop_table("reports")
    op.drop_index("ix_incidents_status_priority_created", table_name="incidents")
    op.drop_index("ix_incidents_created_at", table_name="incidents")
    op.drop_table("incidents")
