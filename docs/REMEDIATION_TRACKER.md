# LifeLink — Remediation Tracker

> **Document Status:** Live  
> **Last Updated:** 2026-12-23  
> **Purpose:** Track all issues requiring cleanup before product development  
> **Ordering:** By severity (Critical → High → Medium → Low)

---

## Critical

### C-01: PostgreSQL Not Available — All Integration Tests Failing

| Field | Value |
|---|---|
| **Severity** | Critical |
| **Affected Files** | backend/tests/conftest.py, backend/tests/test_models.py, backend/tests/test_emergency_requests.py |
| **Actual Problem** | conftest.py hardcodes TEST_DATABASE_URL=postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test. No PostgreSQL is running in the environment. 13/19 integration tests cannot run. Model tests, dispatch tests, audit hash chain tests, migration tests, seed repeatability tests all blocked. |
| **Proposed Fix** | Option A: Start PostgreSQL via Docker (`docker compose up db` if compose file exists). Option B: Use SQLite for test fallback (requires code changes to conftest). Option C: Skip DB tests with marker until PostgreSQL available. |
| **Dependencies/Blockers** | Docker available? PostgreSQL installed locally? |
| **Verification Command** | `cd backend && source .venv/bin/activate && pytest backend/tests/ -v` — all tests should pass |
| **Status** | OPEN |

---

## High

### H-01: mypy Errors — 14 Type Errors in 6 Files

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | backend/app/core/security.py, backend/app/services/gps_simulator.py, backend/app/api/v1/emergency_requests.py, backend/app/api/v1/ambulances.py, backend/app/api/v1/dispatch.py, backend/app/dependencies.py |
| **Actual Problem** | 1. `security.py:21` — Library stubs not installed for "jose" [import-untyped]. 2. `security.py:105` — Unused "type: ignore" comment + Returning Any from function declared to return "str" [no-any-return]. 3. `gps_simulator.py:81` — Argument 1 to "to_shape" has incompatible type "dict[str, Any]"; expected "WKBElement | WKTElement" [arg-type]. 4. `emergency_requests.py:83-85` — Argument 1 to "len" has incompatible type "object"; expected "Sized" [arg-type]; unused "type: ignore" comment; value of type "object" is not indexable [index]. 5. `ambulances.py:64-66` — Same location dict type issues. 6. `dispatch.py:78-80` — Same location dict type issues. 7. `dependencies.py:74` — Function is missing a return type annotation [no-untyped-def]. |
| **Proposed Fix** | 1. Install types-python-jose: `pip install types-python-jose` or add to dev deps. 2. Fix `create_refresh_token` return type annotation. 3. Fix location dict type handling — use proper GeoJSON dict type annotation instead of `dict[str, Any]`. 4. Fix `_check` function in dependencies.py to add return type `Callable[..., Awaitable[User]]` or similar. |
| **Dependencies/Blockers** | None — pure code fix |
| **Verification Command** | `cd backend && source .venv/bin/activate && python -m mypy app/ --show-error-codes` — zero errors |
| **Status** | OPEN |

---

### H-02: ESLint Not Configured — Frontend Linting Not Enforced

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | frontend/ (entire project) |
| **Actual Problem** | `npm run lint` prompts for ESLint setup ("How would you like to configure ESLint?"). No ESLint config file exists. Next.js built-in linting is not configured. Code quality and consistency not enforced for frontend. |
| **Proposed Fix** | Run `npx next lint` and choose "Strict" configuration, or manually create .eslintrc.json / eslint.config.js with Next.js recommended rules. Add lint step to CI. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd frontend && npm run lint` — should complete without prompting, show lint results |
| **Status** | OPEN |

---

### H-03: Duplicate Tailwind Config Files

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | frontend/tailwind.config.js, frontend/tailwind.config.ts |
| **Actual Problem** | Both `tailwind.config.js` and `tailwind.config.ts` exist in frontend root. This is ambiguous — Tailwind may use one or the other, or fail. Need to confirm which is active and remove the duplicate. |
| **Proposed Fix** | Determine which config is actually used (check package.json postcss config, check build output). Remove the unused one. Standardize on one format (likely .js since that's the default). |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd frontend && npx tailwindcss --help` or check build logs; confirm only one config is loaded |
| **Status** | OPEN |

