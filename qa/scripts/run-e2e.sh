#!/bin/bash
# QA Run E2E Script - TONWA GYM
# Executes Playwright End-to-End tests only

set -e

echo "========================================="
echo "TONWA GYM QA - E2E Test Suite"
echo "========================================="
echo ""

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="${PROJECT_DIR}/qa"
BACKEND_URL="${QA_BASE_URL:-http://localhost:3000}"

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

# Verify backend is running
echo "Verifying backend server is running..."
if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
  echo -e "\033[0;32m✓\033[0m Backend is running at $BACKEND_URL"
else
  echo -e "\033[0;31m✗\033[0m Backend not running at $BACKEND_URL"
  echo "Starting backend server..."
  npm run dev &
  # Wait for backend
  for i in $(seq 1 30); do
    if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
      echo -e "\033[0;32m✓\033[0m Backend started successfully"
      break
    fi
    sleep 2
  done
  if ! curl -s "$BACKEND_URL" > /dev/null 2>&1; then
    echo "Could not start backend server automatically"
    echo "Please start manually: cd $PROJECT_DIR && npm run dev"
    exit 1
  fi
fi

# Run Playwright tests
echo ""
echo "Running Playwright E2E tests..."
echo "This may take several minutes depending on test count..."

npx playwright test --config=$QA_DIR/playwright.config.ts \
  --reporter=list \
  --output=reports/e2e-results.json 2>&1

PLAYWRIGHT_EXIT=$?

# Generate HTML report
echo ""
echo "Generating Playwright HTML report..."
npx playwright show-report

if [ $PLAYWRIGHT_EXIT -eq 0 ]; then
  echo -e "\033[0;32m✓\033[0m All E2E tests passed"
  exit 0
else
  echo -e "\033[0;31m✗\033[0m Some E2E tests failed with exit code $PLAYWRIGHT_EXIT"
  exit 1
fi