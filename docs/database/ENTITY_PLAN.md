# LifeLink — Database Entity Plan

> **Document Status:** Draft v0.2  
> **Last Updated:** 2026-12-16  
> **Author:** Senior Software Architect  
> **Reviewers:** Backend Engineering, DBA  
> **Approval:** Required before Phase 2 implementation  

---

## 1. Entity Relationship Diagram (Conceptual)

```
┌─────────────┐       ┌──────────────────┐       ┌─────────────┐
│    User     │       │EmergencyRequest  │       │  Ambulance  │
├─────────────┤       ├──────────────────┤       ├─────────────┤
│ id (PK)     │       │ id (PK)          │       │ id (PK)     │
│ email       │◄──────│ requester_id     │       │ vehicle_id  │
│ password_hash       │ priority (ENUM)  │       │ call_sign   │
│ role (ENUM) │       │ status (ENUM)    │       │ base_station│
│ hospital_id │       │ location (GIS)   │       │ status(ENUM)│
│ version     │       │ patient_info     │       │ location    │
└──────┬──────┘       │ triage_score     │       │ capabilities[]│
       │              │ version          │       │ max_crew    │
       │              └────────┬─────────┘       │ version     │
       │                       │                 └──────┬──────┘
       │                       │                       │
       │              ┌────────▼────────┐       ┌──────▼────────┐
       │              │    Dispatch     │       │ Crew_Member   │
       │              ├─────────────────┤       ├───────────────┤
       └─────────────►│ id (PK)         │       │ id (PK)       │
                      │ request_id (FK) │       │ user_id (FK)  │
                      │ ambulance_id(FK)│       │ license_number│
         ┌────────────►│ hospital_id(FK) │       │ license_type  │
         │             │ dispatcher_id(FK)      │ certifications│
         │             │ status (ENUM)   │       │ version       │
         │             │ version         │       └───────┬───────┘
         │             └────────┬────────┘               │
         │                      │                        │
    ┌────┴────┐         ┌──────▼──────┐       ┌─────────▼────────┐
    │hospitals│         │incoming_pat.│       │amb_crew_assign.  │
    ├─────────┤         ├─────────────┤       ├────────────────┤
    │ id (PK) │         │ id (PK)     │       │ id (PK)        │
    │ name    │         │dispatch_id(FK)      │ambulance_id(FK)│
    │location │◄────────│hospital_id(FK)      │crew_member_id  │
    │trauma_l.│         │ eta           │       │shift_start/end │
    │capabil. │         │readiness(ENUM)      │role (ENUM)     │
    │version  │         │version        │       │is_active       │
    └────┬────┘         │patient_summary│       │version         │
         │              └────────┬──────┘       └────────────────┘
         │                       │
         │              ┌────────▼────────┐
         │              │   handovers     │
         │              ├─────────────────┤
         └─────────────►│ id (PK)         │
                        │dispatch_id (FK) │
                        │ emt_id (FK)     │
                        │ nurse_id (FK)   │
                        │ door_time       │
                        │ handoff_time    │
                        │ patient_cond.   │
                        │ version         │
                        └─────────────────┘

Other: audit_logs (partitioned), notifications, service_accounts
       dispatch_crew_assignments (crew history per dispatch)
```

---

## 2. ENUM Types (16 Total — Created in Migration 001)

```sql
-- Authentication & Authorization
CREATE TYPE user_role AS ENUM ('DISPATCHER', 'EMT', 'HOSPITAL_STAFF', 'ADMIN', 'SYSTEM');

-- Emergency Request
CREATE TYPE request_priority AS ENUM ('critical', 'urgent', 'standard', 'low');
CREATE TYPE request_status AS ENUM (
    'pending', 'assigned', 'enroute_scene', 'on_scene',
    'transporting', 'at_hospital', 'closed', 'cancelled'
);

-- Ambulance Fleet
CREATE TYPE ambulance_status AS ENUM (
    'available', 'assigned', 'enroute_scene', 'on_scene',
    'transporting', 'at_hospital', 'returning', 'maintenance', 'out_of_service'
);

-- Dispatch
CREATE TYPE dispatch_status AS ENUM (
    'assigned', 'enroute_scene', 'on_scene', 'transporting', 'at_hospital', 'completed', 'cancelled'
);

-- Hospital
CREATE TYPE hospital_diversion AS ENUM ('normal', 'partial', 'full');
CREATE TYPE ward_type AS ENUM (
    'ED', 'TRAUMA', 'ICU', 'CCU', 'PICU', 'NICU', 'MED_SURG', 'PSYCH', 'BURN', 'STEP_DOWN'
);
CREATE TYPE bed_status AS ENUM ('operational', 'maintenance', 'isolated', 'staffed', 'unstaffed');

-- Crew
CREATE TYPE crew_role AS ENUM ('lead', 'crew', 'driver', 'student');
CREATE TYPE license_type AS ENUM ('EMT', 'AEMT', 'PARAMEDIC', 'RN', 'PA');

-- Hospital Readiness
CREATE TYPE readiness_status AS ENUM ('notified', 'acknowledged', 'ready', 'standby', 'divert');

-- Notifications
CREATE TYPE notification_type AS ENUM (
    'request_created', 'request_assigned', 'request_updated',
    'ambulance_assigned', 'ambulance_status', 'hospital_alert',
    'hospital_divert', 'handoff_complete', 'surge_activated'
);
CREATE TYPE notification_channel AS ENUM ('websocket', 'sms', 'push', 'email', 'in_app');
CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'delivered', 'read', 'failed');

-- Dispatch Override
CREATE TYPE override_reason AS ENUM (
    'local_knowledge', 'traffic', 'crew_preference', 'hospital_relationship', 'other'
);

-- Cancellation
CREATE TYPE cancellation_reason AS ENUM (
    'duplicate', 'false_alarm', 'patient_refused', 'handled_by_other', 'other'
);
```

