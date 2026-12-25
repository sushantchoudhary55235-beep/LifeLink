"""005_requests_dispatches: Create emergency_requests, dispatches, and dispatch_crew_assignments tables.

Revision ID: 005_requests_dispatches
Revises: 004_ambulances_crew
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "005_requests_dispatches"
down_revision = "004_ambulances_crew"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # emergency_requests table
    op.create_table(
        "emergency_requests",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("priority", sa.Enum("critical", "urgent", "standard", "low", name="request_priority", create_type=False), nullable=False),
        sa.Column("status", sa.Enum("pending", "assigned", "enroute_scene", "on_scene", "transporting", "at_hospital", "closed", "cancelled", name="request_status", create_type=False), nullable=False, server_default="pending"),
        sa.Column("location", postgresql.JSONB(), nullable=False),
        sa.Column("address", sa.String(500), nullable=True),
        sa.Column("patient_info", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("caller_info", postgresql.JSONB(), nullable=False, server_default="{}"),
        sa.Column("triage_score", sa.Integer(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for emergency_requests
    op.execute("""
        CREATE INDEX idx_emergency_requests_location ON emergency_requests USING GIN (location);
    """)
    op.create_index("idx_emergency_requests_priority_status", "emergency_requests", ["priority", "status"])
    op.create_index("idx_emergency_requests_created_at", "emergency_requests", ["created_at"])
    op.execute("""
        CREATE INDEX idx_emergency_requests_patient_info ON emergency_requests USING GIN (patient_info);
    """)
    op.execute("""
        ALTER TABLE emergency_requests ADD CONSTRAINT ck_emergency_requests_triage_score
        CHECK (triage_score IS NULL OR (triage_score >= 0 AND triage_score <= 100));
    """)

    # dispatches table
    op.create_table(
        "dispatches",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("request_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("emergency_requests.id", ondelete="RESTRICT"), unique=True, nullable=False),
        sa.Column("ambulance_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("ambulances.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("hospital_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True),
        sa.Column("status", sa.Enum("ASSIGNED", "ENROUTE_SCENE", "ON_SCENE", "TRANSPORTING", "AT_HOSPITAL", "COMPLETED", "CANCELLED", name="dispatch_status", create_type=False), nullable=False, server_default="ASSIGNED"),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("enroute_scene_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("on_scene_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("departed_scene_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("arrived_hospital_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("handover_completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("cancellation_reason", sa.Enum("duplicate", "false_alarm", "patient_refused", "handled_by_other", "other", name="cancellation_reason", create_type=False), nullable=True),
        sa.Column("override_reason", sa.Enum("local_knowledge", "traffic", "crew_preference", "hospital_relationship", "other", name="override_reason", create_type=False), nullable=True),
        sa.Column("override_notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for dispatches
    op.create_index("idx_dispatches_ambulance_status", "dispatches", ["ambulance_id", "status"])
    op.create_index("idx_dispatches_hospital_status", "dispatches", ["hospital_id", "status"])
    op.create_index("idx_dispatches_assigned_at", "dispatches", ["assigned_at"])
    op.execute("""
        ALTER TABLE dispatches ADD CONSTRAINT ck_dispatches_status_timestamps
        CHECK (
            (status = 'ASSIGNED' AND enroute_scene_at IS NULL AND on_scene_at IS NULL
             AND departed_scene_at IS NULL AND arrived_hospital_at IS NULL
             AND completed_at IS NULL) OR
            (status = 'ENROUTE_SCENE' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NULL AND departed_scene_at IS NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'ON_SCENE' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'TRANSPORTING' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NULL             AND completed_at IS NULL) OR
            (status = 'AT_HOSPITAL' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NOT NULL             AND completed_at IS NULL) OR
            (status = 'COMPLETED' AND enroute_scene_at IS NOT NULL
             AND on_scene_at IS NOT NULL AND departed_scene_at IS NOT NULL
             AND arrived_hospital_at IS NOT NULL             AND completed_at IS NOT NULL) OR
            (status = 'CANCELLED' AND cancelled_at IS NOT NULL)
        );
    """)

    # dispatch_crew_assignments table (crew assignment history)
    op.create_table(
        "dispatch_crew_assignments",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("dispatch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("dispatches.id", ondelete="CASCADE"), nullable=False),
        sa.Column("crew_member_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("crew_members.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("role", sa.Enum("lead", "crew", "driver", "student", name="crew_role", create_type=False), nullable=False, server_default="crew"),
        sa.Column("assigned_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("unassigned_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("unassigned_by", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for dispatch_crew_assignments
    op.execute("""
        CREATE UNIQUE INDEX ux_dispatch_crew_assignments_active
        ON dispatch_crew_assignments (dispatch_id, crew_member_id)
        WHERE unassigned_at IS NULL;
    """)
    op.create_index("idx_dispatch_crew_assignments_dispatch", "dispatch_crew_assignments", ["dispatch_id", "assigned_at"])

    # Add trigger for dispatch status propagation to emergency_requests
    op.execute("""
        CREATE OR REPLACE FUNCTION propagate_dispatch_status_to_request()
        RETURNS TRIGGER AS $$
        BEGIN
            IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
                -- dispatch_status is uppercase; request_status is lowercase and
                -- has no 'completed' value (dispatch completion == request closed).
                IF NEW.status = 'COMPLETED' THEN
                    UPDATE emergency_requests
                    SET status = 'closed', updated_at = NOW()
                    WHERE id = NEW.request_id;
                ELSE
                    UPDATE emergency_requests
                    SET status = lower(NEW.status)::request_status,
                        updated_at = NOW()
                    WHERE id = NEW.request_id;
                END IF;
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_dispatch_status_propagation ON dispatches;
        CREATE TRIGGER trg_dispatch_status_propagation
        AFTER UPDATE ON dispatches
        FOR EACH ROW EXECUTE FUNCTION propagate_dispatch_status_to_request();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_dispatch_status_propagation ON dispatches;")
    op.execute("DROP FUNCTION IF EXISTS propagate_dispatch_status_to_request();")
    op.execute("DROP INDEX IF EXISTS ux_dispatch_crew_assignments_active;")
    op.drop_index("idx_dispatch_crew_assignments_dispatch", table_name="dispatch_crew_assignments")
    op.drop_table("dispatch_crew_assignments")
    op.execute("ALTER TABLE dispatches DROP CONSTRAINT IF EXISTS ck_dispatches_status_timestamps;")
    op.drop_index("idx_dispatches_assigned_at", table_name="dispatches")
    op.drop_index("idx_dispatches_hospital_status", table_name="dispatches")
    op.drop_index("idx_dispatches_ambulance_status", table_name="dispatches")
    op.drop_table("dispatches")
    op.execute("ALTER TABLE emergency_requests DROP CONSTRAINT IF EXISTS ck_emergency_requests_triage_score;")
    op.execute("DROP INDEX IF EXISTS idx_emergency_requests_patient_info;")
    op.drop_index("idx_emergency_requests_created_at", table_name="emergency_requests")
    op.drop_index("idx_emergency_requests_priority_status", table_name="emergency_requests")
    op.execute("DROP INDEX IF EXISTS idx_emergency_requests_location;")
    op.drop_table("emergency_requests")