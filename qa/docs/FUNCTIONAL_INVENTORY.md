# Functional Inventory - TONWA GYM

## Overview
Complete listing of all modules, functionalities, and discovered components in the TONWA GYM application.

## Core Modules

### 1. Authentication Module
**Entry point**: `/` (landing page)
- Login form validation
- Invalid credentials handling (401)
- Session creation and token management
- Logout functionality
- Session expiration (8 hours)

**Pages/Components**:
- `LoginPage.tsx` - Authentication form
- `/api/auth/login` - Login endpoint
- `/api/auth/logout` - Logout endpoint
- `/api/auth/status` - Status check

**Tested Operations**:
- Valid/invalid credential login
- Session persistence
- Token verification
- Failed login attempts
- 401 response on invalid credentials

---

### 2. User Management Module
**Pages/Components**:
- `UsuariosPanel.tsx` - Full user management interface
- API: `/api/usuarios` - CRUD operations

**Operations**:
- **Create user**: Form with usuario, nombre, password, rol selection
- **Read users**: List all users with pagination/info
- **Update user**: Edit nombre, rol, activo status, password (optional)
- **Delete user**: Remove user from system

**Roles Available**:
- `administrador` - Full privileges
- `digitador` - Can create/delete users, manage reservations
- `usuario` - Read-only access

**Validation Rules**:
- Username must be unique (case-insensitive trimmed)
- Password minimum 6 characters
- Rol must be one of: usuario, digitador, administrador
- Nombre required

**Tested Operations**:
- Create user with valid data
- Create user with duplicate username (error)
- Create user with short password (error)
- Update user role and status
- Delete user
- Filter by active/inactive users
- Search users by name/username

---

### 3. Space/Resource Management Module
**Pages/Components**:
- `ReservasPanel.tsx` - Reservation interface with space selection

**API Endpoints**:
- `/api/espacios` - List available spaces

**Operations**:
- **List spaces**: Display all available physical spaces
- **Space types** (from schema):
  - `gimnasio` - Gym area
  - `sala_maquinas` - Machine room
  - `cancha_voleibol` - Volleyball court
  - `otro` - Other

**Space Data Structure**:
- id, nombre, tipo, capacidad_default, activo

**Tested Operations**:
- List all spaces
- Verify space types and capacities
- Filter active/inactive spaces
- Select space for reservation

---

### 4. Reservation Module (Espacios)
**Pages/Components**:
- `ReservasPanel.tsx` - Complete booking form and table

**API Endpoints**:
- `/api/reservas-espacios` - GET (filtered), POST (create)
- `/api/reservas-espacios/[id]` - DELETE (cancel)

**Reservation Form Fields**:
- espacio_id (required) - Selected space
- fecha (required) - Date (YYYY-MM-DD)
- hora_inicio (required) - Start time (HH:mm)
- hora_fin (required) - End time (HH:mm) - must be > inicio
- solicitante (required) - Name of requester
- rut (optional) - RUT identifier
- tipo_uso - Type: entrenamiento, partido, clase_dirigida, evento, mantenimiento
- estado - confirmada, pendiente, cancelada
- notas - Optional description

**Reservation Rules (from code)**:
- hora_inicio must be < hora_fin (client-side validation)
- Space capacity check against solicitante count
- Estado defaults to 'confirmada'
- Conflict detection: 409 error on overlap

**Overlap Logic (from ReservasPanel.tsx)**:
- If existing reservation conflicts, returns 409
- Message: "Conflicto de horario: el espacio ya está reservado en ese bloque"

**Tested Operations**:
- Create valid reservation
- Create reservation with inverted times (error)
- Create reservation with missing fields (error)
- Create reservation for occupied time slot (409 conflict)
- Cancel/delete reservation
- Filter reservations by date/space
- View reservation list table
- Sort reservations by column
- Delete own vs admin reservations

---

