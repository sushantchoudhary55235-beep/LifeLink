"""009_audit_trigger_pg15_compat: replace audit_trigger_fn with a PG15-safe diff.

Revision ID: 009_audit_trigger_pg15_compat
Revises: 008_model_alignment
Create Date: 2026-12-24

The audit trigger function shipped in 007 computed the changed-field set with
`to_jsonb(NEW) - to_jsonb(OLD)`.  The `jsonb - jsonb` operator only exists in
PostgreSQL 17+, so every UPDATE on an audited table failed on Supabase
(PG15/16) with:

    psycopg.errors.UndefinedFunction: operator does not exist: jsonb - jsonb

This revision replaces the function with an equivalent implementation that
compares each key of NEW against OLD explicitly (`jsonb_each_text` +
`->>`), which works on PG10+.  007 carries the same fix so fresh installs
get it directly; this revision brings already-migrated databases in line.

The only semantic difference from `jsonb - jsonb` is that keys present only
in OLD are not enumerated (the original expression had the same behaviour:
it was built from `to_jsonb(NEW)`), so behaviour is unchanged.
"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "009_audit_trigger_pg15_compat"
down_revision: Union[str, Sequence[str], None] = "008_model_alignment"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

# Mirrors audit_trigger_fn() in 007_audit_notifications.py, with the
# PG17-only `jsonb - jsonb` diff replaced by a per-key comparison.
_FUNCTION = """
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
"""


def upgrade() -> None:
    """Upgrade schema."""
    op.execute(_FUNCTION)


def downgrade() -> None:
    """Downgrade schema.

    The function replaced here was broken on PG15/16 (it could not execute
    on UPDATE at all), so there is nothing to restore; the pre-009 body is
    identical to what 007 installs after its own fix.  No-op.
    """
