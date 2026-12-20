# LifeLink — Testing Strategy

> **Document Status:** Draft v0.1  
> **Last Updated:** 2026-12-15  
> **Author:** QA Engineer  
> **Reviewers:** Engineering, Product  
> **Approval:** Required before Phase 2 implementation  

---

## 1. Testing Philosophy

| Principle | Practice |
|-----------|----------|
| **Test Pyramid** | 70% Unit / 20% Integration / 10% E2E |
| **Shift Left** | Tests written before/during implementation (TDD encouraged) |
| **Automation First** | All tests in CI; manual only for exploratory/UX |
| **Deterministic** | No flaky tests; fixed seeds, mocked time, isolated DB |
| **Fast Feedback** | Unit <1s, Integration <10s, E2E <60s |
| **Living Documentation** | Tests as executable specs |

---

## 2. Test Organization

```
tests/
├── unit/
│   ├── backend/
│   │   ├── test_models/           # SQLAlchemy model behavior
│   │   ├── test_schemas/          # Pydantic validation
│   │   ├── test_services/         # Business logic (dispatch, triage, etc.)
│   │   ├── test_utils/            # Helpers, calculators
│   │   └── test_security/         # Auth, RBAC, encryption
│   └── frontend/
│       ├── test_components/       # React component logic
│       ├── test_hooks/            # Custom hooks
│       ├── test_store/            # Zustand stores
│       └── test_utils/            # Formatters, validators
├── integration/
│   ├── backend/
│   │   ├── test_api/              # Full API endpoints (TestClient)
│   │   ├── test_database/         # Repository queries, migrations
│   │   ├── test_websocket/        # WS connection, channels, auth
│   │   ├── test_dispatch/         # Dispatch engine scenarios
│   │   └── test_notifications/    # Notification dispatch
│   └── frontend/
│       ├── test_api_client/       # API client integration
│       └── test_auth_flow/        # Login, token refresh, logout
├── end-to-end/
│   ├── test_critical_flows/       # Citizen→Dispatch→Hospital→EMT
│   ├── test_dispatcher_dashboard/ # Queue, map, assign, override
│   ├── test_emt_mobile/           # Assignment, navigation, status
│   ├── test_hospital_dashboard/   # Beds, readiness, handoff
│   └── test_accessibility/        # WCAG 2.1 AA
├── performance/
│   ├── test_load/                 # Locust/k6 scenarios
│   └── test_stress/               # Breaking points
├── contract/
│   ├── test_openapi/              # Schema validation
│   └── test_websocket_schema/     # Message validation
└── fixtures/
    ├── factories.py               # Factory Boy / pytest-factoryboy
    ├── sample_data.json           # Realistic test data
    └── mock_responses/            # External API mocks
```

---

## 3. Backend Testing (pytest)

### 3.1 Configuration
```ini
# pytest.ini
[pytest]
testpaths = tests
python_files = test_*.py
python_classes = Test*
python_functions = test_*
addopts = -v --tb=short --strict-markers --asyncio-mode=auto
markers =
    unit: Unit tests (fast, isolated)
    integration: Integration tests (DB, Redis, external mocks)
    e2e: End-to-end tests (full stack)
    slow: Tests >5s
    security: Security-focused tests
    dispatch: Dispatch engine tests
filterwarnings =
    ignore::DeprecationWarning
```

### 3.2 Fixtures (conftest.py)
```python
# tests/conftest.py
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker

@pytest.fixture(scope="session")
def event_loop():
    return asyncio.get_event_loop()

@pytest.fixture(scope="function")
async def db_session() -> AsyncSession:
    """Fresh DB transaction per test, rolled back after."""
    engine = create_async_engine(TEST_DATABASE_URL)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with async_session() as session:
        yield session
        await session.rollback()

@pytest.fixture
async def client(db_session) -> AsyncClient:
    """TestClient with overridden DB dependency."""
    app.dependency_overrides[get_db] = lambda: db_session
    async with AsyncClient(app=app, base_url="http://test") as ac:
        yield ac

@pytest.fixture
def dispatcher_token() -> str:
    return create_access_token({"sub": "dispatcher-id", "role": "DISPATCHER"})

@pytest.fixture
def emt_token() -> str:
    return create_access_token({"sub": "emt-id", "role": "EMT"})

@pytest.fixture
def sample_request(db_session) -> EmergencyRequest:
    return EmergencyRequestFactory.create(session=db_session, priority="critical")

# Factory Boy factories for all models
```

