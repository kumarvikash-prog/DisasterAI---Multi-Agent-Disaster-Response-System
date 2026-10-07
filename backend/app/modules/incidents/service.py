"""Domain service for incidents module.

Provides sequence-based incident code generation and business operations.
"""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy.orm import Session


def format_incident_code(seq_val: int) -> str:
    """Format an integer sequence value into the human-readable INC-XXXXXX pattern."""
    if seq_val < 0:
        raise ValueError(f"Sequence value must be non-negative: {seq_val}")
    return f"INC-{seq_val:06d}"


def generate_incident_code(db: Session) -> str:
    """Fetch the next value from PostgreSQL incident_code_seq and return formatted code.

    Guarantees thread-safe and transaction-safe uniqueness under concurrent requests.
    """
    seq_val = db.execute(sa.text("SELECT nextval('incident_code_seq')")).scalar_one()
    return format_incident_code(int(seq_val))
