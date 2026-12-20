# LifeLink Testing Guide

> **Version:** 1.0  
> **Last Updated:** 2026-12-16  
> **Audience:** Developers, QA Engineers, CI/CD  

---

## 1. Test Pyramid

```
        E2E (Playwright)           ← 10%  — Critical user journeys
    Integration (pytest/Vitest)    ← 20%  — Service boundaries, API contracts
  Unit (pytest/Vitest)             ← 70%  — Pure logic, services, utilities
```

### Coverage Targets
- **Unit Tests:** ≥80% coverage for new code
- **Integration Tests:** ≥60% coverage
- **E2E Tests:** 100% of critical user journeys

---

## 2. Backend Testing (pytest)

### Setup
```bash
cd SIREN/backend

# Install test dependencies
pip install -e ".[dev]"

# Or individually
pip install pytest pytest-asyncio pytest-cov pytest-mock httpx

# Ensure test database exists
createdb lifelink_test
psql -d lifelink_test -c "CREATE EXTENSION postgis; CREATE EXTENSION btree_gist; CREATE EXTENSION pgcrypto;"

# Set test DATABASE_URL
export DATABASE_URL="postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test"
```

### Running Tests

```bash
# All tests
pytest

# Unit tests only
pytest -m unit

# Integration tests only
pytest -m integration

# Specific test file
pytest tests/test_models.py -v

# Specific test class
pytest tests/test_models.py::TestAmbulanceModel -v

# Specific test
pytest tests/test_models.py::TestAmbulanceModel::test_create_ambulance -v

# With coverage
pytest --cov=app --cov-report=term-missing --cov-report=html

# Parallel execution
pytest -n auto

# Verbose with output
pytest -v -s

# Stop on first failure
pytest -x

# Run failed tests from last run
pytest --lf
```

### Test Markers
```python
# In test files
import pytest

@pytest.mark.unit
async def test_something(): ...

@pytest.mark.integration
async def test_something(): ...

@pytest.mark.slow
async def test_something(): ...

# Skip test
@pytest.mark.skip(reason="Not implemented yet")
async def test_something(): ...

# Skip if condition
@pytest.mark.skipif(sys.version_info < (3, 11), reason="Python 3.11+ required")
async def test_something(): ...
```

### Configuration (pytest.ini)
```ini
[pytest]
asyncio_mode = auto
testpaths = tests
python_files = test_*.py
python_classes = Test*
python_functions = test_*
addopts = -v --strict-markers --strict-config
markers =
    unit: Unit tests (fast, isolated)
    integration: Integration tests (database, external services)
    slow: Tests that take >5 seconds
filterwarnings =
    ignore::DeprecationWarning
```

---

## 3. Frontend Testing (Vitest + Playwright)

### Setup
```bash
cd SIREN/frontend

# Install dependencies
npm install

# Install Playwright browsers
npx playwright install --with-deps chromium
```

### Unit Tests (Vitest)
```bash
# Run all unit tests
npm test

# Run with UI
npm run test:ui

# Run with coverage
npm run test:coverage

# Watch mode
npm run test:watch

# Specific file
npm test -- components/MapView.test.tsx
```

### E2E Tests (Playwright)
```bash
# Run all E2E tests
npm run test:e2e

# Run headed (visible browser)
npm run test:e2e:headed

# Debug mode
npm run test:e2e:debug

# Specific project (chromium, firefox, webkit)
npm run test:e2e -- --project=chromium

# Specific test file
npm run test:e2e -- tests/e2e/dispatch-flow.spec.ts

# Generate report
npm run test:e2e:report
```

### Configuration
```typescript
// vitest.config.ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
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

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
})
```

---

## 4. Model Tests (Phase 2) — Detailed

### Test File: `backend/tests/test_models.py`

This comprehensive test suite validates all Phase 2 database models, constraints, and behaviors.

### Test Categories

#### 1. ENUM Validation (`TestEnums`)
```bash
pytest tests/test_models.py::TestEnums -v
```
Verifies all 16 ENUM types have correct values and counts.