### 3.3 Unit Test Patterns

#### Service Test Example
```python
# tests/unit/backend/test_services/test_dispatch_engine.py
import pytest
from app.services.dispatch_engine import DispatchEngine

class TestDispatchEngine:
    @pytest.fixture
    def engine(self, db_session):
        return DispatchEngine(db_session)

    @pytest.mark.unit
    async def test_scores_ambulance_by_capability_match(self, engine, sample_request):
        # Arrange: ALS request, mix of BLS/ALS ambulances
        als_ambulance = AmbulanceFactory(capabilities=["ALS"])
        bls_ambulance = AmbulanceFactory(capabilities=["BLS"])
        
        # Act
        scores = await engine.score_ambulances(sample_request, [als_ambulance, bls_ambulance])
        
        # Assert
        assert scores[als_ambulance.id].capability_score > scores[bls_ambulance.id].capability_score

    @pytest.mark.unit
    async def test_recommendation_includes_reasoning(self, engine, sample_request):
        # Act
        recommendation = await engine.get_recommendation(sample_request)
        
        # Assert
        assert recommendation.reasoning
        assert len(recommendation.reasoning) >= 2
        assert "ALS" in " ".join(recommendation.reasoning)
```

#### Schema Validation Test
```python
# tests/unit/backend/test_schemas/test_emergency_request.py
import pytest
from app.schemas.emergency_request import EmergencyRequestCreate

class TestEmergencyRequestSchema:
    @pytest.mark.unit
    def test_valid_request_passes(self):
        data = {
            "location": {"lat": 40.7128, "lng": -74.0060},
            "patient_info": {"age": 67, "chief_complaint": "chest pain"}
        }
        schema = EmergencyRequestCreate(**data)
        assert schema.patient_info.age == 67

    @pytest.mark.unit
    def test_invalid_age_rejected(self):
        data = {"location": {"lat": 40.7128, "lng": -74.0060}, "patient_info": {"age": -5}}
        with pytest.raises(ValidationError) as exc:
            EmergencyRequestCreate(**data)
        assert "greater_than" in str(exc.value)
```

### 3.4 Integration Test Patterns

#### API Endpoint Test
```python
# tests/integration/backend/test_api/test_emergency_requests.py
import pytest
from httpx import AsyncClient

class TestEmergencyRequestsAPI:
    @pytest.mark.integration
    async def test_create_request_returns_201_and_queues(self, client: AsyncClient):
        # Act
        response = await client.post("/api/v1/emergency-requests", json={
            "location": {"lat": 40.7128, "lng": -74.0060},
            "patient_info": {"age": 67, "chief_complaint": "chest pain"}
        })
        
        # Assert
        assert response.status_code == 201
        data = response.json()
        assert data["priority"] == "critical"
        assert "tracking_url" in data

    @pytest.mark.integration
    async def test_dispatcher_sees_request_in_queue(self, client: AsyncClient, dispatcher_token: str):
        # Arrange
        headers = {"Authorization": f"Bearer {dispatcher_token}"}
        await client.post("/api/v1/emergency-requests", json={...})
        
        # Act
        response = await client.get("/api/v1/emergency-requests", headers=headers)
        
        # Assert
        assert response.status_code == 200
        assert len(response.json()["data"]) == 1
```

#### WebSocket Test
```python
# tests/integration/backend/test_websocket/test_dispatch_channels.py
import pytest
import json

class TestDispatchWebSocket:
    @pytest.mark.integration
    async def test_dispatcher_receives_real_time_updates(self, ws_client):
        # Connect as dispatcher
        await ws_client.connect("/ws?token=dispatcher_token")
        await ws_client.send(json.dumps({"action": "subscribe", "channel": "requests"}))
        
        # Trigger request creation via API
        await api_client.post("/api/v1/emergency-requests", json={...})
        
        # Assert: WebSocket receives event
        message = await ws_client.receive()
        data = json.loads(message)
        assert data["channel"] == "requests"
        assert data["event"] == "created"
        assert "data" in data
```

