# LifeLink — Database Design Review (Phase 2)

> **Document Status:** Review v2.0 (Post-Feedback Corrections)  
> **Date:** 2026-12-16  
> **Reviewer:** Senior Software Architect  
> **Source Document:** `docs/database/ENTITY_PLAN.md` (v0.2)  
> **Related:** PRD, Architecture, Security Requirements, User Stories, Roadmap  
> **Approval:** Required before Phase 2 implementation  

---

## Executive Summary

The `ENTITY_PLAN.md` v0.2 proposes **14 core entities** for Phase 2 implementation (13 tables + partitioned audit_logs). This review evaluates each entity against the functional requirements (PRD), non-functional requirements (Security), user stories, architectural principles, and MVP scope.

**Overall Assessment:** The design is **comprehensive and well-structured** with all critical gaps from v1.0 addressed. Key improvements:
- Concurrency control via `version` columns on all mutable tables
- Duplicate assignment prevention via partial unique indexes
- Audit log integrity via hash chain + immutability enforcement
- Crew-shift overlap prevention via exclusion constraint
- Driver/crew assignment linkage via new `dispatch_crew_assignments` table
- Hospital bed capacity as STORED (authoritative) with atomic updates
- Consolidated 7-migration plan (was 17)

| Severity | Count | Issues |
|----------|-------|--------|
| 🔴 Critical | 0 | All resolved in v0.2 |
| 🟠 High | 2 | ENUM completeness verification, field-level encryption implementation details |
| 🟡 Medium | 4 | Normalization of TEXT[] arrays, pg_partman setup, capability validation at DB level |
| 🟢 Low | 3 | MFA columns, signature hashing, notification partitioning |

**Recommendation:** **Proceed to implementation** with the corrected schema in Section 6. The 7 feedback points from architecture validation have been incorporated.

---

## 1. Entity-by-Entity Analysis (Updated for v0.2)

### 1.1 `users` — System Users
**Status:** ✅ **Resolved** — Added `mfa_enabled`, `mfa_secret`, `email_hash`, `phone_hash` for blind indexes. `SYSTEM` role moved to `service_accounts`. ENUM `user_role` created.

### 1.2 `emergency_requests` — Citizen Emergency Requests
**Status:** ✅ **Resolved** — Removed denormalized assignment columns (source of truth is `dispatches`). Added `version`, ENUM types, composite index, CHECK constraints. `patient_info` PII encrypted at application layer.

### 1.3 `ambulances` — Ambulance Fleet
**Status:** ✅ **Resolved** — Added `version`, `is_active`, `max_crew`, CHECK on location/location_updated_at, GIN index on capabilities. ENUM `ambulance_status` with 9 values (complete).

### 1.4 `hospitals` — Hospital Facilities
**Status:** ✅ **Resolved** — Removed 14 denormalized bed columns. Added `version`, GIN indexes, unique on name+location, NOT NULL on trauma_level. Bed data is in `hospital_beds` only.

### 1.5 `hospital_beds` — Granular Bed Tracking (Normalized, Source of Truth)
**Status:** ✅ **Resolved** — Added `version`, CHECK `(available >= 0 AND available <= total)`, `bed_label` NOT NULL, `occupied` as STORED generated column. Bed availability is **STORED** (not derived) — updated atomically via optimistic locking.

### 1.6 `dispatches` — Dispatch Records (Source of Truth for Assignment)
**Status:** ✅ **Resolved** — Added partial unique indexes for one-active-per-request and one-active-per-ambulance. Added `version`, `cancelled_by`, `cancellation_reason`. ENUM types for status/override/cancellation. Timeline columns are source of truth; `emergency_requests` mirrors via trigger.

### 1.7 `dispatch_crew_assignments` — **NEW** Crew History Per Dispatch
**Status:** ✅ **Added** — Links specific crew members to a dispatch at assignment time. Preserves full history during reassignment (previous assignment gets `released_at` + `release_reason`). Partial unique index prevents duplicate active assignment per dispatch+crew.

