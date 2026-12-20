# LifeLink — Security & Privacy Requirements

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Author:** Senior Software Architect  
> **Reviewers:** Security Engineering, Legal/Compliance  
> **Approval:** Required before Phase 3 implementation  
> **Classification:** Internal — Security Sensitive  

---

## 1. Security Objectives

| Objective | Priority | Success Criteria |
|-----------|----------|------------------|
| **Confidentiality** | P0 | Zero unauthorized access to PII/PHI |
| **Integrity** | P0 | Zero unauthorized data modification |
| **Availability** | P0 | 99.9% uptime during demo |
| **Accountability** | P0 | Full audit trail for all actions |
| **Privacy by Design** | P0 | GDPR/HIPAA principles embedded |
| **Resilience** | P1 | Graceful degradation under attack |

---

## 2. Threat Model (STRIDE)

| Threat | Assets at Risk | Mitigation |
|--------|----------------|------------|
| **Spoofing** | User accounts, API clients | JWT RS256, MFA (future), device binding |
| **Tampering** | Request data, dispatch decisions, audit logs | Immutable audit logs, DB constraints, signing |
| **Repudiation** | Dispatcher actions, clinical decisions | Non-repudiation via audit logs, digital signatures |
| **Information Disclosure** | Patient PII, hospital capacity, ambulance locations | Encryption, field-level encryption, RBAC, data minimization |
| **Denial of Service** | Dispatch engine, WebSocket, API | Rate limiting, circuit breakers, auto-scaling |
| **Elevation of Privilege** | Role escalation (EMT → Dispatcher) | RBAC enforcement, principle of least privilege |

---

## 3. Authentication Requirements

### 3.1 JWT Specification
| Parameter | Value |
|-----------|-------|
| **Algorithm** | RS256 (RSA 2048-bit minimum) |
| **Key Rotation** | Every 90 days (automated) |
| **Access Token TTL** | 15 minutes |
| **Refresh Token TTL** | 7 days (30 days with `remember_me`) |
| **Issuer (`iss`)** | `lifelink` |
| **Audience (`aud`)** | `lifelink-api` |
| **Claims** | `sub` (user_id), `role`, `hospital_id`, `permissions[]`, `jti`, `iat`, `exp` |

### 3.2 Token Storage
| Client | Access Token | Refresh Token |
|--------|--------------|---------------|
| **Web (Dispatcher/Hospital)** | Memory (React state) | HttpOnly Secure Cookie (SameSite=Strict) |
| **Mobile Web (EMT)** | Memory | HttpOnly Secure Cookie |
| **Public (Citizen)** | N/A | N/A |

### 3.3 Password Policy
- **Minimum length:** 12 characters
- **Complexity:** At least 3 of 4 (upper, lower, digit, symbol)
- **Hashing:** bcrypt with cost factor 12
- **Breach check:** Check against HaveIBeenPwned (dev: mock)
- **Lockout:** 5 failed attempts → 15 min lockout

### 3.4 Session Management
- **Concurrent sessions:** Max 3 per user (configurable)
- **Idle timeout:** 30 minutes (sliding)
- **Absolute timeout:** 8 hours (requires re-auth)
- **Logout:** Revokes refresh token, clears cookies

---

## 4. Authorization Requirements

### 4.1 Role-Based Access Control (RBAC)

| Resource | DISPATCHER | EMT | HOSPITAL_STAFF | ADMIN | PUBLIC |
|----------|------------|-----|----------------|-------|--------|
| **Emergency Requests** | | | | | |
| Create | ✅ | ❌ | ❌ | ✅ | ✅ |
| Read (all) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Read (assigned/incoming) | ✅ | ✅ | ✅ | ✅ | ✅ (tracking only) |
| Update | ✅ | ❌ | ❌ | ✅ | ❌ |
| Cancel | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Dispatch** | | | | | |
| View Recommendations | ✅ | ❌ | ❌ | ✅ | ❌ |
| Assign | ✅ | ❌ | ❌ | ✅ | ❌ |
| Override | ✅ | ❌ | ❌ | ✅ | ❌ |
| **Ambulances** | | | | | |
| Read (all) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Read (assigned) | ✅ | ✅ | ❌ | ✅ | ❌ |
| Update Status | ✅ | ✅ (own) | ❌ | ✅ | ❌ |
| Manage Fleet | ❌ | ❌ | ❌ | ✅ | ❌ |
| **Hospitals** | | | | | |
| Read (all) | ✅ | ❌ | ❌ | ✅ | ❌ |
| Read (own) | ✅ | ❌ | ✅ | ✅ | ❌ |
| Update Beds | ❌ | ❌ | ✅ (own) | ✅ | ❌ |
| Signal Readiness | ❌ | ❌ | ✅ (own) | ✅ | ❌ |
| **System** | | | | | |
| User Management | ❌ | ❌ | ❌ | ✅ | ❌ |
| Audit Logs | ❌ | ❌ | ❌ | ✅ | ❌ |
| System Config | ❌ | ❌ | ❌ | ✅ | ❌ |

