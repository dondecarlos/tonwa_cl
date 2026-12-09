# TONWA GYM QA Automation

## Overview
This repository contains the complete quality assurance automation infrastructure for TONWA GYM, a fitness center management system built with Next.js and Cloudflare Workers.

## Structure
- `qa/docs/` - Documentation discovery and test planning
- `qa/tests/` - Playwright and API test suites
- `qa/api/` - Postman collections and assertions
- `qa/scripts/` - Executable test scripts
- `qa/reports/` - Generated reports and artifacts
- `qa/issues/` - Documented incidents

## Primary Commands
- `./qa/scripts/bootstrap.sh` - Prepare infrastructure
- `./qa/scripts/run-local.sh` - Run all local tests
- `./qa/scripts/run-e2e.sh` - Run E2E tests
- `./qa/scripts/run-api.sh` - Run API tests
- `./qa/scripts/run-smoke.sh` - Run smoke tests
- `./qa/scripts/run-regression.sh` - Run full regression suite
- `./qa/scripts/run-production.sh` - Run authorized production tests
- `./qa/scripts/generate-report.sh` - Generate reports
- `./qa/scripts/cleanup.sh` - Clean test data

## Key Directories
- `qa/tests/auth/` - Authentication tests
- `qa/tests/roles/` - Role-based access tests
- `qa/tests/functional/` - Functional tests per module
- `qa/tests/reservations/` - Reservation-specific tests
- `qa/tests/concurrency/` - Concurrency tests
- `qa/tests/security/` - Security tests
- `qa/tests/regression/` - Regression tests
- `qa/tests/accessibility/` - Accessibility tests
- `qa/tests/responsive/` - Responsive design tests

## Environment Configuration
See `qa/config/` for environment setup examples.