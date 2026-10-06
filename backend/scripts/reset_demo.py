"""Reset demo data to a clean seeded state.

Forces a seed reset for hospitals and resources.
"""

from __future__ import annotations

import logging
import sys
from pathlib import Path

# Ensure backend root is on sys.path when script is run directly
_backend_root = Path(__file__).resolve().parent.parent
if str(_backend_root) not in sys.path:
    sys.path.insert(0, str(_backend_root))

from app.core.db import SessionLocal
from scripts.seed import seed_database

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("reset_demo")


def main() -> None:
    """Reset demo resources and hospitals to initial seed values."""
    logger.info("Resetting demo data to clean seeded state...")
    with SessionLocal() as db:
        h_count, r_count = seed_database(db, force=True)
        logger.info("Reset demo complete: %d hospitals, %d resources reset.", h_count, r_count)


if __name__ == "__main__":
    main()
