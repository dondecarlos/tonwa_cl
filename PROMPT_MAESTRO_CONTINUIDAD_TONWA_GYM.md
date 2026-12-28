# PROMPT MAESTRO DE CONTINUIDAD, ARQUITECTURA Y ORQUESTACIÓN MULTIAGENTE — TONWA GYM (`gym.tonwa.cl`)

> **Versión:** 2026-12-10 · **Commit de referencia:** `b64fd20` (rama `main`)
> **Propósito:** Documento 100% autocontenido para retomar el desarrollo con cualquier agente/modelo (Antigravity, Claude Code, Codex, OpenCode) sin perder contexto, arquitectura, estándares visuales, flujos de deploy ni criterios de verificación.

> **Precedencia operativa:** `AGENTS.md` rige orquestación, selección de modelos y autorizaciones. Los comandos de migración, despliegue y commit de este documento son referencias que requieren autorización explícita por acción; su presencia aquí no autoriza ejecutarlos.

---

## 1. Prompt de Arranque Rápido (Copiar y Pegar en una Nueva Sesión)

```text
Eres el Principal Engineer y Orquestador Multiagente del proyecto Tonwa Gym (https://gym.tonwa.cl/).
Lee completo el archivo `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl/PROMPT_MAESTRO_CONTINUIDAD_TONWA_GYM.md` antes de tocar cualquier archivo.

Reglas obligatorias:
1. Sigue la arquitectura actual (Next.js App Router + Vinext + Cloudflare Workers + Cloudflare D1 `tonwa-gym-db` + Resend + Email Worker).
2. Orquesta cambios medianos/grandes en paralelo con subagentes especializados:
   - Agente Backend/D1 (migraciones SQL idempotentes, APIs con `withApi`, `requireSession`, `registrarAuditoria`, fallback local sin 500).
   - Agente Frontend/UI (diseño moderno `zinc` + `emerald`, bordes `1px`, `tabular-nums`, SVGs inline 16px, cero emojis crudos, modo claro y oscuro).
- Agente verificador (build y auditoría local; deploy a Cloudflare y auditoría real de producción solo después de autorización explícita, exigiendo 0 errores de consola y 0 errores de red >=400).
3. Nunca hagas push, merge, commit, migración D1 remota o deploy sin la autorización correspondiente; el usuario ejecuta acciones hacia remoto cuando los hooks del proyecto así lo exijan.
4. Para cambios de aplicación, corre el build local aplicable. La verificación de producción (deploy a `https://gym.tonwa.cl/`, HTTP 200 y auditoría Chrome sin errores) es un gate separado que solo se ejecuta con autorización explícita; sin ella, informa el estado de producción como pendiente.
5. Mantén siempre la hora oficial de Chile (`America/Santiago` vía `lib/chile-time.ts`).

Mi siguiente requerimiento es: [ESCRIBE AQUÍ TU NUEVA TAREA]
```

---

## 2. Infraestructura, Rutas y Servicios Activos

| Componente | Ruta local / Recurso | Producción / ID |
|---|---|---|
| **App Principal** | `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl/` | `https://gym.tonwa.cl/` (Worker `tonwa-gym`) |
| **Landing Institucional** | `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/landing/public/index.html` *(servido por `landing/wrangler.toml`)* | `https://tonwa.cl/` y `https://www.tonwa.cl/` (Worker `tonwa-landing`) |
| **Email Worker (Recepción)** | `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/email-worker/` | Worker `tonwa-email-worker` |
| **Base de Datos D1** | `migrations/0001_init.sql` … `0014_inventario_trazabilidad.sql` | `tonwa-gym-db` (`4982ed44-3843-4a1c-8c65-3f435146934e`, 21 tablas) |
| **Cloudflare Account / Zone** | Wrangler OAuth (`cdiaz.sentra@gmail.com`) | Account `a09e6e441a0516f69ef51191647ee49e` · Zone `tonwa.cl` (`9f01ab4b35d70060c834ad80f7fec487`) |
| **Correo Saliente** | Resend (`sa-east-1`, `tonwa.cl` verificado) + fallback `env.SEND_EMAIL` | Secreto `RESEND_API_KEY` en Worker `tonwa-gym` · Remitente `carlos@tonwa.cl` |
| **Correo Entrante** | Cloudflare Email Routing → regla `4a46430181fa434cb2eaf743d578dc47` | `carlos@tonwa.cl` → `tonwa-email-worker` (guarda en D1 `correos_recibidos` + reenvía a `cdiaz.sentra@gmail.com`) |
| **Chrome DevTools MCP** | `/Users/carlos.diaz/.nvm/versions/node/v24.19.0/bin/chrome-devtools-mcp` | Configurado globalmente en Antigravity |

