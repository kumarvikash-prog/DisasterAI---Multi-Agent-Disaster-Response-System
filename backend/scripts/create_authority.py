"""Create or update the authority account idempotently.

Usage:
    python scripts/create_authority.py
    python scripts/create_authority.py --reset-password

Reads AUTHORITY_EMAIL and AUTHORITY_PASSWORD from environment / .env.

Environment variables:
    AUTHORITY_EMAIL    — email for the authority account (required)
    AUTHORITY_PASSWORD — password (required, 8-72 bytes UTF-8)

The script is safe to run multiple times.
On the second run without --reset-password it is a no-op.
"""

from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path

# Add backend to sys.path so we can import app modules when run directly
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

os.environ.setdefault("ENV", "development")


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or update the authority account.")
    parser.add_argument(
        "--reset-password",
        action="store_true",
        help="Update the password even if the account already exists.",
    )
    args = parser.parse_args()

    authority_email = os.environ.get("AUTHORITY_EMAIL")
    authority_password = os.environ.get("AUTHORITY_PASSWORD")

    if not authority_email:
        print("ERROR: AUTHORITY_EMAIL environment variable is not set.", file=sys.stderr)
        sys.exit(1)
    if not authority_password:
        print("ERROR: AUTHORITY_PASSWORD environment variable is not set.", file=sys.stderr)
        sys.exit(1)

    # Import after path/env setup so DATABASE_URL is available
    from app.core.db import SessionLocal
    from app.core.security import hash_password
    from app.modules.users.models import User
    from app.modules.users.repository import create_user, get_user_by_email

    db = SessionLocal()
    try:
        existing = get_user_by_email(db, authority_email)

        if existing:
            if args.reset_password:
                existing.password_hash = hash_password(authority_password)
                db.commit()
                print(f"Password updated for authority account: {authority_email}")
            else:
                print(f"Authority account already exists: {authority_email} (no changes made)")
        else:
            new_hash = hash_password(authority_password)
            user = create_user(
                db,
                name="Authority",
                email=authority_email,
                password_hash=new_hash,
                role="AUTHORITY",
            )
            db.commit()
            print(f"Authority account created: {authority_email}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
