# LifeLink Demo Seed Data Instructions

> **Version:** 1.0  
> **Last Updated:** 2026-12-16  
> **Script:** `database/seeds/demo_data.py`  

---

## 1. Overview

The demo seed script populates the database with realistic synthetic data for development, testing, and Product-a-thon demonstrations. All data is **fictional** — no real PII, PHI, or emergency service data.

### Data Generated
- **18 Users** (3 Dispatchers, 8 EMTs, 5 Hospital Staff, 2 Admins)
- **3 Service Accounts** (hospital system integrations)
- **5 Hospitals** (NYC area, trauma levels 1-3)
- **50+ Hospital Beds** across 10 ward types
- **10 Ambulances** with varied capabilities/statuses
- **8 Crew Members** with licenses/certifications
- **20 Ambulance Crew Assignments** (active shifts)
- **7 Emergency Requests** (critical to low priority)
- **5 Dispatches** in various lifecycle states
- **5 Incoming Patient Records** with readiness tracking
- **2 Completed Handovers** with vitals/medications
- **25+ Notifications** across all channels

---

## 2. Prerequisites

### Database Must Be Ready
```bash
# 1. Database exists and migrations applied
alembic -c database/alembic.ini upgrade head

# 2. Verify tables exist
psql -d lifelink -c "\dt"
```

### Environment Variables
```bash
export DATABASE_URL="postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink"
# Or for asyncpg direct connection:
export DATABASE_URL="postgresql://lifelink:lifelink@localhost:5432/lifelink"
```

### Python Dependencies
```bash
cd SIREN/backend
pip install -e ".[dev]"
# Or install seed dependencies directly:
pip install asyncpg passlib
```

---

## 3. Running the Seed Script

### Basic Execution
```bash
cd SIREN
python -m database.seeds.demo_data
```

### With Custom Database URL
```bash
DATABASE_URL="postgresql://user:pass@host:5432/db" python -m database.seeds.demo_data
```

### Expected Output
```
Connecting to database...
Starting demo data seeding...
Created 18 users
Created 3 service accounts
Created 5 hospitals
Created 52 hospital bed records
Created 10 ambulances
Created 8 crew members
Created 16 ambulance crew assignments
Created 7 emergency requests
Created 5 dispatches
Created 5 incoming patient records
Created 2 handover records
Created 32 notifications

✅ Demo data seeding completed successfully!
Summary:
  Users: 18
  Hospitals: 5
  Hospital Beds: 52
  Ambulances: 10
  Crew Members: 8
  Emergency Requests: 7
  Dispatches: 5
  Incoming Patients: 5
  Notifications: 32
```

---

## 4. Data Details

### Users (18)
| Role | Count | Emails | Password |
|------|-------|--------|----------|
| DISPATCHER | 3 | dispatcher1-3@lifelink.demo | DemoPass123! |
| EMT | 8 | emt1-8@lifelink.demo | DemoPass123! |
| HOSPITAL_STAFF | 5 | hospital1-5@lifelink.demo | DemoPass123! |
| ADMIN | 2 | admin1-2@lifelink.demo | AdminPass123! |

**Note:** All emails/phones are hashed in `email_hash`/`phone_hash` columns (SHA256 truncated).

### Hospitals (5) — NYC Metro Area
| Name | Trauma Level | Location | Key Capabilities |
|------|-------------|----------|------------------|
| Metropolitan General Hospital | 1 | Manhattan (-74.0060, 40.7128) | Cath lab, ECMO, Helipad, MRI, CT |
| City Central Medical Center | 2 | Manhattan (-73.9965, 40.7295) | Cath lab, Helipad, MRI, CT |
| Brooklyn Community Hospital | 3 | Brooklyn (-73.9903, 40.6925) | MRI, CT, NICU |
| Queens Regional Medical Center | 2 | Queens (-73.8060, 40.6995) | Cath lab, Helipad, ECMO, Burn unit |
| Staten Island University Hospital | 3 | Staten Island (-74.0955, 40.5795) | MRI, CT, ICU |

### Hospital Beds (52) — Ward Distribution
| Ward Type | Per Hospital (Level 1) | Per Hospital (Level 2) | Per Hospital (Level 3) |
|-----------|------------------------|------------------------|------------------------|
| ED | 30 | 30 | 30 |
| TRAUMA | 8 | 8 | — |
| ICU | 12 | 12 | 12 |
| CCU | 6 | 6 | — |
| PICU | 4 | 4 | — |
| NICU | 8 | 8 | — |
| MED_SURG | 40 | 40 | 40 |
| PSYCH | 15 | — | 15 |
| BURN | 4 | 4 | — |
| STEP_DOWN | 10 | 10 | 10 |

