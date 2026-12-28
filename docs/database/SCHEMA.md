# LifeLink Database Schema Documentation

> **Version:** 1.0  
> **Last Updated:** 2026-12-16  
> **Status:** Phase 2 Complete  

---

## 1. Overview

This document describes the complete database schema for LifeLink, an intelligent emergency response platform. The schema consists of **14 tables**, **16 ENUM types**, **7 Alembic migrations**, and includes advanced features like **optimistic locking**, **hash-chain audit logging**, **partial unique indexes**, and **exclusion constraints**.

### Design Principles
- **Domain-Driven Design**: Bounded contexts (Dispatch, Fleet, Hospital, Patient, Analytics)
- **Event-Driven**: Domain events trigger notifications and state propagation
- **Security-First**: Field-level encryption, audit trails, RBAC, soft deletes
- **Performance**: Strategic indexes (GIST for geospatial, GIN for arrays/JSONB)
- **Data Integrity**: Check constraints, foreign keys, exclusion constraints, computed columns

---

## 2. ENUM Types (16 Total)

| # | ENUM Name | Values | Used By |
|---|-----------|--------|---------|
| 1 | `user_role` | PATIENT, DISPATCHER, EMT, HOSPITAL_STAFF, ADMIN, SYSTEM | users |
| 2 | `request_priority` | critical, urgent, standard, low | emergency_requests |
| 3 | `request_status` | pending, assigned, enroute_scene, on_scene, transporting, at_hospital, closed, cancelled | emergency_requests, dispatches |
| 4 | `ambulance_status` | available, assigned, enroute_scene, on_scene, transporting, at_hospital, returning, maintenance, out_of_service | ambulances |
| 5 | `dispatch_status` | assigned, enroute_scene, on_scene, transporting, at_hospital, completed, cancelled | dispatches |
| 6 | `hospital_diversion` | normal, partial, full | hospitals |
| 7 | `ward_type` | ED, TRAUMA, ICU, CCU, PICU, NICU, MED_SURG, PSYCH, BURN, STEP_DOWN | hospital_beds, incoming_patients |
| 8 | `bed_status` | operational, maintenance, isolated, staffed, unstaffed | hospital_beds |
| 9 | `crew_role` | lead, crew, driver, student | ambulance_crew_assignments, dispatch_crew_assignments |
| 10 | `license_type` | EMT, AEMT, PARAMEDIC, RN, PA | crew_members |
| 11 | `readiness_status` | notified, acknowledged, ready, standby, divert | incoming_patients |
| 12 | `notification_type` | request_created, request_assigned, request_updated, ambulance_assigned, ambulance_status, hospital_alert, hospital_divert, handoff_complete, surge_activated | notifications |
| 13 | `notification_channel` | websocket, sms, push, email, in_app | notifications |
| 14 | `notification_status` | pending, sent, delivered, read, failed | notifications |
| 15 | `override_reason` | local_knowledge, traffic, crew_preference, hospital_relationship, other | dispatches |
| 16 | `cancellation_reason` | duplicate, false_alarm, patient_refused, handled_by_other, other | dispatches |
| 17 | `audit_operation` | INSERT, UPDATE, DELETE | audit_logs |

---

## 3. Table Definitions

### 3.1 Core Auth Tables

#### `users`
**Purpose:** System users with role-based access control.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | Unique identifier |
| email | VARCHAR(255) | NOT NULL | Login email |
| password_hash | VARCHAR(255) | NOT NULL | Bcrypt hash |
| role | user_role | NOT NULL, DEFAULT 'EMT' | RBAC role |
| hospital_id | UUID | FK → hospitals.id, SET NULL | Hospital affiliation |
| first_name | VARCHAR(100) | | |
| last_name | VARCHAR(100) | | |
| phone | VARCHAR(20) | | Contact phone |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | Account status |
| last_login_at | TIMESTAMPTZ | | |
| failed_login_attempts | INTEGER | NOT NULL, DEFAULT 0 | Brute force protection |
| locked_until | TIMESTAMPTZ | | Account lockout |
| mfa_enabled | BOOLEAN | NOT NULL, DEFAULT false | MFA status |
| mfa_secret | VARCHAR(255) | | TOTP secret |
| email_hash | VARCHAR(64) | | SHA256 for PII protection |
| phone_hash | VARCHAR(64) | | SHA256 for PII protection |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| created_by | UUID | FK → users.id, SET NULL | Audit trail |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `ux_users_email_active` (UNIQUE, PARTIAL): `email_hash` WHERE `deleted_at IS NULL`
- `idx_users_hospital_id`: `hospital_id`
- `idx_users_role`: `role`

