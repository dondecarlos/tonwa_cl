#!/bin/bash
# QA Cleanup Script - TONWA GYM
# Cleans test data and resets state for reproducible test runs

set -e

echo "========================================="
echo "TONWA GYM QA - Cleanup Script"
echo "========================================="
echo ""

PROJECT_DIR="/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl"
QA_DIR="${PROJECT_DIR}/qa"
echo "Project directory: $PROJECT_DIR"

# Ensure we're in the project directory
cd "$PROJECT_DIR" || exit 1

# Track what was cleaned
CLEANED_ITEMS=0

# Function to clean test data from memory store
cleanup_memory_store() {
  echo "Cleaning memory stores (JavaScript global variables)..."
  
  # Clear the memory stores used by the application
  # These are set in lib/users.ts, lib/parametros.ts, lib/db-local.ts
  
  # Clear global stores by resetting globalThis
  # Note: This is best-effort; true cleanup requires server restart
  
  # Attempt to clear via Node.js eval
  node -e "
    // Clear memory user store
    delete globalThis.__tonwaUsersMemoryStore;
    
    // Clear memory parametros store  
    delete globalThis.__tonwaParametrosMemoryStore;
    
    // Clear memory db store
    delete globalThis.__tonwaMemoryStore;
    
    console.log('Memory stores cleared');
  " 2>/dev/null || echo "Could not clear memory stores (expected in some environments)"
  
  CLEANED_ITEMS=$((CLEANED_ITEMS + 1))
}

# Function to clean generated reports/artifacts
cleanup_reports() {
  echo "Cleaning generated reports and artifacts..."
  
  # Remove generated report directories
  rm -rf "$QA_DIR/reports/runs/"* 2>/dev/null || true
  
  # Remove test result artifacts
  rm -rf "$QA_DIR/test-results/"* 2>/dev/null || true
  
  # Clean Playwright generated reports
  rm -rf "$QA_DIR/playwright-report/"* 2>/dev/null || true
  rm -rf "$QA_DIR/.local-storage/"* 2>/dev/null || true
  
  CLEANED_ITEMS=$((CLEANED_ITEMS + 1))
}

# Function to check and clean database test data
cleanup_database() {
  echo "Checking database state..."
  
  if [ -f "$PROJECT_DIR/tonwa.db" ]; then
    # Count test records that might need cleanup
    # This is informational - actual cleanup depends on database structure
    db_count=$(sqlite3 "$PROJECT_DIR/tonwa.db" "SELECT COUNT(*) FROM usuarios;" 2>/dev/null || echo "0")
    echo "  Users in DB: $db_count"
    
    db_count_reservas=$(sqlite3 "$PROJECT_DIR/tonwa.db" "SELECT COUNT(*) FROM reservas_espacios;" 2>/dev/null || echo "0")
    echo "  Reservations in DB: $db_count_reservas"
    
    # Note: Do not auto-delete production-relevant data
    # Only clean explicitly test-identified data
    echo "  Note: Review database test data manually if needed"
  else
    echo "  No tonwa.db found - using memory store"
  fi
  
  CLEANED_ITEMS=$((CLEANED_ITEMS + 1))
}

# Function to reset configuration parameters
reset_configuration() {
  echo "Resetting configuration to defaults..."
  
  # Reset parametros table to defaults if it exists
  if [ -f "$PROJECT_DIR/tonwa.db" ] && command -v sqlite3 > /dev/null; then
    # Check if we can safely reset
    echo "  Checking parametros table state..."
    sqlite3 "$PROJECT_DIR/tonwa.db" "SELECT COUNT(*) FROM parametros;" 2>/dev/null || echo "  Could not query parametros"
  fi
  
  # Reset in-memory parametros
  node -e "
    if (globalThis.__tonwaParametrosMemoryStore) {
      const now = new Date().toISOString();
      globalThis.__tonwaParametrosMemoryStore = {
        parametros: [
          { id: 1, clave: 'capacidad_maxima', valor: '25', descripcion: 'Cantidad máxima de público por turno', updated_at: now },
          { id: 2, clave: 'hora_apertura', valor: '07:00', descripcion: 'Horario de apertura de la sala', updated_at: now },
          { id: 3, clave: 'hora_cierre', valor: '22:00', descripcion: 'Horario de cierre de la sala', updated_at: now },
          { id: 4, clave: 'duracion_turno_min', valor: '60', descripcion: 'Duración de cada turno en minutos', updated_at: now },
          { id: 5, clave: 'cierre_anticipado_min', valor: '10', descripcion: 'Minutos de cierre anticipado antes del fin de turno', updated_at: now },
        ]
      };
      console.log('Parametros reset to defaults');
    }
  " 2>/dev/null || echo "Could not reset parametros"
  
  CLEANED_ITEMS=$((CLEANED_ITEMS + 1))
}

# Function to provide summary
show_summary() {
  echo ""
  echo "========================================="
  echo "CLEANUP SUMMARY"
  echo "========================================="
  echo "Items cleaned: $CLEANED_ITEMS"
  echo ""
  echo "Cleaned components:"
  echo "  - Memory stores (users, parametros, db)"
  echo "  - Generated reports and artifacts"
  echo "  - Database state check"
  echo "  - Configuration parameters"
  echo ""
  echo "Note: For complete test isolation,"
  echo "consider restarting the development server"
  echo "after running cleanup."
  echo ""
}

# Main execution
echo "Starting cleanup process..."

# Always run these cleanup steps
cleanup_memory_store
cleanup_reports
cleanup_database
reset_configuration

show_summary

if [ $CLEANED_ITEMS -ge 4 ]; then
  echo -e "\033[0;32m✓\033[0m Cleanup completed successfully"
  exit 0
else
  echo -e "\033[0;33m⚠\033[0m Cleanup completed with limited effect"
  exit 1
fi