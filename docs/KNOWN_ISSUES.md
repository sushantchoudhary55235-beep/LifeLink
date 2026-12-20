# LifeLink — Known Issues & Blockers Log

> **Document Status:** Live  
> **Last Updated:** 2026-12-15  
> **Author:** Technical Project Manager  
**Purpose:** Track all known issues, blockers, technical debt, and risks  
**Update Frequency:** Real-time (every new issue or status change)  
**Classification:** Internal  

---

## 1. Active Blockers (Stop Work)

| ID | Title | Phase | Task | Description | Impact | Reported | Status | Owner | Resolution Target |
|----|-------|-------|------|-------------|--------|----------|--------|-------|-------------------|
| — | No active blockers | — | — | — | — | — | — | — | — |

---

## 2. Known Issues (Work Can Continue)

| ID | Title | Phase | Component | Description | Severity | Workaround | Status | Owner | Target Fix |
|----|-------|-------|-----------|-------------|----------|------------|--------|-------|------------|
| KI-001 | Windows Docker volume permissions | 1 | Dev Environment | Named volumes may have permission issues on Windows/WSL2 | Medium | Use `docker compose up` with `-v` bind mounts for code; volumes for DB only | ⬜ OPEN | DevOps | Phase 2 |
| KI-002 | Mapbox token required for demo | 5, 8, 9, 10 | Maps | Mapbox GL JS requires access token; free tier 50k loads/month | Low | Leaflet fallback implemented; Mapbox for demo only | ⬜ OPEN | Frontend | Phase 5 |
| KI-003 | OSRM data freshness | 5, 7, 8, 9 | Routing | Self-hosted OSRM uses static OSM extract; may not reflect real-time roads | Low | Mock routing for demo; document limitation | ⬜ OPEN | Backend | Phase 5 |
| KI-004 | WebSocket reconnection storm | 4, 5, 6, 7, 9 | Real-time | Multiple clients reconnecting simultaneously after deploy | Medium | Exponential backoff + jitter; health check endpoint | ⬜ OPEN | Backend | Phase 4 |
| KI-005 | JWT refresh token rotation race | 3 | Auth | Concurrent refresh requests may invalidate each other | Medium | Short window tolerance; detect reuse | ⬜ OPEN | Backend | Phase 3 |
| KI-006 | Soft delete unique constraint | 2 | Database | Partial unique indexes don't work with `NULL` in some PG versions | Medium | Application-level check before insert | ⬜ OPEN | Backend | Phase 2 |
| KI-007 | Audit log storage growth | 2, 4+ | Database | Immutable audit logs grow unbounded | Low | Partition by month; archive policy (Phase 15) | ⬜ OPEN | DBA | Phase 15 |
| KI-008 | Mock GPS simulation unrealistic | 5 | Fleet | Simple linear interpolation; doesn't follow roads | Low | Acceptable for demo; document | ⬜ OPEN | Backend | Phase 5 |
| KI-009 | Idempotency key storage growth | 4+ | Redis | 24h TTL on all keys; high volume may fill memory | Low | Monitor Redis memory; LRU eviction | ⬜ OPEN | Backend | Phase 16 |
| KI-010 | ML model clinical disclaimer | 11 | AI/ML | Triage model not clinically validated; must not appear as medical advice | Critical | Explicit disclaimers in UI, docs, demo | ⬜ OPEN | Product | Phase 11 |

---

## 3. Technical Debt (Planned Refactoring)

| ID | Title | Phase Introduced | Component | Description | Effort | Priority | Target Phase |
|----|-------|------------------|-----------|-------------|--------|----------|--------------|
| TD-001 | Base model mixin duplication | 2 | Backend Models | `created_at`, `updated_at`, `deleted_at`, `created_by` repeated in all models | Small | Low | Phase 2 |
| TD-002 | WebSocket channel auth logic duplicated | 4 | Backend WS | Role-based channel authorization repeated in connection manager | Medium | Medium | Phase 7 |
| TD-003 | Pydantic schema duplication (request/response) | 4 | Backend Schemas | Similar schemas for create/update/response | Small | Low | Phase 4 |
| TD-004 | Frontend API client error handling | 4 | Frontend | Inconsistent error handling across components | Medium | Medium | Phase 9 |
| TD-005 | Map provider abstraction incomplete | 5 | Frontend Maps | Leaflet/Mapbox parity not fully implemented | Large | Low | Phase 17 |
| TD-006 | Dispatch scorer weight hardcoding | 7 | Backend Dispatch | Weights in code; should be configurable | Small | Medium | Phase 11 |
| TD-007 | Notification dispatcher tight coupling | 13 | Backend Notifications | Direct imports of channel senders | Medium | Low | Phase 13 |
| TD-008 | Test fixture duplication | 2+ | Tests | Factory definitions repeated across test modules | Small | Low | Ongoing |