#### `service_accounts`
**Purpose:** Machine-to-machine API credentials for hospital system integrations.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| name | VARCHAR(100) | NOT NULL | Display name |
| description | TEXT | | |
| api_key_hash | VARCHAR(255) | NOT NULL | SHA256 of API key |
| scopes | TEXT[] | NOT NULL, DEFAULT '{}' | Permission scopes |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | |
| expires_at | TIMESTAMPTZ | | Expiration |
| last_used_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| created_by | UUID | FK → users.id, SET NULL | |

**Indexes:**
- `idx_service_accounts_active`: `is_active`

---

### 3.2 Fleet Tables

#### `ambulances`
**Purpose:** Ambulance fleet with real-time location tracking.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| vehicle_id | VARCHAR(50) | NOT NULL, UNIQUE | Fleet identifier |
| plate | VARCHAR(20) | NOT NULL, UNIQUE | License plate |
| call_sign | VARCHAR(20) | NOT NULL, UNIQUE | Radio call sign |
| base_station | VARCHAR(100) | | Home station |
| status | ambulance_status | NOT NULL, DEFAULT 'available' | Current status |
| location | GEOGRAPHY(POINT, 4326) | | GPS coordinates |
| location_updated_at | TIMESTAMPTZ | | Location timestamp |
| capabilities | TEXT[] | NOT NULL, DEFAULT '{}' | e.g., ['ALS', 'ventilator'] |
| gps_device_id | VARCHAR(100) | | IoT device ID |
| max_crew | INTEGER | NOT NULL, DEFAULT 2 | Capacity |
| last_maintenance_at | TIMESTAMPTZ | | |
| next_maintenance_at | TIMESTAMPTZ | | |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | Fleet status |
| notes | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| created_by | UUID | FK → users.id, SET NULL | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_ambulances_status`: `status`
- `idx_ambulances_location` (GIST): `location` — for proximity queries
- `idx_ambulances_base_station`: `base_station`
- `idx_ambulances_capabilities` (GIN): `capabilities` — array containment

**Constraints:**
- `ck_ambulances_location_consistency`: `location IS NULL ↔ location_updated_at IS NULL`

#### `crew_members`
**Purpose:** EMT/Paramedic profiles linked to users.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| user_id | UUID | FK → users.id, CASCADE, UNIQUE | One crew profile per user |
| license_number | VARCHAR(50) | UNIQUE | State license |
| license_type | license_type | | EMT/AEMT/PARAMEDIC/RN/PA |
| license_expiry | TIMESTAMPTZ | | Renewal date |
| certifications | TEXT[] | NOT NULL, DEFAULT '{}' | e.g., ['ACLS', 'PALS'] |
| years_experience | INTEGER | NOT NULL, DEFAULT 0 | |
| base_station | VARCHAR(100) | | |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_crew_members_base_station`: `base_station`
- `idx_crew_members_license_type`: `license_type`