---

## 3. Core Tables (Phase 2 Scope — 13 Tables)

### 3.1 `users` — System Users
```sql
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,  -- ENCRYPTED at application layer; blind index for search
    password_hash VARCHAR(255) NOT NULL,
    role user_role NOT NULL DEFAULT 'EMT',
    hospital_id UUID REFERENCES hospitals(id),  -- NULL for non-hospital staff
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    phone VARCHAR(20),  -- ENCRYPTED at application layer
    is_active BOOLEAN DEFAULT TRUE,
    last_login_at TIMESTAMPTZ,
    failed_login_attempts INT DEFAULT 0,
    locked_until TIMESTAMPTZ,
    mfa_enabled BOOLEAN DEFAULT FALSE,
    mfa_secret VARCHAR(255),  -- ENCRYPTED
    email_hash VARCHAR(64),   -- HMAC-SHA256 for blind index lookup
    phone_hash VARCHAR(64),   -- HMAC-SHA256 for blind index lookup
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    version INT NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX ux_users_email_active ON users(email_hash) WHERE deleted_at IS NULL;
CREATE INDEX idx_users_hospital_id ON users(hospital_id);
CREATE INDEX idx_users_role ON users(role);
```

### 3.2 `service_accounts` — SYSTEM/API Integration Accounts
```sql
CREATE TABLE service_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    api_key_hash VARCHAR(255) NOT NULL,  -- bcrypt hash
    scopes TEXT[] NOT NULL DEFAULT '{}',  -- ['hospital:read', 'hospital:beds:write', ...]
    is_active BOOLEAN DEFAULT TRUE,
    expires_at TIMESTAMPTZ,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);
CREATE INDEX idx_service_accounts_active ON service_accounts(is_active);
```

### 3.3 `emergency_requests` — Citizen Emergency Requests
```sql
CREATE TABLE emergency_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    requester_id UUID REFERENCES users(id),  -- NULL for anonymous
    priority request_priority NOT NULL,
    status request_status NOT NULL DEFAULT 'pending',
    location GEOGRAPHY(POINT, 4326) NOT NULL,  -- PostGIS
    address_text VARCHAR(500),  -- Human-readable
    patient_info JSONB NOT NULL DEFAULT '{}',  -- PII fields ENCRYPTED in JSON
    triage_score DECIMAL(3,2) CHECK (triage_score >= 0 AND triage_score <= 1),
    triage_factors JSONB,
    cancellation_reason cancellation_reason,
    cancellation_note TEXT,
    cancelled_at TIMESTAMPTZ,
    cancelled_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    version INT NOT NULL DEFAULT 1
);
CREATE INDEX idx_emergency_requests_status_priority_created ON emergency_requests(status, priority, created_at);
CREATE INDEX idx_emergency_requests_location ON emergency_requests USING GIST (location);
CREATE INDEX idx_emergency_requests_requester ON emergency_requests(requester_id);
CREATE INDEX idx_emergency_requests_created_at ON emergency_requests(created_at);
```

### 3.4 `ambulances` — Ambulance Fleet
```sql
CREATE TABLE ambulances (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    vehicle_id VARCHAR(50) UNIQUE NOT NULL,
    plate VARCHAR(20) UNIQUE NOT NULL,
    call_sign VARCHAR(20) UNIQUE NOT NULL,
    base_station VARCHAR(100),
    status ambulance_status NOT NULL DEFAULT 'available',
    location GEOGRAPHY(POINT, 4326),
    location_updated_at TIMESTAMPTZ,
    capabilities TEXT[] NOT NULL DEFAULT '{}',  -- Will normalize in future phase
    gps_device_id VARCHAR(100),
    max_crew INT DEFAULT 2,
    last_maintenance_at TIMESTAMPTZ,
    next_maintenance_at TIMESTAMPTZ,
    is_active BOOLEAN DEFAULT TRUE,  -- Separate from status
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    version INT NOT NULL DEFAULT 1,
    CHECK (location IS NULL AND location_updated_at IS NULL OR location IS NOT NULL)
);
CREATE INDEX idx_ambulances_status ON ambulances(status);
CREATE INDEX idx_ambulances_location ON ambulances USING GIST (location);
CREATE INDEX idx_ambulances_base_station ON ambulances(base_station);
CREATE INDEX idx_ambulances_capabilities ON ambulances USING GIN (capabilities);
```