#### 2. Model Creation & Constraints
```bash
pytest tests/test_models.py::TestUserModel -v
pytest tests/test_models.py::TestAmbulanceModel -v
pytest tests/test_models.py::TestHospitalModel -v
pytest tests/test_models.py::TestCrewModel -v
pytest tests/test_models.py::TestEmergencyRequestModel -v
pytest tests/test_models.py::TestDispatchModel -v
pytest tests/test_models.py::TestDispatchCrewAssignment -v
pytest tests/test_models.py::TestHospitalWorkflow -v
pytest tests/test_models.py::TestAuditLog -v
pytest tests/test_models.py::TestNotifications -v
```

#### 3. Database Views
```bash
pytest tests/test_models.py::TestViews -v
```

#### 4. Migration Install/Downgrade
```bash
pytest tests/test_models.py::TestMigrationInstallDowngrade -v
```

#### 5. Seed Data Repeatability
```bash
pytest tests/test_models.py::TestSeedDataRepeatability -v
```

#### 6. Concurrency & Optimistic Locking
```bash
pytest tests/test_models.py::TestConcurrency -v
```

### Running All Model Tests
```bash
cd SIREN/backend
pytest tests/test_models.py -v --tb=short
```

### Expected Results (Phase 2 Complete)
```
✅ TestEnums: 17 passed (16 ENUM types + counts)
✅ TestUserModel: 3 passed (create, unique, soft delete)
✅ TestAmbulanceModel: 3 passed (create, unique, location consistency)
✅ TestHospitalModel: 3 passed (create, trauma level check, bed computed)
✅ TestCrewModel: 2 passed (create, shift overlap exclusion)
✅ TestEmergencyRequestModel: 2 passed (create, triage bounds)
✅ TestDispatchModel: 2 passed (create, status timestamp consistency)
✅ TestDispatchCrewAssignment: 1 passed (unique active assignment)
✅ TestHospitalWorkflow: 2 passed (create, bed-ward match)
✅ TestAuditLog: 2 passed (creation, hash chain)
✅ TestNotifications: 2 passed (create, retry bounds)
✅ TestViews: 3 passed (all 3 views queryable)
✅ TestMigrationInstallDowngrade: 2 passed (placeholder)
✅ TestSeedDataRepeatability: 1 passed (unique indexes exist)
✅ TestConcurrency: 2 passed (version increment, bed serialization)

Total: ~45 tests passing
```

---

## 5. Test Database Management

### Test Database Lifecycle (pytest fixtures)
```python
# conftest.py handles:
# 1. session-scoped engine → creates all tables
# 2. function-scoped session → rolls back after each test
# 3. asyncpg connection for constraint tests
```

### Manual Test Database Operations
```bash
# Create test database
createdb lifelink_test
psql -d lifelink_test -c "CREATE EXTENSION postgis; CREATE EXTENSION btree_gist; CREATE EXTENSION pgcrypto;"

# Run migrations
DATABASE_URL=postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test alembic -c ../database/alembic.ini upgrade head

# Drop test database
dropdb lifelink_test
```

### Transaction Rollback (Automatic)
Each test runs in a transaction that's rolled back after completion — no cleanup needed between tests.

---

## 6. CI/CD Integration

### GitHub Actions Workflow
```yaml
# .github/workflows/test.yml
name: Tests
on: [push, pull_request]

jobs:
  backend-tests:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgis/postgis:15-3.4
        env:
          POSTGRES_PASSWORD: lifelink
          POSTGRES_DB: lifelink_test
        ports: ['5432:5432']
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: '3.11', cache: 'pip' }
      - name: Install dependencies
        run: |
          cd backend
          pip install -e ".[dev]"
      - name: Run migrations
        run: alembic -c database/alembic.ini upgrade head
        env:
          DATABASE_URL: postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test
      - name: Run tests
        run: pytest --cov=app --cov-report=xml
        env:
          DATABASE_URL: postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test
      - name: Upload coverage
        uses: codecov/codecov-action@v3

  frontend-tests:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: '20', cache: 'npm' }
      - name: Install dependencies
        run: cd frontend && npm ci
      - name: Install Playwright
        run: cd frontend && npx playwright install --with-deps chromium
      - name: Run unit tests
        run: cd frontend && npm run test:coverage
      - name: Build for E2E
        run: cd frontend && npm run build
      - name: Run E2E tests
        run: cd frontend && npm run test:e2e
```

