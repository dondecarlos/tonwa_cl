#!/bin/bash
# QA Bootstrap Script - TONWA GYM
# Prepares the test infrastructure and validates dependencies

set -e

echo "========================================="
echo "TONWA GYM QA Automation - Bootstrap"
echo "========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
QA_DIR="${PROJECT_DIR}/qa"
BACKEND_URL="${QA_BASE_URL:-http://localhost:3000}"

# Track results
ERRORS=0

print_success() {
  echo -e "${GREEN}✓${NC} $1"
}

print_error() {
  echo -e "${RED}✗${NC} $1"
  ERRORS=$((ERRORS + 1))
}

print_info() {
  echo -e "${YELLOW}ℹ${NC} $1"
}

check_dependency() {
  local name="$1"
  local command="$2"
  
  if eval "$command" > /dev/null 2>&1; then
    print_success "$name is installed"
    return 0
  else
    print_error "$name is NOT installed"
    return 1
  fi
}

echo "Checking Node.js and dependencies..."
echo ""

# Check Node.js
if command -v node &> /dev/null; then
  NODE_VERSION=$(node --version)
  print_success "Node.js $NODE_VERSION found"
else
  print_error "Node.js not found"
  ERRORS=$((ERRORS + 1))
fi

# Check npm
if command -v npm &> /dev/null; then
  print_success "npm found"
else
  print_error "npm not found"
  ERRORS=$((ERRORS + 1))
fi

# Check Playwright
if check_dependency "Playwright" "npx playwright --version > /dev/null 2>&1"; then
  :
else
  print_info "Installing Playwright..."
  npm install -D @playwright/test 2>&1 | tail -5
fi

# Check project dependencies
cd "$PROJECT_DIR"
if [ -f "package.json" ]; then
  print_info "Installing project dependencies..."
  npm install 2>&1 | tail -10
else
  print_error "package.json not found in $PROJECT_DIR"
  ERRORS=$((ERRORS + 1))
fi

# Check for qa directory structure
echo ""
echo "Validating QA directory structure..."

if [ -d "$QA_DIR" ]; then
  print_success "qa/ directory exists"
else
  print_error "qa/ directory not found"
  ERRORS=$((ERRORS + 1))
fi

# Check required subdirectories
for dir in docs tests api fixtures helpers scripts issues reports/artifacts/{screenshots,traces,videos}; do
  if [ -d "$QA_DIR/$dir" ] || [ -d "$QA_DIR/$dir" ]; then
    print_success "$dir directory exists"
  else
    print_info "Creating $dir directory..."
    mkdir -p "$QA_DIR/$dir"
    print_success "$dir created"
  fi
done

# Check for existing test infrastructure
echo ""
echo "Checking existing test infrastructure..."

if [ -f "$QA_DIR/playwright.config.ts" ]; then
  print_success "playwright.config.ts found"
else
  print_info "Creating basic playwright.config.ts..."
  cat > "$QA_DIR/playwright.config.ts" << 'PLAYWRIGHT_EOF'
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  expect: {
    timeout: 5000,
  },
  fullyParallel: true,
  workers: "autosplit",
  reporter: [
    ["list"],
    ["html"],
    ["json", {"outputFile": "reports/results.json"}],
  ],
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "Chromium",
      use: {
        ...devices["Desktop Chrome"],
      },
    },
    {
      name: "Firefox",
      use: {
        ...devices["Desktop Firefox"],
      },
    },
    {
      name: "WebKit",
      use: {
        ...devices["Desktop Safari"],
      },
    },
  ],
});
PLAYWRIGHT_EOF
  print_success "playwright.config.ts created"
fi

# Check for existing .env.local
echo ""
echo "Checking environment configuration..."

if [ -f "$PROJECT_DIR/.env.local" ]; then
  print_success ".env.local found"
  # Check for admin credentials
  if grep -q "ADMIN_USER" "$PROJECT_DIR/.env.local" 2>/dev/null; then
    print_success "ADMIN_USER configured in .env.local"
  else
    print_info "ADMIN_USER not in .env.local - using defaults"
  fi
  if grep -q "ADMIN_PASSWORD" "$PROJECT_DIR/.env.local" 2>/dev/null; then
    print_success "ADMIN_PASSWORD configured in .env.local"
  else
    print_info "ADMIN_PASSWORD not in .env.local - using defaults"
  fi
else
  print_info ".env.local not found - creating example"
  cat > "$PROJECT_DIR/.env.local.example" << 'ENV_EOF'
# Admin credentials - set these for authentication
ADMIN_USER=admin
ADMIN_PASSWORD=${ADMIN_PASSWORD:-change_me_local}
# Database
DATABASE_URL=file:tonwa.db
ENV_EOF
  print_info "Created .env.local.example"
fi

# Check database existence
echo ""
echo "Checking database..."

if [ -f "$PROJECT_DIR/tonwa.db" ]; then
  print_success "tonwa.db exists (local SQLite)"
  db_size=$(stat -f%z "$PROJECT_DIR/tonwa.db" 2>/dev/null || stat -c%s "$PROJECT_DIR/tonwa.db" 2>/dev/null)
  print_info "Database size: $db_size bytes"
else
  print_info "tonwa.db not found - will use memory store or create"
fi

# Validate backend is reachable
echo ""
echo "Checking backend availability..."

# Wait for backend
max_attempts=10
attempt=0
while [ $attempt -lt $max_attempts ]; do
  if curl -s -o /dev/null -w "%{http_code}" "$BACKEND_URL" 2>/dev/null | grep -q "2[0-9][0-9]"; then
    print_success "Backend is reachable at $BACKEND_URL"
    break
  else
    attempt=$((attempt + 1))
    if [ $attempt -lt $max_attempts ]; then
      print_info "Backend not ready, waiting... (attempt $attempt/$max_attempts)"
      sleep 2
    fi
  fi
done

if [ $attempt -eq $max_attempts ]; then
  print_warning "Backend may not be running at $BACKEND_URL"
  print_info "Start the dev server with: cd $PROJECT_DIR && npm run dev"
fi

# Summary
echo ""
echo "========================================="
echo "Bootstrap Summary"
echo "========================================="
if [ $ERRORS -eq 0 ]; then
  print_success "Bootstrap completed successfully! No errors."
  exit 0
else
  print_error "Bootstrap completed with $ERRORS error(s)."
  echo "Review the output above and fix any issues."
  exit 1
fi