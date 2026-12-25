"""002_core_auth: Create users and service_accounts tables.

Revision ID: 002_core_auth
Revises: 001_enums
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "002_core_auth"
down_revision = "003_hospitals_beds"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # users table
    op.create_table(
        "users",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("password_hash", sa.String(255), nullable=False),
        sa.Column("role", sa.Enum("DISPATCHER", "EMT", "HOSPITAL_STAFF", "ADMIN", "SYSTEM", name="user_role", create_type=False), nullable=False, server_default="EMT"),
        sa.Column("hospital_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True),
        sa.Column("first_name", sa.String(100), nullable=True),
        sa.Column("last_name", sa.String(100), nullable=True),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failed_login_attempts", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("locked_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("mfa_enabled", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("mfa_secret", sa.String(255), nullable=True),
        sa.Column("email_hash", sa.String(64), nullable=True),
        sa.Column("phone_hash", sa.String(64), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for users
    op.execute("""
        CREATE UNIQUE INDEX ux_users_email_active
        ON users (email_hash)
        WHERE deleted_at IS NULL;
    """)
    op.create_index("idx_users_hospital_id", "users", ["hospital_id"])
    op.create_index("idx_users_role", "users", ["role"])

    # service_accounts table
    op.create_table(
        "service_accounts",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("api_key_hash", sa.String(255), nullable=False),
        sa.Column("scopes", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    )

    op.create_index("idx_service_accounts_active", "service_accounts", ["is_active"])

    # FKs to users (deferred from 003_hospitals_beds, which runs before this revision)
    op.execute("""
        ALTER TABLE hospitals ADD CONSTRAINT fk_hospitals_created_by
        FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL;
    """)
    op.execute("""
        ALTER TABLE hospital_beds ADD CONSTRAINT fk_hospital_beds_last_updated_by
        FOREIGN KEY (last_updated_by) REFERENCES users (id) ON DELETE SET NULL;
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE hospital_beds DROP CONSTRAINT IF EXISTS fk_hospital_beds_last_updated_by;")
    op.execute("ALTER TABLE hospitals DROP CONSTRAINT IF EXISTS fk_hospitals_created_by;")
    op.drop_index("idx_service_accounts_active", table_name="service_accounts")
    op.drop_table("service_accounts")
    op.drop_index("idx_users_role", table_name="users")
    op.drop_index("idx_users_hospital_id", table_name="users")
    op.execute("DROP INDEX IF EXISTS ux_users_email_active;")
    op.drop_table("users")