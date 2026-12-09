# Architecture Discovery - TONWA GYM

## Project Overview
TONWA GYM is a fitness center management system built with **Next.js 14** and deployed to **Cloudflare Workers**. The source code is located at `/Users/carlos.diaz/Sentra/ABC/Tonwa/tonwa-cl/tonwa_cl/`.

## Technologies Stack

### Frontend
- **Next.js 14** with App Router (`app/` directory)
- **React 18** with TypeScript
- **Tailwind CSS** for styling
- **Playwright** for E2E testing (already configured)
- vite for tooling

### Backend / Runtime
- **Cloudflare Workers** runtime (Vinext/next-config-cloudflare)
- **D1 SQLite database** via Drizzle ORM
- API routes in `app/api/` directory

### Key Dependencies
- `drizzle-orm` - ORM for SQLite
- `@cloudflare/workers-types` - Cloudflare Types
- `hono` or similar for API handling
- `postcss`, `tailwindcss` for styling

## Database Structure (SQLite - Drizzle Schema)

### Core Tables

| Table | Key Fields | Description |
|-------|-----------|-------------|
| `usuarios` | id, usuario, nombre, password_hash, rol, activo, created_at | User accounts with RBAC roles |
| `espacios` | id, nombre, tipo, capacidad_default, activo, created_at | Physical spaces/resources ( courts, gym, rooms ) |
| `reservas_espacios` | id, espacio_id, fecha, hora_inicio, hora_fin, solicitante, rut, tipo_uso, estado, notas | Resource reservations |
| `dias_especiales` | id, fecha, tipo, jornada, motivo | Special dates (holidays, maintenance) |
| `parametros` | id, clave, valor, descripcion | Configuration parameters |
| `profesores_horarios` | id, espacio_id, profesor_nombre, dia_semana, hora_inicio, hora_fin | Teacher schedules |
| `alumnos` | id, rut, nombre, edad, estado | Student records |
| `turnos` | id, fecha, horaInicio, horaFin, capacidadMax, capacidadActual | Turnos/sessions |
| `asistencias` | id, alumnoId, turnoId, estado, entrada, salida | Attendance tracking |

### Role-Based Access Control (RBAC)

**Roles** (from `lib/auth.ts`):
- `administrador` - Full access, can manage users, spaces, reservations
- `digitador` - Can create/delete reservations, manage users
- `usuario` - Standard user, limited read access

**Role Permissions** (from component analysis):
- `administrador`: Can create/delete users, manage espacios, configure parameters, delete any reservation
- `digitador`: Can create/delete own reservations, cannot delete admin reservations, manage users partially
- `usuario`: Can only create reservations, read-only on most operations

### Authentication System

**Session-based** with HMAC-signed tokens:
- Login: `/api/auth/login` - verifies credentials against admin config
- Token: HMAC-SHA256 signed JWT-like token
- Duration: 8 hours (SESSION_DURATION_SECONDS)
- Cookie: `auth-token`
- Verification: Constant-time comparison to prevent timing attacks

**Admin Credentials** (from environment):
- `ADMIN_USER` / `ADMIN_PASSWORD`
- Stored in Cloudflare env or `.env.local`
- Passwords hashed with SHA-256

### API Endpoints (Route Handlers)

| Path | Methods | Description |
|------|---------|-------------|
| `/api/auth/login` | POST | Authenticate and create session |
| `/api/auth/logout` | POST | Invalidate session |
| `/api/auth/status` | GET | Check authentication status |
| `/api/usuarios` | GET, POST, PUT, DELETE | User management |
| `/api/espacios` | GET | List available spaces |
| `/api/reservas-espacios` | GET (filtered), POST | Create/query reservations |
| `/api/reservas-espacios/[id]` | DELETE | Cancel reservation |
| `/api/parametros` | GET, PUT | Configuration management |
| `/api/dias-especiales` | GET, POST | Special date management |

### Configuration

**Default Parameters** (`lib/parametros.ts`):
- `capacidad_maxima`: 25 (max attendees per turn)
- `hora_apertura`: 07:00
- `hora_cierre`: 22:00
- `duracion_turno_min`: 60 (minutes)
- `cierre_anticipado_min`: 10

### Public vs Private Routes

**Public** (accessible without auth):
- `/` - Landing page
- `/api/auth/status` - Auth check (no auth required)
- `/api/auth/login` - Login form

**Private** (require valid session):
- `/app` - Main application dashboard
- `/api/usuarios*` - User management (admin/digitador only)
- `/api/reservas-espacios*` - Reservation operations
- `/api/espacios` - Space listing (authenticated users)

## System Flows

### Authentication Flow
1. User navigates to `/`
2. Login form displayed
3. Credentials sent to `/api/auth/login`
4. If valid, HMAC-signed session token set in cookie
5. Token verified on subsequent requests via `getSessionUserFromRequest`
6. Session expires after 8 hours

### Reservation Flow
1. User selects space, date, and time range
2. Form validation: inicio < fin, space exists
3. POST to `/api/reservas-espacios` with reservation data
4. Backend checks for overlapping reservations
5. If conflict: return 409 with error message
6. If valid: create reservation, return 201
7. UI refreshes to show updated reservation list

### RBAC Enforcement
1. Session token contains `rol` payload
2. Each API route checks role before operation
3. Frontend disables/hides buttons based on role
4. **Backend must reject unauthorized operations** (frontend hiding is not security)

## Known Limitations (from code review)

1. **API routes marked "TODO: implementar DB"** - Several endpoints have placeholder implementations:
   - `/api/reservas/route.ts` - GET/POST without DB persistence
   - Some endpoints rely on memory store for testing

2. **Overlap validation** - The frontend (`ReservasPanel.tsx`) has client-side validation (`horaInicio >= horaFin`), but backend overlap checking needs verification.

3. **Concurrency** - No explicit locking mechanism visible in current code; relies on DB constraints or application-level checks.

4. **Password hashing** - Uses SHA-256 without salt in memory store; production should use proper bcrypt/argon2.

5. **Session security** - HMAC-based tokens are secure if secret is protected, but token revocation mechanism not evident.

## Entry Points

- **Local development**: `http://localhost:3000/`
- **Production**: `https://gym.tonwa.cl/`
- **Admin credentials**: From `ADMIN_USER` / `ADMIN_PASSWORD` env vars
- **Default test users** (memory store):
  - `digitador` / `Digitador Sala` (password hash in DB)
  - `usuario` / `Usuario Consulta` (password hash in DB)