---

### H-04: JWT Key Files Present But Config Mismatch Risk

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | backend/.env, backend/jwt_private.pem, backend/jwt_private_fixed.pem, backend/jwt_public.pem, backend/jwt_public_fixed.pem |
| **Actual Problem** | Multiple JWT key files exist (jwt_private.pem, jwt_private_fixed.pem, jwt_public.pem, jwt_public_fixed.pem). The `_ensure_key_pair()` function in security.py generates ephemeral keys if JWT_PRIVATE_KEY/JWT_PUBLIC_KEY are not set in config. Unclear which key files are active, whether _fixed variants are the correct ones, and whether .env points to the right files. Key confusion could cause auth failures. |
| **Proposed Fix** | 1. Check .env for JWT_* settings. 2. Determine which key pair is active. 3. Remove unused _fixed variants. 4. Ensure .env.example documents key setup. 5. Verify login/refresh works with the active keys. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd backend && source .venv/bin/activate && python -c "from app.core.config import settings; print('Private key set:', bool(settings.JWT_PRIVATE_KEY)); print('Public key set:', bool(settings.JWT_PUBLIC_KEY))"` |
| **Status** | OPEN |

---

### H-05: test_models.py Has Hardcoded Absolute Path

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | backend/tests/test_models.py (line 14: `sys.path.insert(0, "/Users/s8001/SIREN/backend")`) |
| **Actual Problem** | test_models.py contains a hardcoded absolute path specific to the original developer's machine. This will fail on any other machine. Also, test_models.py has its own conftest-like fixtures that duplicate backend/tests/conftest.py. |
| **Proposed Fix** | Remove the sys.path.insert line (should not be needed if tests run from project root with proper PYTHONPATH). Consolidate fixtures into conftest.py. Ensure test_models.py imports from conftest. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd backend && source .venv/bin/activate && pytest backend/tests/test_models.py -v` — should not fail due to path issues |
| **Status** | OPEN |

---

### H-06: HospitalBed Model Referenced But Not Created

| Field | Value |
|---|---|
| **Severity** | High |
| **Affected Files** | backend/tests/test_models.py (references HospitalBed), database/migrations/ (no hospital_beds migration) |
| **Actual Problem** | test_models.py imports and uses HospitalBed from app.models.hospitals, but HospitalBed model does not exist in hospitals.py. No migration creates a hospital_beds table. Tests that reference HospitalBed will fail even with PostgreSQL. |
| **Proposed Fix** | Either: (A) Add HospitalBed model to hospitals.py + create migration, or (B) Remove HospitalBed references from tests if bed-level tracking is not in scope. Given Phase 6 is not started, option B may be appropriate for now. |
| **Dependencies/Blockers** | Decision needed: Is bed-level tracking in scope for current development? |
| **Verification Command** | `cd backend && source .venv/bin/activate && python -m mypy app/models/hospitals.py` — check for missing model; `python -c "from app.models.hospitals import HospitalBed"` — should not fail |
| **Status** | OPEN |

---

## Medium

### M-01: Audit Logging Cannot Be Verified End-to-End

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | backend/app/services/audit_service.py, backend/app/api/v1/emergency_requests.py, backend/app/api/v1/ambulances.py, backend/app/api/v1/dispatch.py, backend/app/api/v1/hospitals.py |
| **Actual Problem** | Audit service is implemented and called from all mutating endpoints. However, the DB triggers for hash-chain integrity (mentioned in ADR-021) are created in migration 007. Cannot verify that audit logging actually works end-to-end without PostgreSQL. The triggers may have issues that won't be discovered until DB is available. |
| **Proposed Fix** | Once PostgreSQL is available, run migrations, create a test record, and verify audit_logs table has entries with correct hash chain. Write a verification script. |
| **Dependencies/Blockers** | Depends on C-01 (PostgreSQL availability) |
| **Verification Command** | After PostgreSQL: create record → query audit_logs → verify entry exists with correct payload_hash and previous_hash chain |
| **Status** | OPEN — blocked by C-01 |

---

