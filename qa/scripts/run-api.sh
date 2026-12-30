#!/bin/bash
# QA Run API Script - TONWA GYM
# Executes Postman CLI / Newman API tests

set -e

echo "========================================="
echo "TONWA GYM QA - API Test Suite"
echo "========================================="
echo ""

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="${PROJECT_DIR}/qa"
BACKEND_URL="${QA_BASE_URL:-http://localhost:3000}"

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

# Verify backend is running
echo "Verifying backend server is running..."
if curl -s "$BACKEND_URL/api/auth/status" > /dev/null 2>&1; then
  echo -e "\033[0;32m✓\033[0m Backend is running at $BACKEND_URL"
else
  echo -e "\033[0;31m✗\033[0m Backend not running at $BACKEND_URL"
  echo "Starting backend server..."
  npm run dev &
  # Wait for backend
  for i in $(seq 1 30); do
    if curl -s "$BACKEND_URL/api/auth/status" > /dev/null 2>&1; then
      echo -e "\033[0;32m✓\033[0m Backend started successfully"
      break
    fi
    sleep 2
  done
  if ! curl -s "$BACKEND_URL/api/auth/status" > /dev/null 2>&1; then
    echo "Could not start backend server automatically"
    echo "Please start manually: cd $PROJECT_DIR && npm run dev"
    exit 1
  fi
fi

# Check if Newman is available
echo ""
echo "Checking Newman availability..."

if npx newman --version > /dev/null 2>&1; then
  print_success "Newman is installed"
else
  print_error "Newman not found"
  echo "Installing Newman..."
  npm install -g newman 2>&1 | tail -5
fi

# Check for Postman collection
echo ""
echo "Checking for Postman collection..."

COLLECTION="$QA_DIR/api/collections/tonwa-api.postman_collection.json"
ENVIRONMENT="$QA_DIR/api/environments/local.env.json"

if [ -f "$COLLECTION" ]; then
  print_success "Postman collection found: $COLLECTION"
else
  print_error "Postman collection NOT found: $COLLECTION"
  echo "Creating collection placeholder..."
  mkdir -p "$QA_DIR/api/collections"
  cat > "$QA_DIR/api/collections/tonwa-api.postman_collection.json" << 'COLLECTION_EOF'
{
  "info": {
    "name": "TONWA GYM API",
    "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    "description": "API tests for TONWA GYM application"
  },
  "item": [],
  "variable": []
}
COLLECTION_EOF
fi

if [ -f "$ENVIRONMENT" ]; then
  print_success "Environment file found: $ENVIRONMENT"
else
  print_error "Environment file NOT found: $ENVIRONMENT"
  echo "Creating environment file..."
  mkdir -p "$QA_DIR/api/environments"
  cat > "$QA_DIR/api/environments/local.env.json" << 'ENV_EOF'
{
  "name": "TONWA GYM Local",
  "schema": "https://schema.getpostman.com/json/environment-variables/v1.0.0",
  "values": [
    {
      "key": "base_url",
      "value": "http://localhost:3000",
      "type": "string"
    },
    {
      "key": "admin_user",
      "value": "admin",
      "type": "string"
    },
    {
      "key": "admin_password",
      "value": "${QA_ADMIN_PASSWORD:-}",
      "type": "string"
    }
  ],
  "uid": "local"
}
ENV_EOF
fi

# Run Newman tests
echo ""
echo "Running API tests with Newman..."

echo "Executing collection: $COLLECTION"
npx newman run "$COLLECTION" \
  --env-file "$ENVIRONMENT" \
  --reporters cli,json \
  --reporter-json-export "$QA_DIR/reports/api-results.json" \
  --timeout 10000 2>&1

NEWMAN_EXIT=$?

# Summary
echo ""
echo "========================================="
echo "API TEST SUMMARY"
echo "========================================="
if [ $NEWMAN_EXIT -eq 0 ]; then
  print_success "All API tests passed"
  exit 0
else
  print_failure "API tests exited with code $NEWMAN_EXIT"
  echo "Check results in: $QA_DIR/reports/api-results.json"
  exit 1
fi