"""006_hospital_workflow: Create incoming_patients and handovers tables.

Revision ID: 006_hospital_workflow
Revises: 005_requests_dispatches
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "006_hospital_workflow"
down_revision = "005_requests_dispatches"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # incoming_patients table
    op.create_table(
        "incoming_patients",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("dispatch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("dispatches.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("hospital_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospitals.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("ward_type", sa.Enum("ED", "TRAUMA", "ICU", "CCU", "PICU", "NICU", "MED_SURG", "PSYCH", "BURN", "STEP_DOWN", name="ward_type"), nullable=False),
        sa.Column("bed_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospital_beds.id", ondelete="SET NULL"), nullable=True),
        sa.Column("eta", sa.DateTime(timezone=True), nullable=True),
        sa.Column("readiness_status", sa.Enum("notified", "acknowledged", "ready", "standby", "divert", name="readiness_status"), nullable=False, server_default="notified"),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("acknowledged_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("ready_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("diverted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("divert_reason", sa.Text(), nullable=True),
        sa.Column("patient_summary", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for incoming_patients
    op.create_index("idx_incoming_patients_hospital_status", "incoming_patients", ["hospital_id", "readiness_status"])
    op.create_index("idx_incoming_patients_eta", "incoming_patients", ["eta"])
    op.create_index("idx_incoming_patients_ward_type", "incoming_patients", ["ward_type"])
    op.execute("""
        ALTER TABLE incoming_patients ADD CONSTRAINT ck_incoming_patients_bed_ward_match
        CHECK (
            bed_id IS NULL OR
            EXISTS (
                SELECT 1 FROM hospital_beds hb
                WHERE hb.id = bed_id AND hb.ward_type = incoming_patients.ward_type
            )
        );
    """)

    # handovers table
    op.create_table(
        "handovers",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("dispatch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("dispatches.id", ondelete="RESTRICT"), unique=True, nullable=False),
        sa.Column("incoming_patient_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("incoming_patients.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("ambulance_crew_lead", postgresql.UUID(as_uuid=True), sa.ForeignKey("crew_members.id", ondelete="SET NULL"), nullable=True),
        sa.Column("hospital_receiver", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("patient_condition", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("vitals", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("interventions", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("medications_given", postgresql.JSONB(), nullable=False, server_default="[]"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("signature_ambulance", sa.Text(), nullable=True),
        sa.Column("signature_hospital", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for handovers
    op.create_index("idx_handovers_completed_at", "handovers", ["completed_at"])

    # Trigger to update incoming_patients readiness_status on handover completion
    op.execute("""
        CREATE OR REPLACE FUNCTION update_incoming_patient_on_handover()
        RETURNS TRIGGER AS $$
        BEGIN
            IF TG_OP = 'UPDATE' AND NEW.completed_at IS NOT NULL AND OLD.completed_at IS NULL THEN
                UPDATE incoming_patients
                SET readiness_status = 'ready',
                    ready_at = NEW.completed_at,
                    updated_at = NOW()
                WHERE id = NEW.incoming_patient_id;

                -- Also update bed availability
                UPDATE hospital_beds
                SET available = available - 1,
                    updated_at = NOW()
                WHERE id = (SELECT bed_id FROM incoming_patients WHERE id = NEW.incoming_patient_id)
                AND available > 0;
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_handover_complete ON handovers;
        CREATE TRIGGER trg_handover_complete
        AFTER UPDATE ON handovers
        FOR EACH ROW EXECUTE FUNCTION update_incoming_patient_on_handover();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_handover_complete ON handovers;")
    op.execute("DROP FUNCTION IF EXISTS update_incoming_patient_on_handover();")
    op.drop_index("idx_handovers_completed_at", table_name="handovers")
    op.drop_table("handovers")
    op.execute("ALTER TABLE incoming_patients DROP CONSTRAINT IF EXISTS ck_incoming_patients_bed_ward_match;")
    op.drop_index("idx_incoming_patients_ward_type", table_name="incoming_patients")
    op.drop_index("idx_incoming_patients_eta", table_name="incoming_patients")
    op.drop_index("idx_incoming_patients_hospital_status", table_name="incoming_patients")
    op.drop_table("incoming_patients")