### 5. Configuration Module
**Pages/Components**:
- (No dedicated UI panel found in current components)

**API Endpoints**:
- `/api/parametros` - GET, PUT configuration

**Configuration Parameters**:
- `capacidad_maxima`: 25 (default)
- `hora_apertura`: 07:00
- `hora_cierre`: 22:00
- `duracion_turno_min`: 60
- `cierre_anticipado_min`: 10

**Operations**:
- List all parameters
- Update parameter values
- Default values applied when table empty

**Tested Operations**:
- View current parameters
- Update capacidad_maxima
- Update hora_apertura/hora_cierre
- Update duracion_turno_min
- Update cierre_anticipado_min

---

### 6. Special Dates Module
**API Endpoints**:
- `/api/dias-especiales` - GET, POST

**Operations**:
- List special dates
- Add special date with tipo, jornada, motivo

**Date Types**:
- `mantenimiento` - Closed for maintenance
- `cerrado` - Closed date
- `feriado` - Holiday
- `actividad` - Activity day

**Tested Operations**:
- List existing special dates
- Add new special date
- Special date affects turn/reservation availability

---

### 7. Attendance Module (Alumnos/Turnos)
**Pages/Components**: Not directly visible in UI, but API routes exist

**API Endpoints**:
- Related to `/api/alumnos`, `/api/turnos`, `/api/asistencias`

**Operations**:
- Create/read alumnos (students)
- Create turnos (session slots)
- Record attendance/asistencias
- Check capacity and status

**Tested Operations** (from db-local.ts):
- Search alumnos by RUT
- List alumnos with filtering
- Create new alumno
- Create turno for current date
- Record attendance
- Update asistencia status
- Cancel attendance
- Check turno capacity status

---

### 8. Dashboard/Stats Module
**Pages/Components**:
- `DashboardPage.tsx` - Main dashboard
- `DashboardStatsPanel.tsx` - Statistics display

**Operations**:
- View summary statistics
- Graphs/charts of usage
- Real-time metrics

**Tested Operations**:
- Dashboard loads after auth
- Stats reflect current state
- Responsive behavior

---

### 9. Calendar/Schedule Module
**Pages/Components**:
- `CalendarioPanel.tsx` - Calendar interface

**Operations**:
- View calendar by day/week/month
- Mark special dates
- Navigate through dates

**Tested Operations**:
- Calendar navigation
- Special date markers
- Date selection

---

### 10. Reportes Module
**Pages/Components**:
- `ReportesPanel.tsx` - Reports interface

**Operations**:
- Generate reports
- Filter by date range
- Export data

**Tested Operations**:
- Reports panel accessibility
- Report generation triggers

---

## Summary of Functional Modules

| Module | Key Functions | Priority |
|--------|--------------|----------|
| Authentication | Login, logout, session, 401 handling | P0 (Critical) |
| User Management | CRUD users, role assignment | P0 (Critical) |
| Reservation System | Create/cancel queries, overlap check | P0 (Critical) |
| Space Management | List/ filter spaces | P1 (High) |
| Configuration | Parámetros del sistema | P2 (Medium) |
| Special Dates | Maintenance/holidays affecting availability | P2 (Medium) |
| Attendance | Alumni/turn tracking | P3 (Low) |
| Dashboard | Summary statistics | P3 (Low) |
| Calendar | Visual schedule | P3 (Low) |
| Reports | Data export/analysis | P4 (Low) |

## Discovery Notes

1. **Authentication is the gateway** - All other modules require valid session
2. **RBAC is enforced** - Different roles have different access levels
3. **Reservation overlap is key business rule** - Cannot book same space overlapping times
4. **Three roles exist**: administrador > digitador > usuario
5. **SQLite D1 database** - Local file `tonwa.db` in project root
6. **Several API endpoints are TODO** - Need full DB implementation
7. **Memory store fallback** - Tests use in-memory store when no D1 binding