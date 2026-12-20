"""003_hospitals_beds: Create hospitals and hospital_beds tables.

Revision ID: 003_hospitals_beds
Revises: 001_enums
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "003_hospitals_beds"
down_revision = "001_enums"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # hospitals table
    op.create_table(
        "hospitals",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.String(200), nullable=False),
        sa.Column("address", sa.String(500), nullable=True),
        sa.Column("location", postgresql.GEOGRAPHY(geometry_type="POINT", srid=4326), nullable=False),
        sa.Column("phone", sa.String(20), nullable=True),
        sa.Column("fax", sa.String(20), nullable=True),
        sa.Column("email", sa.String(255), nullable=True),
        sa.Column("trauma_level", sa.Integer(), nullable=False),
        sa.Column("specialties", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
        sa.Column("capabilities", postgresql.ARRAY(sa.Text()), nullable=False, server_default="{}"),
        sa.Column("helipad", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("cath_lab", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("ecmo", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("fhir_endpoint", sa.String(500), nullable=True),
        sa.Column("hl7_host", sa.String(255), nullable=True),
        sa.Column("hl7_port", sa.Integer(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default="true"),
        sa.Column("diversion_status", sa.Enum("normal", "partial", "full", name="hospital_diversion"), nullable=False, server_default="normal"),
        sa.Column("diversion_reason", sa.Text(), nullable=True),
        sa.Column("diversion_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for hospitals
    op.execute("""
        CREATE INDEX idx_hospitals_location ON hospitals USING GIST (location);
    """)
    op.create_index("idx_hospitals_trauma_level", "hospitals", ["trauma_level"])
    op.create_index("idx_hospitals_is_active", "hospitals", ["is_active"])
    op.execute("""
        CREATE INDEX idx_hospitals_specialties ON hospitals USING GIN (specialties);
    """)
    op.execute("""
        CREATE INDEX idx_hospitals_capabilities ON hospitals USING GIN (capabilities);
    """)
    op.execute("""
        CREATE UNIQUE INDEX ux_hospitals_name_location
        ON hospitals (name, location)
        WHERE deleted_at IS NULL;
    """)
    op.execute("""
        ALTER TABLE hospitals ADD CONSTRAINT ck_hospitals_trauma_level
        CHECK (trauma_level BETWEEN 1 AND 5);
    """)

    # hospital_beds table
    op.create_table(
        "hospital_beds",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("hospital_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospitals.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ward_type", sa.Enum("ED", "TRAUMA", "ICU", "CCU", "PICU", "NICU", "MED_SURG", "PSYCH", "BURN", "STEP_DOWN", name="ward_type"), nullable=False),
        sa.Column("bed_label", sa.String(20), nullable=False),
        sa.Column("total", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("available", sa.Integer(), nullable=False, server_default="1"),
        sa.Column("occupied", sa.Integer(), sa.Computed("total - available", persisted=True), nullable=False),
        sa.Column("status", sa.Enum("operational", "maintenance", "isolated", "staffed", "unstaffed", name="bed_status"), nullable=False, server_default="operational"),
        sa.Column("last_updated_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for hospital_beds
    op.execute("""
        CREATE UNIQUE INDEX ux_hospital_beds_hospital_ward_label
        ON hospital_beds (hospital_id, ward_type, bed_label);
    """)
    op.create_index("idx_hospital_beds_hospital_ward", "hospital_beds", ["hospital_id", "ward_type"])
    op.execute("""
        ALTER TABLE hospital_beds ADD CONSTRAINT ck_hospital_beds_total_positive CHECK (total > 0);
    """)
    op.execute("""
        ALTER TABLE hospital_beds ADD CONSTRAINT ck_hospital_beds_available_range CHECK (available >= 0 AND available <= total);
    """)


def downgrade() -> None:
    op.drop_constraint("ck_hospital_beds_available_range", "hospital_beds", type_="check")
    op.drop_constraint("ck_hospital_beds_total_positive", "hospital_beds", type_="check")
    op.drop_index("idx_hospital_beds_hospital_ward", table_name="hospital_beds")
    op.execute("DROP INDEX IF EXISTS ux_hospital_beds_hospital_ward_label;")
    op.drop_table("hospital_beds")
    op.execute("DROP INDEX IF EXISTS ux_hospitals_name_location;")
    op.execute("DROP INDEX IF EXISTS idx_hospitals_capabilities;")
    op.execute("DROP INDEX IF EXISTS idx_hospitals_specialties;")
    op.drop_index("idx_hospitals_is_active", table_name="hospitals")
    op.drop_index("idx_hospitals_trauma_level", table_name="hospitals")
    op.execute("DROP INDEX IF EXISTS idx_hospitals_location;")
    op.drop_constraint("ck_hospitals_trauma_level", "hospitals", type_="check")
    op.drop_table("hospitals")