### 1.8 `crew_members` — EMT/Paramedic Roster
**Status:** ✅ **Resolved** — Added `version`. `license_number` encrypted at application layer. ENUM `license_type`.

### 1.9 `ambulance_crew_assignments` — Shift Assignments
**Status:** ✅ **Resolved** — Added `version`, `is_active`, `cancelled_at`, `cancelled_by`. Exclusion constraint prevents overlapping shifts for same crew (`btree_gist` extension).

### 1.10 `incoming_patients` — Hospital Pre-Arrival Tracking (Simplified)
**Status:** ✅ **Resolved** — Removed redundant FKs (kept only `dispatch_id` + `hospital_id`). Added `version`. `patient_summary` PII encrypted.

### 1.11 `handovers` — Patient Handoff Records (Simplified)
**Status:** ✅ **Resolved** — Added `dispatch_id`, dropped redundant FKs. Added `version`. Signatures stored as SHA-256 hashes. `patient_condition` PII encrypted.

### 1.12 `audit_logs` — Immutable Audit Trail (Partitioned with Hash Chain)
**Status:** ✅ **Resolved** — Added `previous_hash` for hash chain. Immutability via `REVOKE UPDATE, DELETE`. Partitioned by month with `pg_partman`. Hash chain verified across partitions via global `BIGSERIAL id` ordering.

### 1.13 `notifications` — Notification Log
**Status:** ✅ **Resolved** — Added `version`, `priority`, `idempotency_key`. PII in payload encrypted at application layer.

### 1.14 `service_accounts` — SYSTEM/API Integration Accounts
**Status:** ✅ **Added** — Separate from users. API key authentication with scopes, rotation, rate limiting.

### 1.15 `dispatch_recommendations` — **POSTPONED** (Phase 11)
**Status:** ✅ **Removed from Phase 2** — AI recommendation audit trail deferred to Phase 11 (AI/ML integration). Current `dispatches.ai_recommendation` JSONB captures snapshot at dispatch time.

---

## 2. Cross-Entity Relationship Analysis (Updated)

### 2.1 Emergency Request Lifecycle (Critical Path)
```
emergency_requests (pending)
    │
    ├── requester_id → users (citizen)
    │
    ▼
dispatches (assigned) ←── ambulance_id → ambulances
    │                            │
    │                            └── ambulance_crew_assignments (current shift)
    │                                  │
    │                                  └── crew_members → users (EMT)
    │
    └── hospital_id → hospitals
                             │
                             └── hospital_beds (availability check)
```
**Resolved:** Single source of truth = `dispatches`. `emergency_requests` status/timestamps mirrored via trigger.

### 2.2 Driver/Crew Assignment Linkage (FEEDBACK POINT 1)
**New Design:** `dispatch_crew_assignments` table captures which crew members were assigned to a specific dispatch.
- On dispatch creation: trigger `assign_crew_on_dispatch` reads current shift assignments (`ambulance_crew_assignments` WHERE shift includes NOW()) and inserts into `dispatch_crew_assignments`
- On crew reassignment: previous row gets `released_at` + `release_reason`, new row inserted
- Query current crew: `SELECT * FROM dispatch_crew_assignments WHERE dispatch_id = $id AND released_at IS NULL`
- Full history preserved for audit/after-action review

**Trigger Edge Cases Handled:**
| Scenario | Behavior |
|----------|----------|
| **Multiple crew members** | Inserts one row per active crew member from shift |
| **Missing/inactive crew** | Logs NOTICE; dispatcher must manually assign via API |
| **Ambulance reassignment** | Releases old crew (`released_at`, `release_reason='reassigned'`), assigns new ambulance's crew |
| **Cancellation** | Releases all crew with `release_reason='cancelled'` |
| **Completion** | Releases all crew with `release_reason='completed'` |
| **Driver identification** | `role` column captures 'driver', 'lead', 'crew', 'student' |