---

## 7. Writing New Tests

### Unit Test Template
```python
# tests/unit/test_dispatch_engine.py
import pytest
from app.services.dispatch_engine import DispatchEngine

@pytest.mark.unit
class TestDispatchEngine:
    @pytest.fixture
    def engine(self):
        return DispatchEngine()

    async def test_score_ambulance_distance(self, engine):
        # Arrange
        request = MockEmergencyRequest(location=Point(-74.0, 40.7))
        ambulance = MockAmbulance(location=Point(-74.01, 40.71))
        
        # Act
        score = await engine.score_ambulance(request, ambulance)
        
        # Assert
        assert 0 <= score <= 100
        assert score > 50  # Close distance should score high
```

### Integration Test Template
```python
# tests/integration/test_dispatch_api.py
import pytest
from httpx import AsyncClient

@pytest.mark.integration
class TestDispatchAPI:
    async def test_assign_ambulance(self, client: AsyncClient, auth_headers, sample_request, sample_ambulance):
        # Act
        response = await client.post(
            "/api/v1/dispatch/assign",
            json={"request_id": str(sample_request.id), "ambulance_id": str(sample_ambulance.id)},
            headers=auth_headers
        )
        
        # Assert
        assert response.status_code == 200
        data = response.json()
        assert data["status"] == "assigned"
        assert data["ambulance_id"] == str(sample_ambulance.id)
```

### E2E Test Template
```typescript
// frontend/tests/e2e/dispatch-flow.spec.ts
import { test, expect } from '@playwright/test'

test.describe('Dispatch Flow', () => {
  test('dispatcher assigns ambulance to critical request', async ({ page }) => {
    // Login as dispatcher
    await page.goto('/login')
    await page.fill('[name=email]', 'dispatcher1@lifelink.demo')
    await page.fill('[name=password]', 'DemoPass123!')
    await page.click('button[type=submit]')
    
    // Wait for queue to load
    await expect(page.locator('[data-testid=request-queue]')).toBeVisible()
    
    // Click on critical request
    await page.click('[data-testid=request-critical]:first-child')
    
    // Click assign button
    await page.click('[data-testid=assign-button]')
    
    // Select ambulance
    await page.click('[data-testid=ambulance-option]:first-child')
    await page.click('[data-testid=confirm-assign]')
    
    // Verify assignment
    await expect(page.locator('[data-testid=dispatch-status]')).toContainText('Assigned')
  })
})
```

---

## 8. Test Data & Fixtures

### Backend Fixtures (conftest.py)
```python
@pytest.fixture
async def sample_user(session):
    user = User(email="test@demo", password_hash="hash", role=UserRole.DISPATCHER,
                email_hash="hash", phone_hash="hash")
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user

@pytest.fixture
async def sample_ambulance(session):
    amb = Ambulance(vehicle_id="TEST-001", plate="TST-001", call_sign="TST-1",
                    status=AmbulanceStatus.AVAILABLE, capabilities=[], max_crew=2)
    session.add(amb)
    await session.commit()
    await session.refresh(amb)
    return amb
```

### Frontend Fixtures (MSW - Mock Service Worker)
```typescript
// frontend/tests/mocks/handlers.ts
import { http, HttpResponse } from 'msw'

export const handlers = [
  http.get('/api/v1/ambulances', () => {
    return HttpResponse.json([
      { id: '1', vehicle_id: 'AMB-001', call_sign: 'MEDIC-1', status: 'available' }
    ])
  }),
  http.post('/api/v1/dispatch/assign', async ({ request }) => {
    const body = await request.json()
    return HttpResponse.json({ 
      id: 'new-dispatch', 
      request_id: body.request_id, 
      ambulance_id: body.ambulance_id,
      status: 'assigned'
    })
  })
]
```

