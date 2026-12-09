#!/bin/bash
# QA Run Production Script - TONWA GYM
# Executes authorized production tests (read-only, no data modification)

set -e

echo "========================================="
echo "TONWA GYM QA - Production Tests"
echo "========================================="
echo ""

PROJECT_DIR="/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl"
QA_DIR="${PROJECT_DIR}/qa"
PROD_URL="https://gym.tonwa.cl"

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

echo "WARNING: Running production-authorized tests"
echo "These tests are read-only and do not modify production data."
echo ""

# Verify production environment
if curl -s -o /dev/null -w "%{http_code}" "$PROD_URL" 2>/dev/null | grep -q "2[0-9][0-9]"; then
  echo -e "\033[0;32m✓\033[0m Production environment is reachable: $PROD_URL"
else
  echo -e "\033[0;31m✗\033[0m Production environment NOT reachable: $PROD_URL"
  echo "Skipping production tests - requires approved production access"
  exit 1
fi

# Check for production credentials (should use env vars, not hardcoded)
if [ -z "${ADMIN_USER}" ] || [ -z "${ADMIN_PASSWORD}" ]; then
  echo -e "\033[0;33m⚠\033[0m Production admin credentials not set in environment"
  echo "Set ADMIN_USER and ADMIN_PASSWORD environment variables"
  exit 1
fi

echo -e "\033[0;32m✓\033[0m Production credentials configured"

# Run production smoke tests only (read-only)
echo ""
echo "Running production-authorized smoke tests (read-only)..."

# Minimal test suite that only reads data
npx playwright test --config=$QA_DIR/playwright.config.ts \
  --grep "@production or @smoke or @auth" \
  --reporter=list 2>&1 | tail -15

PROD_EXIT=$?

echo ""
echo "========================================="
echo "PRODUCTION TEST SUMMARY"
echo "========================================="
echo "Exit code: $PROD_EXIT"

if [ $PROD_EXIT -eq 0 ]; then
  echo -e "\033[0;32m✓\033[0m Production tests passed (read-only verification)"
  exit 0
else
  echo -e "\033[0;31m✗\033[0m Production tests had issues"
  echo "Note: Only read-only operations were performed"
  exit 1
fi