### 4.2 Attribute-Based Access Control (ABAC) - Future
- **Phase 15+**: Region-based, time-based, context-aware policies
- **Example:** EMT can only see request during active shift + assigned ambulance

### 4.3 API Key Authentication (Hospital Integrations)
- **Header:** `X-API-Key: <key>`
- **Scopes:** `hospital:read`, `hospital:beds:write`, `hospital:readiness:write`
- **Rotation:** 90 days
- **Rate Limit:** 1000/min per key

---

## 5. Data Protection

### 5.1 Encryption at Rest

| Data Store | Algorithm | Key Management |
|------------|-----------|----------------|
| **PostgreSQL** | AES-256 (pgcrypto) | Column-level for PII; TDE for full DB (prod) |
| **Redis** | AES-256 (redis-cell) | Key per database; TLS for replication |
| **Object Storage (S3/MinIO)** | SSE-S3 / SSE-KMS | KMS-managed keys |
| **Backups** | AES-256 | Separate encryption key |

### 5.2 Encryption in Transit
| Channel | Protocol | Verification |
|---------|----------|--------------|
| **Client ↔ API** | TLS 1.3 | HSTS, Certificate Pinning (mobile) |
| **API ↔ Database** | TLS 1.2+ | Mutual TLS (prod) |
| **API ↔ Redis** | TLS 1.2+ | Password + TLS |
| **API ↔ RabbitMQ** | TLS 1.2+ | Client certificates |
| **Inter-service** | mTLS | SPIFFE/SPIRE (prod) |

### 5.3 Field-Level Encryption (PII/PHI)

| Field | Table | Encryption |
|-------|-------|------------|
| `patient_info.name` | emergency_requests | AES-256-GCM |
| `patient_info.caller_phone` | emergency_requests | AES-256-GCM |
| `patient_info.caller_name` | emergency_requests | AES-256-GCM |
| `email` | users | AES-256-GCM (indexed via hash) |
| `phone` | users | AES-256-GCM |
| `license_number` | crew_members | AES-256-GCM |

**Implementation:** Application-level encryption before insert; decryption on read (authorized roles only)

### 5.4 Data Minimization
- **Collect only:** Name, age, gender, chief complaint, conditions, meds, allergies, caller contact
- **Never collect:** SSN, insurance ID, full address (only lat/lng + text), payment info
- **Pseudonymization:** `patient_info.name` → hash in analytics/logs

---

## 6. Audit & Logging

### 6.1 Audit Log Requirements
| Event Category | Events | Retention |
|----------------|--------|-----------|
| **Authentication** | Login, logout, token refresh, MFA, lockout | 7 years |
| **Authorization** | Permission checks, role changes, policy updates | 7 years |
| **Data Access** | PII read (patient info), export, report generation | 7 years |
| **Data Modification** | Create, update, delete (all entities) | 7 years |
| **Dispatch Actions** | Assign, override, status changes, cancel | 7 years |
| **Clinical** | Handoff, vitals entry, hospital readiness | 7 years |
| **System** | Config changes, deployments, errors | 3 years |

### 6.2 Audit Log Format (Structured)
```json
{
  "event_id": "uuid",
  "timestamp": "2026-12-15T10:30:00.123Z",
  "actor": {
    "id": "uuid",
    "role": "DISPATCHER",
    "ip": "10.0.1.5"
  },
  "action": "dispatch.assign",
  "resource": {
    "type": "emergency_request",
    "id": "uuid"
  },
  "outcome": "success",
  "details": {
    "ambulance_id": "uuid",
    "hospital_id": "uuid",
    "override": false
  },
  "correlation_id": "uuid",
  "causation_id": "uuid"
}
```

