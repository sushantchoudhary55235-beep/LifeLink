"""007_audit_notifications: Create audit_logs (partitioned), notifications, views, and triggers.

Revision ID: 007_audit_notifications
Revises: 006_hospital_workflow
Create Date: 2026-12-16
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "007_audit_notifications"
down_revision = "006_hospital_workflow"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create pg_partman extension for audit log partitioning.
    # Supabase installs extensions into the schema given here, so the schema
    # must exist first and all partman calls are schema-qualified.
    op.execute("CREATE SCHEMA IF NOT EXISTS partman;")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_partman WITH SCHEMA partman;")

    # Ensure the grant target role exists (harmless if already present)
    op.execute("""
        DO $$
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'lifelink_app') THEN
                CREATE ROLE lifelink_app LOGIN;
            END IF;
        END $$;
    """)

    # audit_logs table (partitioned by range on timestamp, matches AuditLog model)
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.BigInteger(), sa.Identity(always=True), primary_key=True, comment="Global sequential ID for hash-chain ordering"),
        sa.Column("event_id", postgresql.UUID(as_uuid=True), nullable=False, server_default=sa.text("gen_random_uuid()")),
        sa.Column("timestamp", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("actor_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("actor_role", sa.Enum("DISPATCHER", "EMT", "HOSPITAL_STAFF", "ADMIN", "SYSTEM", name="user_role", create_type=False), nullable=True, comment="Captured at event time (denormalized)"),
        sa.Column("action", sa.String(100), nullable=False),
        sa.Column("resource_type", sa.String(50), nullable=False),
        sa.Column("resource_id", postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column("payload_hash", sa.String(64), nullable=False, comment="SHA-256 of redacted payload"),
        sa.Column("payload", postgresql.JSONB(), nullable=True),
        sa.Column("previous_hash", sa.String(64), nullable=True, comment="Hash chain for integrity"),
        sa.Column("ip_address", postgresql.INET(), nullable=True),
        sa.Column("user_agent", sa.Text(), nullable=True),
        sa.Column("correlation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column("causation_id", postgresql.UUID(as_uuid=True), nullable=True),
        sa.PrimaryKeyConstraint("id", "timestamp", name="pk_audit_logs"),
        postgresql_partition_by="RANGE (timestamp)",
    )

    # Create partition function and partitions for audit_logs (monthly)
    op.execute("""
        SELECT partman.create_parent(
            p_parent_table := 'public.audit_logs',
            p_control := 'timestamp',
            p_type := 'range',
            p_interval := '1 month',
            p_premake := 12,
            p_start_partition := to_char(date_trunc('month', CURRENT_DATE), 'YYYY-MM-DD')
        );
    """)

    # Indexes for audit_logs (mirrors the AuditLog model)
    op.create_index("idx_audit_logs_timestamp", "audit_logs", ["timestamp"])
    op.create_index("idx_audit_logs_actor", "audit_logs", ["actor_id"])
    op.create_index("idx_audit_logs_resource", "audit_logs", ["resource_type", "resource_id"])
    op.create_index("idx_audit_logs_correlation", "audit_logs", ["correlation_id"])
    op.create_index("idx_audit_logs_causation", "audit_logs", ["causation_id"])

    # notifications table
    op.create_table(
        "notifications",
        sa.Column("id", postgresql.UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("recipient_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("type", sa.Enum("request_created", "request_assigned", "request_updated", "ambulance_assigned", "ambulance_status", "hospital_alert", "hospital_divert", "handoff_complete", "surge_activated", name="notification_type", create_type=False), nullable=False),
        sa.Column("channel", sa.Enum("websocket", "sms", "push", "email", "in_app", name="notification_channel", create_type=False), nullable=False, server_default="in_app"),
        sa.Column("priority", sa.String(10), nullable=False, server_default="info"),
        sa.Column("title", sa.String(200), nullable=False),
        sa.Column("body", sa.Text(), nullable=True),
        sa.Column("payload", postgresql.JSONB(), nullable=True, server_default="{}"),
        sa.Column("status", sa.Enum("pending", "sent", "delivered", "read", "failed", name="notification_status", create_type=False), nullable=False, server_default="pending"),
        sa.Column("related_request_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("emergency_requests.id", ondelete="SET NULL"), nullable=True),
        sa.Column("related_dispatch_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("dispatches.id", ondelete="SET NULL"), nullable=True),
        sa.Column("related_ambulance_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("ambulances.id", ondelete="SET NULL"), nullable=True),
        sa.Column("related_hospital_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("hospitals.id", ondelete="SET NULL"), nullable=True),
        sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("retry_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("idempotency_key", postgresql.UUID(as_uuid=True), nullable=True, unique=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("version", sa.Integer(), nullable=False, server_default="1"),
    )

    # Indexes for notifications
    op.create_index("idx_notifications_recipient_status", "notifications", ["recipient_id", "status"])
    op.create_index("idx_notifications_recipient_created", "notifications", ["recipient_id", "created_at"])
    op.create_index("idx_notifications_related_request", "notifications", ["related_request_id"])
    op.create_index("idx_notifications_related_dispatch", "notifications", ["related_dispatch_id"])
    op.create_index("idx_notifications_pending_retry", "notifications", ["status", "retry_count"])
    op.create_index("idx_notifications_created_at", "notifications", ["created_at"])
    op.create_index("idx_notifications_type_priority", "notifications", ["type", "priority"])
    op.execute("""
        ALTER TABLE notifications ADD CONSTRAINT ck_notifications_retry_count CHECK (retry_count >= 0 AND retry_count <= 5);
    """)

    # Haversine distance (metres) between two GeoJSON points stored as JSONB:
    # {"type": "Point", "coordinates": [lng, lat]}. PostGIS is not available.
    op.execute("""
        CREATE OR REPLACE FUNCTION geo_distance_m(a jsonb, b jsonb)
        RETURNS double precision AS $$
        DECLARE
            lat1 double precision;
            lon1 double precision;
            lat2 double precision;
            lon2 double precision;
            dlat double precision;
            dlon double precision;
        BEGIN
            IF a IS NULL OR b IS NULL
               OR a->'coordinates' IS NULL OR b->'coordinates' IS NULL THEN
                RETURN NULL;
            END IF;
            lat1 := (a->'coordinates'->>1)::double precision;
            lon1 := (a->'coordinates'->>0)::double precision;
            lat2 := (b->'coordinates'->>1)::double precision;
            lon2 := (b->'coordinates'->>0)::double precision;
            IF lat1 IS NULL OR lon1 IS NULL OR lat2 IS NULL OR lon2 IS NULL THEN
                RETURN NULL;
            END IF;
            dlat := radians(lat2 - lat1);
            dlon := radians(lon2 - lon1);
            RETURN 6371000.0 * 2 * asin(least(1.0, sqrt(
                power(sin(dlat / 2), 2)
                + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(dlon / 2), 2)
            )));
        END;
        $$ LANGUAGE plpgsql IMMUTABLE;
    """)

    # View: available_ambulances_with_crew
    op.execute("""
        CREATE OR REPLACE VIEW available_ambulances_with_crew AS
        SELECT
            a.id,
            a.vehicle_id,
            a.call_sign,
            a.base_station,
            a.status,
            a.location,
            a.location_updated_at,
            a.capabilities,
            a.max_crew,
            COALESCE(
                jsonb_agg(
                    jsonb_build_object(
                        'crew_member_id', aca.crew_member_id,
                        'role', aca.role,
                        'user_id', cm.user_id
                    )
                ) FILTER (WHERE aca.crew_member_id IS NOT NULL), '[]'
            ) AS active_crew
        FROM ambulances a
        LEFT JOIN ambulance_crew_assignments aca
            ON aca.ambulance_id = a.id
            AND aca.is_active = true
            AND aca.shift_start <= NOW()
            AND aca.shift_end > NOW()
            AND aca.cancelled_at IS NULL
        LEFT JOIN crew_members cm ON cm.id = aca.crew_member_id
        WHERE a.is_active = true
        AND a.deleted_at IS NULL
        AND a.status IN ('available', 'returning', 'maintenance')
        GROUP BY a.id, a.vehicle_id, a.call_sign, a.base_station, a.status, a.location, a.location_updated_at, a.capabilities, a.max_crew;
    """)

    # View: hospital_bed_availability
    op.execute("""
        CREATE OR REPLACE VIEW hospital_bed_availability AS
        SELECT
            h.id AS hospital_id,
            h.name AS hospital_name,
            h.trauma_level,
            h.diversion_status,
            hb.ward_type,
            SUM(hb.total) AS total_beds,
            SUM(hb.available) AS available_beds,
            SUM(hb.occupied) AS occupied_beds,
            ROUND(100.0 * SUM(hb.available) / NULLIF(SUM(hb.total), 0), 2) AS availability_pct
        FROM hospitals h
        JOIN hospital_beds hb ON hb.hospital_id = h.id
        WHERE h.is_active = true
        AND h.deleted_at IS NULL
        AND hb.status = 'operational'
        GROUP BY h.id, h.name, h.trauma_level, h.diversion_status, hb.ward_type;
    """)

    # View: active_dispatches_with_eta
    op.execute("""
        CREATE OR REPLACE VIEW active_dispatches_with_eta AS
        SELECT
            d.id AS dispatch_id,
            d.request_id,
            er.priority,
            er.location AS request_location,
            d.ambulance_id,
            a.vehicle_id,
            a.call_sign,
            a.location AS ambulance_location,
            d.hospital_id,
            h.name AS hospital_name,
            h.location AS hospital_location,
            d.status,
            d.assigned_at,
            d.enroute_scene_at,
            d.on_scene_at,
            d.departed_scene_at,
            d.arrived_hospital_at,
            -- Calculate ETA to scene (simplified: straight-line distance / average speed)
            CASE
                WHEN d.status IN ('ASSIGNED', 'ENROUTE_SCENE') AND a.location IS NOT NULL AND er.location IS NOT NULL
                THEN (geo_distance_m(a.location, er.location) / 1000.0 / 50.0 * 60)::int  -- km / 50kmh * 60 = minutes
            END AS eta_to_scene_minutes,
            -- Calculate ETA to hospital
            CASE
                WHEN d.status IN ('TRANSPORTING', 'AT_HOSPITAL') AND a.location IS NOT NULL AND h.location IS NOT NULL
                THEN (geo_distance_m(a.location, h.location) / 1000.0 / 50.0 * 60)::int
            END AS eta_to_hospital_minutes
        FROM dispatches d
        JOIN emergency_requests er ON er.id = d.request_id
        JOIN ambulances a ON a.id = d.ambulance_id
        LEFT JOIN hospitals h ON h.id = d.hospital_id
        WHERE d.status NOT IN ('COMPLETED', 'CANCELLED')
        AND er.deleted_at IS NULL;
    """)

    # Audit trigger function
    op.execute("""
        CREATE OR REPLACE FUNCTION audit_trigger_fn()
        RETURNS TRIGGER AS $$
        DECLARE
            v_changed_fields jsonb := '[]'::jsonb;
            v_old_values jsonb := '{}'::jsonb;
            v_new_values jsonb := '{}'::jsonb;
            v_payload_hash text;
            v_previous_hash text;
            v_operation text := TG_OP;
            v_table_name text := TG_TABLE_NAME;
            v_record_id uuid;
            v_user_id uuid := current_setting('app.current_user_id', true)::uuid;
            v_actor_role user_role;
            v_correlation_id uuid := current_setting('app.correlation_id', true)::uuid;
        BEGIN
            -- Capture the actor's role at event time (denormalized)
            IF v_user_id IS NOT NULL THEN
                SELECT role INTO v_actor_role FROM users WHERE id = v_user_id;
            END IF;
            -- Get the record ID based on table
            IF v_table_name = 'users' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'emergency_requests' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'ambulances' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'hospitals' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'dispatches' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'crew_members' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'ambulance_crew_assignments' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'hospital_beds' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'incoming_patients' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'handovers' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'notifications' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSIF v_table_name = 'service_accounts' THEN v_record_id := COALESCE(NEW.id, OLD.id);
            ELSE v_record_id := gen_random_uuid();
            END IF;

            -- Calculate changed fields and values for UPDATE
            -- NOTE: the PG17-only `jsonb - jsonb` operator is not used here;
            -- Supabase runs PG15/16, so the diff is computed per key instead.
            IF v_operation = 'UPDATE' THEN
                FOR v_changed_fields IN
                    SELECT jsonb_object_agg(key, value)
                    FROM jsonb_each_text(to_jsonb(NEW)) AS n(key, value)
                    WHERE n.value IS DISTINCT FROM to_jsonb(OLD) ->> n.key
                      AND n.key NOT IN ('updated_at', 'version')
                LOOP
                    -- This is handled in the aggregation
                END LOOP;

                v_changed_fields := (
                    SELECT COALESCE(jsonb_agg(key), '[]'::jsonb)
                    FROM jsonb_each_text(to_jsonb(NEW)) AS n(key, value)
                    WHERE n.value IS DISTINCT FROM to_jsonb(OLD) ->> n.key
                      AND n.key NOT IN ('updated_at', 'version')
                );
                v_old_values := to_jsonb(OLD) - 'updated_at' - 'version';
                v_new_values := to_jsonb(NEW) - 'updated_at' - 'version';
            ELSIF v_operation = 'INSERT' THEN
                v_new_values := to_jsonb(NEW) - 'created_at' - 'updated_at' - 'version';
            ELSIF v_operation = 'DELETE' THEN
                v_old_values := to_jsonb(OLD) - 'created_at' - 'updated_at' - 'version';
            END IF;

            -- Generate payload hash (pgcrypto lives in the "extensions" schema)
            v_payload_hash := encode(
                extensions.digest(
                    v_operation || v_table_name || v_record_id::text ||
                    COALESCE(v_changed_fields::text, '') ||
                    COALESCE(v_old_values::text, '') ||
                    COALESCE(v_new_values::text, '') ||
                    COALESCE(v_user_id::text, '') ||
                    COALESCE(v_correlation_id::text, ''),
                    'sha256'
                ), 'hex'
            );

            -- Get previous hash for chain (advisory lock for concurrency)
            PERFORM pg_advisory_xact_lock(hashtext(v_table_name || v_record_id::text));
            SELECT payload_hash INTO v_previous_hash
            FROM audit_logs
            WHERE resource_type = v_table_name AND resource_id = v_record_id
            ORDER BY id DESC
            LIMIT 1;

            -- Insert audit log (columns match the AuditLog model)
            INSERT INTO audit_logs (
                event_id, timestamp, actor_id, actor_role, action,
                resource_type, resource_id, payload_hash, payload,
                previous_hash, correlation_id
            ) VALUES (
                gen_random_uuid(), NOW(), v_user_id, v_actor_role, v_operation,
                v_table_name, v_record_id, v_payload_hash,
                jsonb_build_object(
                    'changed_fields', v_changed_fields,
                    'old_values', v_old_values,
                    'new_values', v_new_values
                ),
                v_previous_hash, v_correlation_id
            );

            RETURN NULL; -- Result is ignored since this is an AFTER trigger
        END;
        $$ LANGUAGE plpgsql;
    """)

    # Apply audit triggers to all tables
    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_users ON users;
        CREATE TRIGGER trg_audit_users
        AFTER INSERT OR UPDATE OR DELETE ON users
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_emergency_requests ON emergency_requests;
        CREATE TRIGGER trg_audit_emergency_requests
        AFTER INSERT OR UPDATE OR DELETE ON emergency_requests
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_ambulances ON ambulances;
        CREATE TRIGGER trg_audit_ambulances
        AFTER INSERT OR UPDATE OR DELETE ON ambulances
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_hospitals ON hospitals;
        CREATE TRIGGER trg_audit_hospitals
        AFTER INSERT OR UPDATE OR DELETE ON hospitals
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_dispatches ON dispatches;
        CREATE TRIGGER trg_audit_dispatches
        AFTER INSERT OR UPDATE OR DELETE ON dispatches
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_crew_members ON crew_members;
        CREATE TRIGGER trg_audit_crew_members
        AFTER INSERT OR UPDATE OR DELETE ON crew_members
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_ambulance_crew_assignments ON ambulance_crew_assignments;
        CREATE TRIGGER trg_audit_ambulance_crew_assignments
        AFTER INSERT OR UPDATE OR DELETE ON ambulance_crew_assignments
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_hospital_beds ON hospital_beds;
        CREATE TRIGGER trg_audit_hospital_beds
        AFTER INSERT OR UPDATE OR DELETE ON hospital_beds
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_incoming_patients ON incoming_patients;
        CREATE TRIGGER trg_audit_incoming_patients
        AFTER INSERT OR UPDATE OR DELETE ON incoming_patients
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_handovers ON handovers;
        CREATE TRIGGER trg_audit_handovers
        AFTER INSERT OR UPDATE OR DELETE ON handovers
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_notifications ON notifications;
        CREATE TRIGGER trg_audit_notifications
        AFTER INSERT OR UPDATE OR DELETE ON notifications
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_audit_service_accounts ON service_accounts;
        CREATE TRIGGER trg_audit_service_accounts
        AFTER INSERT OR UPDATE OR DELETE ON service_accounts
        FOR EACH ROW EXECUTE FUNCTION audit_trigger_fn();
    """)

    # Trigger for dispatch_crew_assignments to manage crew assignment history
    op.execute("""
        CREATE OR REPLACE FUNCTION manage_dispatch_crew_assignments()
        RETURNS TRIGGER AS $$
        BEGIN
            IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
                -- When dispatch is cancelled, unassign all crew
                IF NEW.status = 'CANCELLED' THEN
                    UPDATE dispatch_crew_assignments
                    SET unassigned_at = NOW(),
                        unassigned_by = COALESCE(
                            current_setting('app.current_user_id', true)::uuid,
                            NEW.cancelled_by
                        )
                    WHERE dispatch_id = NEW.id
                    AND unassigned_at IS NULL;
                END IF;

                -- When dispatch moves to completed, mark crew as completed
                IF NEW.status = 'COMPLETED' THEN
                    UPDATE dispatch_crew_assignments
                    SET unassigned_at = NOW(),
                        unassigned_by = COALESCE(
                            current_setting('app.current_user_id', true)::uuid,
                            NEW.cancelled_by
                        )
                    WHERE dispatch_id = NEW.id
                    AND unassigned_at IS NULL;
                END IF;
            END IF;
            RETURN NEW;
        END;
        $$ LANGUAGE plpgsql;
    """)

    op.execute("""
        DROP TRIGGER IF EXISTS trg_dispatch_crew_management ON dispatches;
        CREATE TRIGGER trg_dispatch_crew_management
        AFTER UPDATE ON dispatches
        FOR EACH ROW EXECUTE FUNCTION manage_dispatch_crew_assignments();
    """)

    # Grant minimal permissions (revoke public by default)
    op.execute("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;")
    op.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO lifelink_app;")
    op.execute("GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO lifelink_app;")
    op.execute("GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO lifelink_app;")