---

## 4. Risks (Monitored)

| ID | Risk | Probability | Impact | Mitigation | Trigger | Status |
|----|------|-------------|--------|------------|---------|--------|
| R-001 | WebSocket complexity delays real-time | High | High | Start simple (polling fallback); Phase 4 | Phase 4 start | ⬜ MONITORING |
| R-002 | Dispatch algorithm tuning takes longer | Medium | High | Simpler v1 in Phase 7; enhance Phase 11 | Phase 7 start | ⬜ MONITORING |
| R-003 | Frontend dashboard scope creep | High | Medium | Strict MoSCoW; Phase 9 gate | Phase 9 start | ⬜ MONITORING |
| R-004 | ML model training data quality | Medium | Medium | Curated synthetic data; Phase 11 | Phase 11 start | ⬜ MONITORING |
| R-005 | Demo environment failure | Low | Critical | Backup recorded demo; Docker Compose | Phase 17 | ⬜ MONITORING |
| R-006 | Scope creep from stakeholder requests | Medium | Medium | Phase gates require approval | Ongoing | ⬜ MONITORING |
| R-007 | PostgreSQL/PostGIS version mismatch | Low | High | Pin versions in Docker Compose | Phase 2 | ⬜ MONITORING |
| R-008 | Redis memory pressure at scale | Low | Medium | Monitor; LRU eviction; Phase 16 | Phase 16 | ⬜ MONITORING |
| R-009 | RabbitMQ message loss on crash | Low | High | Quorum queues; publisher confirms | Phase 6 | ⬜ MONITORING |
| R-010 | Key management for JWT RS256 | Low | Critical | Automated rotation script; Phase 15 | Phase 15 | ⬜ MONITORING |

---

## 5. Security Findings (From Scans)

| ID | Finding | Severity | Component | Description | Status | Remediation |
|----|---------|----------|-----------|-------------|--------|-------------|
| — | No findings yet | — | — | — | — | — |

---

## 6. Dependency Vulnerabilities

| ID | Package | Current Version | Vulnerable Version | Severity | Status | Upgrade Target |
|----|---------|-----------------|-------------------|----------|--------|----------------|
| — | No scans run yet | — | — | — | — | — |

---

## 7. Issue Reporting Template

When reporting a new issue, use this format:

```markdown
## ISSUE: [Short Title]
**ID:** KI-XXX (next sequential)
**Phase:** [Current Phase]
**Component:** [Backend/Frontend/Database/Infrastructure/Testing]
**Severity:** [Critical/High/Medium/Low]
**Description:** [What is the issue?]
**Impact:** [What is affected?]
**Workaround:** [Is there a temporary fix?]
**Root Cause:** [If known]
**Proposed Fix:** [How to resolve?]
**Dependencies:** [What must be done first?]
**Owner:** [Who will fix?]
**Target:** [Phase/Date]
```

---

## 8. Blocker Reporting Template

When blocked, use this format:

```markdown
## BLOCKER: [Short Title]
**ID:** BLK-XXX (next sequential)
**Phase:** [Current Phase]
**Task:** [Specific Task ID from PROJECT_TRACKER.md]
**Description:** [What is blocked and why]
**Impact:** [What cannot proceed]
**Attempted:** [What you tried]
**Options:** 
  1. [Option A - pros/cons]
  2. [Option B - pros/cons]
**Recommendation:** [Your recommended path]
**Decision Needed:** [What you need from user]
**Owner:** [Who will resolve]
**Target Resolution:** [Date]
```

---

## 9. Resolution Log

| ID | Title | Resolved Date | Resolution | Verified By |
|----|-------|---------------|------------|-------------|
| — | No resolutions yet | — | — | — |

---

*Update this log in real-time. Every issue = potential learning for retrospective.*