### M-02: Frontend Token Handling Not Implemented

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | frontend/src/app/login/page.tsx, frontend/src/app/register/page.tsx, frontend/src/lib/api.ts |
| **Actual Problem** | Login form calls `/api/v1/auth/login` but does not store the returned tokens. On success, it redirects with `window.location.href = "/dashboard"` — no token persistence in localStorage, sessionStorage, or cookies. The apiFetch function accepts a token parameter but no code stores or retrieves tokens. Protected API calls will fail without token handling. |
| **Proposed Fix** | Implement token storage (localStorage for demo, HttpOnly cookies for production). Create an auth store (Zustand as planned in ADR-007). Read token from storage and pass to apiFetch. Add token refresh logic. |
| **Dependencies/Blockers** | None |
| **Verification Command** | Register a user → login → verify tokens stored → navigate to /dispatch → verify API calls succeed with token |
| **Status** | OPEN |

---

### M-03: Dispatch Page References Non-Existent /dashboard Route

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | frontend/src/app/login/page.tsx (line: `window.location.href = "/dashboard"`) |
| **Actual Problem** | Login success redirects to `/dashboard` but no `/dashboard` page exists. The actual dispatcher page is at `/dispatch`. This redirect will show a 404. |
| **Proposed Fix** | Change redirect to `/dispatch?token=...` (passing token after implementing M-02), or create a dashboard redirect page. |
| **Dependencies/Blockers** | Depends on M-02 (token handling) |
| **Verification Command** | Login with valid credentials → verify redirect goes to existing page |
| **Status** | OPEN |

---

### M-04: AmbulanceList Component Fetches Without Token in Some Cases

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | frontend/src/components/AmbulanceList.tsx |
| **Actual Problem** | AmbulanceList fetches ambulances with `apiFetch<Ambulance[]>(`${ROUTES.AMBULANCES}?limit=100`, { token })`. If token is undefined, apiFetch sends no Authorization header. Some endpoints may require auth. Need to verify if ambulance list requires authentication. |
| **Proposed Fix** | Verify auth requirements for GET /ambulances. If auth required, ensure token is always passed. If not required, document as public endpoint. |
| **Dependencies/Blockers** | None |
| **Verification Command** | Check ambulances.py — does GET /ambulances require auth? Currently it does not (no auth check in list_ambulances). |
| **Status** | OPEN — low priority, endpoint is currently public |

---

### M-05: Frontend priority Values Inconsistent With Backend Enum

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | frontend/src/app/emergency/page.tsx, frontend/src/lib/types.ts, backend/app/models/enums.py |
| **Actual Problem** | Emergency form has priority options: "critical", "urgent", "routine". Backend enum has: "critical", "urgent", "standard", "low". "routine" is not a valid backend value — submissions with priority="routine" will be rejected by Pydantic validation. |
| **Proposed Fix** | Change frontend priority option from "routine" to "standard" to match backend enum. Update priorityColor function to handle "standard" and "low". |
| **Dependencies/Blockers** | None |
| **Verification Command** | Submit emergency form with priority="routine" → should see 422 error; fix to "standard" → should succeed |
| **Status** | OPEN |

---

### M-06: WebSocket Broadcast in GPS Simulator Creates Audit Entries Every Tick

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | backend/app/services/gps_simulator.py (run_gps_simulator_tick function) |
| **Actual Problem** | GPS simulator calls `log_audit_event` for every ambulance whose position moved, every tick (every 5 seconds by default). With 10 ambulances all moving, that's 10 audit entries per tick = 1200 entries per hour. This could flood the audit_logs table quickly. The audit entries are for location updates which may not need full hash-chain audit logging. |
| **Proposed Fix** | Consider: (A) Reduce audit frequency (every N ticks), (B) Skip audit for GPS movement (location updates are tracked by location_updated_at field), (C) Batch audit entries. |
| **Dependencies/Blockers** | None |
| **Verification Command** | Review audit volume after running GPS simulator for 1 hour with PostgreSQL |
| **Status** | OPEN |

---

