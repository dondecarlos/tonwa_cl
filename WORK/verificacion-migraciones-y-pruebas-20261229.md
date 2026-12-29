# Verificación de despliegue, migraciones D1 y pruebas — 2026-12-29

## 1. Estado de Git y despliegue CI/CD
- **Repositorio:** `tonwa-cl/tonwa_cl` (`https://github.com/dondecarlos/tonwa_cl.git`)
- **Rama:** `main` sincronizada con `origin/main` en `fc61f48` (*`chore: sync remaining local UI, API, migrations, and agent tooling changes`*), sin commits pendientes de push.
- **GitHub Actions:** último run (`52305312298`) de `.github/workflows/deploy.yml` completado en verde (`success`).
- **Hallazgo en CI:** `.github/workflows/deploy.yml` compila y despliega el Worker (`wrangler deploy`), pero **no ejecuta migraciones D1**.

---

## 2. Diagnóstico y corrección en D1 remoto (`tonwa-gym-db`)

Al inspeccionar `tonwa-gym-db` (remoto) se detectó que `d1_migrations` estaba vacía porque las migraciones previas se habían aplicado manualmente con `wrangler d1 execute --file=...`, y faltaban dos migraciones clave de `fc61f48`:

| Migración | Estado inicial en producción | Acción ejecutada | Estado final |
|---|---|---|---|
| `migrations/0026_tipos_personalizados_espacio.sql` | Faltante (`tipos_espacio` no existía) | `npx wrangler d1 execute tonwa-gym-db --remote --yes --file=migrations/0026_tipos_personalizados_espacio.sql` (2 queries) | **Aplicada (`success: true`)** |
| `migrations/0027_reservas_solicitante_tipos_y_tickets.sql` | Faltante (`tipos_uso_reserva` y columnas nuevas no existían) | `npx wrangler d1 execute tonwa-gym-db --remote --yes --file=migrations/0027_reservas_solicitante_tipos_y_tickets.sql` (20 queries) | **Aplicada (`success: true`)** |
| `migrations/0028_intentos_login.sql` | Ya aplicada (`intentos_login` existía) | Sin cambios | **OK** |

### Verificación post-migración (`sqlite_master` remoto)
Confirmadas las tablas:
- `intentos_login`
- `tipos_espacio`
- `tipos_uso_reserva`

---

## 3. Plan de pruebas y resultados

### A. Producción (`https://gym.tonwa.cl`) — Smoke test de solo lectura: **PASS**
- `200 /` y `200 /api/auth/status` (`{"authenticated":false,"user":null}`).
- `401` (rechazando `x-user: admin` y sin errores `500`) en:
  - `/api/espacios`
  - `/api/espacios/tipos`
  - `/api/reservas-espacios`
  - `/api/tipos-uso-reserva`
  - `/api/calendario-modular`
  - `/api/tickets`

### B. Local — Suite de seguridad y RBAC (`scripts/probar-seguridad.sh`): **16/16 PASS**
- Auth y sesión estricta (`C1`–`C7`): **PASS**
- Rate limiting (`P7` 429 por cuenta e IP, `P16`): **PASS**
- Vigencia de estado/rol (`P8`): **PASS**
- RBAC Tramo 2 (`P4`–`P6`, `P11`–`P15`, `P17`–`P18`), redacción de `solicitante_rut` y validación de `aceptar_observacion` en tickets: **PASS**
- Integridad de `tonwa.db` verificada por `sha256` antes y después (`055a9031e5dfedcfeec31ce29417ba0d974902a2f3bdebfdea9f7879166040ae`).

### C. Local — Playwright E2E (`qa/playwright.config.ts`): **3 PASS / 24 FAIL (pendiente configuración de entorno QA)**
- **Chromium (3 PASS / 6 FAIL):** pasaron `Landing loads`, `Login form visible` e `Invalid credentials → 401`. Los 6 tests que inician sesión como admin fallaron por timeout esperando `/app` porque tras `720f767` se eliminaron credenciales hardcodeadas y faltó definir la contraseña de QA en variables de entorno (ver `qa/config/local.env.example`).
- **Firefox y WebKit (18 FAIL):** binarios locales no instalados (`npx playwright install`).

---

## 4. Pendientes recomendados
1. Definir la variable de contraseña QA local (según `qa/config/local.env.example`) y re-ejecutar `npx playwright test --config=qa/playwright.config.ts --project=Chromium` para cerrar los 6 tests E2E de login/reservas/roles en verde.
2. Evaluar automatizar la verificación/aplicación controlada de nuevas migraciones D1 en el proceso de release.
