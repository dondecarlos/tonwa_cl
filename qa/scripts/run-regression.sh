#!/bin/bash
# QA Run Regression Script - TONWA GYM
# Executes full regression test suite

set -e

echo "========================================="
echo "TONWA GYM QA - Full Regression Suite"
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
  for i in $(seq 1 30); do
    if curl -s "$BACKEND_URL" > /dev/null 2>&1; then
      echo -e "\033[0;32m✓\033[0m Backend started"
      break
    fi
    sleep 2
  done
fi

# Run full Playwright regression suite
echo ""
echo "Running full Playwright regression suite..."
echo "This will execute all test files in qa/tests/"

npx playwright test --config=$QA_DIR/playwright.config.ts \
  --grep "@regression or @functional or @role or @permission or @security or @concurrency or @accessibility or @responsive" \
  --reporter=list 2>&1 | tail -30

REGRESSION_EXIT=$?

# Generate report
echo ""
echo "Generating regression report..."
npx playwright show-report

echo ""
echo "========================================="
echo "REGRESSION SUITE SUMMARY"
echo "========================================="
echo "Exit code: $REGRESSION_EXIT"

if [ $REGRESSION_EXIT -eq 0 ]; then
  echo -e "\033[0;32m✓\033[0m Full regression suite passed"
  exit 0
else
  echo -e "\033[0;31m✗\033[0m Regression suite had failures"
  exit 1
fi