### 3.5 `hospitals` — Hospital Facilities (No Denormalized Bed Columns)
```sql
CREATE TABLE hospitals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    address VARCHAR(500),
    location GEOGRAPHY(POINT, 4326) NOT NULL,  -- PostGIS
    phone VARCHAR(20),
    fax VARCHAR(20),
    email VARCHAR(255),
    trauma_level INT NOT NULL CHECK (trauma_level BETWEEN 1 AND 5),
    specialties TEXT[] NOT NULL DEFAULT '{}',
    capabilities TEXT[] NOT NULL DEFAULT '{}',
    helipad BOOLEAN DEFAULT FALSE,
    cath_lab BOOLEAN DEFAULT FALSE,
    ecmo BOOLEAN DEFAULT FALSE,
    fhir_endpoint VARCHAR(500),
    hl7_host VARCHAR(255),
    hl7_port INT,
    is_active BOOLEAN DEFAULT TRUE,
    diversion_status hospital_diversion DEFAULT 'normal',
    diversion_reason TEXT,
    diversion_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMPTZ,
    created_by UUID REFERENCES users(id),
    version INT NOT NULL DEFAULT 1
);
CREATE INDEX idx_hospitals_location ON hospitals USING GIST (location);
CREATE INDEX idx_hospitals_trauma_level ON hospitals(trauma_level);
CREATE INDEX idx_hospitals_is_active ON hospitals(is_active);
CREATE INDEX idx_hospitals_specialties ON hospitals USING GIN (specialties);
CREATE INDEX idx_hospitals_capabilities ON hospitals USING GIN (capabilities);
CREATE UNIQUE INDEX ux_hospitals_name_location ON hospitals(name, location) WHERE deleted_at IS NULL;
```

### 3.6 `hospital_beds` — Granular Bed Tracking (Normalized, Source of Truth)
```sql
CREATE TABLE hospital_beds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hospital_id UUID NOT NULL REFERENCES hospitals(id) ON DELETE CASCADE,
    ward_type ward_type NOT NULL,
    bed_label VARCHAR(20) NOT NULL,
    total INT NOT NULL DEFAULT 1 CHECK (total > 0),
    available INT NOT NULL DEFAULT 1 CHECK (available >= 0 AND available <= total),
    occupied INT GENERATED ALWAYS AS (total - available) STORED,
    status bed_status DEFAULT 'operational',
    last_updated_by UUID REFERENCES users(id),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX ux_hospital_beds_hospital_ward_label ON hospital_beds(hospital_id, ward_type, bed_label);
CREATE INDEX idx_hospital_beds_hospital_ward ON hospital_beds(hospital_id, ward_type);
```

**Bed Availability is STORED (not derived)** — The `available` column is the authoritative count. It is updated atomically via `UPDATE ... SET available = available - 1, version = version + 1 WHERE id = $bed_id AND version = $expected_version AND available > 0`. This prevents negative availability and overbooking under concurrent transactions.

### 3.7 `dispatches` — Dispatch Records (Source of Truth for Assignment)
```sql
CREATE TABLE dispatches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES emergency_requests(id),
    ambulance_id UUID NOT NULL REFERENCES ambulances(id),
    hospital_id UUID NOT NULL REFERENCES hospitals(id),
    dispatcher_id UUID NOT NULL REFERENCES users(id),
    status dispatch_status NOT NULL DEFAULT 'assigned',
    ai_recommendation JSONB,  -- Validated at application layer
    override_reason override_reason,
    override_note TEXT,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    enroute_scene_at TIMESTAMPTZ,
    on_scene_at TIMESTAMPTZ,
    transporting_at TIMESTAMPTZ,
    at_hospital_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancelled_by UUID REFERENCES users(id),
    cancellation_reason cancellation_reason,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1
);
-- Critical: Prevent double-booking
CREATE UNIQUE INDEX ux_dispatches_one_active_per_request
    ON dispatches(request_id)
    WHERE status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital');
CREATE UNIQUE INDEX ux_dispatches_one_active_per_ambulance
    ON dispatches(ambulance_id)
    WHERE status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital');
CREATE INDEX idx_dispatches_request_id ON dispatches(request_id);
CREATE INDEX idx_dispatches_ambulance_id ON dispatches(ambulance_id);
CREATE INDEX idx_dispatches_hospital_id ON dispatches(hospital_id);
CREATE INDEX idx_dispatches_status ON dispatches(status);
```

### 3.8 `dispatch_crew_assignments` — Crew History Per Dispatch (NEW)
```sql
CREATE TABLE dispatch_crew_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dispatch_id UUID NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
    crew_member_id UUID NOT NULL REFERENCES crew_members(id),
    role crew_role NOT NULL DEFAULT 'crew',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    released_at TIMESTAMPTZ,  -- NULL = currently assigned
    release_reason VARCHAR(50),  -- 'reassigned', 'completed', 'cancelled'
    released_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX ux_dispatch_crew_one_active_per_dispatch_role
    ON dispatch_crew_assignments(dispatch_id, crew_member_id)
    WHERE released_at IS NULL;
CREATE INDEX idx_dispatch_crew_dispatch ON dispatch_crew_assignments(dispatch_id);
CREATE INDEX idx_dispatch_crew_crew_member ON dispatch_crew_assignments(crew_member_id);
```