---

## 4. Frontend Testing (Vitest + React Testing Library)

### 4.1 Configuration
```typescript
// vitest.config.ts
export default defineConfig({
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'json', 'html'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 70,
        statements: 80
      }
    }
  }
})
```

### 4.2 Component Test Patterns

#### Dispatcher Queue Component
```tsx
// tests/unit/frontend/test_components/DispatchQueue.test.tsx
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { DispatchQueue } from '@/components/dispatch/DispatchQueue'
import { WebSocketProvider } from '@/lib/websocket'

const mockRequests = [
  { id: '1', priority: 'critical', status: 'pending', location: {...}, waitTimeSeconds: 30 }
]

describe('DispatchQueue', () => {
  it('renders requests with priority colors', () => {
    render(
      <WebSocketProvider>
        <DispatchQueue requests={mockRequests} />
      </WebSocketProvider>
    )
    
    expect(screen.getByText('critical')).toHaveClass('bg-red-500')
  })

  it('emits assign event on row click', async () => {
    const onAssign = vi.fn()
    render(
      <WebSocketProvider>
        <DispatchQueue requests={mockRequests} onAssign={onAssign} />
      </WebSocketProvider>
    )
    
    fireEvent.click(screen.getByTestId('request-row-1'))
    await waitFor(() => expect(onAssign).toHaveBeenCalledWith('1'))
  })
})
```

#### Hook Test
```tsx
// tests/unit/frontend/test_hooks/useWebSocket.test.ts
import { renderHook, act } from '@testing-library/react'
import { useWebSocket } from '@/hooks/useWebSocket'

describe('useWebSocket', () => {
  it('connects and receives messages', async () => {
    const { result } = renderHook(() => useWebSocket('ws://test', 'token'))
    
    await act(async () => {
      await result.current.connect()
    })
    
    expect(result.current.status).toBe('connected')
  })
})
```

---

## 5. End-to-End Testing (Playwright)

### 5.1 Configuration
```typescript
// playwright.config.ts
export default defineConfig({
  testDir: './tests/end-to-end',
  fullyParallel: true,
  retries: 2,
  workers: 2,
  timeout: 60000,
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure'
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } }
  ],
  webServer: {
    command: 'docker compose up -d',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
    timeout: 120000
  }
})
```

### 5.2 Critical Flow Test
```typescript
// tests/end-to-end/test_critical_flows/citizen_to_handoff.spec.ts
import { test, expect } from '@playwright/test'

test.describe('Critical Flow: Citizen Request → Handoff', () => {
  test('complete dispatch cycle', async ({ page, context }) => {
    // 1. Citizen submits request
    await page.goto('/emergency')
    await page.click('[data-testid=gps-button]')
    await page.selectOption('[data-testid=chief-complaint]', 'chest_pain')
    await page.click('[data-testid=submit]')
    
    const requestId = await page.locator('[data-testid=request-id]').textContent()
    
    // 2. Dispatcher sees request
    const dispatcherPage = await context.newPage()
    await dispatcherPage.goto('/dispatch')
    await dispatcherPage.fill('[data-testid=login-email]', 'dispatcher@test.com')
    await dispatcherPage.click('[data-testid=login-submit]')
    
    await expect(dispatcherPage.locator('[data-testid=request-row]')).toBeVisible()
    
    // 3. Dispatcher accepts AI recommendation
    await dispatcherPage.click('[data-testid=accept-ai]')
    
    // 4. EMT receives assignment
    const emtPage = await context.newPage()
    await emtPage.goto('/emt')
    await emtPage.fill('[data-testid=login-email]', 'emt@test.com')
    await emtPage.click('[data-testid=login-submit]')
    
    await expect(emtPage.locator('[data-testid=assignment-alert]')).toBeVisible()
    await emtPage.click('[data-testid=acknowledge]')
    
    // 5. EMT updates status through flow
    await emtPage.click('[data-testid=status-enroute]')
    await emtPage.click('[data-testid=status-on-scene]')
    await emtPage.click('[data-testid=status-transporting]')
    
    // 6. Hospital receives notification
    const hospitalPage = await context.newPage()
    await hospitalPage.goto('/hospital')
    // ... login
    await expect(hospitalPage.locator('[data-testid=incoming-patient]')).toBeVisible()
    
    // 7. Handoff complete
    await hospitalPage.click('[data-testid=ready]')
    await emtPage.click('[data-testid=status-at-hospital]')
    await hospitalPage.click('[data-testid=patient-received]')
    
    // 8. Verify request closed
    await expect(dispatcherPage.locator('[data-testid=request-status]')).toHaveText('Closed')
  })
})
```