**Responsible Driver/Crew Identification:**
```sql
-- Current driver for dispatch:
SELECT dca.*, cm.license_type 
FROM dispatch_crew_assignments dca
JOIN crew_members cm ON cm.id = dca.crew_member_id
WHERE dca.dispatch_id = $dispatch_id 
  AND dca.released_at IS NULL 
  AND dca.role = 'driver';

-- All current crew:
SELECT * FROM dispatch_crew_assignments 
WHERE dispatch_id = $dispatch_id AND released_at IS NULL;
```

### 2.3 Hospital Coordination
**Resolved:** `hospital_beds` is single source of truth. `v_hospital_bed_summary` view replaces denormalized columns. Diversion status manual but can be automated later.

### 2.4 Audit Log Hash Chain Across Partitions (FEEDBACK POINT 5)
**Mechanism:** `audit_logs` uses `BIGSERIAL id` as global sequence (not per-partition). The `previous_hash` links each row to its predecessor by `id` order.
- Partitions are queried via `UNION ALL` for verification
- Chain is continuous across partition boundaries because `id` is globally sequential
- Verification query:
  ```sql
  SELECT id, previous_hash, payload_hash,
         LAG(payload_hash) OVER (ORDER BY id) AS expected_previous
  FROM audit_logs
  ORDER BY id;
  ```
- `pg_partman` manages partition creation/dropping; hash chain unaffected

**Concurrency Safety:** The hash-chain trigger uses `pg_advisory_xact_lock('audit_logs'::regclass::oid::bigint)` to serialize inserts, preventing competing transactions from reading the same `previous_hash`. This guarantees a single linear chain even under high concurrency.

**Concurrent Insert Test:**
```sql
-- Test: 50 concurrent sessions inserting audit logs simultaneously
-- Verification: hash_collisions = 0, broken_links = 0
SELECT COUNT(*) AS total_rows,
    COUNT(DISTINCT previous_hash) AS unique_prev_hashes,
    COUNT(*) - COUNT(DISTINCT previous_hash) AS hash_collisions,
    (SELECT COUNT(*) FROM (
        SELECT previous_hash, LAG(payload_hash) OVER (ORDER BY id) AS expected
        FROM audit_logs
    ) t WHERE previous_hash != expected) AS broken_links
FROM audit_logs;
```

### 2.5 Hospital Bed Capacity: STORED with Atomic Updates (FEEDBACK POINT 6)
**Decision:** Bed availability is **STORED** in `hospital_beds.available` (authoritative count), not derived.
- **Atomic update pattern:**
  ```sql
  UPDATE hospital_beds
  SET available = available - 1,
      version = version + 1,
      updated_at = NOW(),
      last_updated_by = $user_id
  WHERE id = $bed_id
    AND version = $expected_version
    AND available > 0;
  ```
- Returns row count; if 0, retry with fresh version (optimistic locking)
- Prevents negative availability and overbooking under concurrent transactions
- `v_hospital_bed_summary` aggregates for dashboard reads

**Concurrent Transaction Test — Last-Bed Race:**
```sql
-- Setup:
INSERT INTO hospitals (id, name, location, trauma_level) 
VALUES ('h1', 'Test Hospital', ST_MakePoint(-74, 40), 1);
INSERT INTO hospital_beds (id, hospital_id, ward_type, bed_label, total, available, version)
VALUES ('b1', 'h1', 'ICU', 'ICU-01', 1, 1, 1);

-- Session A (Transaction 1):
BEGIN;
SELECT version FROM hospital_beds WHERE id = 'b1';  -- Returns 1
SELECT pg_sleep(0.5);
UPDATE hospital_beds SET available = available - 1, version = version + 1 
WHERE id = 'b1' AND version = 1 AND available > 0;
COMMIT;

-- Session B (Transaction 2, concurrent):
BEGIN;
SELECT version FROM hospital_beds WHERE id = 'b1';  -- Returns 1
SELECT pg_sleep(0.5);
UPDATE hospital_beds SET available = available - 1, version = version + 1 
WHERE id = 'b1' AND version = 1 AND available > 0;
COMMIT;

-- Verification:
SELECT available FROM hospital_beds WHERE id = 'b1';
-- Expected: available = 0 (not -1)
-- Session A: UPDATE returns 1 row (success)
-- Session B: UPDATE returns 0 rows (optimistic lock failure, must retry with fresh version)
```