#### `ambulance_crew_assignments`
**Purpose:** Crew shift assignments to ambulances (schedule).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| ambulance_id | UUID | FK → ambulances.id, CASCADE | |
| crew_member_id | UUID | FK → crew_members.id, CASCADE | |
| shift_start | TIMESTAMPTZ | NOT NULL | Shift begins |
| shift_end | TIMESTAMPTZ | NOT NULL | Shift ends |
| role | crew_role | NOT NULL, DEFAULT 'crew' | lead/crew/driver/student |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | |
| cancelled_at | TIMESTAMPTZ | | Early cancellation |
| cancelled_by | UUID | FK → users.id, SET NULL | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `ux_ambulance_crew_assignments_natural_key` (UNIQUE): `(ambulance_id, crew_member_id, shift_start)`
- `idx_ambulance_crew_shift`: `(ambulance_id, shift_start, shift_end)`

**Constraints:**
- `ck_ambulance_crew_assignments_shift_order`: `shift_end > shift_start`
- `ex_crew_no_overlap` (EXCLUSION, GIST): No overlapping shifts for same crew member  
  `EXCLUDE USING GIST (crew_member_id WITH =, tstzrange(shift_start, shift_end) WITH &&) WHERE (is_active = true)`

---

### 3.3 Hospital Tables

#### `hospitals`
**Purpose:** Hospital facilities with capabilities and diversion status.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| name | VARCHAR(200) | NOT NULL | |
| address | VARCHAR(500) | | |
| location | GEOGRAPHY(POINT, 4326) | NOT NULL | |
| phone | VARCHAR(20) | | |
| fax | VARCHAR(20) | | |
| email | VARCHAR(255) | | |
| trauma_level | INTEGER | NOT NULL, CHECK 1-5 | 1=highest |
| specialties | TEXT[] | NOT NULL, DEFAULT '{}' | e.g., ['trauma', 'cardiology'] |
| capabilities | TEXT[] | NOT NULL, DEFAULT '{}' | e.g., ['cath_lab', 'helipad'] |
| helipad | BOOLEAN | NOT NULL, DEFAULT false | |
| cath_lab | BOOLEAN | NOT NULL, DEFAULT false | |
| ecmo | BOOLEAN | NOT NULL, DEFAULT false | |
| fhir_endpoint | VARCHAR(500) | | FHIR API URL |
| hl7_host | VARCHAR(255) | | HL7 interface |
| hl7_port | INTEGER | | |
| is_active | BOOLEAN | NOT NULL, DEFAULT true | |
| diversion_status | hospital_diversion | NOT NULL, DEFAULT 'normal' | normal/partial/full |
| diversion_reason | TEXT | | |
| diversion_updated_at | TIMESTAMPTZ | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| created_by | UUID | FK → users.id, SET NULL | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_hospitals_location` (GIST): `location`
- `idx_hospitals_trauma_level`: `trauma_level`
- `idx_hospitals_is_active`: `is_active`
- `idx_hospitals_specialties` (GIN): `specialties`
- `idx_hospitals_capabilities` (GIN): `capabilities`
- `ux_hospitals_name_location` (UNIQUE, PARTIAL): `(name, location)` WHERE `deleted_at IS NULL`

**Constraints:**
- `ck_hospitals_trauma_level`: `trauma_level BETWEEN 1 AND 5`

#### `hospital_beds`
**Purpose:** Ward-level bed inventory (source of truth for availability).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| hospital_id | UUID | FK → hospitals.id, CASCADE | |
| ward_type | ward_type | NOT NULL | ED/TRAUMA/ICU/... |
| bed_label | VARCHAR(20) | NOT NULL | e.g., 'ED-01' |
| total | INTEGER | NOT NULL, DEFAULT 1, CHECK > 0 | Total beds |
| available | INTEGER | NOT NULL, DEFAULT 1, CHECK 0-total | Currently available |
| occupied | INTEGER | COMPUTED `total - available`, PERSISTED | Auto-calculated |
| status | bed_status | NOT NULL, DEFAULT 'operational' | |
| last_updated_by | UUID | FK → users.id, SET NULL | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `ux_hospital_beds_hospital_ward_label` (UNIQUE): `(hospital_id, ward_type, bed_label)`
- `idx_hospital_beds_hospital_ward`: `(hospital_id, ward_type)`

**Constraints:**
- `ck_hospital_beds_total_positive`: `total > 0`
- `ck_hospital_beds_available_range`: `available >= 0 AND available <= total`

---

### 3.4 Dispatch Tables

#### `emergency_requests`
**Purpose:** Incoming emergency calls from citizens.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| priority | request_priority | NOT NULL | critical/urgent/standard/low |
| status | request_status | NOT NULL, DEFAULT 'pending' | Lifecycle state |
| location | GEOGRAPHY(POINT, 4326) | NOT NULL | Incident location |
| address | VARCHAR(500) | | Human-readable address |
| patient_info | JSONB | NOT NULL, DEFAULT '{}' | Age, complaint, history, vitals |
| caller_info | JSONB | NOT NULL, DEFAULT '{}' | Name, phone, relationship |
| triage_score | INTEGER | CHECK 0-100 | AI/calculated priority |
| notes | TEXT | | Dispatcher notes |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| deleted_at | TIMESTAMPTZ | | Soft delete |
| created_by | UUID | FK → users.id, SET NULL | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_emergency_requests_location` (GIST): `location`
- `idx_emergency_requests_priority_status`: `(priority, status)`
- `idx_emergency_requests_created_at`: `created_at`
- `idx_emergency_requests_patient_info` (GIN): `patient_info`