---

## 6. Test Data Management

### 6.1 Factory Patterns
```python
# tests/fixtures/factories.py
import factory
from factory.alchemy import SQLAlchemyModelFactory
from app.models import EmergencyRequest, Ambulance, Hospital, User

class UserFactory(SQLAlchemyModelFactory):
    class Meta:
        model = User
        sqlalchemy_session_persistence = "flush"
    
    email = factory.Sequence(lambda n: f"user{n}@example.com")
    password_hash = "$2b$12$..."  # Pre-hashed "password123"
    role = factory.Iterator(["DISPATCHER", "EMT", "HOSPITAL_STAFF", "ADMIN"])

class EmergencyRequestFactory(SQLAlchemyModelFactory):
    class Meta:
        model = EmergencyRequest
        sqlalchemy_session_persistence = "flush"
    
    priority = factory.Iterator(["critical", "urgent", "standard", "low"])
    status = "pending"
    location = factory.LazyFunction(lambda: WKTElement("POINT(-74.0060 40.7128)", srid=4326))
    patient_info = factory.LazyFunction(lambda: {
        "age": 45, "chief_complaint": "chest pain",
        "conditions": [], "medications": [], "allergies": []
    })

class AmbulanceFactory(SQLAlchemyModelFactory):
    class Meta:
        model = Ambulance
        sqlalchemy_session_persistence = "flush"
    
    vehicle_id = factory.Sequence(lambda n: f"AMB-{n:04d}")
    call_sign = factory.Sequence(lambda n: f"MEDIC-{n}")
    status = "available"
    capabilities = factory.Iterator([["BLS"], ["ALS"], ["ALS", "ICU"]])
    location = factory.LazyFunction(lambda: WKTElement("POINT(-74.0050 40.7130)", srid=4326))
```

### 6.2 Demo Scenario Data
```json
// tests/fixtures/demo_scenario_urban_rush_hour.json
{
  "hospitals": [
    {"name": "Metro General", "trauma_level": 1, "beds": {"ED": 12, "TRAUMA": 3, "ICU": 5}},
    {"name": "City Medical", "trauma_level": 2, "beds": {"ED": 8, "TRAUMA": 2, "ICU": 3}}
  ],
  "ambulances": [
    {"call_sign": "MEDIC-1", "capabilities": ["ALS"], "location": [-74.005, 40.713]},
    {"call_sign": "MEDIC-2", "capabilities": ["BLS"], "location": [-74.010, 40.715]}
  ],
  "active_requests": [
    {"priority": "critical", "location": [-74.006, 40.712], "patient": {"age": 67, "complaint": "chest pain"}}
  ]
}
```

---

## 7. CI/CD Integration

### 7.1 GitHub Actions Workflow
```yaml
# .github/workflows/test.yml
name: Test Suite

on: [push, pull_request]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgis/postgis:15-3.4
        env: { POSTGRES_DB: lifelink_test, POSTGRES_USER: test, POSTGRES_PASSWORD: test }
        ports: [5432:5432]
      redis:
        image: redis:7-alpine
        ports: [6379:6379]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11' }
      - run: cd backend && pip install -e ".[dev]"
      - run: cd backend && alembic upgrade head
      - run: cd backend && pytest -m "unit or integration" --cov=app --cov-fail-under=80
  
  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: cd frontend && npm ci
      - run: cd frontend && npm run test -- --run
      - run: cd frontend && npm run test:e2e
  
  security-scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: cd backend && pip-audit
      - run: cd frontend && npm audit --audit-level=high
```