### M-07: Frontend Map Component Uses mapbox-gl Package But Not Mapbox

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | frontend/package.json (mapbox-gl dependency), frontend/src/components/AmbulanceMap.tsx |
| **Actual Problem** | package.json includes `mapbox-gl: ^3.37.1` as a dependency, but AmbulanceMap.tsx is a custom canvas implementation that does not use mapbox-gl at all. The mapbox-gl package is unused, adding unnecessary bundle size. ADR-008 planned for Mapbox but was replaced with canvas. |
| **Proposed Fix** | Remove mapbox-gl from package.json dependencies. Run `npm uninstall mapbox-gl`. Run `npm install` to update lockfile. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd frontend && npm uninstall mapbox-gl && npm install && npm run build` — should succeed without mapbox-gl |
| **Status** | OPEN |

---

### M-08: Seed Data Script Has Placeholder/Questionable Values

| Field | Value |
|---|---|
| **Severity** | Medium |
| **Affected Files** | database/seeds/demo_data.py |
| **Actual Problem** | 1. `create_incoming_patients` uses `dispatches[0]["id"]` as `acknowledged_by` placeholder — this is a dispatch ID, not a user ID. 2. `create_handovers` uses `base_time` for timestamps but handovers reference incoming_patients created in same script — ordering may cause FK issues. 3. Some FK relationships may not match real data constraints. |
| **Proposed Fix** | Review seed data for data integrity. Fix `acknowledged_by` to use a real user ID (hospital staff). Verify all FK references are valid. Test seed script with PostgreSQL. |
| **Dependencies/Blockers** | Depends on C-01 (PostgreSQL availability) |
| **Verification Command** | Run seed script against PostgreSQL: `DATABASE_URL=... python -m database.seeds.demo_data` — should complete without errors |
| **Status** | OPEN — blocked by C-01 |

---

## Low

### L-01: Ruff Configuration Uses Deprecated Top-Level Settings

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | backend/pyproject.toml |
| **Actual Problem** | Ruff warns: "The top-level linter settings are deprecated in favour of their counterparts in the `lint` section." The `[tool.ruff]` section uses `ignore`, `select`, `per-file-ignores` which should be under `[tool.ruff.lint]`. |
| **Proposed Fix** | Move `select`, `ignore`, `per-file-ignores` under `[tool.ruff.lint]` section. Keep `[tool.ruff.format]` as is. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd backend && source .venv/bin/activate && python -m ruff check app/ --output-format=full` — warning should disappear |
| **Status** | OPEN |

---

### L-02: dispatch.py Router File Is Confusion Risk

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | backend/app/api/v1/dispatch.py, backend/app/api/v1/dispatches.py |
| **Actual Problem** | Two files: `dispatch.py` (main dispatch assignment logic, /dispatch/assign etc.) and `dispatches.py` (placeholder wrapper, /dispatches endpoint). The naming is confusing — `dispatches.py` is a no-op wrapper that returns `{"status": "ok", "note": "Dispatches are accessed via /dispatch prefix"}`. This could mislead future developers. |
| **Proposed Fix** | Either: (A) Remove dispatches.py and redirect its routes, or (B) Add a comment explaining why it exists and what should be there. Consider merging if dispatches list functionality is added later. |
| **Dependencies/Blockers** | None |
| **Verification Command** | GET /api/v1/dispatches → should return clear response or 404 if removed |
| **Status** | OPEN |

---

### L-03: Documentation Files Referenced But Not Created

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | docs/ (multiple expected files missing) |
| **Actual Problem** | Project tracker references documentation templates and files that don't exist: docs/database/SCHEMA.md, docs/compliance/, presentation/demo_script.md, presentation/slides/, DEPLOYMENT_GUIDE.md, docs/reports/RETROSPECTIVE.md. |
| **Proposed Fix** | Create placeholder files or remove references from tracker. Prioritize based on phase needs. |
| **Dependencies/Blockers** | None |
| **Verification Command** | List docs/ directory and verify all referenced files exist |
| **Status** | OPEN |

---