**Availability:** Randomized 30-100% of total per bed record.

### Ambulances (10)
| Vehicle ID | Call Sign | Base Station | Status | Capabilities | Max Crew |
|------------|-----------|--------------|--------|--------------|----------|
| AMB-001 | MEDIC-1 | Manhattan Station 1 | available | ALS, BLS, ventilator, monitor | 2 |
| AMB-002 | MEDIC-2 | Manhattan Station 1 | available | ALS, BLS, monitor | 2 |
| AMB-003 | MEDIC-3 | Brooklyn Station 2 | available | BLS, stretcher | 2 |
| AMB-004 | MEDIC-4 | Brooklyn Station 2 | enroute_scene | ALS, BLS, ventilator, monitor, iv_pump | 3 |
| AMB-005 | MEDIC-5 | Queens Station 3 | available | ALS, BLS, monitor, ecg | 2 |
| AMB-006 | MEDIC-6 | Queens Station 3 | assigned | BLS, stretcher, o2 | 2 |
| AMB-007 | MEDIC-7 | Staten Island Station 4 | available | ALS, BLS, monitor | 2 |
| AMB-008 | MEDIC-8 | Manhattan Station 1 | maintenance | ALS, BLS, ventilator | 2 |
| AMB-009 | MEDIC-9 | Bronx Station 5 | available | BLS, stretcher | 2 |
| AMB-010 | MEDIC-10 | Bronx Station 5 | out_of_service | (none) | 2 |

### Emergency Requests (7)
| # | Priority | Location | Chief Complaint | Triage Score |
|---|----------|----------|-----------------|--------------|
| 1 | CRITICAL | Wall St, Manhattan | Chest pain, diaphoresis, SOB | 95 |
| 2 | CRITICAL | Court St, Brooklyn | GSW abdomen, unstable | 98 |
| 3 | URGENT | E 14th St, Manhattan | Stroke - right weakness, aphasia | 85 |
| 4 | URGENT | Queens Blvd, Elmhurst | Fall with hip deformity | 70 |
| 5 | STANDARD | Bard Ave, Staten Island | Ankle injury, can't bear weight | 35 |
| 6 | STANDARD | Shakespeare Ave, Bronx | Abdominal pain x 6 hours | 45 |
| 7 | LOW | 4th Ave, Brooklyn | Minor finger laceration | 15 |

### Dispatches (5) — Linked to First 5 Requests
| Dispatch | Request | Ambulance | Hospital | Status | Timeline |
|----------|---------|-----------|----------|--------|----------|
| 1 | #1 (Critical) | AMB-001 | Metro General | COMPLETED | Full timeline |
| 2 | #2 (Critical) | AMB-002 | City Central | COMPLETED | Full timeline |
| 3 | #3 (Urgent) | AMB-003 | Queens Regional | AT_HOSPITAL | Arrived, handover pending |
| 4 | #4 (Urgent) | AMB-004 | Brooklyn Community | TRANSPORTING | Enroute to hospital |
| 5 | #5 (Standard) | AMB-005 | SIUH | ENROUTE_SCENE | Heading to scene |

---

## 5. Idempotency & Re-running

### Current Behavior
The script **will fail on re-run** due to unique constraint violations (emails, vehicle_ids, etc.).

### Making It Idempotent (Future Enhancement)
```python
# Pattern for idempotent seeding:
async def upsert_user(conn, email, **kwargs):
    await conn.execute("""
        INSERT INTO users (email, ...) VALUES ($1, ...)
        ON CONFLICT (email_hash) WHERE deleted_at IS NULL
        DO UPDATE SET ... WHERE users.email_hash = EXCLUDED.email_hash
    """, hash_field(email), ...)
```

### Clean Re-seed Procedure
```bash
# 1. Truncate all tables (preserves schema)
psql -d lifelink -c "
TRUNCATE TABLE 
    notifications, audit_logs, handovers, incoming_patients,
    dispatch_crew_assignments, dispatches, emergency_requests,
    ambulance_crew_assignments, crew_members, ambulances,
    hospital_beds, hospitals, service_accounts, users
RESTART IDENTITY CASCADE;
"

# 2. Re-run seed
python -m database.seeds.demo_data
```

---

## 6. Verification Queries

