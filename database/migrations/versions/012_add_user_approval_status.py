"""012_add_user_approval_status: add approval_status to users.

Revision ID: 012_add_user_approval_status
Revises: 011_add_guest_sessions
Create Date: 2026-12-31

The ``User`` model declares an ``approval_status`` column backed by the
``user_approval_status`` PostgreSQL ENUM, but no prior migration created
either object. As a result, any query touching ``users.approval_status``
(including patient registration and login) fails with:

    asyncpg.exceptions.UndefinedColumnError: column users.approval_status does not exist

This migration:
  * creates the ``user_approval_status`` ENUM (pending, approved, rejected)
    if it does not already exist;
  * adds the nullable ``approval_status`` column to ``users``;
  * backfills every existing row to ``approved`` so current accounts keep
    working (existing users, including admins and staff, remain approved);
  * leaves new registration behaviour to the application layer, which sets
    PATIENT accounts to ``approved`` and staff accounts to ``pending``.

No user records, IDs, passwords, or roles are modified or removed. The
column is nullable to match the SQLAlchemy model.
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "012_add_user_approval_status"
down_revision: Union[str, Sequence[str], None] = "011_add_guest_sessions"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create the ENUM type if it does not already exist (idempotent).
    op.execute(
        """
        DO $$
        BEGIN
            CREATE TYPE user_approval_status AS ENUM ('pending', 'approved', 'rejected');
        EXCEPTION
            WHEN duplicate_object THEN NULL;
        END
        $$;
        """
    )

    # Add the column if it does not already exist (idempotent).
    op.execute(
        """
        DO $$
        BEGIN
            IF NOT EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'users'
                  AND column_name = 'approval_status'
            ) THEN
                ALTER TABLE users
                    ADD COLUMN approval_status user_approval_status NULL;
            END IF;
        END
        $$;
        """
    )

    # Backfill: every pre-existing user remains approved.
    op.execute(
        "UPDATE users SET approval_status = 'approved' WHERE approval_status IS NULL;"
    )


def downgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            IF EXISTS (
                SELECT 1
                FROM information_schema.columns
                WHERE table_schema = 'public'
                  AND table_name = 'users'
                  AND column_name = 'approval_status'
            ) THEN
                ALTER TABLE users DROP COLUMN approval_status;
            END IF;
        END
        $$;
        """
    )
    op.execute("DROP TYPE IF EXISTS user_approval_status;")