### Bindings y Variables de Entorno (`wrangler.toml` + Secrets + `.env.local`)
- `env.DB` → D1 `tonwa-gym-db`
- `env.ASSETS` → Assets estáticos (`dist-cf/assets`)
- `env.SEND_EMAIL` → Cloudflare Send Email (`cdiaz.sentra@gmail.com`)
- `RESEND_API_KEY` → Secreto en Cloudflare Workers (no existe en `.env.local`)
- `ADMIN_USER` / `ADMIN_PASSWORD` → Credenciales del usuario raíz `admin` (en `.env.local` siempre entre comillas dobles si contiene `#`)
- `AUTH_SECRET` → Firma HMAC de sesión en `lib/auth.ts` (si no se define, deriva de `ADMIN_PASSWORD`)
- **Cuentas demo en D1 (`0002_usuarios.sql`)**: `digitador` / `digitador123` y `usuario` / `usuario123`
- **Puertos locales**: `npm run dev` (`next dev`) corre en `http://localhost:3000`; `npm run dev:vinext` (`vite dev --port 3001`) corre en `http://localhost:3001`

---

## 3. Stack Tecnológico y Patrones de Diseño Obligatorios

### Stack
- **Framework:** Next.js App Router compilado con **Vinext** + **Vite 8** (`@vitejs/plugin-rsc`) para Cloudflare Workers (`nodejs_compat`).
- **UI:** React 19 + Tailwind CSS v4 (`@import "tailwindcss";`, `@custom-variant dark (&:where(.dark, .dark *));`).
- **Base de datos:** Cloudflare D1 (SQLite) vía Drizzle ORM (`lib/schema.ts`, `lib/db.ts`) o `env.DB` directo.
- **PDFs institucionales:** `jspdf` + `jspdf-autotable` (`lib/pdf-report.ts`, `lib/pdf-inventario.ts`).
- **Tiempo oficial:** `America/Santiago` centralizado en `lib/chile-time.ts`.

### Patrones de Diseño (Obligatorios en todo código nuevo)
1. **API Wrapper uniforme (`withApi` + `requireSession` + `apiRateLimiter` + `registrarAuditoria`)**:
   - Todas las rutas en `app/api/**/route.ts` validan sesión y roles con `requireSession(req, ['administrador', ...])`.
   - Toda mutación (`POST`, `PUT`, `PATCH`, `DELETE`) registra trazabilidad en `auditoria`.
2. **Resiliencia D1 / Local (`localhost:3000` sin 500)**:
   - Al acceder a bindings de Cloudflare Workers (`env.DB`, `env.SEND_EMAIL`, `env.RESEND_API_KEY`), usar siempre import dinámico seguro:
     ```ts
     const cfWorkersSpec = 'cloudflare:workers';
     const cfMod = await import(/* @vite-ignore */ cfWorkersSpec);
     ```
   - Proveer fallback limpio en memoria o respuesta vacía en `localhost:3000` para evitar HTTP `500` cuando no existe el runtime de Workers.
3. **RBAC dinámico (Cero hardcodeo de roles en UI)**:
   - Todos los módulos se registran en **2 lugares sincronizados**: `lib/permisos.ts` (`NavSection`, `NAV_GROUPS`, `SECTION_TITLES`, `DEFAULT_MATRIX`) y `lib/roles-permisos.ts` (`MODULOS_SISTEMA`, `DEFAULT_ROLES_PERMISOS`), además del seed SQL en `roles_permisos`.
   - `DashboardPage.tsx` controla visibilidad y edición únicamente mediante `canViewSection(mod)` y `canEditSection(mod)` (nunca hardcodear `user.rol === ...` para saltarse la matriz).
   - `GET /api/auth/status` devuelve `200 { authenticated: false, user: null }` sin sesión (nunca `401`) para mantener la consola de DevTools con `0` errores.
4. **Estándar Visual (Anti-AI-Slop)**:
   - Paleta base `zinc` + acento `emerald` (apoyos semánticos suaves `sky`, `violet`, `amber`, `red`).
   - Bordes limpios `1px`, números alineados con `tabular-nums`, íconos **SVG inline de 16px (`w-4 h-4`)**, **cero emojis crudos** en la UI.
   - Soporte completo de **modo claro y modo oscuro (`dark:*`)** y diseño responsivo móvil/escritorio.
   - En Tailwind CSS v4 **NO usar `@apply` sobre clases personalizadas** ni tokens indefinidos (ej. `ring-ring`).

