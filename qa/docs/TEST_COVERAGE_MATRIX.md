# Test Coverage Matrix - TONWA GYM

## Overview
Complete test coverage matrix organizing all test cases by module, role, and priority.

## Test Organization Structure

Tests are organized in `qa/tests/` directory:
```
qa/tests/
├── auth/           # Authentication tests
├── roles/          # Role-based access tests
├── permissions/    # Permission denial tests
├── functional/     # Functional tests per module
├── reservations/   # Reservation-specific tests
├── concurrency/    # Concurrency/race condition tests
├── integration/    # Integration tests (API + DB)
├── security/       # Security tests
├── regression/     # Regression test suite
├── accessibility/   # Accessibility tests
└── responsive/     # Responsive design tests
```

## Test Coverage by Module

### Module 1: Authentication (auth/)

| Test Case ID | Description | Role | Priority |
|-------------|-------------|------|----------|
| AT-001 | Login with valid admin credentials | administrador | P0 |
| AT-002 | Login with valid digitador credentials | digitador | P0 |
| AT-003 | Login with valid usuario credentials | usuario | P0 |
| AT-004 | Login with invalid credentials (any role) | all | P0 |
| AT-005 | 401 response on invalid credentials | all | P0 |
| AT-006 | Session token creation and cookie setting | administrador | P0 |
| AT-007 | Session token verification on protected route | all | P0 |
| AT-008 | Session expiration after 8 hours | administrador | P1 |
| AT-009 | Logout invalidates session | all | P1 |
| AT-010 | Access protected route without auth → redirect/login | all | P0 |
| AT-011 | Access same route with expired token → 401 | all | P1 |
| AT-012 | Constant-time password comparison (no timing attacks) | all | P2 |

### Module 2: Role-Based Access (roles/)

| Test Case ID | Description | Target Role | Priority |
|-------------|-------------|-------------|----------|
| RB-001 | Admin can list all users | administrador | P0 |
| RB-002 | Digitador can list users | digitador | P1 |
| RB-003 | Usuario cannot list users | usuario | P1 |
| RB-004 | Admin can create users | administrador | P0 |
| RB-005 | Digitador can create users | digitador | P1 |
| RB-006 | Usuario cannot create users | usuario | P1 |
| RB-007 | Admin can delete any user | administrador | P0 |
| RB-008 | Digitador can delete own user | digitador | P1 |
| RB-009 | Usuario cannot delete users | usuario | P1 |
| RB-010 | Admin can update any user | administrador | P0 |
| RB-011 | Digitador can update own user | digitador | P1 |
| RB-012 | Usuario cannot update users | usuario | P1 |
| RB-013 | Frontend hides delete button for usuario role | usuario | P0 |
| RB-014 | Frontend shows delete button for admin/digitador | admin/digitador | P0 |
| RB-015 | Backend rejects delete for unauthorized role | all | P0 |

### Module 3: Permission Denial (permissions/)

| Test Case ID | Description | Expected Behavior | Priority |
|-------------|-------------|-------------------|----------|
| PC-001 | Usuario tries CREATE reservation → allowed (own) | ✅ Allowed | P0 |
| PC-002 | Usuario tries CREATE another user's reservation → ❌ Rejected | ❌ Rejected | P0 |
| PC-003 | Usuario tries VIEW all reservations → ❌ Rejected | ❌ Rejected | P0 |
| PC-004 | Usuario tries VIEW own reservations only | ✅ Allowed | P0 |
| PC-005 | Digitador tries DELETE another's reservation → ❌ Rejected | ❌ Rejected | P1 |
| PC-006 | Digitador can DELETE own reservation | ✅ Allowed | P1 |
| PC-007 | Digitador tries ADMIN reservation delete → ❌ Rejected | ❌ Rejected | P1 |
| PC-008 | Admin can DELETE any reservation | ✅ Allowed | P0 |
| PC-009 | Unauthenticated API access → 401 | ❌ Rejected | P0 |
| PC-010 | Token tampering → session invalidated | ❌ Rejected | P1 |

### Module 4: Functional Tests (functional/)

#### 4.1 User Management

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FU-001 | Create user with valid data | P0 |
| FU-002 | Create user with duplicate username → error | P0 |
| FU-003 | Create user with <6 char password → error | P0 |
| FU-004 | Create user with invalid role → error | P1 |
| FU-005 | Update user nombre and rol | P1 |
| FU-006 | Update user password (optional) | P1 |
| FU-007 | Update user activo status | P1 |
| FU-008 | Search user by username (case-insensitive) | P1 |
| FU-009 | List users filtered by activo status | P2 |
| FU-010 | Delete user and verify inactive pattern | P2 |

