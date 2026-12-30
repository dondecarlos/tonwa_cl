#!/bin/bash
# QA Run Local Script - TONWA GYM
# Executes all local QA tests (unit, integration, Playwright E2E)

set -e

echo "========================================="
echo "TONWA GYM QA - Local Test Suite"
echo "========================================="
echo ""

# Configuration
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="${PROJECT_DIR}/qa"
BACKEND_URL="${QA_BASE_URL:-http://localhost:3000}"

# Track results
PASS=0
FAIL=0
ERROR=0

print_pass() {
  echo -e "\033[0;32m✓\033[0m $1"
  PASS=$((PASS + 1))
}

print_fail() {
  echo -e "\033[0;31m✗\033[0m $1"
  FAIL=$((FAIL + 1))
}

print_info() {
  echo -e "\033[1;33mℹ\033[0m $1"
}

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

# Step 1: Verify backend is running
echo "Step 1: Verifying backend server..."
if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
  print_pass "Backend is running at $BACKEND_URL"
else
  print_fail "Backend not running at $BACKEND_URL"
  print_info "Starting backend server in background..."
  npm run dev &
  DEV_PID=$!
  # Wait for backend to start
  for i in $(seq 1 30); do
    if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
      print_pass "Backend started successfully"
      break
    fi
    sleep 1
  done
  if ! curl -s "$BACKEND_URL" > /dev/null 2>&1; then
    print_fail "Could not start backend server"
    print_info "Please start manually: cd $PROJECT_DIR && npm run dev"
    exit 1
  fi
fi

# Step 2: Run Playwright E2E tests
echo ""
echo "Step 2: Running Playwright E2E tests..."
npx playwright test --config=$QA_DIR/playwright.config.ts 2>&1 | tail -30

PLAYWRIGHT_EXIT=$?
if [ $PLAYWRIGHT_EXIT -eq 0 ]; then
  print_pass "Playwright E2E tests passed"
else
  print_fail "Playwright E2E tests exited with code $PLAYWRIGHT_EXIT"
fi

# Step 3: Run API tests if Newman is available
echo ""
echo "Step 3: Running API tests with Newman..."

if npx newman --version > /dev/null 2>&1; then
  # Check if collection exists
  if [ -f "$QA_DIR/api/collections/tonwa-api.postman_collection.json" ]; then
    print_info "Running Postman collection tests..."
    npx newman run "$QA_DIR/api/collections/tonwa-api.postman_collection.json" \
      --env-file "$QA_DIR/api/environments/local.env.json" \
      --reporters cli,json \
      --reporter-json-export "$QA_DIR/reports/api-results.json" 2>&1
    
    NEWMAN_EXIT=$?
    if [ $NEWMAN_EXIT -eq 0 ]; then
      print_pass "API tests passed"
    else
      print_fail "API tests exited with code $NEWMAN_EXIT"
    fi
  else
    print_info "No Postman collection found - skipping API tests"
    print_info "Create collection at: $QA_DIR/api/collections/tonwa-api.postman_collection.json"
  fi
else
  print_info "Newman not installed - skipping API tests"
  print_info "Install with: npm install -g newman"
fi

# Step 4: Generate summary
echo ""
echo "========================================="
echo "LOCAL TEST SUITE SUMMARY"
echo "========================================="
echo -e "Passed: \033[0;32m$PASS\033[0m"
echo -e "Failed: \033[0;31m$FAIL\033[0m"
echo -e "Errors: \033[0;33m$ERROR\033[0m"
echo ""

TOTAL=$((PASS + FAIL + ERROR))

if [ $FAIL -eq 0 ]; then
  print_pass "All tests passed! ($PASS of $TOTAL)"
  exit 0
else
  print_fail "Some tests failed. ($FAIL of $TOTAL failed)"
  print_info "Check reports in: $QA_DIR/reports/"
  exit 1
fi