---

## 9. Debugging Tests

### Common Issues

| Issue | Solution |
|-------|----------|
| `asyncpg.exceptions.InvalidCatalogNameError` | Test database doesn't exist — create it |
| `sqlalchemy.exc.OperationalError` | PostgreSQL not running or wrong port |
| `pytest-asyncio` event loop errors | Use `asyncio_mode = auto` in pytest.ini |
| `Fixture 'session' not found` | Ensure conftest.py is in tests/ directory |
| Playwright timeout | Increase timeout: `test.setTimeout(60000)` |
| Frontend test can't find element | Check `data-testid` attributes match |

### Debug Commands
```bash
# Backend: Run single test with full output
pytest tests/test_models.py::TestAmbulanceModel::test_create_ambulance -v -s --tb=long

# Backend: Drop into debugger on failure
pytest tests/test_models.py::TestAmbulanceModel::test_create_ambulance --pdb

# Frontend: Debug E2E test
npm run test:e2e:debug -- tests/e2e/dispatch-flow.spec.ts

# Frontend: Run with UI
npm run test:ui
```

---

## 10. Performance Testing

### Load Testing (Future - Phase 16)
```bash
# Using Locust (install: pip install locust)
locust -f tests/load/locustfile.py --host=http://localhost:8000

# Using k6 (install: brew install k6)
k6 run tests/load/k6-script.js
```

### Benchmark Targets (NFR-PERF)
| Operation | Target | Test Method |
|-----------|--------|-------------|
| Request creation API | <100ms p95 | Locust 100 RPS |
| Dispatch recommendation | <500ms p95 | Locust 50 RPS |
| WebSocket broadcast | <50ms p99 | Custom benchmark |
| Bed availability query | <50ms p95 | pgbench |
| Map tile load | <200ms p95 | Lighthouse |

---

## 11. Test Quality Gates

### Pre-commit (Local)
```bash
# Install
pip install pre-commit
pre-commit install

# Run manually
pre-commit run --all-files
```

### `.pre-commit-config.yaml`
```yaml
repos:
  - repo: https://github.com/astral-sh/ruff-pre-commit
    rev: v0.1.0
    hooks:
      - id: ruff
        args: [--fix]
      - id: ruff-format

  - repo: https://github.com/pre-commit/mirrors-mypy
    rev: v1.8.0
    hooks:
      - id: mypy
        additional_dependencies: [sqlalchemy, fastapi, pydantic]

  - repo: https://github.com/pre-commit/pre-commit-hooks
    rev: v4.5.0
    hooks:
      - id: trailing-whitespace
      - id: end-of-file-fixer
      - id: check-yaml
      - id: check-json
```

### CI Required Checks
- [ ] Backend unit tests pass (≥80% coverage)
- [ ] Backend integration tests pass
- [ ] Frontend unit tests pass (≥80% coverage)
- [ ] Frontend E2E tests pass
- [ ] Backend type checking (mypy) passes
- [ ] Frontend type checking (tsc) passes
- [ ] Backend linting (ruff) passes
- [ ] Frontend linting (eslint) passes
- [ ] Database migrations apply cleanly
- [ ] Seed data loads without errors

---

## 12. Troubleshooting Quick Reference

```bash
# Reset everything (backend)
cd SIREN/backend
dropdb lifelink_test && createdb lifelink_test
psql -d lifelink_test -c "CREATE EXTENSION postgis; CREATE EXTENSION btree_gist; CREATE EXTENSION pgcrypto;"
DATABASE_URL=postgresql+asyncpg://lifelink:lifelink@localhost:5432/lifelink_test alembic -c ../database/alembic.ini upgrade head
pytest tests/test_models.py -v

# Reset everything (frontend)
cd SIREN/frontend
rm -rf node_modules package-lock.json
npm install
npx playwright install --with-deps chromium
npm run test:e2e

# Full stack test
cd SIREN
docker compose -f docker-compose.test.yml up --build --abort-on-container-exit
```