**Purpose:** Links specific crew members to a dispatch at assignment time. Preserves full history during reassignment (previous assignment gets `released_at` + `release_reason`). The `dispatches` table does NOT store crew directly — this table is the authoritative link. Query current crew: `SELECT * FROM dispatch_crew_assignments WHERE dispatch_id = $id AND released_at IS NULL`.

### 3.9 `crew_members` — EMT/Paramedic Roster
```sql
CREATE TABLE crew_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID UNIQUE NOT NULL REFERENCES users(id),
    license_number VARCHAR(50) UNIQUE,  -- ENCRYPTED at application layer
    license_type license_type,
    license_expiry DATE,
    certifications TEXT[] NOT NULL DEFAULT '{}',
    years_experience INT DEFAULT 0,
    base_station VARCHAR(100),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1
);
CREATE INDEX idx_crew_members_base_station ON crew_members(base_station);
CREATE INDEX idx_crew_members_license_type ON crew_members(license_type);
```

### 3.10 `ambulance_crew_assignments` — Shift Assignments
```sql
CREATE TABLE ambulance_crew_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ambulance_id UUID NOT NULL REFERENCES ambulances(id),
    crew_member_id UUID NOT NULL REFERENCES crew_members(id),
    shift_start TIMESTAMPTZ NOT NULL,
    shift_end TIMESTAMPTZ NOT NULL,
    role crew_role DEFAULT 'crew',
    is_active BOOLEAN DEFAULT TRUE,
    cancelled_at TIMESTAMPTZ,
    cancelled_by UUID REFERENCES users(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1,
    UNIQUE (ambulance_id, crew_member_id, shift_start),
    CHECK (shift_end > shift_start)
);
-- Exclusion constraint: no overlapping shifts for same crew member
ALTER TABLE ambulance_crew_assignments
    ADD CONSTRAINT ex_crew_no_overlap
    EXCLUDE USING GIST (
        crew_member_id WITH =,
        tstzrange(shift_start, shift_end) WITH &&
    ) WHERE (is_active = TRUE);
CREATE INDEX idx_ambulance_crew_shift ON ambulance_crew_assignments(ambulance_id, shift_start, shift_end);
```

### 3.11 `incoming_patients` — Hospital Pre-Arrival Tracking (Simplified)
```sql
CREATE TABLE incoming_patients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dispatch_id UUID NOT NULL REFERENCES dispatches(id),
    hospital_id UUID NOT NULL REFERENCES hospitals(id),
    eta TIMESTAMPTZ NOT NULL,
    patient_summary JSONB NOT NULL,  -- PII ENCRYPTED
    readiness_status readiness_status DEFAULT 'notified',
    readiness_reason TEXT,
    acknowledged_by UUID REFERENCES users(id),
    acknowledged_at TIMESTAMPTZ,
    ready_at TIMESTAMPTZ,
    divert_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1
);
CREATE UNIQUE INDEX ux_incoming_patients_dispatch ON incoming_patients(dispatch_id);
CREATE INDEX idx_incoming_patients_hospital_status ON incoming_patients(hospital_id, readiness_status);
CREATE INDEX idx_incoming_patients_eta ON incoming_patients(eta);
```

### 3.12 `handovers` — Patient Handoff Records (Simplified)
```sql
CREATE TABLE handovers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    dispatch_id UUID NOT NULL REFERENCES dispatches(id),
    emt_id UUID REFERENCES users(id),
    nurse_id UUID REFERENCES users(id),
    door_time TIMESTAMPTZ,
    handoff_time TIMESTAMPTZ,
    patient_condition JSONB,  -- PII ENCRYPTED
    receiving_notes TEXT,
    emt_signature_hash VARCHAR(64),  -- SHA-256 of signature
    nurse_signature_hash VARCHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX ux_handovers_dispatch ON handovers(dispatch_id);
```

### 3.13 `audit_logs` — Immutable Audit Trail (Partitioned with Hash Chain)
```sql
CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,  -- Sequential for ordering
    event_id UUID NOT NULL DEFAULT gen_random_uuid(),
    timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_id UUID REFERENCES users(id),  -- NULL for system
    actor_role user_role,  -- Captured at event time (denormalized)
    action VARCHAR(100) NOT NULL,  -- e.g., 'request.create', 'dispatch.assign', 'bed.update'
    resource_type VARCHAR(50) NOT NULL,  -- e.g., 'emergency_request', 'ambulance', 'hospital_bed'
    resource_id UUID NOT NULL,
    payload_hash VARCHAR(64) NOT NULL,  -- SHA-256 of redacted payload
    payload JSONB,  -- Full payload (PII fields encrypted)
    previous_hash VARCHAR(64),  -- Hash chain for integrity
    ip_address INET,
    user_agent TEXT,
    correlation_id UUID,  -- Links related events
    causation_id UUID     -- Links cause→effect
) PARTITION BY RANGE (timestamp);

-- Partition managed by pg_partman (created in migration)
-- Example: CREATE TABLE audit_logs_2026_12 PARTITION OF audit_logs FOR VALUES FROM ('2026-12-01') TO ('2027-01-01');

CREATE INDEX idx_audit_logs_timestamp ON audit_logs(timestamp);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_correlation ON audit_logs(correlation_id);
CREATE INDEX idx_audit_logs_causation ON audit_logs(causation_id);

-- Immutability enforcement
REVOKE UPDATE, DELETE ON audit_logs FROM PUBLIC;
GRANT INSERT ON audit_logs TO lifelink_app;
```