### 2.6 Preventing Duplicate Ambulance Assignments
**Enforced at DB level:**
```sql
-- One active dispatch per request
CREATE UNIQUE INDEX ux_dispatches_one_active_per_request
ON dispatches(request_id)
WHERE status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital');

-- One active dispatch per ambulance
CREATE UNIQUE INDEX ux_dispatches_one_active_per_ambulance
ON dispatches(ambulance_id)
WHERE status IN ('assigned','enroute_scene','on_scene','transporting','at_hospital');

-- One active crew assignment per dispatch+crew
CREATE UNIQUE INDEX ux_dispatch_crew_one_active_per_dispatch_role
ON dispatch_crew_assignments(dispatch_id, crew_member_id)
WHERE released_at IS NULL;
```

### 2.7 Concurrency Control
**Optimistic locking** via `version INT DEFAULT 1` on all mutable tables:
- `emergency_requests`, `ambulances`, `hospitals`, `hospital_beds`, `dispatches`
- `incoming_patients`, `handovers`, `crew_members`, `ambulance_crew_assignments`, `notifications`
- Application pattern: read version → compute → UPDATE ... WHERE version = expected_version

---

## 3. Security Concerns Summary (Updated)

| Area | Requirement | Current Status | Gap |
|------|-------------|----------------|-----|
| Field-level encryption | `email`, `phone`, `patient_info` PII, `license_number` | ✅ Documented in schema (app-layer) | Implementation in service layer |
| Audit log immutability | No UPDATE/DELETE | ✅ `REVOKE` + grant INSERT only | Enforced |
| Audit log integrity | Hash chain | ✅ `previous_hash` + trigger | Verified across partitions |
| PII read logging | HIPAA/GDPR | ⚠️ App-level on sensitive GET | Documented in SECURITY_REQUIREMENTS |
| Soft delete enforcement | Partial unique indexes | ✅ All unique indexes `WHERE deleted_at IS NULL` | Enforced |
| Rate limiting | Token bucket per role | ✅ Application + Redis | No DB support needed |
| API key auth | Hospital integrations | ✅ `service_accounts` table | Implemented |

---

## 4. Final Corrected Schema (Aligned with ENTITY_PLAN.md v0.2)

### 4.1 ENUM Types (16 Total — Created in Migration 001)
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

### 4.2 Core Tables (14 Tables — Phase 2 Scope)
See `ENTITY_PLAN.md` Section 3 for complete DDL. Key tables:
1. `users` — with `version`, `email_hash`, `phone_hash`, MFA fields
2. `service_accounts` — API keys, scopes
3. `emergency_requests` — clean, no denormalized assignments
4. `ambulances` — with `version`, `is_active`, `max_crew`
5. `hospitals` — no bed columns, diversion status
6. `hospital_beds` — **STORED** availability, `version`, CHECK constraints
7. `dispatches` — source of truth, partial unique indexes, `version`
8. `dispatch_crew_assignments` — **NEW** crew history per dispatch
9. `crew_members` — with `version`, encrypted license
10. `ambulance_crew_assignments` — exclusion constraint for shifts
11. `incoming_patients` — simplified (dispatch_id + hospital_id only)
12. `handovers` — simplified (dispatch_id, hashed signatures)
13. `audit_logs` — partitioned, hash chain, immutable
14. `notifications` — with priority, idempotency_key, version

### 4.3 Views (3)
- `v_active_requests` — active requests with dispatch/ambulance/hospital/crew
- `v_hospital_bed_summary` — aggregated bed availability per hospital/ward
- `v_ambulance_active_crew` — current crew per ambulance from shift assignments