**Constraints:**
- `ck_emergency_requests_triage_score`: `triage_score BETWEEN 0 AND 100`

#### `dispatches`
**Purpose:** Single source of truth linking request → ambulance → hospital.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| request_id | UUID | FK → emergency_requests.id, RESTRICT, UNIQUE | One dispatch per request |
| ambulance_id | UUID | FK → ambulances.id, RESTRICT | |
| hospital_id | UUID | FK → hospitals.id, SET NULL | |
| status | dispatch_status | NOT NULL, DEFAULT 'assigned' | |
| assigned_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| enroute_scene_at | TIMESTAMPTZ | | |
| on_scene_at | TIMESTAMPTZ | | |
| departed_scene_at | TIMESTAMPTZ | | |
| arrived_hospital_at | TIMESTAMPTZ | | |
| handover_completed_at | TIMESTAMPTZ | | |
| completed_at | TIMESTAMPTZ | | |
| cancelled_at | TIMESTAMPTZ | | |
| cancelled_by | UUID | FK → users.id, SET NULL | |
| cancellation_reason | cancellation_reason | | |
| override_reason | override_reason | | Dispatcher override |
| override_notes | TEXT | | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_dispatches_ambulance_status`: `(ambulance_id, status)`
- `idx_dispatches_hospital_status`: `(hospital_id, status)`
- `idx_dispatches_assigned_at`: `assigned_at`

**Constraints:**
- `ck_dispatches_status_timestamps`: Ensures timestamps match status progression

**Trigger:** `trg_dispatch_status_propagation` → Updates `emergency_requests.status` on dispatch status change

#### `dispatch_crew_assignments`
**Purpose:** Crew assignment history for each dispatch (who was on the call).

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| dispatch_id | UUID | FK → dispatches.id, CASCADE | |
| crew_member_id | UUID | FK → crew_members.id, RESTRICT | |
| role | crew_role | NOT NULL, DEFAULT 'crew' | |
| assigned_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| unassigned_at | TIMESTAMPTZ | | When removed |
| unassigned_by | UUID | FK → users.id, SET NULL | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `ux_dispatch_crew_assignments_active` (UNIQUE, PARTIAL): `(dispatch_id, crew_member_id)` WHERE `unassigned_at IS NULL`
- `idx_dispatch_crew_assignments_dispatch`: `(dispatch_id, assigned_at)`

**Trigger:** `trg_dispatch_crew_management` → Auto-unassigns crew on dispatch cancellation/completion

---

### 3.5 Hospital Workflow Tables

#### `incoming_patients`
**Purpose:** Hospital pre-arrival tracking and readiness.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| dispatch_id | UUID | FK → dispatches.id, CASCADE, UNIQUE | One per dispatch |
| hospital_id | UUID | FK → hospitals.id, RESTRICT | |
| ward_type | ward_type | NOT NULL | Target ward |
| bed_id | UUID | FK → hospital_beds.id, SET NULL | Reserved bed |
| eta | TIMESTAMPTZ | | Estimated arrival |
| readiness_status | readiness_status | NOT NULL, DEFAULT 'notified' | notified/acknowledged/ready/standby/divert |
| acknowledged_at | TIMESTAMPTZ | | |
| acknowledged_by | UUID | FK → users.id, SET NULL | |
| ready_at | TIMESTAMPTZ | | |
| diverted_at | TIMESTAMPTZ | | |
| divert_reason | TEXT | | |
| patient_summary | JSONB | NOT NULL, DEFAULT '{}' | For hospital staff |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_incoming_patients_hospital_status`: `(hospital_id, readiness_status)`
- `idx_incoming_patients_eta`: `eta`
- `idx_incoming_patients_ward_type`: `ward_type`