**Hash-Chain Across Partitions:** The `previous_hash` links each row to its predecessor by `id` order (global BIGSERIAL). Partitions are queried via `UNION ALL` for verification. The chain is continuous across partition boundaries because `id` is globally sequential (not per-partition). Verification query scans all partitions ordered by `id`.

**Concurrency Safety:** The hash-chain trigger uses `pg_advisory_xact_lock` to serialize inserts, preventing competing transactions from reading the same `previous_hash`. This guarantees a single linear chain even under high concurrency.

### 3.14 `notifications` — Notification Log
```sql
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipient_id UUID NOT NULL REFERENCES users(id),
    type notification_type NOT NULL,
    channel notification_channel NOT NULL,
    priority VARCHAR(10) NOT NULL DEFAULT 'info' CHECK (priority IN ('critical', 'high', 'info')),
    title VARCHAR(200) NOT NULL,
    body TEXT,
    payload JSONB,
    status notification_status DEFAULT 'pending',
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    read_at TIMESTAMPTZ,
    error_message TEXT,
    idempotency_key UUID UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version INT NOT NULL DEFAULT 1
);
CREATE INDEX idx_notifications_recipient_status ON notifications(recipient_id, status);
CREATE INDEX idx_notifications_created_at ON notifications(created_at);
CREATE INDEX idx_notifications_type_priority ON notifications(type, priority);
```

---

## 4. Views for Read Optimization

```sql
-- Active request with current dispatch info
CREATE VIEW v_active_requests AS
SELECT
    er.id,
    er.priority,
    er.status,
    er.location,
    er.address_text,
    er.patient_info,
    er.triage_score,
    er.created_at,
    d.id AS dispatch_id,
    d.ambulance_id,
    d.hospital_id,
    d.dispatcher_id,
    d.status AS dispatch_status,
    d.assigned_at,
    a.call_sign AS ambulance_call_sign,
    a.location AS ambulance_location,
    h.name AS hospital_name,
    jsonb_agg(dca.*) FILTER (WHERE dca.released_at IS NULL) AS current_crew
FROM emergency_requests er
LEFT JOIN dispatches d ON d.request_id = er.id
    AND d.status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital')
LEFT JOIN ambulances a ON a.id = d.ambulance_id
LEFT JOIN hospitals h ON h.id = d.hospital_id
LEFT JOIN dispatch_crew_assignments dca ON dca.dispatch_id = d.id
WHERE er.deleted_at IS NULL
  AND er.status IN ('pending','assigned','enroute_scene','on_scene','transporting','at_hospital')
GROUP BY er.id, d.id, a.id, h.id;

-- Hospital bed summary (replaces denormalized columns)
CREATE VIEW v_hospital_bed_summary AS
SELECT
    h.id AS hospital_id,
    h.name,
    hb.ward_type,
    SUM(hb.total) AS total,
    SUM(hb.available) AS available,
    SUM(hb.occupied) AS occupied,
    ROUND(100.0 * SUM(hb.available) / NULLIF(SUM(hb.total), 0), 1) AS pct_available
FROM hospitals h
JOIN hospital_beds hb ON hb.hospital_id = h.id
WHERE h.deleted_at IS NULL
GROUP BY h.id, h.name, hb.ward_type;

-- Currently active crew per ambulance (from shift assignments)
CREATE VIEW v_ambulance_active_crew AS
SELECT
    aca.ambulance_id,
    jsonb_agg(jsonb_build_object(
        'crew_member_id', cm.id,
        'user_id', cm.user_id,
        'role', aca.role,
        'license_type', cm.license_type,
        'certifications', cm.certifications
    )) AS crew
FROM ambulance_crew_assignments aca
JOIN crew_members cm ON cm.id = aca.crew_member_id
WHERE aca.is_active = TRUE
  AND aca.shift_start <= NOW()
  AND aca.shift_end > NOW()
  AND aca.cancelled_at IS NULL
GROUP BY aca.ambulance_id;
```

---

## 5. Triggers Required

