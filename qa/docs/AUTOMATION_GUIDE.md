# QA Automation Guide - TONWA GYM

## Overview
Guide for executing and maintaining the QA automation infrastructure for TONWA GYM.

## Primary Commands

### Prepare Infrastructure
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl
./qa/scripts/bootstrap.sh
```
- Installs dependencies
- Validates environment
- Creates necessary configuration
- Sets up test data stores

### Run All Local Tests
```bash
./qa/scripts/run-local.sh
```
- Executes full local test suite
- Runs Playwright E2E tests
- Runs API tests with Newman (if available)
- Generates summary

### Run E2E Tests Only
```bash
./qa/scripts/run-e2e.sh
```
- Executes Playwright tests only
- Requires backend running at http://localhost:3000
- Generates HTML report after execution

### Run API Tests
```bash
./qa/scripts/run-api.sh
```
- Executes Postman collection with Newman
- Requires backend running
- Outputs results to qa/reports/

### Run Smoke Tests (Quick Verification)
```bash
./qa/scripts/run-smoke.sh
```
- Executes critical path tests only
- Fast feedback loop (~5-10 minutes)
- Verifies core functionality:
  - Login/logout
  - Basic reservation flow
  - Role-based access

### Run Full Regression Suite
```bash
./qa/scripts/run-regression.sh
```
- Executes complete test suite
- All modules, roles, and scenarios
- Takes 20-40 minutes depending on test count
- Generates detailed reports

### Run Authorized Production Tests
```bash
ADMIN_USER=admin ADMIN_PASSWORD=your_password ./qa/scripts/run-production.sh
```
- Read-only production verification
- Does not modify production data
- Validates production environment accessibility
- Requires ADMIN_USER and ADMIN_PASSWORD env vars

### Generate Reports
```bash
./qa/scripts/generate-report.sh
```
- Creates run-specific report directory
- Generates SUMMARY.md, ISSUES.md, COVERAGE.md
- Collects results.json, junit.xml
- Copies artifacts (screenshots, videos, traces)
- Outputs to qa/reports/runs/<run-id>/

### Cleanup Test Data
```bash
./qa/scripts/cleanup.sh
```
- Clears memory stores
- Removes generated reports/artifacts
- Resets configuration to defaults
- Checks database state

## Test Execution Flow

```
┌─────────────────────────────────────────────────┐
│  bootstrap.sh (one-time setup)                  │
├─────────────────────────────────────────────────┤
│  run-local.sh  OR                               │
│  run-e2e.sh      → Playwright E2E tests         │
│  run-api.sh      → Newman API tests             │
│  run-smoke.sh    → Quick smoke verification       │
│  run-regression.sh → Full regression suite        │
│  generate-report.sh → Generate post-execution    │
│  cleanup.sh      → Reset for next run           │
└─────────────────────────────────────────────────┘
```

## Test File Organization

### Playwright Tests (qa/tests/*.spec.ts)
- Organized by module in subdirectories
- Use `@tag` annotations for filtering
- Example tags: `@auth`, `@role`, `@critical`, `@smoke`, `@regression`

### API Tests (Postman/Newman)
- Collection: qa/api/collections/tonwa-api.postman_collection.json
- Environment: qa/api/environments/local.env.json
- Assertions defined per endpoint

### Test Tags/Annotations
Use these tags in Playwright tests for filtering:

```typescript
// Critical path tests
test('should login successfully', { tag: ['@auth', '@critical'] }, async ({ page }) => { ... });

// Role-based tests
test('admin can delete reservations', { tag: ['@role', '@admin'] }, async ({ page }) => { ... });

// Smoke tests
test('page loads correctly', { tag: ['@smoke'] }, async ({ page }) => { ... });

// Regression tests
test('overlap detection works', { tag: ['@regression'] }, async ({ page }) => { ... });

// Security tests
test('401 on invalid credentials', { tag: ['@security'] }, async ({ page }) => { ... });
```

## Adding New Tests

### 1. Create/Modify Test File
Place tests in appropriate directory:
- `qa/tests/auth/` - Authentication tests
- `qa/tests/roles/` - Role-based access tests
- `qa/tests/functional/` - Functional module tests
- `qa/tests/reservations/` - Reservation-specific tests
- `qa/tests/security/` - Security tests
- `qa/tests/regression/` - Regression tests

### 2. Add Proper Tags
```typescript
test('test description', { tag: ['@module', '@priority'] }, async () => { ... });
```

### 3. Ensure Independence
- Tests should not depend on execution order
- Each test should clean up after itself
- Use fixtures for test data

### 4. Add Assertions
- Use deterministic assertions (not AI-dependent)
- Verify HTTP status codes
- Check JSON response fields
- Validate UI elements exist/hidden

### 5. Run Tests
```bash
# Run tests with specific tag
npx playwright test --grep "@auth and @critical"

