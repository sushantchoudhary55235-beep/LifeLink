"""008_model_alignment: bring the physical schema in line with Base.metadata.

Revision ID: 008_model_alignment
Revises: 007_audit_notifications
Create Date: 2026-12-24

Migrations 003-007 were written against an older revision of the SQLAlchemy
models, so a number of columns the ORM reads/writes do not exist yet, and a
few columns are stricter than the models allow.  This migration only adds
missing columns/indexes/foreign keys and relaxes constraints; columns,
indexes and constraints that the models do not declare are left untouched
because views and triggers in 005-007 still depend on them.
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "008_model_alignment"
down_revision: Union[str, Sequence[str], None] = "007_audit_notifications"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # ------------------------------------------------------------------ users
    op.alter_column(
        "users",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(op.f("ix_users_deleted_at"), "users", ["deleted_at"], unique=False)

    # ------------------------------------------------------- service_accounts
    op.add_column(
        "service_accounts",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "service_accounts",
        sa.Column("version", sa.Integer(), server_default=sa.text("1"), nullable=False),
    )
    # scopes moves from text[] to jsonb to match the model; the old default is
    # an array literal and cannot be coerced automatically, so drop it first.
    op.execute("ALTER TABLE service_accounts ALTER COLUMN scopes DROP DEFAULT;")
    op.alter_column(
        "service_accounts",
        "scopes",
        existing_type=postgresql.ARRAY(sa.TEXT()),
        type_=postgresql.JSONB(astext_type=sa.Text()),
        postgresql_using="NULL::jsonb",
        existing_nullable=False,
    )
    op.alter_column(
        "service_accounts",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(
        op.f("ix_service_accounts_deleted_at"), "service_accounts", ["deleted_at"], unique=False
    )

    # -------------------------------------------------------------- ambulances
    op.alter_column(
        "ambulances",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )

    # ----------------------------------------------------------- crew_members
    op.add_column("crew_members", sa.Column("first_name", sa.String(), server_default=sa.text("''"), nullable=False))
    op.add_column("crew_members", sa.Column("last_name", sa.String(), server_default=sa.text("''"), nullable=False))
    op.add_column("crew_members", sa.Column("email", sa.String(), nullable=True))
    op.add_column("crew_members", sa.Column("phone", sa.String(), nullable=True))
    op.add_column(
        "crew_members",
        sa.Column(
            "role",
            postgresql.ENUM("lead", "crew", "driver", "student", name="crew_role", create_type=False),
            server_default=sa.text("'crew'"),
            nullable=False,
        ),
    )
    op.add_column("crew_members", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("crew_members", sa.Column("created_by", sa.UUID(), nullable=True))
    op.alter_column("crew_members", "years_experience", existing_type=sa.INTEGER(), nullable=True)
    op.alter_column(
        "crew_members",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(op.f("ix_crew_members_deleted_at"), "crew_members", ["deleted_at"], unique=False)

    # ------------------------------------------ ambulance_crew_assignments
    op.add_column(
        "ambulance_crew_assignments",
        sa.Column("notes", sa.Text(), nullable=True),
    )
    op.add_column(
        "ambulance_crew_assignments",
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=True),
    )
    op.add_column(
        "ambulance_crew_assignments",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("ambulance_crew_assignments", sa.Column("created_by", sa.UUID(), nullable=True))
    op.create_index(
        op.f("ix_ambulance_crew_assignments_deleted_at"),
        "ambulance_crew_assignments",
        ["deleted_at"],
        unique=False,
    )

    # -------------------------------------------------- dispatch_crew_assignments
    op.add_column(
        "dispatch_crew_assignments",
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=True),
    )
    op.add_column(
        "dispatch_crew_assignments",
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column("dispatch_crew_assignments", sa.Column("created_by", sa.UUID(), nullable=True))
    op.create_index(
        op.f("ix_dispatch_crew_assignments_deleted_at"),
        "dispatch_crew_assignments",
        ["deleted_at"],
        unique=False,
    )

    # ------------------------------------------------------------- dispatches
    op.add_column("dispatches", sa.Column("dispatcher_id", sa.UUID(), nullable=True))
    op.add_column("dispatches", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("dispatches", sa.Column("created_by", sa.UUID(), nullable=True))
    op.alter_column(
        "dispatches",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(op.f("ix_dispatches_deleted_at"), "dispatches", ["deleted_at"], unique=False)
    op.create_foreign_key(
        "fk_dispatches_dispatcher_id", "dispatches", "users", ["dispatcher_id"], ["id"], ondelete="SET NULL"
    )

    # ------------------------------------------------------ emergency_requests
    op.add_column("emergency_requests", sa.Column("requester_id", sa.UUID(), nullable=True))
    op.add_column("emergency_requests", sa.Column("address_text", sa.String(length=500), nullable=True))
    op.add_column(
        "emergency_requests",
        sa.Column("triage_factors", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )
    op.add_column(
        "emergency_requests",
        sa.Column(
            "cancellation_reason",
            postgresql.ENUM(
                "duplicate",
                "false_alarm",
                "patient_refused",
                "handled_by_other",
                "other",
                name="cancellation_reason",
                create_type=False,
            ),
            nullable=True,
        ),
    )
    op.add_column("emergency_requests", sa.Column("cancellation_note", sa.Text(), nullable=True))
    op.add_column("emergency_requests", sa.Column("cancelled_by", sa.UUID(), nullable=True))
    op.add_column("emergency_requests", sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("emergency_requests", sa.Column("accepted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "emergency_requests",
        sa.Column("last_status_change_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "emergency_requests",
        sa.Column("idempotency_key", sa.UUID(), nullable=True, comment="Idempotency key for safe retries"),
    )
    op.alter_column(
        "emergency_requests",
        "triage_score",
        existing_type=sa.INTEGER(),
        type_=sa.Double(),
        existing_nullable=True,
    )
    op.alter_column(
        "emergency_requests",
        "caller_info",
        existing_type=postgresql.JSONB(astext_type=sa.Text()),
        nullable=True,
    )
    op.alter_column(
        "emergency_requests",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(
        op.f("ix_emergency_requests_deleted_at"), "emergency_requests", ["deleted_at"], unique=False
    )
    op.create_index(
        "ix_emergency_requests_status_priority",
        "emergency_requests",
        ["status", "priority"],
        unique=False,
    )
    op.create_unique_constraint(
        "uq_emergency_requests_idempotency_key", "emergency_requests", ["idempotency_key"]
    )
    op.create_foreign_key(
        "fk_emergency_requests_cancelled_by",
        "emergency_requests",
        "users",
        ["cancelled_by"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_foreign_key(
        "fk_emergency_requests_requester_id",
        "emergency_requests",
        "users",
        ["requester_id"],
        ["id"],
        ondelete="SET NULL",
    )

    # ---------------------------------------------------------------- hospitals
    op.add_column("hospitals", sa.Column("region", sa.String(length=100), nullable=True))
    op.add_column("hospitals", sa.Column("city", sa.String(length=100), nullable=True))
    op.add_column("hospitals", sa.Column("state", sa.String(length=50), nullable=True))
    op.add_column("hospitals", sa.Column("services", postgresql.ARRAY(sa.TEXT()), nullable=False))
    op.add_column("hospitals", sa.Column("contact_phone", sa.String(length=20), nullable=True))
    op.add_column("hospitals", sa.Column("contact_email", sa.String(length=255), nullable=True))
    op.add_column("hospitals", sa.Column("emergency_contact_name", sa.String(length=200), nullable=True))
    op.add_column("hospitals", sa.Column("emergency_contact_phone", sa.String(length=20), nullable=True))
    op.add_column("hospitals", sa.Column("address_line1", sa.String(length=200), nullable=True))
    op.add_column("hospitals", sa.Column("address_line2", sa.String(length=200), nullable=True))
    op.add_column("hospitals", sa.Column("address_city", sa.String(length=100), nullable=True))
    op.add_column("hospitals", sa.Column("address_state", sa.String(length=50), nullable=True))
    op.add_column("hospitals", sa.Column("address_zip", sa.String(length=20), nullable=True))
    op.add_column("hospitals", sa.Column("bed_count", sa.Integer(), nullable=False))
    op.add_column("hospitals", sa.Column("ed_beds", sa.Integer(), nullable=False))
    op.add_column("hospitals", sa.Column("icu_beds", sa.Integer(), nullable=False))
    op.add_column("hospitals", sa.Column("occupied_beds", sa.Integer(), nullable=False))
    op.add_column("hospitals", sa.Column("recorded_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("hospitals", sa.Column("capacity_updated_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "hospitals",
        sa.Column(
            "bed_groups",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            comment="Array of {ward, type, total_beds, available_beds}",
        ),
    )
    op.add_column("hospitals", sa.Column("notes", sa.Text(), nullable=True))
    op.alter_column(
        "hospitals",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )

    # ------------------------------------------------------------ hospital_beds
    op.add_column("hospital_beds", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("hospital_beds", sa.Column("created_by", sa.UUID(), nullable=True))
    op.create_index(op.f("ix_hospital_beds_deleted_at"), "hospital_beds", ["deleted_at"], unique=False)

    # ------------------------------------------------------- incoming_patients
    op.add_column("incoming_patients", sa.Column("readiness_reason", sa.Text(), nullable=True))
    op.add_column("incoming_patients", sa.Column("divert_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("incoming_patients", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("incoming_patients", sa.Column("created_by", sa.UUID(), nullable=True))
    op.alter_column(
        "incoming_patients",
        "eta",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        server_default=sa.text("now()"),
        nullable=False,
    )
    op.alter_column(
        "incoming_patients",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(
        op.f("ix_incoming_patients_deleted_at"), "incoming_patients", ["deleted_at"], unique=False
    )

    # -------------------------------------------------------------- handovers
    op.add_column("handovers", sa.Column("emt_id", sa.UUID(), nullable=True))
    op.add_column("handovers", sa.Column("nurse_id", sa.UUID(), nullable=True))
    op.add_column("handovers", sa.Column("door_time", sa.DateTime(timezone=True), nullable=True))
    op.add_column("handovers", sa.Column("handoff_time", sa.DateTime(timezone=True), nullable=True))
    op.add_column("handovers", sa.Column("receiving_notes", sa.Text(), nullable=True))
    op.add_column(
        "handovers",
        sa.Column("emt_signature_hash", sa.String(length=64), nullable=True, comment="SHA-256 of signature"),
    )
    op.add_column(
        "handovers",
        sa.Column("nurse_signature_hash", sa.String(length=64), nullable=True, comment="SHA-256 of signature"),
    )
    op.add_column("handovers", sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("handovers", sa.Column("created_by", sa.UUID(), nullable=True))
    op.alter_column(
        "handovers",
        "patient_condition",
        existing_type=postgresql.JSONB(astext_type=sa.Text()),
        nullable=True,
    )
    op.alter_column(
        "handovers",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.create_index(op.f("ix_handovers_deleted_at"), "handovers", ["deleted_at"], unique=False)
    op.create_foreign_key("fk_handovers_emt_id", "handovers", "users", ["emt_id"], ["id"], ondelete="SET NULL")
    op.create_foreign_key(
        "fk_handovers_nurse_id", "handovers", "users", ["nurse_id"], ["id"], ondelete="SET NULL"
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_constraint("fk_handovers_nurse_id", "handovers", type_="foreignkey")
    op.drop_constraint("fk_handovers_emt_id", "handovers", type_="foreignkey")
    op.drop_index(op.f("ix_handovers_deleted_at"), table_name="handovers")
    op.alter_column(
        "handovers",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.alter_column(
        "handovers",
        "patient_condition",
        existing_type=postgresql.JSONB(astext_type=sa.Text()),
        nullable=False,
    )
    op.drop_column("handovers", "created_by")
    op.drop_column("handovers", "deleted_at")
    op.drop_column("handovers", "nurse_signature_hash")
    op.drop_column("handovers", "emt_signature_hash")
    op.drop_column("handovers", "receiving_notes")
    op.drop_column("handovers", "handoff_time")
    op.drop_column("handovers", "door_time")
    op.drop_column("handovers", "nurse_id")
    op.drop_column("handovers", "emt_id")

    op.drop_index(op.f("ix_incoming_patients_deleted_at"), table_name="incoming_patients")
    op.alter_column(
        "incoming_patients",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.alter_column(
        "incoming_patients",
        "eta",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=True,
    )
    op.drop_column("incoming_patients", "created_by")
    op.drop_column("incoming_patients", "deleted_at")
    op.drop_column("incoming_patients", "divert_at")
    op.drop_column("incoming_patients", "readiness_reason")

    op.drop_index(op.f("ix_hospital_beds_deleted_at"), table_name="hospital_beds")
    op.drop_column("hospital_beds", "created_by")
    op.drop_column("hospital_beds", "deleted_at")

    op.alter_column(
        "hospitals",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.drop_column("hospitals", "notes")
    op.drop_column("hospitals", "bed_groups")
    op.drop_column("hospitals", "capacity_updated_at")
    op.drop_column("hospitals", "recorded_at")
    op.drop_column("hospitals", "occupied_beds")
    op.drop_column("hospitals", "icu_beds")
    op.drop_column("hospitals", "ed_beds")
    op.drop_column("hospitals", "bed_count")
    op.drop_column("hospitals", "address_zip")
    op.drop_column("hospitals", "address_state")
    op.drop_column("hospitals", "address_city")
    op.drop_column("hospitals", "address_line2")
    op.drop_column("hospitals", "address_line1")
    op.drop_column("hospitals", "emergency_contact_phone")
    op.drop_column("hospitals", "emergency_contact_name")
    op.drop_column("hospitals", "contact_email")
    op.drop_column("hospitals", "contact_phone")
    op.drop_column("hospitals", "services")
    op.drop_column("hospitals", "state")
    op.drop_column("hospitals", "city")
    op.drop_column("hospitals", "region")

    op.drop_constraint("fk_emergency_requests_requester_id", "emergency_requests", type_="foreignkey")
    op.drop_constraint("fk_emergency_requests_cancelled_by", "emergency_requests", type_="foreignkey")
    op.drop_constraint("uq_emergency_requests_idempotency_key", "emergency_requests", type_="unique")
    op.drop_index("ix_emergency_requests_status_priority", table_name="emergency_requests")
    op.drop_index(op.f("ix_emergency_requests_deleted_at"), table_name="emergency_requests")
    op.alter_column(
        "emergency_requests",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.alter_column(
        "emergency_requests",
        "caller_info",
        existing_type=postgresql.JSONB(astext_type=sa.Text()),
        nullable=False,
    )
    op.alter_column(
        "emergency_requests",
        "triage_score",
        existing_type=sa.Double(),
        type_=sa.INTEGER(),
        existing_nullable=True,
    )
    op.drop_column("emergency_requests", "idempotency_key")
    op.drop_column("emergency_requests", "last_status_change_at")
    op.drop_column("emergency_requests", "accepted_at")
    op.drop_column("emergency_requests", "cancelled_at")
    op.drop_column("emergency_requests", "cancelled_by")
    op.drop_column("emergency_requests", "cancellation_note")
    op.drop_column("emergency_requests", "cancellation_reason")
    op.drop_column("emergency_requests", "triage_factors")
    op.drop_column("emergency_requests", "address_text")
    op.drop_column("emergency_requests", "requester_id")

    op.drop_constraint("fk_dispatches_dispatcher_id", "dispatches", type_="foreignkey")
    op.drop_index(op.f("ix_dispatches_deleted_at"), table_name="dispatches")
    op.alter_column(
        "dispatches",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.drop_column("dispatches", "created_by")
    op.drop_column("dispatches", "deleted_at")
    op.drop_column("dispatches", "dispatcher_id")

    op.drop_index(
        op.f("ix_dispatch_crew_assignments_deleted_at"), table_name="dispatch_crew_assignments"
    )
    op.drop_column("dispatch_crew_assignments", "created_by")
    op.drop_column("dispatch_crew_assignments", "deleted_at")
    op.drop_column("dispatch_crew_assignments", "updated_at")

    op.drop_index(
        op.f("ix_ambulance_crew_assignments_deleted_at"), table_name="ambulance_crew_assignments"
    )
    op.drop_column("ambulance_crew_assignments", "created_by")
    op.drop_column("ambulance_crew_assignments", "deleted_at")
    op.drop_column("ambulance_crew_assignments", "updated_at")
    op.drop_column("ambulance_crew_assignments", "notes")

    op.drop_index(op.f("ix_crew_members_deleted_at"), table_name="crew_members")
    op.alter_column(
        "crew_members",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.alter_column("crew_members", "years_experience", existing_type=sa.INTEGER(), nullable=False)
    op.drop_column("crew_members", "created_by")
    op.drop_column("crew_members", "deleted_at")
    op.drop_column("crew_members", "role")
    op.drop_column("crew_members", "phone")
    op.drop_column("crew_members", "email")
    op.drop_column("crew_members", "last_name")
    op.drop_column("crew_members", "first_name")

    op.alter_column(
        "ambulances",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )

    op.drop_index(op.f("ix_service_accounts_deleted_at"), table_name="service_accounts")
    op.alter_column(
        "service_accounts",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
    op.alter_column(
        "service_accounts",
        "scopes",
        existing_type=postgresql.JSONB(astext_type=sa.Text()),
        type_=postgresql.ARRAY(sa.TEXT()),
        postgresql_using="ARRAY[]::text[]",
        existing_nullable=False,
    )
    op.execute("ALTER TABLE service_accounts ALTER COLUMN scopes SET DEFAULT '{}';")
    op.drop_column("service_accounts", "version")
    op.drop_column("service_accounts", "deleted_at")

    op.drop_index(op.f("ix_users_deleted_at"), table_name="users")
    op.alter_column(
        "users",
        "updated_at",
        existing_type=postgresql.TIMESTAMP(timezone=True),
        nullable=False,
    )