---

## 4. Mapa Completo de los 18 Módulos, APIs y Tablas D1

### Menú Lateral (`lib/permisos.ts` + `components/Sidebar.tsx`)
Acordeón exclusivo suave en modo expandido (`w-60`) + Rail compacto de iconos (`w-16`) con popovers flotantes al colapsar.

1. **Inicio (accesos directos arriba)**
   - `dashboard_general` → **Dashboard General** (`DashboardGeneralPanel.tsx`)
   - `actividad_hoy` → **Actividad de Hoy** (`ActividadHoyPanel.tsx` → `GET /api/actividad-hoy`, KPIs bento del día + bloques horarios desde `07:00` en hora Chile incluyendo bloques en `0`)
2. **Control de Asistencia**
   - `asistencia` → **Control de Asistencia** (`DashboardPage.tsx` + `QuickEntryModal.tsx` → `/api/asistentes`, `/api/alumnos`, RUT sin guion obligatorio, cierre anticipado configurable)
   - `cupos` → **Cupos en Curso** (`DashboardPage.tsx` modo consulta)
3. **Espacios y Reservas**
   - `reservas` → **Reservar Espacio** (`ReservasPanel.tsx` → `/api/reservas-espacios`, selector de Responsables + modal **Llaves / Obs.** de inicio y término con `PATCH /api/reservas-espacios/[id]`)
   - `calendario` → **Calendario de Salas** (`CalendarioPanel.tsx` → `/api/calendario`, `/api/calendario/organizar`, vistas Día/Semana/Mes estilo Untitled UI, Drag & Drop, bloqueo de solapamiento 30/60 min, botón **Organizar**)
4. **Módulo Personal**
   - `responsables` → **Mantenedor de Personal** (`ResponsablesPanel.tsx` → `/api/responsables`, pestañas unificadas: `Todos`, `Trabajadores / Encargados`, `Profesores`, `Clubes y Particulares`)
   - `turnos_laborales` → **Turnos Laborales** (`TurnosLaboralesPanel.tsx` → `/api/turnos-laborales`, `/api/turnos-laborales/[id]`, **Calendario estilo Untitled UI** igual a Calendario de Salas con vistas `Día | Semana | Mes`, Drag & Drop, editar/eliminar/relevo + Vista Lista + Pendientes)
5. **Módulo Inventario**
   - `inventario` → **Inventario e Insumos** (`InventarioPanel.tsx` + `lib/pdf-inventario.ts` → `/api/inventario`, stock por estado: disponible/en uso/dañado/perdido/baja, calidad, entregas/devoluciones/bajas y **Acta PDF A4 imprimible con firmas**)
6. **Módulo Mantenimiento**
   - `mantenimiento` → **Mantenimiento Técnico** (`MantenimientoPanel.tsx` → `/api/mantenimiento`, tickets `pendiente` → `en_proceso` → `resuelto`)
7. **Monitoreo y Reportes**
   - `monitoreo` → **Monitoreo Diario** (`MonitoreoPanel.tsx` → `/api/monitoreo-diario`)
   - `kpis` → **Resumen KPIs** (`DashboardStatsPanel.tsx` → `/api/dashboard-stats`, velocímetros SVG + barras)
   - `reportes` → **Reportes y Trazabilidad** (`ReportesPanel.tsx` + `lib/pdf-report.ts` → `/api/reportes`, `/api/auditoria`, exportación PDF A4 y Excel CSV UTF-8 BOM)
   - `bitacora` → **Bitácora e Incidentes** (`BitacoraPanel.tsx` → `/api/bitacora`, chips rápidos: Lesionado/Ambulancia, Seguridad, Corte Agua/Luz, Falta Papel/Sanitario, Red Rota + botón **Derivar a Mantenimiento**)
8. **Administración** *(solo configuración del sistema)*
   - `usuarios` → **Usuarios y Perfiles** (`UsuariosPanel.tsx` → `/api/usuarios`, columna Estado `Habilitada`/`Deshabilitada` con toggle 1 clic + Modificar + Eliminar)
   - `roles_permisos` → **Roles y Permisos** (`RolesPermisosPanel.tsx` → `/api/roles-permisos`, matriz de 18 módulos × 3 roles con **casillas checkboxes** + `Marcar todo`/`Limpiar`)
   - `parametros` → **Parámetros** (`ParametrosPanel.tsx` → `/api/parametros`, `/api/dias-especiales`, incluye **Horario de Colación** `colacion_activa`/`colacion_inicio`/`colacion_fin` y **Días Especiales** con jornada)
   - `correo` → **Correo (`carlos@tonwa.cl`)** (`CorreoPanel.tsx` → `/api/correo-estado`, `/api/correos-recibidos`, redactor vía Resend, botón **Responder**, alertas y **Bandeja de Entrada** en D1)