```sql
-- 1. Update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;$$;

-- Apply to all tables with updated_at
CREATE TRIGGER trigger_update_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
-- ... repeat for all tables ...

-- 2. Audit log hash chain (concurrency-safe via advisory lock)
CREATE OR REPLACE FUNCTION audit_log_hash_chain()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    prev_hash VARCHAR(64);
BEGIN
    -- Serialize concurrent inserts to prevent hash-chain forks
    -- Lock key: hash of table OID (fixed per database)
    PERFORM pg_advisory_xact_lock('audit_logs'::regclass::oid::bigint);
    
    SELECT payload_hash INTO prev_hash
    FROM audit_logs
    ORDER BY id DESC
    LIMIT 1;
    
    IF prev_hash IS NULL THEN
        NEW.previous_hash = '0000000000000000000000000000000000000000000000000000000000000000';
    ELSE
        NEW.previous_hash = prev_hash;
    END IF;
    
    NEW.payload_hash = encode(sha256(
        NEW.event_id::text || NEW.timestamp::text || 
        COALESCE(NEW.actor_id::text, '') || COALESCE(NEW.actor_role::text, '') ||
        NEW.action || NEW.resource_type || NEW.resource_id::text ||
        COALESCE(NEW.payload::text, '') || COALESCE(NEW.ip_address::text, '') ||
        COALESCE(NEW.user_agent, '') || COALESCE(NEW.correlation_id::text, '') ||
        COALESCE(NEW.causation_id::text, '') || NEW.previous_hash
    )::bytea, 'hex');
    
    RETURN NEW;
END;$$;

CREATE TRIGGER trigger_audit_hash_chain BEFORE INSERT ON audit_logs FOR EACH ROW EXECUTE FUNCTION audit_log_hash_chain();

-- 3. Ambulance status sync from dispatches
CREATE OR REPLACE FUNCTION sync_ambulance_status_from_dispatch()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        IF NEW.status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital') THEN
            UPDATE ambulances SET status = NEW.status, version = version + 1 WHERE id = NEW.ambulance_id;
        ELSIF NEW.status IN ('completed','cancelled') THEN
            IF NOT EXISTS (
                SELECT 1 FROM dispatches 
                WHERE ambulance_id = NEW.ambulance_id 
                AND status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital')
                AND id != NEW.id
            ) THEN
                UPDATE ambulances SET status = 'returning', version = version + 1 WHERE id = NEW.ambulance_id;
            END IF;
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        IF NOT EXISTS (
            SELECT 1 FROM dispatches 
            WHERE ambulance_id = OLD.ambulance_id 
            AND status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital')
        ) THEN
            UPDATE ambulances SET status = 'available', version = version + 1 WHERE id = OLD.ambulance_id;
        END IF;
    END IF;
    RETURN NEW;
END;$$;

CREATE TRIGGER trigger_sync_ambulance_status
AFTER INSERT OR UPDATE ON dispatches
FOR EACH ROW EXECUTE FUNCTION sync_ambulance_status_from_dispatch();

-- 4. Emergency request status sync from dispatch
CREATE OR REPLACE FUNCTION sync_request_status_from_dispatch()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'INSERT' OR TG_OP = 'UPDATE' THEN
        CASE NEW.status
            WHEN 'assigned' THEN
                UPDATE emergency_requests SET status = 'assigned', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'enroute_scene' THEN
                UPDATE emergency_requests SET status = 'enroute_scene', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'on_scene' THEN
                UPDATE emergency_requests SET status = 'on_scene', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'transporting' THEN
                UPDATE emergency_requests SET status = 'transporting', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'at_hospital' THEN
                UPDATE emergency_requests SET status = 'at_hospital', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'completed' THEN
                UPDATE emergency_requests SET status = 'closed', version = version + 1 WHERE id = NEW.request_id;
            WHEN 'cancelled' THEN
                UPDATE emergency_requests SET status = 'cancelled', cancelled_at = NEW.cancelled_at, cancelled_by = NEW.cancelled_by, cancellation_reason = NEW.cancellation_reason, version = version + 1 WHERE id = NEW.request_id;
        END CASE;
    END IF;
    RETURN NEW;
END;$$;

CREATE TRIGGER trigger_sync_request_status
AFTER INSERT OR UPDATE ON dispatches
FOR EACH ROW EXECUTE FUNCTION sync_request_status_from_dispatch();

-- 5. Crew assignment on dispatch creation / status change
CREATE OR REPLACE FUNCTION assign_crew_on_dispatch()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_crew_count INT;
BEGIN
    -- Handle dispatch creation with initial crew assignment
    IF TG_OP = 'INSERT' AND NEW.status = 'assigned' THEN
        -- Auto-assign currently active crew from shift assignments
        INSERT INTO dispatch_crew_assignments (dispatch_id, crew_member_id, role)
        SELECT NEW.id, cm.id, aca.role
        FROM ambulance_crew_assignments aca
        JOIN crew_members cm ON cm.id = aca.crew_member_id
        WHERE aca.ambulance_id = NEW.ambulance_id
          AND aca.is_active = TRUE
          AND aca.shift_start <= NOW()
          AND aca.shift_end > NOW()
          AND aca.cancelled_at IS NULL
          AND cm.is_active = TRUE
        ON CONFLICT DO NOTHING;
        
        -- Log if no crew assigned (dispatcher must manually assign)
        GET DIAGNOSTICS v_crew_count = ROW_COUNT;
        IF v_crew_count = 0 THEN
            -- Insert a placeholder to flag "no crew assigned" for dispatcher action
            -- Actual assignment happens via API; this ensures audit trail
            RAISE NOTICE 'Dispatch %: No active crew found for ambulance %. Dispatcher must assign crew.', NEW.id, NEW.ambulance_id;
        END IF;
    
    -- Handle status changes that affect crew (reassignment, cancellation)
    ELSIF TG_OP = 'UPDATE' THEN
        -- On reassignment to different ambulance: release old crew, assign new
        IF OLD.ambulance_id IS DISTINCT FROM NEW.ambulance_id 
           AND NEW.status IN ('assigned','enroute_scene','on_scene','transporting') THEN
            -- Release previous crew assignments for this dispatch
            UPDATE dispatch_crew_assignments
            SET released_at = NOW(),
                release_reason = 'reassigned',
                released_by = NEW.dispatcher_id
            WHERE dispatch_id = NEW.id
              AND released_at IS NULL;
            
            -- Assign new crew from new ambulance's current shift
            INSERT INTO dispatch_crew_assignments (dispatch_id, crew_member_id, role)
            SELECT NEW.id, cm.id, aca.role
            FROM ambulance_crew_assignments aca
            JOIN crew_members cm ON cm.id = aca.crew_member_id
            WHERE aca.ambulance_id = NEW.ambulance_id
              AND aca.is_active = TRUE
              AND aca.shift_start <= NOW()
              AND aca.shift_end > NOW()
              AND aca.cancelled_at IS NULL
              AND cm.is_active = TRUE
            ON CONFLICT DO NOTHING;
        
        -- On cancellation: release all crew
        ELSIF NEW.status = 'cancelled' AND OLD.status != 'cancelled' THEN
            UPDATE dispatch_crew_assignments
            SET released_at = NOW(),
                release_reason = 'cancelled',
                released_by = NEW.cancelled_by
            WHERE dispatch_id = NEW.id
              AND released_at IS NULL;
        
        -- On completion: release all crew
        ELSIF NEW.status = 'completed' AND OLD.status != 'completed' THEN
            UPDATE dispatch_crew_assignments
            SET released_at = NOW(),
                release_reason = 'completed',
                released_by = NEW.dispatcher_id
            WHERE dispatch_id = NEW.id
              AND released_at IS NULL;
        END IF;
    END IF;
    RETURN NEW;
END;$$;

CREATE TRIGGER trigger_assign_crew_on_dispatch
AFTER INSERT OR UPDATE ON dispatches
FOR EACH ROW EXECUTE FUNCTION assign_crew_on_dispatch();
```

