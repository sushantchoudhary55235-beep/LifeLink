"""011_add_guest_sessions: add guest session support.

Revision ID: 011_add_guest_sessions
Revises: 010_add_patient_role
Create Date: 2026-12-30
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "011_add_guest_sessions"
down_revision: Union[str, Sequence[str], None] = "010_add_patient_role"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        DO $$
        BEGIN
            CREATE TYPE guest_session_status AS ENUM ('ACTIVE', 'CONVERTED', 'REVOKED', 'EXPIRED');
        EXCEPTION
            WHEN duplicate_object THEN NULL;
        END
        $$;
        """
    )

    op.create_table(
        "guest_sessions",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("mobile_number", sa.String(length=20), nullable=False),
        sa.Column(
            "status",
            postgresql.ENUM("ACTIVE", "CONVERTED", "REVOKED", "EXPIRED", name="guest_session_status", create_type=False),
            nullable=False,
            server_default="ACTIVE",
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("refresh_jti", sa.String(length=64), nullable=True),
        sa.Column("converted_user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("converted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("ip_address", postgresql.INET(), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default=sa.text("1")),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), nullable=True),
    )

    op.create_index("ix_guest_sessions_status_expires_at", "guest_sessions", ["status", "expires_at"])
    op.create_index("ix_guest_sessions_mobile_number", "guest_sessions", ["mobile_number"])
    op.execute(
        """
        CREATE UNIQUE INDEX ux_guest_sessions_one_active_per_mobile
        ON guest_sessions (mobile_number)
        WHERE status = 'ACTIVE' AND deleted_at IS NULL;
        """
    )

    op.add_column("users", sa.Column("email_verified_at", sa.DateTime(timezone=True), nullable=True))

    op.add_column(
        "emergency_requests",
        sa.Column("requester_is_guest", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column(
        "emergency_requests",
        sa.Column("guest_session_id", postgresql.UUID(as_uuid=True), nullable=True),
    )
    op.create_foreign_key(
        "fk_emergency_requests_guest_session_id",
        "emergency_requests",
        "guest_sessions",
        ["guest_session_id"],
        ["id"],
        ondelete="RESTRICT",
    )
    op.create_index("ix_emergency_requests_guest_session_id", "emergency_requests", ["guest_session_id"])


def downgrade() -> None:
    op.drop_index("ix_emergency_requests_guest_session_id", table_name="emergency_requests")
    op.drop_constraint("fk_emergency_requests_guest_session_id", "emergency_requests", type_="foreignkey")
    op.drop_column("emergency_requests", "guest_session_id")
    op.drop_column("emergency_requests", "requester_is_guest")

    op.drop_column("users", "email_verified_at")

    op.execute("DROP INDEX IF EXISTS ux_guest_sessions_one_active_per_mobile;")
    op.drop_index("ix_guest_sessions_mobile_number", table_name="guest_sessions")
    op.drop_index("ix_guest_sessions_status_expires_at", table_name="guest_sessions")
    op.drop_table("guest_sessions")
    op.execute("DROP TYPE IF EXISTS guest_session_status;")
