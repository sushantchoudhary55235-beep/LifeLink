"""010_add_patient_role: add PATIENT to the user_role ENUM.

Revision ID: 010_add_patient_role
Revises: 009_audit_trigger_pg15_compat
Create Date: 2026-12-27

The backend now registers citizen/patient accounts with UserRole.PATIENT.
The production user_role ENUM (created in 001_enums) does not yet contain
'PATIENT', so inserting such a row fails with:

    invalid input value for enum user_role: "PATIENT"

This migration adds the missing value. It is safe for existing rows: no
existing value is renamed or removed, and the new value is only appended.
`ADD VALUE IF NOT EXISTS` makes the migration idempotent.

PostgreSQL note: ALTER TYPE ... ADD VALUE cannot run inside the same
transaction as statements that reference the new value. We therefore run it
in an autocommit block.
"""

from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "010_add_patient_role"
down_revision: Union[str, Sequence[str], None] = "009_audit_trigger_pg15_compat"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Add PATIENT to user_role (idempotent)."""
    with op.get_context().autocommit_block():
        op.execute("ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'PATIENT';")


def downgrade() -> None:
    """PostgreSQL cannot remove a value from an ENUM without recreating it.

    Dropping 'PATIENT' would also require deleting or reassigning any rows
    that use it, which is destructive. Keep the value in place on downgrade.
    """
    pass