**Constraints:**
- `ck_incoming_patients_bed_ward_match`: Bed must match ward_type

#### `handovers`
**Purpose:** Formal patient handover documentation at hospital.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| dispatch_id | UUID | FK → dispatches.id, RESTRICT, UNIQUE | One per dispatch |
| incoming_patient_id | UUID | FK → incoming_patients.id, RESTRICT | |
| ambulance_crew_lead | UUID | FK → crew_members.id, SET NULL | Signing EMT |
| hospital_receiver | UUID | FK → users.id, SET NULL | Receiving staff |
| started_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| completed_at | TIMESTAMPTZ | | |
| patient_condition | JSONB | NOT NULL, DEFAULT '{}' | Mental status, pain, neuro |
| vitals | JSONB | NOT NULL, DEFAULT '{}' | HR, BP, RR, SpO2, Temp |
| interventions | JSONB | NOT NULL, DEFAULT '[]' | Procedures performed |
| medications_given | JSONB | NOT NULL, DEFAULT '[]' | Drugs administered |
| notes | TEXT | | Free text |
| signature_ambulance | TEXT | | Digital signature |
| signature_hospital | TEXT | | Digital signature |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| updated_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_handovers_completed_at`: `completed_at`

**Trigger:** `trg_handover_complete` → Updates `incoming_patients.readiness_status='ready'`, decrements `hospital_beds.available`

---

### 3.6 Audit & Notifications

#### `audit_logs` (Partitioned by Month)
**Purpose:** Immutable audit trail with hash-chain integrity.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK (part of), default gen_random_uuid() | |
| table_name | VARCHAR(100) | NOT NULL, PK (part of) | Source table |
| record_id | UUID | NOT NULL | Source record |
| operation | audit_operation | NOT NULL | INSERT/UPDATE/DELETE |
| changed_fields | JSONB | NOT NULL, DEFAULT '[]' | Field names changed |
| old_values | JSONB | NOT NULL, DEFAULT '{}' | Pre-update values |
| new_values | JSONB | NOT NULL, DEFAULT '{}' | Post-update values |
| user_id | UUID | FK → users.id, SET NULL | Actor |
| session_id | UUID | | Session correlation |
| ip_address | INET | | Client IP |
| user_agent | TEXT | | Client UA |
| correlation_id | UUID | | Request correlation |
| payload_hash | VARCHAR(64) | NOT NULL | SHA256 of payload |
| previous_hash | VARCHAR(64) | | Hash of previous entry |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now(), PK (part of) | Partition key |
| version | INTEGER | NOT NULL, DEFAULT 1 | |

**Partitioning:** Monthly via `pg_partman` (12 partitions pre-created)

**Indexes (per partition):**
- `idx_audit_logs_table_record`: `(table_name, record_id)`
- `idx_audit_logs_user_id`: `user_id`
- `idx_audit_logs_correlation_id`: `correlation_id`
- `idx_audit_logs_created_at`: `created_at`

**Trigger:** `audit_trigger_fn()` on all tables → Hash chain with `pg_advisory_xact_lock` for concurrency

#### `notifications`
**Purpose:** Multi-channel notification delivery tracking.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK, default gen_random_uuid() | |
| recipient_id | UUID | FK → users.id, CASCADE | |
| type | notification_type | NOT NULL | |
| channel | notification_channel | NOT NULL, DEFAULT 'in_app' | |
| status | notification_status | NOT NULL, DEFAULT 'pending' | |
| title | VARCHAR(200) | NOT NULL | |
| body | TEXT | | |
| payload | JSONB | NOT NULL, DEFAULT '{}' | Structured data |
| related_request_id | UUID | FK → emergency_requests.id, SET NULL | |
| related_dispatch_id | UUID | FK → dispatches.id, SET NULL | |
| related_ambulance_id | UUID | FK → ambulances.id, SET NULL | |
| related_hospital_id | UUID | FK → hospitals.id, SET NULL | |
| sent_at | TIMESTAMPTZ | | |
| delivered_at | TIMESTAMPTZ | | |
| read_at | TIMESTAMPTZ | | |
| failed_at | TIMESTAMPTZ | | |
| failure_reason | TEXT | | |
| retry_count | INTEGER | NOT NULL, DEFAULT 0, CHECK 0-5 | |
| created_at | TIMESTAMPTZ | NOT NULL, DEFAULT now() | |
| version | INTEGER | NOT NULL, DEFAULT 1 | Optimistic lock |

**Indexes:**
- `idx_notifications_recipient_status`: `(recipient_id, status)`
- `idx_notifications_recipient_created`: `(recipient_id, created_at)`
- `idx_notifications_related_request`: `related_request_id`
- `idx_notifications_related_dispatch`: `related_dispatch_id`
- `idx_notifications_pending_retry`: `(status, retry_count)`

---

## 4. Database Views

### `available_ambulances_with_crew`
**Purpose:** Real-time list of dispatchable ambulances with current crew.

```sql
SELECT a.*, jsonb_agg(crew_info) AS active_crew
FROM ambulances a
LEFT JOIN ambulance_crew_assignments aca ON ...
LEFT JOIN crew_members cm ON ...
WHERE a.is_active AND a.deleted_at IS NULL
  AND a.status IN ('available', 'returning', 'maintenance')
