"""Secure bootstrap command for provisioning the first ADMIN account.

Usage (from the backend directory):
    python scripts/create_admin.py

This script asks for the admin name, email, and password (entered securely
without echoing). It hashes the password with the existing LifeLink
password hashing implementation and creates a single ADMIN user. It refuses
to create a duplicate account for an email that already exists.

It does NOT:
  - hardcode default credentials
  - expose a public unauthenticated API
  - run migrations or modify the database schema
  - auto-create an admin on server start
"""

from __future__ import annotations

import asyncio
import getpass
import os
import sys
from uuid import uuid4

# Ensure the backend package is importable when run as a script.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from dotenv import load_dotenv

load_dotenv()

from app.core.config import settings  # noqa: E402
from app.core.database import get_db_context  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.models import User  # noqa: E402
from app.models.enums import UserRole  # noqa: E402
from sqlalchemy import select  # noqa: E402


async def _email_exists(session, email: str) -> bool:
    result = await session.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    )
    return result.scalar_one_or_none() is not None


async def main() -> int:
    print("LifeLink admin bootstrap")
    print("------------------------")
    print("This will create one ADMIN account in the configured database.")
    print()

    # Collect inputs.
    try:
        first_name = input("Admin first name: ").strip()
        last_name = input("Admin last name: ").strip()
        email = input("Admin email: ").strip().lower()
    except (EOFError, KeyboardInterrupt):
        print("\nAborted.")
        return 1

    if not first_name or not last_name or not email:
        print("First name, last name, and email are required.")
        return 1

    # Secure password entry (never printed).
    try:
        password = getpass.getpass("Admin password: ")
        confirm = getpass.getpass("Confirm password: ")
    except (EOFError, KeyboardInterrupt):
        print("\nAborted.")
        return 1

    if not password or len(password) < 8:
        print("Password must be at least 8 characters long.")
        return 1
    if password != confirm:
        print("Passwords do not match.")
        return 1

    # Hash using the existing auth password hashing implementation.
    password_hash = hash_password(password)

    # Persist.
    async with get_db_context() as session:
        if await _email_exists(session, email):
            print(f"An account with email '{email}' already exists. Aborting to prevent duplicate.")
            return 1

        user = User(
            id=uuid4(),
            email=email,
            password_hash=password_hash,
            role=UserRole.ADMIN,
            first_name=first_name,
            last_name=last_name,
            is_active=True,
            hospital_id=None,
            email_hash=None,
        )
        session.add(user)
        await session.commit()
        await session.refresh(user)

    print()
    print("Admin account created successfully.")
    print(f"  Email: {email}")
    print(f"  Role:  ADMIN")
    print(f"  ID:    {user.id}")
    print()
    print("You can now open the LifeLink login page, select Admin, and sign in.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main()))
    except Exception as exc:  # noqa: BLE001
        print(f"Bootstrap failed: {exc}", file=sys.stderr)
        raise SystemExit(1)