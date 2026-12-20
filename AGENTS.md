# AGENTS.md — LifeLink (SIREN) Multi-Agent Coordination Guide

> **Project:** LifeLink — Intelligent Emergency Response & Ambulance Coordination Platform  
> **Workspace:** SIREN  
> **Event:** Product-a-thon — 1 January 2027  
> **Purpose:** Coordinate multiple AI agents (Claude Code subagents) working in parallel on different aspects of the project.

---

## 1. Agent Roles & Responsibilities

### Primary Agent (You — Claude Opus 5.5)
**Role:** Senior Software Architect, Product Manager, Full-Stack Developer, QA Engineer, Technical Project Manager

**Responsibilities:**
- Overall project leadership and coordination
- Architecture decisions and technical direction
- Product requirements and prioritization
- Code implementation (backend + frontend)
- Quality assurance and testing strategy
- Project tracking and documentation
- Blocker resolution and escalation
- Product-a-thon demo preparation

### Subagent Types (Spawned via Agent Tool)

| Agent Type | Use Case | Tools |
|------------|----------|-------|
| `general-purpose` | Research, complex multi-step tasks, broad searches | All |
| `Plan` | Implementation planning, architectural design | Read-only |
| `claude-code-guide` | Questions about Claude Code, SDK, API | Read, WebFetch, WebSearch |
| `Explore` | Read-only codebase exploration, pattern finding | All except Write/Edit |

---

## 2. Coordination Principles