GROUP BY a.id;
```

**Columns:** `id, vehicle_id, call_sign, base_station, status, location, location_updated_at, capabilities, max_crew, active_crew[]`

### `hospital_bed_availability`
**Purpose:** Aggregated bed availability by hospital and ward.

**Columns:** `hospital_id, hospital_name, trauma_level, diversion_status, ward_type, total_beds, available_beds, occupied_beds, availability_pct`

### `active_dispatches_with_eta`
**Purpose:** Dispatcher dashboard view with calculated ETAs.

**Columns:** `dispatch_id, request_id, priority, request_location, ambulance_id, vehicle_id, call_sign, ambulance_location, hospital_id, hospital_name, hospital_location, status, assigned_at, enroute_scene_at, on_scene_at, departed_scene_at, arrived_hospital_at, eta_to_scene_minutes, eta_to_hospital_minutes`

---

## 5. Key Triggers & Functions

| Trigger | Table | Event | Function | Purpose |
|---------|-------|-------|----------|---------|
| `trg_dispatch_status_propagation` | dispatches | AFTER UPDATE | `propagate_dispatch_status_to_request()` | Sync request.status with dispatch.status |
| `trg_dispatch_crew_management` | dispatches | AFTER UPDATE | `manage_dispatch_crew_assignments()` | Auto-unassign crew on cancel/complete |
| `trg_handover_complete` | handovers | AFTER UPDATE | `update_incoming_patient_on_handover()` | Mark patient ready, decrement bed |
| `trg_audit_*` | all tables | AFTER INSERT/UPDATE/DELETE | `audit_trigger_fn()` | Hash-chain audit logging |
| `trg_incoming_patient_bed_ward_match` | incoming_patients | CHECK | `ck_incoming_patients_bed_ward_match` | Validate bed matches ward |

---

## 6. Migration History (7 Consolidated Migrations)

| # | Revision ID | Description | Depends On |
|---|-------------|-------------|------------|
| 1 | `001_enums` | Create 16 ENUM types + `btree_gist` extension | — |
| 2 | `002_core_auth` | Create `users`, `service_accounts` | `001_enums` |
| 3 | `003_hospitals_beds` | Create `hospitals`, `hospital_beds` | `001_enums` |
| 4 | `004_ambulances_crew` | Create `ambulances`, `crew_members`, `ambulance_crew_assignments` | `002_core_auth`, `003_hospitals_beds` |
| 5 | `005_requests_dispatches` | Create `emergency_requests`, `dispatches`, `dispatch_crew_assignments` | `004_ambulances_crew` |
| 6 | `006_hospital_workflow` | Create `incoming_patients`, `handovers` | `005_requests_dispatches` |
| 7 | `007_audit_notifications` | Create `audit_logs` (partitioned), `notifications`, views, triggers | `006_hospital_workflow` |

---

## 7. Security Features

- **Field-level encryption**: `email_hash`, `phone_hash` (SHA256) — application-layer AES-256-GCM for sensitive JSONB fields
- **Row-level security**: Prepared for multi-tenant hospital data (future)
- **Audit immutability**: Hash-chain with `pg_advisory_xact_lock` prevents tampering
- **Least privilege**: `REVOKE ALL FROM PUBLIC; GRANT TO lifelink_app`
- **Soft deletes**: All entities use `deleted_at` with partial unique indexes

---

## 8. Performance Considerations

- **Geospatial queries**: GIST indexes on all `GEOGRAPHY(POINT)` columns
- **Array/JSONB queries**: GIN indexes on `capabilities`, `specialties`, `patient_info`
- **Partitioning**: `audit_logs` partitioned by month for retention/purge
- **Computed columns**: `hospital_beds.occupied` avoids manual sync
- **Partial indexes**: Unique constraints only on active records

---

## 9. Running Migrations

```bash
# From project root
cd SIREN