### 6.3 Log Protection
- **Immutable:** Append-only table (no UPDATE/DELETE)
- **Integrity:** Hash chain (each row references previous hash)
- **Access:** Admin only; read-only API
- **Export:** Signed JSON/CSV for legal hold

---

## 7. Input Validation & Sanitization

### 7.1 Validation Layers
| Layer | Technology | Scope |
|-------|------------|-------|
| **API Boundary** | Pydantic v2 | All request bodies, query params, path params |
| **Database** | SQLAlchemy + Check Constraints | Type, range, enum, foreign key |
| **Business Logic** | Domain Services | State transitions, cross-field rules |
| **Output Encoding** | Jinja2 autoescape / React | XSS prevention |

### 7.2 Validation Rules
- **Allowlists only** — No denylists
- **Maximum lengths** on all string fields
- **Coordinate bounds** — Lat: [-90,90], Lng: [-180,180]
- **UUID format** — Strict RFC 4122
- **JSON schema** — Strict for `patient_info`, `ai_recommendation`

### 7.3 File Upload (Future)
- **Types:** Images (JPEG/PNG), PDF (reports)
- **Max size:** 10MB
- **Scanning:** ClamAV + type verification
- **Storage:** Quarantine → scan → release

---

## 8. API Security

### 8.1 Security Headers (All Responses)
```http
Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' wss:; frame-ancestors 'none'
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: geolocation=(), microphone=(), camera=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

### 8.2 CORS Policy
| Environment | Allowed Origins | Credentials |
|-------------|-----------------|-------------|
| **Development** | `http://localhost:3000`, `http://localhost:8000` | true |
| **Staging** | `https://staging.lifelink.example.com` | true |
| **Production** | `https://lifelink.example.com` | true |

### 8.3 Rate Limiting (Token Bucket)
| Endpoint Category | Limit | Window | Burst |
|-------------------|-------|--------|-------|
| **Auth** | 10 | minute | 5 |
| **Public (request submit)** | 30 | minute | 10 |
| **Dispatcher API** | 200 | minute | 50 |
| **EMT API** | 100 | minute | 20 |
| **Hospital API** | 100 | minute | 20 |
| **WebSocket** | 50 | connection | — |

### 8.4 Idempotency
- **Required on:** POST, PATCH, DELETE
- **Header:** `Idempotency-Key: <uuid>`
- **Storage:** Redis (24h TTL)
- **Response:** Original response with `Idempotency-Replay: true`

---

## 9. WebSocket Security

### 9.1 Authentication
- **Token in query string** during handshake (short-lived)
- **Validate JWT** before upgrade
- **Extract claims** → channel authorization

### 9.2 Channel Authorization
```python
# Pseudocode
async def authorize_channel(user: User, channel: str) -> bool:
    if channel == "requests": return user.role in ["DISPATCHER", "ADMIN"]
    if channel == "ambulances": 
        return user.role in ["DISPATCHER", "ADMIN"] or 
               (user.role == "EMT" and user.assigned_ambulance_id in channel_filter)
    if channel == "hospitals":
        return user.role in ["DISPATCHER", "ADMIN"] or 
               (user.role == "HOSPITAL_STAFF" and user.hospital_id == channel_filter)
    if channel == "notifications": return True  # All authenticated
    return False
```

### 9.3 Message Validation
- **Schema validation** on all inbound messages
- **Rate limit** per connection (10 msg/sec)
- **Size limit:** 64KB per message

---

## 10. Privacy Requirements (GDPR/HIPAA Design Targets)

### 10.1 GDPR Compliance (Design)

| Right | Implementation |
|-------|----------------|
| **Access (Art. 15)** | `GET /api/v1/users/me/data-export` → JSON/CSV |
| **Rectification (Art. 16)** | `PATCH /api/v1/users/me` + admin correction workflow |
| **Erasure (Art. 17)** | `DELETE /api/v1/users/me` → anonymize + delete (soft) |
| **Portability (Art. 20)** | Export in machine-readable format |
| **Restriction (Art. 18)** | `processing_restricted` flag on user |
| **Objection (Art. 21)** | Marketing/analytics opt-out flags |

### 10.2 HIPAA Compliance (Design)

| Safeguard | Implementation |
|-----------|----------------|
| **Administrative** | Role-based access, workforce training (docs), incident response plan |
| **Physical** | Cloud provider (AWS/GCP/Azure) SOC 2 Type II |
| **Technical** | Encryption, audit logs, automatic logoff, integrity controls |