### L-04: Frontend globals.css May Have Incomplete Tailwind Directives

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | frontend/src/app/globals.css |
| **Actual Problem** | Not fully inspected, but Tailwind requires `@tailwind` directives in CSS. With both tailwind.config.js and tailwind.config.ts present, may have configuration issues. |
| **Proposed Fix** | Verify globals.css has proper `@tailwind base; @tailwind components; @tailwind utilities;` directives. Verify Tailwind can find the config file. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd frontend && npm run build` — Tailwind compilation should succeed |
| **Status** | OPEN |

---

### L-05: Backend .env.new File Present — Unclear Purpose

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | backend/.env.new |
| **Actual Problem** | A `.env.new` file exists alongside `.env`. Purpose unclear — may be a stale copy or work-in-progress config. Could cause confusion about which env file is active. |
| **Proposed Fix** | Review .env.new contents. If it's a stale copy, delete it. If it has meaningful changes, merge into .env and delete .env.new. |
| **Dependencies/Blockers** | None |
| **Verification Command** | Compare .env and .env.new; decide which to keep |
| **Status** | OPEN |

---

### L-06: pytest-asyncio Mode Set to "auto" But Tests Use Explicit Markers

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | backend/pyproject.toml ([tool.pytest.ini_options] asyncio_mode = "auto") |
| **Actual Problem** | pytest.ini_options sets asyncio_mode = "auto", but test_emergency_requests.py uses `@pytest.mark.asyncio` explicitly on DB-dependent tests while TestStateMachine tests don't need it (they're sync). The "auto" mode may cause unexpected behavior. |
| **Proposed Fix** | Either keep "auto" and remove explicit markers, or switch to "strict" mode and keep explicit markers. "strict" is recommended for clarity. |
| **Dependencies/Blockers** | None |
| **Verification Command** | `cd backend && source .venv/bin/activate && pytest backend/tests/test_emergency_requests.py::TestStateMachine -v` — should pass with current config |
| **Status** | OPEN |

---

### L-07: No .eslintignore or ESLint Config for Frontend

| Field | Value |
|---|---|
| **Severity** | Low |
| **Affected Files** | frontend/ (missing ESLint config files) |
| **Actual Problem** | After configuring ESLint (H-02), need to ensure node_modules and .next are ignored. Next.js should handle this automatically with its built-in config, but worth verifying. |
| **Proposed Fix** | After running `npx next lint`, verify .eslintrc.json or eslint.config.js is created with proper ignores. |
| **Dependencies/Blockers** | Depends on H-02 |
| **Verification Command** | `cd frontend && npm run lint` — should not lint node_modules or .next |
| **Status** | OPEN — depends on H-02 |

---

---

## Stage 1: Database and Application Foundation (2026-12-23)

### Changes Implemented

| # | Change | File(s) Modified | Reason | Result |
|---|---|---|---|---|
| 1 | Fixed migration dependency: 002_core_auth now depends on 003_hospitals_beds instead of 001_enums | `database/migrations/versions/002_core_auth.py` | users.hospital_id FK references hospitals.id, but hospitals table is created in 003 which was a sibling branch of 002. FK would fail on fresh DB. | FK ordering corrected. Graph is now linear: 001→003→002→004→005→006→007 |
| 2 | Simplified 004 down_revision from ("002_core_auth", "003_hospitals_beds") to "002_core_auth" | `database/migrations/versions/004_ambulances_crew.py` | Redundant dependency — 002 already brings 003. Cleaner graph. | No functional change; graph remains linear |
| 3 | Removed init_db() call from production lifespan in main.py | `backend/app/main.py` | init_db() calls Base.metadata.create_all() which conflicts with Alembic in production. Schema should be managed exclusively by migrations. | Production startup no longer auto-creates schema. init_db() function retained in database.py for dev/test use |
| 4 | Removed unused init_db import from main.py | `backend/app/main.py` | Clean import after removing the call | No dead imports |

### Migration Graph

**Before (broken):**
```
001_enums (base)
  ├─ 002_core_auth → FK to hospitals.id (NOT YET CREATED — hospitals in 003, sibling branch)
  └─ 003_hospitals_beds
       └─ 004_ambulances_crew (merge: 002 + 003)
            ├─ 005_requests_dispatches
            └─ 006_hospital_workflow
                 └─ 007_audit_notifications
```
Two parallel branches from 001 (002 and 003). 002 references hospitals.id but hospitals doesn't exist yet in its lineage.

**After (fixed):**
```
001_enums (base)
  └─ 003_hospitals_beds
       └─ 002_core_auth  ← FK to hospitals.id safe now
            └─ 004_ambulances_crew
                 └─ 005_requests_dispatches
                      └─ 006_hospital_workflow
                           └─ 007_audit_notifications (head)