# Apply all migrations
alembic -c database/alembic.ini upgrade head

# Check current revision
alembic -c database/alembic.ini current

# Generate new migration (after model changes)
alembic -c database/alembic.ini revision --autogenerate -m "description"

# Downgrade (use with caution)
alembic -c database/alembic.ini downgrade -1
```

---

## 10. Seeding Demo Data

```bash
# Set database URL
export DATABASE_URL="postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink"

# Run seed script
python -m database.seeds.demo_data
```

**Generates:**
- 18 users (3 dispatchers, 8 EMTs, 5 hospital staff, 2 admins)
- 3 service accounts
- 5 hospitals (trauma levels 1-3)
- 50+ hospital bed records across 10 ward types
- 10 ambulances with varied capabilities/statuses
- 8 crew members with licenses/certifications
- 20 ambulance crew assignments
- 7 emergency requests (critical to low priority)
- 5 dispatches in various states
- 5 incoming patient records
- 2 completed handovers
- 25+ notifications

---

## 11. Running Tests

```bash
# Backend tests
cd backend
pytest tests/test_models.py -v

# Specific test classes
pytest tests/test_models.py::TestEnums -v
pytest tests/test_models.py::TestConcurrency -v

# With coverage
pytest tests/test_models.py --cov=app.models --cov-report=term-missing
```

**Test Coverage Areas:**
- ENUM value validation (all 16 types)
- Model creation and constraints
- Unique/partial index enforcement
- Exclusion constraint (crew shift overlap)
- Check constraints (trauma level, triage score, bed availability)
- Dispatch status timestamp consistency
- Dispatch crew assignment uniqueness
- Incoming patient bed-ward matching
- Audit log hash chain integrity
- Notification retry bounds
- Optimistic locking version increments
- Concurrent bed update serialization
- View queryability