def downgrade() -> None:
    # Revoke grants
    op.execute("REVOKE ALL ON ALL TABLES IN SCHEMA public FROM lifelink_app;")

    # Drop dispatch crew management trigger
    op.execute("DROP TRIGGER IF EXISTS trg_dispatch_crew_management ON dispatches;")
    op.execute("DROP FUNCTION IF EXISTS manage_dispatch_crew_assignments();")

    # Drop audit triggers
    op.execute("DROP TRIGGER IF EXISTS trg_audit_service_accounts ON service_accounts;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_notifications ON notifications;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_handovers ON handovers;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_incoming_patients ON incoming_patients;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_hospital_beds ON hospital_beds;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_ambulance_crew_assignments ON ambulance_crew_assignments;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_crew_members ON crew_members;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_dispatches ON dispatches;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_hospitals ON hospitals;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_ambulances ON ambulances;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_emergency_requests ON emergency_requests;")
    op.execute("DROP TRIGGER IF EXISTS trg_audit_users ON users;")
    op.execute("DROP FUNCTION IF EXISTS audit_trigger_fn();")

    # Drop views
    op.execute("DROP VIEW IF EXISTS active_dispatches_with_eta;")
    op.execute("DROP VIEW IF EXISTS hospital_bed_availability;")
    op.execute("DROP VIEW IF EXISTS available_ambulances_with_crew;")

    # Drop notifications
    op.execute("ALTER TABLE notifications DROP CONSTRAINT IF EXISTS ck_notifications_retry_count;")
    op.drop_index("idx_notifications_pending_retry", table_name="notifications")
    op.drop_index("idx_notifications_type_priority", table_name="notifications")
    op.drop_index("idx_notifications_created_at", table_name="notifications")
    op.drop_index("idx_notifications_related_dispatch", table_name="notifications")
    op.drop_index("idx_notifications_related_request", table_name="notifications")
    op.drop_index("idx_notifications_recipient_created", table_name="notifications")
    op.drop_index("idx_notifications_recipient_status", table_name="notifications")
    op.drop_table("notifications")

    # Drop audit_logs (drops all partitions with it)
    op.execute("DELETE FROM partman.config WHERE parent_table = 'public.audit_logs';")
    op.execute("DROP TABLE IF EXISTS audit_logs;")
    op.execute("DROP FUNCTION IF EXISTS geo_distance_m(jsonb, jsonb);")
    op.execute("DROP EXTENSION IF EXISTS pg_partman;")
    op.execute("DROP SCHEMA IF EXISTS partman;")