```
Single linear chain. Single base. Single head. No branches. No cycles. FK ordering correct.

### Verification Commands Run

| Command | Result |
|---|---|
| `cd database && python -c "...alembic graph..."` | Heads: ['007_audit_notifications'], Bases: ['001_enums']. Linear graph confirmed. |
| `cd backend && .venv/Scripts/python -c "from app.main import app"` | App imports OK. 14 routes loaded. Lifespan set. |
| `cd backend && .venv/Scripts/python -m pytest tests/test_emergency_requests.py::TestStateMachine -v` | 6/6 passed (state machine tests, no DB) |
| `cd backend && .venv/Scripts/python -m pytest tests/ -v --tb=line` | 1 error: test_models.py fails at collection (HospitalBed import — pre-existing). 6 state-machine tests pass. 13 DB tests cannot run (no PostgreSQL). |
| `cd backend && .venv/Scripts/python -m ruff check .` | 5 violations (pre-existing, unchanged by Stage 1: TRY003 x4, PLR0912, PLR0913). 1 new warning: deprecated top-level ruff settings. |
| `cd backend && .venv/Scripts/python -m mypy app/` | 14 errors in 6 files (pre-existing, unchanged by Stage 1). |
| Config inspection (config.py, security.py, .env) | No secrets logged. Warning logged only when ephemeral keys generated. .env has keys inline (pre-existing). |

### Status After Stage 1

| Item | Status | Notes |
|---|---|---|
| Migration dependency graph | **RESOLVED** | Linear, single head, FK ordering correct |
| Production init_db() removal | **RESOLVED** | main.py lifespan no longer calls create_all() |
| Configuration / secret exposure | **PASS** | No secrets logged or exposed; config loads from .env correctly |
| App import and initialization | **PASS** | App starts, routes registered, lifespan correct |
| Non-PG tests (state machine) | **PASS** | 6/6 state-machine tests pass |
| DB-dependent tests | **BLOCKED** | 13/19 tests require PostgreSQL (C-01) |
| test_models.py collection | **FAIL** | ImportError: HospitalBed does not exist (pre-existing, H-06) |
| Ruff violations | **UNRESOLVED** | 5 pre-existing style violations + 1 deprecation warning |
| mypy errors | **UNRESOLVED** | 14 type errors in 6 files (pre-existing) |
| PostgreSQL availability | **BLOCKED** | C-01 still open |

---

## Dependency Graph

```
C-01 (PostgreSQL) blocks:
  → M-01 (Audit verification)
  → M-08 (Seed data testing)
  → H-06 (HospitalBed model — can at least verify with mypy)

M-02 (Token handling) blocks:
  → M-03 (Dashboard redirect fix)

H-02 (ESLint) blocks:
  → L-07 (ESLint ignores)
```

---

## Cleanup Priority Order

| Priority | ID | Description | Effort |
|---|---|---|---|
| 1 | C-01 | Start PostgreSQL or configure SQLite fallback | Medium |
| 2 | H-01 | Fix mypy type errors (14 errors) | Medium |
| 3 | H-02 | Configure ESLint for frontend | Low |
| 4 | H-03 | Remove duplicate tailwind config | Low |
| 5 | H-04 | Resolve JWT key file confusion | Low |
| 6 | H-05 | Remove hardcoded path from test_models.py | Low |
| 7 | H-06 | Resolve HospitalBed model gap | Medium (decision needed) |
| 8 | M-02 | Implement frontend token storage | Medium |
| 9 | M-03 | Fix dashboard redirect | Low |
| 10 | M-05 | Fix priority value mismatch | Low |
| 11 | M-07 | Remove unused mapbox-gl dependency | Low |
| 12 | L-01 | Update Ruff config to lint section | Low |
| 13 | M-06 | Review GPS simulator audit frequency | Low |
| 14 | L-02 | Clarify dispatch/dispatches file naming | Low |
| 15 | L-03 | Create missing documentation placeholders | Low |
| 16 | L-04 | Verify Tailwind CSS directives | Low |
| 17 | L-05 | Resolve .env.new file | Low |
| 18 | L-06 | Standardize pytest-asyncio mode | Low |
| 19 | L-07 | Verify ESLint ignores | Low |
