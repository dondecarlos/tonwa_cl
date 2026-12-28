# Bitácora de Errores e Incidentes — TONWA (`tonwa_cl`)

Registro cronológico de incidentes reales en producción/despliegue, cómo se presentaron, su causa raíz y cómo se resolvieron.

---

## INC-003 — `401 Unauthorized` en APIs estando autenticado en Dashboard
- **Fecha:** 2026-12-15
- **Entorno:** Producción (`https://gym.tonwa.cl`)
- **Síntoma:**
  - El usuario iniciaba sesión correctamente (`/api/auth/status` respondía `authenticated: true`), entraba a `DashboardPage`, pero en consola aparecían errores:
    - `GET https://gym.tonwa.cl/api/asistencia 401 (Unauthorized)`
    - `GET https://gym.tonwa.cl/api/roles-permisos 401 (Unauthorized)`
- **Causa raíz:**
  - `requireSession(req)` en `lib/api-errors.ts` únicamente buscaba un header HTTP `x-user` y nunca validaba la cookie `auth-token` que emite `/api/auth/login`.
- **Solución aplicada:**
  - Se actualizó `requireSession` en `lib/api-errors.ts` para invocar `getSessionUserFromRequest(req)` de `lib/auth.ts` (validando la cookie `auth-token` firmada) y mapear `username: cookieUser.usuario`, manteniendo `x-user` solo como fallback.
  - Se reconstruyó con `NODE_ENV=production npm run build:vinext`, se redesplegó a Cloudflare (`wrangler deploy`) y se subió a `origin/main`.

---

## INC-002 — `HTTP 500` en portada `https://gym.tonwa.cl` tras deploy (`jsxDEV is not a function`)
- **Fecha:** 2026-12-15
- **Entorno:** Producción (`https://gym.tonwa.cl`)
- **Síntoma:**
  - Los endpoints `/api/*` respondían correctamente (`401`), pero `GET https://gym.tonwa.cl` devolvía `HTTP 500`.
  - En el log de build aparecía: `[vinext] Server render error: TypeError: (0 , __.jsxDEV) is not a function`.
- **Causa raíz:**
  - `npm run build:vinext` se ejecutó sin `NODE_ENV=production`, generando código JSX de desarrollo (`jsxDEV`) incompatible con el runtime de producción de React/Workers.
- **Solución aplicada:**
  - Compilar siempre explícitamente con `NODE_ENV=production npm run build:vinext` antes de copiar a `dist-cf/` y desplegar con `wrangler deploy`.
  - Verificado en vivo: `https://gym.tonwa.cl` volvió a responder `HTTP 200`.

---

## INC-001 — Endpoints nuevos (`/api/asistencia`, `/api/tickets`) respondían `404` en producción
- **Fecha:** 2026-12-15
- **Entorno:** Producción (`https://gym.tonwa.cl`)
- **Síntoma:**
  - Rutas antiguas (`/api/inventario`, `/api/espacios`) respondían `401`, mientras que rutas nuevas (`/api/asistencia`, `/api/tickets`) devolvían `404` HTML de Next.js.
- **Causa raíz:**
  - `vite build` (`build:vinext`) escribía el bundle en `.cloudflare/output/v1/workers/default/{bundle,assets}`, mientras `wrangler.toml` apuntaba a una copia antigua en `dist-cf/{bundle,assets}`. Además, los pushes a GitHub no estaban disparando deploy automático en Cloudflare.
- **Solución aplicada:**
  - Sincronizar `.cloudflare/output/v1/workers/default/{bundle,assets}` → `dist-cf/`, eliminar `.cloudflare/output` y desplegar con `npx wrangler deploy`.
  - Alineados bindings en `wrangler.toml` (`SEND_EMAIL`, `DB`, `IMAGES`, `ASSETS`) y `cloudflare.config.ts` (`compatibilityDate: "2025-12-01"`).

## 2026-12-24: omisión de autenticación por header `x-user`
- **Causa:** `requireSession` aceptaba el header `x-user` enviado por el cliente cuando no había cookie, incluso con rol administrador.
- **Corrección:** se eliminó ese respaldo; solo vale la cookie `auth-token`. Se exigió sesión en `alumnos`, `validate-rut`, `reservas`, `auth/register` y `debug/env`.
- **Además:** `GET /api/alumnos/[rut]` exige sesión y `POST /api/asistencia` exige rol digitador o administrador.