### 10.3 Data Retention Schedule

| Data Category | Retention | Disposal |
|---------------|-----------|----------|
| **Emergency Requests** | 7 years | Anonymize → aggregate |
| **Dispatch Records** | 7 years | Anonymize → aggregate |
| **Patient Vitals/Notes** | 7 years | Anonymize → aggregate |
| **Audit Logs** | 7 years | Archive (WORM) |
| **Notifications** | 90 days | Delete |
| **Location History** | 30 days | Aggregate → delete |
| **User Accounts** | 7 years post-deactivation | Anonymize |

### 10.4 Consent Management
- **Emergency implied consent** for request submission
- **Explicit consent** for: SMS, push, email, analytics
- **Granular preferences** per channel + purpose
- **Withdrawal** at any time via preferences API

---

## 11. Vulnerability Management

### 11.1 Dependency Scanning
| Tool | Frequency | Action on Finding |
|------|-----------|-------------------|
| `pip-audit` | CI + weekly | Block merge on HIGH/CRITICAL |
| `npm audit` | CI + weekly | Block merge on HIGH/CRITICAL |
| `trivy` (container) | CI + weekly | Block deploy on HIGH/CRITICAL |
| `dependabot` | Daily | Auto-PR for patch updates |

### 11.2 Static Analysis (SAST)
| Tool | Language | CI Integration |
|------|----------|----------------|
| `bandit` | Python | Required gate |
| `eslint-plugin-security` | TypeScript | Required gate |
| `semgrep` | Both | Required gate |

### 11.3 Dynamic Analysis (DAST) - Phase 15
- **Tool:** OWASP ZAP / Burp Suite
- **Scope:** Authenticated + unauthenticated
- **Frequency:** Pre-release + monthly

### 11.4 Penetration Testing - Phase 15
- **Scope:** Full application + infrastructure
- **Type:** Grey-box (architectural knowledge)
- **Report:** Remediation tracking in `KNOWN_ISSUES.md`

---

## 12. Incident Response

### 12.1 Classification
| Severity | Definition | Response Time |
|----------|------------|---------------|
| **SEV-1** | Active breach, data exfiltration, service down | 15 min |
| **SEV-2** | Vulnerability exploited, partial data access | 1 hour |
| **SEV-3** | Vulnerability identified, no exploitation | 24 hours |
| **SEV-4** | Low-risk finding, hardening opportunity | Next sprint |

### 12.2 Response Playbook (SEV-1)
1. **Detect** → Alert (PagerDuty/email)
2. **Contain** → Revoke tokens, block IPs, disable features
3. **Assess** → Scope, data impacted, root cause
4. **Eradicate** → Patch, rotate keys, rebuild
5. **Recover** → Restore, verify, monitor
6. **Postmortem** → Blameless, action items, docs update

---

## 13. Security Testing Checklist (Pre-Demo)

| Test | Status | Notes |
|------|--------|-------|
| Authentication bypass attempts | ⬜ | |
| Authorization bypass (IDOR) | ⬜ | |
| SQL injection (all inputs) | ⬜ | |
| XSS (reflected, stored, DOM) | ⬜ | |
| CSRF (state-changing endpoints) | ⬜ | |
| JWT tampering (alg confusion, key confusion) | ⬜ | |
| Rate limiting effectiveness | ⬜ | |
| CORS misconfiguration | ⬜ | |
| Security headers present | ⬜ | |
| TLS configuration (SSL Labs A+) | ⬜ | |
| Dependency vulnerabilities (0 HIGH/CRITICAL) | ⬜ | |
| Audit log completeness | ⬜ | |
| PII encryption verified | ⬜ | |
| RBAC matrix enforced | ⬜ | |

---

## 14. Compliance Documentation (Phase 15)

| Document | Owner | Status |
|----------|-------|--------|
| **HIPAA Risk Assessment** | Security Lead | ⬜ |
| **BAA Template** | Legal | ⬜ |
| **GDPR DPIA** | Privacy Officer | ⬜ |
| **SOC 2 Control Matrix** | Security Lead | ⬜ |
| **Incident Response Plan** | Security Lead | ⬜ |
| **Business Continuity Plan** | Operations | ⬜ |

---

*Security is not a phase — it's a continuous practice. This document evolves with each phase.*