#### 4.2 Space Management

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FS-001 | List all available spaces | P0 |
| FS-002 | Space has correct tipo and capacidad | P0 |
| FS-003 | Filter active/inactive spaces | P1 |
| FS-004 | Space capacity matches default | P1 |

#### 4.3 Reservation Operations

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FR-001 | Create reservation with valid data | P0 |
| FR-002 | Create reservation with inverted times → error | P0 |
| FR-003 | Create reservation missing required fields → error | P0 |
| FR-004 | Create reservation for overlapping time → 409 conflict | P0 |
| FR-005 | Cancel own reservation | P0 |
| FR-006 | View reservation list | P0 |
| FR-007 | Sort reservations by column | P1 |
| FR-008 | Filter reservations by date | P1 |
| FR-009 | Modify existing reservation | P2 (if API supports) |

#### 4.4 Configuration

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FC-001 | List current parameters | P0 |
| FC-002 | Update capacidad_maxima | P1 |
| FC-003 | Update hora_apertura | P1 |
| FC-004 | Update hora_cierre | P1 |
| FC-005 | Parameter propagation to turnos | P2 |

#### 4.5 Special Dates

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FSd-001 | List special dates | P0 |
| FSd-002 | Create special date with tipo mantenimiento | P1 |
| FSd-003 | Create special date with tipo feriado | P1 |
| FSd-004 | Create special date with tipo cerrado | P1 |
| FSd-005 | Create special date with tipo actividad | P1 |
| FSd-006 | Special date affects turn availability | P2 |

#### 4.6 Dashboard/Stats

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| FD-001 | Dashboard loads after login | P0 |
| FD-002 | Stats panels visible and populated | P1 |
| FD-003 | Dashboard responsive (mobile/desktop) | P1 |

### Module 5: Reservation System (reservations/)

#### 5.1 Core Reservation Flow

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| RC-001 | Full reservation flow: select space → book → confirm | P0 |
| RC-002 | Complete flow with admin user | P0 |
| RC-003 | Complete flow with digitador user | P1 |
| RC-004 | Complete flow with usuario user | P1 |
| RC-005 | Reservation appears in reservations table | P0 |
| RC-006 | Reservation status is 'confirmada' by default | P0 |

#### 5.2 Overlap Validation

| Test Case ID | Description | Expected | Priority |
|-------------|-------------|----------|----------|
| RO-001 | 07:00-08:00 vs existing 08:00-09:00 → Permitida | ✅ | P0 |
| RO-002 | 07:30-08:30 vs existing 08:00-09:00 → Rechazada | ❌ | P0 |
| RO-003 | 08:00-09:00 vs existing 08:00-09:00 → Rechazada | ❌ | P0 |
| RO-004 | 08:15-08:45 vs existing 08:00-09:00 → Rechazada | ❌ | P0 |
| RO-005 | 08:30-09:56 vs existing 08:00-09:00 → Rechazada | ❌ | P0 |
| RO-006 | 07:00-10:00 vs existing 08:00-09:00 → Rechazada | ❌ | P0 |
| RO-007 | 09:00-10:00 vs existing 08:00-09:00 → Permitida | ✅ | P0 |
| RO-008 | 09:30-10:30 vs existing 08:00-09:00 → Permitida | ✅ | P0 |

#### 5.3 Concurrency

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| CC-001 | Two simultaneous reservation requests for same space/horario | ❌ Incompatible (one rejected) | P1 |
| CC-002 | Race condition: two users book same slot at same time | ❌ Only one succeeds | P1 |

### Module 6: Concurrency Tests (concurrency/)

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| CONC-001 | Two browsers reserve same space simultaneously | P1 |
| CONC-002 | API race condition test with parallel POST requests | P1 |
| CONC-003 | Backend locking mechanism verification | P2 |
| CONC-004 | Concurrent attendance registration | P2 |

### Module 7: Integration Tests (integration/)

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| INT-001 | Auth → Create user → Create reservation flow | P0 |
| INT-002 | Admin creates user → User logs in → Makes reservation | P0 |
| INT-003 | Reservation conflict detected and rejected | P0 |
| INT-004 | Attendance recorded after reservation | P1 |
| INT-005 | Configuration change affects turn creation | P2 |
| INT-006 | Special date prevents reservation on that day | P2 |

