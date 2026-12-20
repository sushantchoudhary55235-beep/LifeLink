"""004_ambulances_crew: Create ambulances, crew_members, and ambulance_crew_assignments tables.

Revision ID: 004_ambulances_crew
Revises: 002_core_auth, 003_hospitals_beds
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "004_ambulances_crew"
down_revision = ("002_core_auth", "003_hospitals_beds")
branch_labels = None
depends_on = None


def upgrade() -> None:
    # ambulances table
    op.create_table(
        "ambulances",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("vehicle_id", sa.String(50), nullable=False, unique=True),
        sa.Column("plate", sa.String(20), nullable=False, unique=True),
        sa.Column("call_sign", sa.String(20), nullable=False, unique=True),
        sa.Column("base_station", sa.String(100), nullable=True),
        sa.Column("status", sa.Enum("available", "assigned", "enroute_scene", "on_scene", "transporting", "at_hospital", "returning", "maintenance", "out_of_service", name="ambulance_status"), nullable=False, server_default="available"),
        sa.Column("location", postgresql.GEOGRAPHY(geometry_type="POINT", srid=4326), nullable=True),
        sa.Column("location_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("capabilities", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
        sa.Column("gps_device_id", sa.String(100), nullable=True),
        sa.Column("max_crew", sa.Integer(), nullable=False, server_default="2"),
        sa.Column("last_maintenance_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("next_maintenance_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for ambulances
    op.create_index("idx_ambulances_status", "ambulances", ["status"])
    op.execute("""
        CREATE INDEX idx_ambulances_location ON ambulances USING GIST (location);
    """)
    op.create_index("idx_ambulances_base_station", "ambulances", ["base_station"])
    op.execute("""
        CREATE INDEX idx_ambulances_capabilities ON ambulances USING GIN (capabilities);
    """)
    op.execute("""
        ALTER TABLE ambulances ADD CONSTRAINT ck_ambulances_location_consistency
        CHECK ((location IS NULL AND location_updated_at IS NULL) OR (location IS NOT NULL));
    """)

    # crew_members table
    op.create_table(
        "crew_members",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("user_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("license_number", sa.String(50), nullable=True, unique=True),
        sa.Column("license_type", sa.Enum("EMT", "AEMT", "PARAMEDIC", "RN", "PA", name="license_type"), nullable=True),
        sa.Column("license_expiry", sa.DateTime(timezone=True), nullable=True),
        sa.Column("certifications", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
        sa.Column("years_experience", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("base_station", sa.String(100), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    op.create_index("idx_crew_members_base_station", "crew_members", ["base_station"])
    op.create_index("idx_crew_members_license_type", "crew_members", ["license_type"])

    # ambulance_crew_assignments table
    op.create_table(
        "ambulance_crew_assignments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("ambulance_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("ambulances.id", ondelete="CASCADE"), nullable=False),
        sa.Column("crew_member_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("crew_members.id", ondelete="CASCADE"), nullable=False),
        sa.Column("shift_start", sa.DateTime(timezone=True), nullable=False),
        sa.Column("shift_end", sa.DateTime(timezone=True), nullable=False),
        sa.Column("role", sa.Enum("lead", "crew", "driver", "student", name="crew_role"), nullable=False, server_default="crew"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for ambulance_crew_assignments
    op.execute("""
        CREATE UNIQUE INDEX ux_ambulance_crew_assignments_natural_key
        ON ambulance_crew_assignments (ambulance_id, crew_member_id, shift_start);
    """)
    op.create_index("idx_ambulance_crew_shift", "ambulance_crew_assignments", ["ambulance_id", "shift_start", "shift_end"])
    op.execute("""
        ALTER TABLE ambulance_crew_assignments ADD CONSTRAINT ck_ambulance_crew_assignments_shift_order
        CHECK (shift_end > shift_start);
    """)
    # Exclusion constraint for no overlapping shifts (requires btree_gist)
    op.execute("""
        ALTER TABLE ambulance_crew_assignments
        ADD CONSTRAINT ex_crew_no_overlap
        EXCLUDE USING GIST (
            crew_member_id WITH =,
            tstzrange(shift_start, shift_end) WITH &&
        ) WHERE (is_active = true);
    """)


def downgrade() -> None:
    op.execute("ALTER TABLE ambulance_crew_assignments DROP CONSTRAINT IF EXISTS ex_crew_no_overlap;")
    op.drop_constraint("ck_ambulance_crew_assignments_shift_order", "ambulance_crew_assignments", type_="check")
    op.execute("DROP INDEX IF EXISTS ux_ambulance_crew_assignments_natural_key;")
    op.drop_index("idx_ambulance_crew_shift", table_name="ambulance_crew_assignments")
    op.drop_table("ambulance_crew_assignments")
    op.drop_index("idx_crew_members_license_type", table_name="crew_members")
    op.drop_index("idx_crew_members_base_station", table_name="crew_members")
    op.drop_table("crew_members")
    op.execute("DROP INDEX IF EXISTS idx_ambulances_capabilities;")
    op.drop_index("idx_ambulances_base_station", table_name="ambulances")
    op.execute("DROP INDEX IF EXISTS idx_ambulances_location;")
    op.drop_index("idx_ambulances_status", table_name="ambulances")
    op.drop_constraint("ck_ambulances_location_consistency", "ambulances", type_="check")
    op.drop_table("ambulances")