### 7.2 Quality Gates (Required to Merge)
| Check | Threshold | Blocking |
|-------|-----------|----------|
| Unit test coverage (backend) | ≥80% | ✅ Yes |
| Unit test coverage (frontend) | ≥80% | ✅ Yes |
| Integration tests | 100% pass | ✅ Yes |
| E2E critical flows | 100% pass | ✅ Yes |
| Linting (ruff, eslint) | 0 errors | ✅ Yes |
| Type checking (mypy, tsc) | 0 errors | ✅ Yes |
| Security scan | 0 HIGH/CRITICAL | ✅ Yes |
| Dependency audit | 0 HIGH/CRITICAL | ✅ Yes |

---

## 8. Performance Testing

### 8.1 Load Test Scenarios (k6)
```javascript
// tests/performance/load_dispatch.js
import http from 'k6/http'
import { check, sleep } from 'k6'

export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp up
    { duration: '5m', target: 100 },  // Sustained
    { duration: '2m', target: 200 },  // Stress
    { duration: '1m', target: 0 }     // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<200'],
    http_req_failed: ['rate<0.01'],
    ws_connecting: ['p(95)<500']
  }
}

export default function() {
  // Simulate dispatcher workflow
  const token = login()
  const requests = listRequests(token)
  const recommendation = getRecommendation(token, requests[0].id)
  assignAmbulance(token, requests[0].id, recommendation.ambulance_id)
  sleep(1)
}
```

### 8.2 Benchmark Targets
| Metric | Target | Measurement |
|--------|--------|-------------|
| API p95 latency | <200ms | `/health`, `/api/v1/*` |
| Dispatch recommendation | <2s | 50 ambulances, 20 hospitals |
| WebSocket message latency | <100ms | Server → client |
| Dashboard load (LCP) | <2.5s | Lighthouse CI |
| Concurrent WS connections | 500+ | No message loss |

---

## 9. Accessibility Testing

### 9.1 Automated (CI)
- **Tool:** `axe-core` + `jest-axe` (unit) / `playwright-axe` (E2E)
- **Standard:** WCAG 2.1 AA
- **Coverage:** All interactive components, dashboard pages

### 9.2 Manual (Pre-Demo)
- Screen reader: NVDA (Windows) / VoiceOver (Mac)
- Keyboard-only navigation
- Color contrast verification
- Zoom to 200%

---

## 10. Test Reporting

### 10.1 Coverage Reports
- **Backend:** `pytest --cov=app --cov-report=html:coverage/html`
- **Frontend:** `npm run test -- --coverage`
- **Combined:** Dashboard in CI (Codecov/SonarCloud)

### 10.2 Test Results
- **JUnit XML:** For CI parsing
- **HTML Report:** For human review
- **Allure Report:** Rich test reporting (optional)

---

## 11. Test Maintenance

| Activity | Frequency | Owner |
|----------|-----------|-------|
| Flaky test review | Weekly | QA |
| Coverage gap analysis | Per sprint | QA + Dev |
| Test data refresh | Per phase | QA |
| Performance baseline update | Per release | QA |
| Accessibility audit | Pre-demo | QA |

---

## 12. Phase Testing Checklist

| Phase | Unit | Integration | E2E | Performance | Security | Accessibility |
|-------|------|-------------|-----|-------------|----------|---------------|
| 2: Models | ✅ | ✅ | | | | |
| 3: Auth | ✅ | ✅ | | | ✅ | |
| 4: Request API | ✅ | ✅ | ✅ | | | |
| 5: Fleet | ✅ | ✅ | | | | |
| 6: Hospital | ✅ | ✅ | | | | |
| 7: Dispatch | ✅ | ✅ | ✅ | ✅ | | |
| 8: EMT | ✅ | | ✅ | | | ✅ |
| 9: Dispatcher | ✅ | | ✅ | | | ✅ |
| 10: Citizen | ✅ | | ✅ | | | ✅ |
| 11: AI | ✅ | ✅ | | ✅ | | |
| 12: Analytics | ✅ | ✅ | | | | |
| 13: Notifications | ✅ | ✅ | | | | |
| 14: Reports | ✅ | ✅ | | | | |
| 15: Security | | | | | ✅ | |
| 16: Performance | | | | ✅ | | |
| 17: Demo Prep | | | ✅ | | | ✅ |

---

*Quality is built in, not tested in. This strategy guides implementation at every phase.*