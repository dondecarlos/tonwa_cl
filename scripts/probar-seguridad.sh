#!/usr/bin/env bash
# Pruebas de seguridad locales (levanta next dev; no toca producción ni tonwa.db).
set -euo pipefail
cd "$(dirname "$0")/.."
exec node --test --test-concurrency=1 tests/seguridad/*.test.mjs
