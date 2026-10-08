"""Alembic environment configuration.

Reads DATABASE_URL for migrations.
Uses the SQLAlchemy metadata from all modules (auto-generates migrations).
"""

from __future__ import annotations

import os
from logging.config import fileConfig

from dotenv import load_dotenv
from sqlalchemy import engine_from_config, pool

from alembic import context

# Load .env for local CLI runs when DATABASE_URL is not pre-exported
load_dotenv()

# ── Alembic config ────────────────────────────────────────────────────────────
config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

# ── Use DATABASE_URL for migrations ───────────────────────────────────────────
db_url = os.environ.get("DATABASE_URL", "")
if not db_url:
    raise RuntimeError("DATABASE_URL must be set before running Alembic.")

# Rewrite plain 'postgresql://' to 'postgresql+psycopg://' for psycopg 3
if db_url.startswith("postgresql://") and not db_url.startswith("postgresql+psycopg://"):
    db_url = "postgresql+psycopg://" + db_url[len("postgresql://") :]

config.set_main_option("sqlalchemy.url", db_url)

# ── Import the shared Base and all model modules so autogenerate sees them ────
from app.core.db import Base  # noqa: E402
from app.modules.ai.models import AIAnalysis  # noqa: F401, E402
from app.modules.assignments.models import Assignment  # noqa: F401, E402
from app.modules.audit.models import AuditLog  # noqa: F401, E402
from app.modules.hospitals.models import Hospital  # noqa: F401, E402
from app.modules.incidents.models import Incident, Report  # noqa: F401, E402
from app.modules.resources.models import Resource  # noqa: F401, E402
from app.modules.recommendations.models import Recommendation  # noqa: F401, E402

# Import all models so Alembic autogenerate sees them in Base.metadata
from app.modules.users.models import RefreshToken, User  # noqa: F401, E402

target_metadata = Base.metadata

# ── Naming convention for constraints (reproducible migration names) ──────────

naming_convention = {
    "ix": "ix_%(column_0_label)s",
    "uq": "uq_%(table_name)s_%(column_0_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}
target_metadata.naming_convention = naming_convention


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode (no live DB connection, generates SQL)."""
    context.configure(
        url=db_url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode (requires a live DB connection)."""
    connectable = engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,  # Alembic should not pool connections
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
