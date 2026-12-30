#!/bin/bash
# QA Run Smoke Script - TONWA GYM
# Executes quick smoke tests to verify critical functionality

set -e

echo "========================================="
echo "TONWA GYM QA - Smoke Test Suite"
echo "========================================="
echo ""

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="${PROJECT_DIR}/qa"
BACKEND_URL="${QA_BASE_URL:-http://localhost:3000}"

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

# Verify backend is running
echo "Verifying backend server..."
if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
  echo -e "\033[0;32m✓\033[0m Backend is running"
else
  echo -e "\033[0;31m✗\033[0m Backend not running"
  npm run dev &
  for i in $(seq 1 20); do
    if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
      echo -e "\033[0;32m✓\033[0m Backend started"
      break
    fi
    sleep 2
  done
fi

# Run critical Playwright tests only (smoke subset)
echo ""
echo "Running critical smoke tests..."

# Filter to only critical test files or use grep
npx playwright test --config=$QA_DIR/playwright.config.ts \
  --grep "@smoke or @critical or @auth or @login" \
  --reporter=list 2>&1 | tail -20

SMOKE_EXIT=$?

echo ""
echo "Smoke test execution complete."
echo "Exit code: $SMOKE_EXIT"

if [ $SMOKE_EXIT -eq 0 ]; then
  echo -e "\033[0;32m✓\033[0m Smoke tests passed"
  exit 0
else
  echo -e "\033[0;31m✗\033[0m Some smoke tests failed"
  exit 1
fi