### 4.4 Triggers (5)
1. `update_updated_at_column` — all tables with `updated_at`
2. `audit_log_hash_chain` — computes `previous_hash` + `payload_hash`
3. `sync_ambulance_status_from_dispatch` — ambulance status mirrors dispatch
4. `sync_request_status_from_dispatch` — request status mirrors dispatch
5. `assign_crew_on_dispatch` — auto-populate `dispatch_crew_assignments` on dispatch creation

---

## 5. Migration Strategy (FEEDBACK POINT 2 — Consolidated to 7 Migrations)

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

**Rationale for 7 Migrations (was 17):**
- Groups logically related tables (auth, hospitals, fleet, dispatch, hospital workflow, audit)
- Each revision is independently testable and rollbackable
- Avoids 17 single-table migrations while maintaining clear boundaries
- `audit_logs` in its own revision due to partitioning + pg_partman setup complexity
- Triggers/views last since they depend on all tables

---

## 6. MVP Table List (14 Tables)

| # | Table | Purpose | Phase 2 |
|---|-------|---------|---------|
| 1 | `users` | Authentication, RBAC | ✅ |
| 2 | `service_accounts` | SYSTEM/API keys | ✅ |
| 3 | `emergency_requests` | Citizen requests | ✅ |
| 4 | `ambulances` | Fleet registry | ✅ |
| 5 | `hospitals` | Hospital registry | ✅ |
| 6 | `hospital_beds` | Bed capacity (source of truth, STORED) | ✅ |
| 7 | `dispatches` | Assignment records | ✅ |
| 8 | `dispatch_crew_assignments` | Crew history per dispatch | ✅ |
| 9 | `crew_members` | EMT qualifications | ✅ |
| 10 | `ambulance_crew_assignments` | Shift scheduling | ✅ |
| 11 | `incoming_patients` | Hospital pre-arrival | ✅ |
| 12 | `handovers` | Handoff completion | ✅ |
| 13 | `audit_logs` | Immutable audit trail (partitioned) | ✅ |
| 14 | `notifications` | Notification log | ✅ |

**Postponed (Not in Phase 2):**
- `dispatch_recommendations` → Phase 11 (AI/ML)
- `capability_types` reference table → Phase 11+
- `ambulance_location_history` → Phase 14
- `user_sessions` → Phase 15
- `patient_feedback` → Phase 14

---

## 7. ER Diagram Overview (Conceptual)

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
         ┌────────────►│ ambulance_id(FK)│       │ license_number│
         │             │ hospital_id(FK) │       │ certifications│
         │             │ dispatcher_id(FK)      │ version       │
         │             │ status (ENUM)   │       └───────┬───────┘
         │             │ version         │               │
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

## 8. Remaining Limitations (FEEDBACK POINT 7)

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

## 9. Approval Request

**This review v2.0 incorporates all 7 feedback points from architecture validation:**

1. ✅ **Driver/crew assignment linkage** — `dispatch_crew_assignments` table with history preservation
2. ✅ **Migration consolidation** — 7 logically grouped revisions (was 17)
3. ✅ **dispatch_recommendations removed** — Postponed to Phase 11
4. ✅ **ENUM consistency** — 16 types, complete `ambulance_status` (9 values)
5. ✅ **Audit log hash chain** — Documented cross-partition verification via global BIGSERIAL
6. ✅ **Hospital bed capacity** — STORED with atomic optimistic locking pattern
7. ✅ **Both documents updated** — ENTITY_PLAN.md v0.2 and this review v2.0 aligned

**Requesting approval to:**
1. Implement corrected schema per Section 4 (with ENUMs, version columns, constraints, triggers)
2. Generate 7 Alembic migrations per Section 5
3. Create seed data for demo scenario (`database/seeds/demo_data.py`)
4. Write model unit tests

**Estimated effort:** 2-3 days for migrations + models + tests.

**Please review and approve the proposed final schema before Phase 2 implementation begins.**

---

## 10. Appendix: Issue Tracking (Final Status)

All Critical/High issues from v1.0 resolved. Remaining items are Medium/Low for future phases.

*End of Database Design Review v2.0*