### 21 Tablas en Cloudflare D1 (`tonwa-gym-db`) y 38 APIs
- **Tablas D1 (21):** `alumnos`, `turnos`, `asistencias`, `usuarios`, `parametros`, `dias_especiales`, `espacios`, `profesores_horarios`, `reservas_espacios`, `auditoria`, `centros_costo`, `disciplinas`, `turnos_laborales`, `pendientes_turno`, `bitacora_incidentes`, `roles_permisos`, `correos_recibidos`, `responsables`, `mantenimientos`, `inventario_items`, `inventario_movimientos`.
  - *Nota de esquema:* `lib/schema.ts` declara 17 tablas Drizzle; las 4 más recientes (`correos_recibidos`, `mantenimientos`, `inventario_items`, `inventario_movimientos`) operan con SQL parametrizado directo sobre `env.DB`.
- **Rutas API adicionales en `app/api/`:** `/api/auth/login`, `/api/auth/logout`, `/api/auth/status`, `/api/auth/register` (stub), `/api/alumnos/validate-rut`, `/api/alumnos/[rut]`, `/api/asistentes/[id]`, `/api/bitacora/[id]`, `/api/calendario/[id]`, `/api/dias-especiales/[id]`, `/api/espacios`, `/api/espacios/[id]`, `/api/turnos-laborales/[id]`, `/api/usuarios/[id]`, `/api/reservas` (legacy, usar `/api/reservas-espacios`), `/api/debug/env` *(pendiente de proteger o retirar antes de auditoría de seguridad)*.
- **Scripts QA en el repo:** `qa/scripts/` (`run-e2e.sh`, `run-api.sh`, `run-production.sh`).
- **Nota sobre `/panelesvarios`:** carpeta experimental untracked (`app/panelesvarios/page.tsx`) con fetch a `localhost:3000`; no forma parte del flujo productivo de `gym.tonwa.cl`.

---

## 5. Modelo de Orquestación Multiagente (Protocolo Diario del Orchestrator)

### Roles y Ruteo de Modelos (Quota-Aware)
- **Orquestador Principal:** diseña arquitectura, define contratos de API (`snake_case`), coordina subagentes reales y consolida evidencia. Coordina migraciones D1 remotas, despliegues y certificación solo después de autorización explícita; sin ella, completa la validación local y deja producción pendiente.
- **Subagentes constructores en paralelo (modelo elegido por rol, riesgo y disponibilidad; no hay modelo predeterminado):**
  - **Agente Backend & D1:** crea migración SQL idempotente (`migrations/00XX_*.sql`), valida en `sqlite3 :memory:` ejecutándola 2 veces, implementa endpoints `app/api/**` con `withApi` + `requireSession` + `registrarAuditoria` + fallback local, y pasa `eslint` + `tsc --noEmit`.
  - **Agente Frontend & UI:** registra módulo en `lib/permisos.ts`, `lib/roles-permisos.ts`, `Sidebar.tsx` y `DashboardPage.tsx`, construye componentes con estándar `zinc` + `emerald` (SVGs 16px, light/dark, `tabular-nums`), y pasa `eslint` + `tsc --noEmit`.
- **Subagente auditor independiente (solo lectura):** contrasta docs, contratos, migraciones, rutas y permisos contra el código real antes de cerrar tareas críticas. Cuando sea posible, usa modelo distinto del implementador y registra el modelo efectivo o que no se expone.
- **Agente / Gate Verificador (Chrome Real):** tras un `wrangler deploy` autorizado + `sleep 5`, corre la auditoría real en Chromium (`audit_gym.mjs`) exigiendo **`Console/Page/UI Errors: 0`** y **`Network Errors (>=400): 0`** en todas las vistas.

### Principios Operativos Diarios
- **Evidencia antes que suposiciones:** nunca validar una hipótesis ni declarar "listo" sin correr el comando real (D1, `curl`, `eslint`, `vite build`, Chrome real).
- **Higiene de contexto:** agrupar comandos en un solo `run_command`, leer rangos acotados de líneas y delegar exploraciones amplias a `research` (`flash`).
- **Seguridad Git:** `git commit` local tras verificación en verde; **nunca `git push`** sin confirmación explícita del usuario.