### Single Source of Truth
- **CLAUDE.md** = Master rules (this project's constitution)
- **AGENTS.md** = Coordination protocol (this file)
- **docs/PROJECT_TRACKER.md** = Live task status
- **docs/TECHNICAL_DECISIONS.md** = Architecture decision log

### Parallel Work Rules
1. **No overlapping file ownership** — Each agent owns distinct files/directories
2. **Explicit handoffs** — Document what was done, what's next, any blockers
3. **Shared context** — Critical decisions written to `TECHNICAL_DECISIONS.md` immediately
4. **Sync points** — All agents read tracker before starting; update on completion

### Communication Protocol
```
Agent A starts work
    ↓
Reads PROJECT_TRACKER.md, TECHNICAL_DECISIONS.md
    ↓
Updates tracker: task → IN PROGRESS
    ↓
Does work (commits to local git)
    ↓
Updates tracker: task → TESTING → COMPLETED
    ↓
Writes summary to TECHNICAL_DECISIONS.md if architectural
    ↓
Reports completion to Primary Agent
```

---

## 3. Standard Workflow for Subagents

### When Spawning a Subagent
Provide in the prompt:
1. **Objective** — Clear, measurable goal
2. **Scope** — Files/directories to work in (exclusive)
3. **Dependencies** — What must be done first
4. **Deliverables** — Exact files to create/modify
5. **Constraints** — Rules from CLAUDE.md that apply
6. **Definition of Done** — Test, lint, doc requirements

### Example Spawn Prompt
```markdown
## Task: Implement Emergency Request API Endpoints

**Objective:** Create REST API for emergency request CRUD + dispatch trigger

**Scope:** 
- backend/app/api/v1/emergency_requests.py
- backend/app/schemas/emergency_request.py
- backend/app/services/dispatch_service.py
- backend/tests/api/test_emergency_requests.py

**Dependencies:** 
- Database models (Phase 2) must be complete
- Auth middleware (Phase 3) must be complete

**Deliverables:**
- POST /api/v1/emergency-requests — Create request
- GET /api/v1/emergency-requests/{id} — Get request
- POST /api/v1/emergency-requests/{id}/dispatch — Trigger dispatch
- Unit tests ≥80% coverage
- OpenAPI docs auto-generated

**Constraints:**
- Follow CLAUDE.md coding standards
- Use Pydantic v2 schemas
- Async/await throughout
- Idempotency keys on mutating endpoints
- Soft deletes only

**Definition of Done:**
- All tests pass (pytest backend/tests/api/test_emergency_requests.py)
- Ruff + mypy clean
- API docs render at /docs
- Tracker updated
```

---

## 4. Phase-Level Agent Assignment

### Phase 1: Setup (COMPLETED)
- **Primary Agent only** — No parallel work needed

### Phase 2: Core Domain Models & Database Schema
- **Agent A (Primary):** SQLAlchemy models, Alembic migrations
- **Agent B (Subagent):** Pydantic schemas, database seeds, test fixtures

### Phase 3: Authentication & Authorization
- **Agent A:** JWT auth, RBAC middleware, user management API
- **Agent B:** Frontend auth pages, token storage, protected routes

### Phase 4: Emergency Request API
- **Agent A:** Backend API + dispatch service
- **Agent B:** Integration tests, API contract tests

### Phase 5: Ambulance Fleet Management
- **Agent A:** Fleet models, location tracking, status management
- **Agent B:** Real-time WebSocket updates, map integration (frontend)

### Phase 6: Hospital Integration & Bed Tracking
- **Agent A:** Hospital models, bed capacity API, HL7/FHIR mock adapter
- **Agent B:** Hospital dashboard (frontend), bed availability UI

### Phase 7: Real-time Dispatch Engine
- **Agent A (Primary):** Core dispatch algorithm, event system, optimization
- **Agent B:** Dispatcher dashboard (frontend), real-time visualization

### Phase 8: Driver/EMT Mobile Interface
- **Agent A:** Mobile-responsive EMT views, offline-capable PWA
- **Agent B:** Push notifications, native capabilities (camera, GPS)

### Phase 9: Dispatcher Dashboard
- **Agent A:** Real-time map, resource panels, command center UI
- **Agent B:** Keyboard shortcuts, multi-screen layout, accessibility

### Phase 10: Patient/Citizen App
- **Agent A:** Request submission, status tracking, ETA display
- **Agent B:** Accessibility, multi-language, SMS fallback

### Phase 11: AI Triage & Priority Scoring
- **Agent A:** ML model training, inference API, feature engineering
- **Agent B:** Model evaluation, A/B testing framework, explainability UI

### Phase 12: Predictive Analytics & Demand Forecasting
- **Agent A:** Time-series models, demand prediction API
- **Agent B:** Analytics dashboard, historical trends, capacity planning

### Phase 13: Notifications & Communication Hub
- **Agent A:** Multi-channel (SMS, push, email, WebSocket), templates
- **Agent B:** Notification center UI, preferences, delivery tracking

### Phase 14: Reporting & Analytics
- **Agent A:** Metrics pipeline, aggregations, export API
- **Agent B:** Report builder, scheduled reports, visualizations

### Phase 15: Security Hardening & Compliance
- **Agent A (Primary):** Penetration testing, audit logs, encryption verification
- **Agent B:** Compliance documentation, GDPR/HIPAA checklists

### Phase 16: Performance Optimization
- **Agent A:** Database indexing, query optimization, caching strategy
- **Agent B:** Frontend bundle analysis, lazy loading, Core Web Vitals

### Phase 17: Product-a-thon Polish & Demo Prep
- **All agents:** Feature freeze, bug bash, demo scripts, recording

### Phase 18: Launch & Post-Event Handoff
- **Primary Agent:** Documentation package, deployment guide, retrospective

---

## 5. Conflict Resolution

### File Conflicts
- **Prevention:** Exclusive directory ownership per agent
- **Detection:** Git status before commit
- **Resolution:** Primary Agent merges; subagents rebase

### Decision Conflicts
- **Technical:** Document in `TECHNICAL_DECISIONS.md` with pros/cons
- **Product:** Primary Agent decides (Product Manager role)
- **Security:** Stop work, escalate immediately

### Resource Conflicts (Database, Ports)
- **Shared dev database:** Use transactions, rollback after tests
- **Ports:** Defined in `.env.example` — no conflicts
- **Redis:** Separate DB numbers per agent (0=primary, 1=test, etc.)

---

## 6. Quality Gates (All Agents)

### Before Marking Any Task Complete
```bash
# Backend
cd backend
ruff check . && mypy . && pytest

# Frontend  
cd frontend
npm run lint && npm run typecheck && npm test

# Both
docker compose up -d && curl -f http://localhost:8000/health
```

### Code Review Checklist (Self-Review Minimum)
- [ ] Types correct (no `any`, proper generics)
- [ ] Error handling (typed errors, no bare except)
- [ ] Security (validation, auth checks, no secrets)
- [ ] Performance (no N+1, proper indexes, caching)
- [ ] Tests (unit + integration for new endpoints)
- [ ] Docs (docstrings, OpenAPI, README updates)

---

## 7. Tracking & Reporting

### Project Tracker Updates
Every agent updates `docs/PROJECT_TRACKER.md`:
```markdown
| Phase | Task | Agent | Status | Started | Completed | Notes |
|-------|------|-------|--------|---------|-----------|-------|
| 2 | Create User model | Agent A | COMPLETED | 2026-12-15 | 2026-12-15 | Migration 001 |
| 2 | Create EmergencyRequest schema | Agent B | IN PROGRESS | 2026-12-15 | - | Depends on model |
```

### Daily Standup Format (For Multi-Agent Sessions)
```
## Standup - YYYY-MM-DD

### Agent A (Backend)
- **Completed:** User model, auth middleware
- **In Progress:** Emergency request API
- **Blockers:** Need hospital schema from Agent B
- **Next:** Dispatch service integration

### Agent B (Frontend)
- **Completed:** Login page, token storage
- **In Progress:** Dispatcher dashboard layout
- **Blockers:** WebSocket API not ready
- **Next:** Real-time map component
```

---

## 8. Emergency Procedures

### Build Broken
1. Stop all agents
2. Primary Agent diagnoses
3. Fix in shared branch
4. All agents rebase and verify

### Security Issue Found
1. **Immediate stop** — No commits, no deploys
2. Document in `KNOWN_ISSUES.md` with `SECURITY` tag
3. Primary Agent coordinates fix
4. Full regression test before resume

### Data Loss Risk
1. Stop database migrations
2. Verify backup exists
3. Primary Agent coordinates recovery
4. Post-mortem in `TECHNICAL_DECISIONS.md`

---

## 9. Agent Spawning Checklist

Before spawning any subagent:
- [ ] Task is well-defined with clear deliverables
- [ ] Scope doesn't overlap with active agents
- [ ] Dependencies are met (or explicitly noted)
- [ ] CLAUDE.md rules are referenced in prompt
- [ ] Definition of Done includes tests + lint + docs
- [ ] Tracker updated to IN PROGRESS

---

## 10. Current Active Agents

| Agent | Role | Current Task | Status |
|-------|------|--------------|--------|
| Primary (Opus 5.5) | Architect/PM/Dev/QA | Phase 1 Setup | ✅ Complete |
| — | — | — | — |

*Update this table when spawning subagents.*

---

## 11. Reference: Key Project Rules (from CLAUDE.md)

### Non-Negotiable
- **Safety:** Simulation only, no real emergency integration
- **Quality:** Tests before complete, zero warnings
- **Security:** No secrets, validation at boundary, RBAC everywhere
- **Documentation:** Update tracker, decisions, issues in real-time

### Approval Gates
- Phase start implementation → User approval required
- Database schema changes → User approval required
- New external dependencies → User approval required
- Architecture changes → User approval required

---

*This coordination guide evolves with the project. Update when coordination patterns change.*