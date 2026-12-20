"""001_enums: Create all ENUM types and btree_gist extension.

Revision ID: 001_enums
Revises:
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision = "001_enums"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Enable btree_gist extension for exclusion constraints
    op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist;")

    # Authentication & Authorization
    op.execute("""
        CREATE TYPE user_role AS ENUM (
            'DISPATCHER', 'EMT', 'HOSPITAL_STAFF', 'ADMIN', 'SYSTEM'
        );
    """)

    # Emergency Request
    op.execute("""
        CREATE TYPE request_priority AS ENUM (
            'critical', 'urgent', 'standard', 'low'
        );
    """)

    op.execute("""
        CREATE TYPE request_status AS ENUM (
            'pending', 'assigned', 'enroute_scene', 'on_scene',
            'transporting', 'at_hospital', 'closed', 'cancelled'
        );
    """)

    # Ambulance Fleet
    op.execute("""
        CREATE TYPE ambulance_status AS ENUM (
            'available', 'assigned', 'enroute_scene', 'on_scene',
            'transporting', 'at_hospital', 'returning', 'maintenance', 'out_of_service'
        );
    """)

    # Dispatch
    op.execute("""
        CREATE TYPE dispatch_status AS ENUM (
            'assigned', 'enroute_scene', 'on_scene', 'transporting',
            'at_hospital', 'completed', 'cancelled'
        );
    """)

    # Hospital
    op.execute("""
        CREATE TYPE hospital_diversion AS ENUM ('normal', 'partial', 'full');
    """)

    op.execute("""
        CREATE TYPE ward_type AS ENUM (
            'ED', 'TRAUMA', 'ICU', 'CCU', 'PICU', 'NICU',
            'MED_SURG', 'PSYCH', 'BURN', 'STEP_DOWN'
        );
    """)

    op.execute("""
        CREATE TYPE bed_status AS ENUM (
            'operational', 'maintenance', 'isolated', 'staffed', 'unstaffed'
        );
    """)

    # Crew
    op.execute("""
        CREATE TYPE crew_role AS ENUM ('lead', 'crew', 'driver', 'student');
    """)

    op.execute("""
        CREATE TYPE license_type AS ENUM ('EMT', 'AEMT', 'PARAMEDIC', 'RN', 'PA');
    """)

    # Hospital Readiness
    op.execute("""
        CREATE TYPE readiness_status AS ENUM (
            'notified', 'acknowledged', 'ready', 'standby', 'divert'
        );
    """)

    # Notifications
    op.execute("""
        CREATE TYPE notification_type AS ENUM (
            'request_created', 'request_assigned', 'request_updated',
            'ambulance_assigned', 'ambulance_status', 'hospital_alert',
            'hospital_divert', 'handoff_complete', 'surge_activated'
        );
    """)

    op.execute("""
        CREATE TYPE notification_channel AS ENUM (
            'websocket', 'sms', 'push', 'email', 'in_app'
        );
    """)

    op.execute("""
        CREATE TYPE notification_status AS ENUM (
            'pending', 'sent', 'delivered', 'read', 'failed'
        );
    """)

    # Dispatch Override
    op.execute("""
        CREATE TYPE override_reason AS ENUM (
            'local_knowledge', 'traffic', 'crew_preference',
            'hospital_relationship', 'other'
        );
    """)

    # Cancellation
    op.execute("""
        CREATE TYPE cancellation_reason AS ENUM (
            'duplicate', 'false_alarm', 'patient_refused',
            'handled_by_other', 'other'
        );
    """)


def downgrade() -> None:
    # Drop ENUM types in reverse order
    op.execute("DROP TYPE IF EXISTS cancellation_reason;")
    op.execute("DROP TYPE IF EXISTS override_reason;")
    op.execute("DROP TYPE IF EXISTS notification_status;")
    op.execute("DROP TYPE IF EXISTS notification_channel;")
    op.execute("DROP TYPE IF EXISTS notification_type;")
    op.execute("DROP TYPE IF EXISTS readiness_status;")
    op.execute("DROP TYPE IF EXISTS license_type;")
    op.execute("DROP TYPE IF EXISTS crew_role;")
    op.execute("DROP TYPE IF EXISTS bed_status;")
    op.execute("DROP TYPE IF EXISTS ward_type;")
    op.execute("DROP TYPE IF EXISTS hospital_diversion;")
    op.execute("DROP TYPE IF EXISTS dispatch_status;")
    op.execute("DROP TYPE IF EXISTS ambulance_status;")
    op.execute("DROP TYPE IF EXISTS request_status;")
    op.execute("DROP TYPE IF EXISTS request_priority;")
    op.execute("DROP TYPE IF EXISTS user_role;")