# Run all tests
npx playwright test
```

## CI/CD Integration

### GitHub Actions Example
```yaml
name: QA Tests

on:
  push:
    branches: [main, develop]
  pull_request:

jobs:
  test:
    runs-on: macos-latest
    steps:
      - uses: actions/checkout@v3
      
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: '20'
      
      - name: Install dependencies
        run: npm install
      
      - name: Start backend
        run: npm run dev &
        timeout-minutes: 5
      
      - name: Run E2E tests
        run: ./qa/scripts/run-e2e.sh
      
      - name: Generate report
        run: ./qa/scripts/generate-report.sh
      
      - name: Upload artifact
        uses: actions/upload-artifact@v3
        with:
          name: qa-report
          path: qa/reports/
```

### GitLab CI Example
See similar structure with appropriate pipeline configuration.

## Report Artifacts

### After Test Execution
Reports are generated in `qa/reports/runs/<run-id>/`:

```
run-20240115-103000/
├── SUMMARY.md          # Execution summary
├── ISSUES.md           # Documented issues
├── COVERAGE.md         # Coverage analysis
├── results.json        # Raw test results
├── junit.xml           # JUnit format for CI
├── environment.json    # Environment snapshot
└── artifacts/
    ├── screenshots/    # Failed test screenshots
    ├── traces/         # Playwright traces
    └── videos/         # Test videos (if enabled)
```

### Report Contents

**SUMMARY.md**:
- Environment and date
- Execution metrics (passed/failed counts)
- Coverage percentages
- Incident summaries

**ISSUES.md**:
- Open issues by ID
- Severity classification
- Module assignment
- Status tracking

**COVERAGE.md**:
- Functional coverage by module
- Role coverage breakdown
- Endpoint coverage table
- Artifact references

## Troubleshooting

### Common Issues

1. **Backend not responding**
   - Ensure `npm run dev` is running
   - Check port 3000 is available
   - Review .env.local configuration

2. **Playwright tests timeout**
   - Increase timeout in playwright.config.ts
   - Check for flaky selectors
   - Verify network conditions

3. **Newman API tests fail**
   - Verify collection file exists
   - Check environment variables
   - Ensure backend is running

4. **Memory store conflicts**
   - Run cleanup.sh between test suites
   - Restart development server
   - Check for global variable leaks

5. **Production test restrictions**
   - Production tests are read-only only
   - Must set ADMIN_USER and ADMIN_PASSWORD
   - No data modification allowed

### Debug Mode
```bash
# Run with extra verbose output
npx playwright test --verbose

# Show trace on failure
npx playwright test --trace on

# Debug specific test
npx playwright test test-file.spec.ts -e DEBUG=true
```

## Maintenance

### Weekly Tasks
- [ ] Run full regression suite
- [ ] Review open issues
- [ ] Update test data fixtures
- [ ] Check for flaky tests
- [ ] Review coverage gaps

### Monthly Tasks
- [ ] Add new test cases for new features
- [ ] Update role permission matrix
- [ ] Review and update business rules
- [ ] Optimize test execution time
- [ ] Review and update documentation

### Version Management
- Track test infrastructure changes in git
- Update bootstrap.sh when adding new dependencies
- Version the QA configuration files
- Maintain backward compatibility with existing tests

## Security Guidelines

### Never in Tests or Reports
- ✗ Real passwords or credentials
- ✗ Production user data
- ✗ Sensitive configuration values
- ✗ Token secrets in logs

### Always Use
- ✓ Environment variables (via .env or CLI args)
- ✓ Test accounts (created specifically for QA)
- ✓ Sanitized data (RUT without format, masked passwords)
- ✓ Read-only operations in production

### Secret Management
- Store credentials in `.env.local` (gitignored)
- Use `qa/config/.env.example` for documentation
- Rotate secrets periodically
- Never commit `.env.local` or real secrets

## Quality Standards

### Test Quality Requirements
1. **Deterministic**: Same result given same conditions
2. **Isolated**: No unintended side effects between tests
3. **Complete**: Covers critical business paths
4. **Maintainable**: Clear, readable, well-documented
5. **Reproducible**: Can be run again with same results
6. **Automated**: No manual intervention required for execution

### Acceptance Criteria for New Tests
- [ ] Test has clear description
- [ ] Test has appropriate tag for filtering
- [ ] Test has deterministic assertions
- [ ] Test cleans up after itself
- [ ] Test does not depend on execution order
- [ ] Test uses fixtures or test data properly
- [ ] Test passes on first run in clean state

### Failure Handling
- Document failures in ISSUES.md
- Do not modify test to make it pass
- Investigate root cause
- Fix underlying issue or update test expectations with justification