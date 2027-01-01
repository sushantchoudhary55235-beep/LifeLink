"""One-time local admin promotion for an existing LifeLink PATIENT account.

Usage (from the backend directory):
    python scripts/promote_admin.py

This script:
  - finds an existing (non-deleted) account by email
  - shows the account and asks for explicit confirmation before changing it
  - changes the role from PATIENT to ADMIN (keeps the same ID and email)
  - keeps emergency requests and related records intact (no deletes)
  - sets is_active = True
  - resets the password through a hidden getpass prompt
  - hashes the new password with the existing hash_password implementation

It does NOT:
  - create a duplicate account
  - delete any database records
  - modify any other users
  - expose a public API
  - run migrations or modify the schema
  - auto-run on startup
"""

from __future__ import annotations

import asyncio
import getpass
import os
import sys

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


async def _find_user(session, email: str):
    result = await session.execute(
        select(User).where(User.email == email, User.deleted_at.is_(None))
    )
    return result.scalar_one_or_none()


async def main() -> int:
    print("LifeLink one-time admin promotion")
    print("--------------------------------")
    print("This promotes one existing PATIENT account to ADMIN.")
    print("No records are deleted and no other users are changed.")
    print()

    # Collect email.
    try:
        email = input("Account email to promote: ").strip().lower()
    except (EOFError, KeyboardInterrupt):
        print("\nAborted.")
        return 1

    if not email:
        print("Email is required.")
        return 1

    async with get_db_context() as session:
        user = await _find_user(session, email)

        if user is None:
            print(f"No active account found for email '{email}'. Aborting.")
            return 1

        # Safety: only promote PATIENT accounts.
        if user.role != UserRole.PATIENT:
            print(
                f"Account found but its role is '{user.role.value}', not PATIENT. "
                "Only PATIENT accounts can be promoted. Aborting."
            )
            return 1

        print()
        print("Account that will be modified:")
        print(f"  ID:        {user.id}")
        print(f"  Email:     {user.email}")
        print(f"  Name:      {user.first_name or ''} {user.last_name or ''}".strip())
        print(f"  Role:      {user.role.value}  ->  ADMIN")
        print(f"  Active:    {user.is_active}  ->  True")
        print()

        try:
            confirm = input("Type YES to confirm promotion: ").strip()
        except (EOFError, KeyboardInterrupt):
            print("\nAborted.")
            return 1

        if confirm != "YES":
            print("Confirmation not received. No changes made.")
            return 1

        # Secure password reset.
        try:
            password = getpass.getpass("New admin password: ")
            confirm_pw = getpass.getpass("Confirm new password: ")
        except (EOFError, KeyboardInterrupt):
            print("\nAborted.")
            return 1

        if not password or len(password) < 8:
            print("Password must be at least 8 characters long.")
            return 1
        if password != confirm_pw:
            print("Passwords do not match.")
            return 1

        # Hash using the existing auth password hashing implementation.
        password_hash = hash_password(password)

        # Apply changes to this one account only.
        user.role = UserRole.ADMIN
        user.is_active = True
        user.password_hash = password_hash
        user.failed_login_attempts = 0
        user.locked_until = None

        await session.commit()
        await session.refresh(user)

    print()
    print("Promotion completed successfully.")
    print(f"  Email: {user.email}")
    print(f"  Role:  {user.role.value}")
    print(f"  ID:    {user.id}")
    print()
    print("You can now open the LifeLink login page, select Admin, and sign in.")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(asyncio.run(main()))
    except Exception as exc:  # noqa: BLE001
        print(f"Promotion failed: {exc}", file=sys.stderr)
        raise SystemExit(1)