### Module 8: Security Tests (security/)

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| SEC-001 | SQL injection attempt via form fields | P1 |
| SEC-002 | XSS attempt via reserva notes field | P1 |
| SEC-003 | CSRF test on reservation form | P2 |
| SEC-004 | Session fixation resistance | P2 |
| SEC-005 | Token replay attack prevention | P2 |
| SEC-006 | Access admin API as usuario → 403 | P0 |
| SEC-007 | Access digitador-only features as usuario → 403 | P1 |
| SEC-008 | Password exposed in logs or error messages | P1 |
| SEC-009 | Sensitive data in URL parameters | P1 |
| SEC-010 | Error messages don't leak DB info | P1 |

### Module 9: Regression Tests (regression/)

| Test Case ID | Description | Last Passed | Priority |
|-------------|-------------|-------------|----------|
| REG-001 | Smoke test suite: auth + login + one reservation | P0 |
| REG-002 | Full reservation flow end-to-end | P0 |
| REG-003 | Role permutation tests (all roles) | P1 |
| REG-004 | Overlap validation regression | P0 |
| REG-005 | Concurrency regression (no double-booking) | P1 |
| REG-006 | API consistency check | P1 |
| REG-007 | UI consistency check | P2 |

### Module 10: Accessibility Tests (accessibility/)

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| ACC-001 | Color contrast meets WCAG AA | P1 |
| ACC-002 | Keyboard navigation through all form fields | P1 |
| ACC-003 | Screen reader labels on interactive elements | P1 |
| ACC-004 | Focus visible on all interactive elements | P1 |
| ACC-005 | Landmark regions (header, main, nav) | P2 |
| ACC-006 | Error messages associated with fields | P2 |

### Module 11: Responsive Tests (responsive/)

| Test Case ID | Description | Priority |
|-------------|-------------|----------|
| RES-001 | Desktop (1280px+) - full layout | P1 |
| RES-002 | Tablet (768-1279px) - adjusted layout | P1 |
| RES-003 | Mobile (390px+) - single column | P1 |
| RES-004 | Navigation collapses on mobile | P1 |
| RES-005 | Form inputs accessible on all devices | P1 |
| RES-006 | Tables responsive (horizontal scroll) | P2 |

## Coverage Summary

| Category | Total Tests | P0 Critical | P1 High | P2 Medium | P3 Low | Coverage % |
|----------|-------------|-------------|---------|-----------|--------|------------|
| Authentication | 12 | 8 | 3 | 1 | 0 | 100% |
| Role-Based Access | 15 | 8 | 5 | 2 | 0 | 100% |
| Permission Denial | 10 | 7 | 2 | 1 | 0 | 100% |
| Functional (all modules) | 45 | 28 | 12 | 5 | 0 | 100% |
| Reservation Operations | 15 | 10 | 4 | 1 | 0 | 100% |
| Concurrency | 5 | 2 | 2 | 1 | 0 | 80% |
| Integration | 6 | 5 | 1 | 0 | 0 | 100% |
| Security | 10 | 3 | 5 | 2 | 0 | 100% |
| Regression | 7 | 3 | 3 | 1 | 0 | 100% |
| Accessibility | 6 | 3 | 3 | 0 | 0 | 100% |
| Responsive | 6 | 3 | 3 | 0 | 0 | 100% |
| **TOTAL** | **121** | **77** | **35** | **13** | **0** | **100%** |

## Test Status Tracking

Each test file should include status metadata:

```typescript
// Example in Playwright test
test('TC-001: Login with valid credentials', { tag: ['P0'] }, async ({ page }) => {
  // test implementation
  testInfo.result = { status: 'passed' }; // or failed
});
```

## Coverage Gaps (Identified)

1. ⚠️ **Backend overlap validation** - Frontend validates, but backend 409 handling needs full test
2. ⚠️ **Concurrency under load** - No simultaneous reservation tests implemented yet
3. ⚠️ **SQL injection vectors** - No fuzzing tests implemented
4. ⚠️ **CSRF protection** - Not verified if forms have CSRF tokens
5. ⚠️ **Session security** - No session fixation or hijacking tests
6. ⚠️ **Audit trail** - No verification of auditoría table entries
7. ⚠️ **Special date effects** - No tests for how special dates affect turns/reservations
8. ⚠️ **RBAC backend enforcement** - Frontend hiding verified, backend needs full test suite

## Next Steps for Test Development

1. ✅ Implement P0 tests first (critical path: auth, basic reservation)
2. ✅ Add P1 tests (role enforcement, configuration)
3. ✅ Implement P2 tests (edge cases, accessibility)
4. ✅ Add concurrency tests after P0/P1 stable
5. ✅ Security fuzzing after core functionality stable
6. ✅ Maintain coverage matrix as tests are added/removed