### Flujo Paso a Paso por Requerimiento
1. **Clasificación y Diseño Breve:** dividir requerimientos grandes en Fases y acordar contrato exacto de API antes de lanzar agentes.
2. **Ejecución en Paralelo:** lanzar Backend/D1 + Frontend/UI simultáneamente sin mezclar archivos ni responsabilidades.
3. **Integración y validación local:** validar la migración de forma local, compilar con `NODE_ENV=production` y ejecutar los checks disponibles. Migración D1 remota y `wrangler deploy` requieren autorización explícita por acción.
4. **Certificación y cierre:** la auditoría Chrome de producción (`18/18` vistas, `0` errores) se ejecuta después de un deploy autorizado. El commit local sigue la política de autorización de `AGENTS.md`.

---

## 6. Comandos Canónicos de Operación (Copiar y Ejecutar)

### 6.1 Aplicar una migración D1 remota
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl
npx wrangler d1 execute tonwa-gym-db --remote --yes --file=migrations/00XX_nombre.sql
```

### 6.2 Compilar y desplegar `tonwa-gym` (`https://gym.tonwa.cl/`)
> **CRÍTICO:** Siempre usar `NODE_ENV=production` para evitar que `.env.local` inyecte `jsxDEV` y cause HTTP 500 en producción.
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl && \
NODE_ENV=production npx vite build --mode production && \
rm -rf dist-cf && cp -r .cloudflare/output/v1/workers/default dist-cf && \
rm -rf .cloudflare/output && npx wrangler deploy
```

### 6.3 Desplegar Email Worker (`tonwa-email-worker`)
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/email-worker && \
npx --prefix /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl wrangler deploy
```

### 6.4 Desplegar Landing (`https://tonwa.cl/`)
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/landing && \
npx --prefix /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl wrangler deploy
```

### 6.5 Cargar o rotar un secreto en Cloudflare Workers
```bash
cd /Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl
npx wrangler secret put RESEND_API_KEY
```

### 6.6 Auditoría en Chrome Real (Playwright / Chromium)
El script de auditoría recorre el login y las **18 vistas** de `https://gym.tonwa.cl/` verificando `Console/Page/UI Errors: 0` y `Network Errors (>=400): 0`:
- Ruta actual del script de verificación: `/Users/carlos.diaz/.gemini/antigravity-cli/brain/abc85c21-0a57-4b17-b2fb-5e1d2916a140/scratch/audit_gym.mjs`
- Ejecución: `node /Users/carlos.diaz/.gemini/antigravity-cli/brain/abc85c21-0a57-4b17-b2fb-5e1d2916a140/scratch/audit_gym.mjs`

---

## 7. Trampas Conocidas y Soluciones Ya Aplicadas (No Repetir)

1. **`jsxDEV is not a function` (HTTP 500 en `/`):** ocurre si `vite build` corre con `NODE_ENV=development` (leído desde `.env.local`). **Solución:** anteponer siempre `NODE_ENV=production`.
2. **Truncado de `#` en `.env.local`:** contraseñas con `#` deben ir entre comillas dobles (`ADMIN_PASSWORD="..."`).
3. **Errores TS preexistentes no bloqueantes:** `.next/types/validator.ts`, `components/LayoutV2.tsx` y `qa/tests/reservations/reservation-tests.spec.ts` no bloquean `vite build --mode production` (y `app/page.tsx` NO usa `LayoutV2`).
4. **Propagación de assets en Cloudflare:** esperar 4–5 segundos tras `wrangler deploy` antes de correr la auditoría en Chrome para evitar 404 transitorios en chunks recién subidos.
5. **Cloudflare Web Analytics (`beacon.min.js — ERR_BLOCKED_BY_CLIENT`):** no es un error de la app; es el bloqueador de anuncios del navegador local bloqueando Cloudflare Analytics.
6. **Zsh globbing en rutas dinámicas de Next.js:** al hacer `git add` de archivos con `[id]`, encerrar la ruta entre comillas simples (`'app/api/reservas-espacios/[id]/route.ts'`).

---

## 8. Estado Actual Verificado
- **Producción:** `https://gym.tonwa.cl/` — Worker `tonwa-gym`, versión `db96c02c-c7cc-4072-8610-e9d137aca387`.
- **Auditoría Chrome real:** **18/18 vistas**, **`0` errores de consola/JS/UI**, **`0` errores de red (`>= 400`)**.
- **Git local (`tonwa_cl/`):** rama `main`, commit `b64fd20` (pendiente `git push` solo cuando el usuario lo autorice).