---

## 7. Concurrent Insert Tests (Verification)

### 7.1 Audit Log Hash Chain — Concurrent Insert Test
```sql
-- Test: 50 concurrent sessions inserting audit logs simultaneously
-- Expected: No duplicate previous_hash, no broken chain links
-- Run in parallel (e.g., using pgbench or 50 psql sessions):

-- Test script (audit_concurrent_test.sql):
\set event_id gen_random_uuid()
\set actor_id '00000000-0000-0000-0000-000000000001'::uuid
\set action 'test.concurrent_insert'
\set resource_type 'test_resource'
\set resource_id gen_random_uuid()
\set payload '{"test": true}'::jsonb

INSERT INTO audit_logs (event_id, actor_id, action, resource_type, resource_id, payload, ip_address)
VALUES (:event_id, :actor_id, :action, :resource_type, :resource_id, :payload, '127.0.0.1'::inet);

-- Verification after concurrent run:
SELECT 
    COUNT(*) AS total_rows,
    COUNT(DISTINCT previous_hash) AS unique_prev_hashes,
    COUNT(*) - COUNT(DISTINCT previous_hash) AS hash_collisions,
    (SELECT COUNT(*) FROM (
        SELECT previous_hash, LAG(payload_hash) OVER (ORDER BY id) AS expected
        FROM audit_logs
    ) t WHERE previous_hash != expected) AS broken_links
FROM audit_logs;
-- Expected: hash_collisions = 0, broken_links = 0
```

### 7.2 Hospital Bed Concurrency — Last-Bed Race Test
```sql
-- Test: Two concurrent transactions attempt to book the last available bed
-- Setup:
INSERT INTO hospitals (id, name, location, trauma_level) 
VALUES ('h1', 'Test Hospital', ST_MakePoint(-74, 40), 1);
INSERT INTO hospital_beds (id, hospital_id, ward_type, bed_label, total, available, version)
VALUES ('b1', 'h1', 'ICU', 'ICU-01', 1, 1, 1);

-- Session A (Transaction 1):
BEGIN;
SELECT version FROM hospital_beds WHERE id = 'b1';  -- Returns 1
-- Simulate delay
SELECT pg_sleep(0.5);
UPDATE hospital_beds SET available = available - 1, version = version + 1 
WHERE id = 'b1' AND version = 1 AND available > 0;
COMMIT;

-- Session B (Transaction 2, starts concurrently):
BEGIN;
SELECT version FROM hospital_beds WHERE id = 'b1';  -- Returns 1
-- Simulate same delay
SELECT pg_sleep(0.5);
UPDATE hospital_beds SET available = available - 1, version = version + 1 
WHERE id = 'b1' AND version = 1 AND available > 0;
COMMIT;

-- Verification:
SELECT available FROM hospital_beds WHERE id = 'b1';
-- Expected: available = 0 (not -1)
-- Session A: UPDATE returns 1 row (success)
-- Session B: UPDATE returns 0 rows (optimistic lock failure, must retry)
```