### Quick Counts
```sql
SELECT 'users' AS table_name, count(*) FROM users
UNION ALL SELECT 'hospitals', count(*) FROM hospitals
UNION ALL SELECT 'hospital_beds', count(*) FROM hospital_beds
UNION ALL SELECT 'ambulances', count(*) FROM ambulances
UNION ALL SELECT 'crew_members', count(*) FROM crew_members
UNION ALL SELECT 'emergency_requests', count(*) FROM emergency_requests
UNION ALL SELECT 'dispatches', count(*) FROM dispatches
UNION ALL SELECT 'incoming_patients', count(*) FROM incoming_patients
UNION ALL SELECT 'handovers', count(*) FROM handovers
UNION ALL SELECT 'notifications', count(*) FROM notifications;
```

### Verify Key Relationships
```sql
-- Dispatches have valid references
SELECT d.id, d.request_id, d.ambulance_id, d.hospital_id
FROM dispatches d
LEFT JOIN emergency_requests er ON er.id = d.request_id
LEFT JOIN ambulances a ON a.id = d.ambulance_id
LEFT JOIN hospitals h ON h.id = d.hospital_id
WHERE er.id IS NULL OR a.id IS NULL OR h.id IS NULL;

-- Crew assignments match shifts
SELECT aca.*, cm.user_id
FROM ambulance_crew_assignments aca
JOIN crew_members cm ON cm.id = aca.crew_member_id
WHERE aca.is_active = true
  AND aca.shift_start <= NOW()
  AND aca.shift_end > NOW()
  AND aca.cancelled_at IS NULL;

-- Bed availability consistency
SELECT hb.*, (hb.total - hb.available) AS computed_occupied
FROM hospital_beds hb
WHERE hb.occupied != (hb.total - hb.available);
```

---

## 7. Customization

### Modify Data Volume
Edit `database/seeds/demo_data.py`:
```python
# In create_emergency_requests(): adjust request_scenarios list
# In create_ambulances(): add/remove ambulance_data entries
# In create_hospitals(): modify hospital_data list
```

### Add Custom Scenarios
```python
# Add to request_scenarios in create_emergency_requests()
{
    "priority": RequestPriority.CRITICAL,
    "location": "POINT(-73.9857 40.7484)",  # Empire State Building
    "address": "350 5th Ave, New York, NY 10118",
    "patient_info": {...},
    "caller_info": {...},
    "triage_score": 90,
    "notes": "Cardiac arrest - CPR in progress"
}
```

### Different Geographic Area
Replace all `POINT(lon lat)` coordinates in:
- `create_hospitals()` — hospital locations
- `create_ambulances()` — ambulance locations
- `create_emergency_requests()` — incident locations

Use [geojson.io](https://geojson.io) to find coordinates.

---

## 8. CI/CD Integration

### GitHub Actions Example
```yaml
# .github/workflows/seed-demo.yml
name: Seed Demo Database
on:
  workflow_dispatch:
  schedule:
    - cron: '0 2 * * 1'  # Weekly Monday 2 AM

jobs:
  seed:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgis/postgis:15-3.4
        env:
          POSTGRES_PASSWORD: lifelink
          POSTGRES_DB: lifelink
        ports: ['5432:5432']
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11' }
      - run: pip install asyncpg passlib bcrypt
      - run: alembic -c database/alembic.ini upgrade head
        env: { DATABASE_URL: postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink }
      - run: python -m database.seeds.demo_data
        env: { DATABASE_URL: postgresql://lifelink:lifelink@localhost:5432/lifelink }
```

---

## 9. Troubleshooting

| Error | Cause | Solution |
|-------|-------|----------|
| `asyncpg.exceptions.UniqueViolationError` | Re-running seed | Clean truncate tables first (Section 5) |
| `asyncpg.exceptions.ForeignKeyViolationError` | Missing parent record | Run migrations first; check FK order in seed |
| `asyncpg.exceptions.CheckViolationError` | Constraint violation | Check constraint logic (triage score, bed availability) |
| `asyncpg.exceptions.ExclusionViolationError` | Crew shift overlap | Seed assigns non-overlapping shifts; check timezone |
| `Connection refused` | Database not running | Start PostgreSQL; check port 5432 |
| `password authentication failed` | Wrong credentials | Check `.env` DATABASE_URL matches DB user/pass |

---

## 10. Security Notes

⚠️ **IMPORTANT:** This seed data is for **DEMONSTRATION ONLY**.
- All passwords use `DemoPass123!` or `AdminPass123!` — **never use in production**
- API keys are deterministic hashes — **rotate in production**
- No real PII/PHI — all names, phones, medical data are synthetic
- Audit logs will show demo user IDs — **not for compliance**

For production deployment, use a separate secure seeding mechanism with:
- Randomized strong passwords
- Proper secret management (Vault, AWS Secrets Manager)
- Real hospital data via approved integration
- No hardcoded credentials