---

## 8. Migration Strategy (Alembic Revision Plan — 7 Migrations)

| Revision | Description | Dependencies | Tables Created |
|----------|-------------|--------------|----------------|
| `001_enums` | All 16 ENUM types + `btree_gist` extension | — | (types only) |
| `002_core_auth` | `users`, `service_accounts` | 001 | 2 |
| `003_hospitals_beds` | `hospitals`, `hospital_beds` | 001 | 2 |
| `004_ambulances_crew` | `ambulances`, `crew_members`, `ambulance_crew_assignments` | 001, 002 | 3 |
| `005_requests_dispatches` | `emergency_requests`, `dispatches`, `dispatch_crew_assignments` | 001, 002, 003, 004 | 3 |
| `006_hospital_workflow` | `incoming_patients`, `handovers` | 001, 003, 005 | 2 |
| `007_audit_notifications` | `audit_logs` (partitioned + pg_partman), `notifications`, views, triggers | 001, 002 | 2 + views + triggers |

**Seed Data:** Separate script `database/seeds/demo_data.py` — NOT a migration. Run after migrations complete.

**Rationale for 7 Migrations:**
- Groups logically related tables (auth, hospitals, fleet, dispatch, hospital workflow, audit)
- Each revision is independently testable and rollbackable
- Avoids 17 single-table migrations while maintaining clear boundaries
- `audit_logs` in its own revision due to partitioning + pg_partman setup complexity
- Triggers/views last since they depend on all tables

---

## 7. Soft Delete Pattern

All tables (except `audit_logs`) include:
```sql
deleted_at TIMESTAMPTZ  -- NULL = active, timestamp = deleted
version INT NOT NULL DEFAULT 1  -- Optimistic locking
```

**Application-level enforcement:**
- All queries: `WHERE deleted_at IS NULL`
- Unique constraints: Partial indexes `WHERE deleted_at IS NULL`
- Hard delete: Admin only, via migration

---

## 8. Row-Level Security (Future - Phase 15)

```sql
-- Example: Hospital staff see only their hospital's beds
ALTER TABLE hospital_beds ENABLE ROW LEVEL SECURITY;

CREATE POLICY hospital_beds_isolation ON hospital_beds
    USING (hospital_id = current_setting('app.current_hospital_id')::UUID);
```

---

## 9. MVP Table List (14 Tables)

| # | Table | Purpose | Phase 2 |
|---|-------|---------|---------|
| 1 | `users` | Authentication, RBAC | ✅ |
| 2 | `service_accounts` | SYSTEM/API keys | ✅ |
| 3 | `emergency_requests` | Citizen requests | ✅ |
| 4 | `ambulances` | Fleet registry | ✅ |
| 5 | `hospitals` | Hospital registry | ✅ |
| 6 | `hospital_beds` | Bed capacity (source of truth) | ✅ |
| 7 | `dispatches` | Assignment records | ✅ |
| 8 | `dispatch_crew_assignments` | Crew history per dispatch | ✅ |
| 9 | `crew_members` | EMT qualifications | ✅ |
| 10 | `ambulance_crew_assignments` | Shift scheduling | ✅ |
| 11 | `incoming_patients` | Hospital pre-arrival | ✅ |
| 12 | `handovers` | Handoff completion | ✅ |
| 13 | `audit_logs` | Immutable audit trail | ✅ |
| 14 | `notifications` | Notification log | ✅ |

**Postponed (Not in Phase 2):** `dispatch_recommendations` (Phase 11), `triage_models` (Phase 11), `demand_forecasts` (Phase 12), `patient_feedback` (Phase 14), `ambulance_location_history` (Phase 14), `user_sessions` (Phase 15), `capability_types` reference table (Phase 11+).

---

## 10. Remaining Limitations

| Limitation | Impact | Mitigation |
|------------|--------|------------|
| **Partial unique indexes** not enforced by ORM automatically | Application must handle `IntegrityError` | Documented retry logic in service layer |
| **Exclusion constraint** requires `btree_gist` extension | Extra dependency | Standard PostgreSQL contrib; documented in migration |
| **Hash chain verification** across partitions requires `UNION ALL` | Slow on large datasets | Verify per-partition; scheduled job for full verification |
| **Field-level encryption** key management | Operational complexity | Use Vault/KMS; envelope encryption pattern |
| **RLS policies** not yet implemented | Application-layer enforcement only | Phase 15; middleware checks for MVP |
| **Audit log PII read logging** not in DB | Compliance gap for HIPAA/GDPR | App-layer middleware on sensitive GET endpoints |
| **No `dispatch_recommendations` table** | AI audit trail deferred | Phase 11; current `dispatches.ai_recommendation` JSONB captures snapshot |
| **Crew capability validation** not at DB level | ALS ambulance may lack paramedic | Application validation at assignment time |

---

*This entity plan drives Phase 2 implementation. Update with each migration.*