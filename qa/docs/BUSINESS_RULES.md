# Business Rules - TONWA GYM

## Overview
All documented business rules discovered from code analysis and API behavior.

## Reservation Rules

### Rule RF-1: Session Duration
- **Source**: `lib/auth.ts` line 19
- **Duration**: 8 hours (SESSION_DURATION_SECONDS = 8 * 60 * 60)
- **Behavior**: Session tokens valid for 8 hours from creation
- **Test**: Session expires after 8 hours of inactivity/activity

### Rule RF-2: Time Range Validation
- **Source**: `ReservasPanel.tsx` line 184-186
- **Validation**: `horaInicio >= horaFin` → error
- **Message**: "La hora de inicio debe ser anterior a la hora de fin."
- **Test**: Cannot create reservation with start time >= end time

### Rule RF-3: Overlap Conflict Detection
- **Source**: `ReservasPanel.tsx` line 211-212
- **Condition**: Returns 409 conflict when overlapping
- **Message**: "Conflicto de horario: el espacio ya está reservado en ese bloque."
- **Test**: Cannot book same space overlapping existing reservation

### Rule RF-4: Overlap Algorithm
- **Source**: Derived from code and prompt specification
- **General rule for intervals with exclusive end**:
  ```
  inicio_existente < termino_nuevo AND inicio_nuevo < termino_existente
  ```
- **Test cases** (from prompt specification):
  | Existing | New | Result |
  |----------|-----|--------|
  | 08:00-09:00 | 07:00-08:00 | Permitida |
  | 08:00-09:00 | 07:30-08:30 | Rechazada |
  | 08:00-09:00 | 08:00-09:00 | Rechazada |
  | 08:00-09:00 | 08:15-08:45 | Rechazada |
  | 08:00-09:00 | 08:30-09:56 | Rechazada |
  | 08:00-09:00 | 07:00-10:00 | Rechazada |
  | 08:00-09:00 | 09:00-10:00 | Permitida |
  | 08:00-09:00 | 09:30-10:30 | Permitida |

### Rule RF-5: Default Reservation State
- **Source**: `schema.ts` line 95, `ReservasPanel.tsx` line 202
- **Default**: `estado: 'confirmada'`
- **Behavior**: New reservations are confirmed immediately
- **Test**: New reservations appear with 'confirmada' status

### Rule RF-6: Space Capacity
- **Source**: `ReservasPanel.tsx` line 291-293, `schema.ts` line 69
- **Field**: `capacidad_default` per space
- **Behavior**: Each space has maximum capacity
- **Test**: Reservation cannot exceed space capacity

### Rule RF-7: RUT Format (optional)
- **Source**: `ReservasPanel.tsx` line 393-394
- **Format**: `12.345.678-9` (with dots and hyphen)
- **Storage**: Without dots/hyphens in database (schema validates unique RUT)
- **Test**: Can enter RUT with or without format, system normalizes

### Rule RF-8: Tipo de Uso Options
- **Source**: `ReservasPanel.tsx` lines 41-47
- **Options**:
  - `entrenamiento` - Training
  - `partido` - Partido / Vóleibol
  - `clase_dirigida` - Clase Dirigida
  - `evento` - Evento / Torneo
  - `mantenimiento` - Mantenimiento

## User Management Rules

### Rule UM-1: Username Uniqueness
- **Source**: `users.ts` line 133, `schema.ts` line 40
- **Validation**: `usuario` must be unique (case-insensitive, trimmed)
- **Behavior**: Cannot create user with duplicate username
- **Test**: Create user with existing username → error

### Rule UM-2: Password Requirements
- **Source**: `UsuariosPanel.tsx` line 224-225
- **Minimum**: 6 characters
- **Behavior**: Password field requires minLength=6
- **Test**: Password < 6 characters → error on creation

### Rule UM-3: Role Assignment
- **Source**: `UsuariosPanel.tsx` lines 237-246, `auth.ts` lines 21-26
- **Valid roles**: `usuario`, `digitador`, `administrador`
- **Behavior**: Role must be one of the three valid values
- **Test**: Invalid role → error or default assignment

### Rule UM-4: User Active Status
- **Source**: `users.ts` line 44, `UsuariosPanel.tsx` lines 36-37, 111
- **Field**: `activo` (integer, 1=active, 0=inactive)
- **Default**: 1 (new users are active)
- **Test**: Can toggle active/inactive status

### Rule UM-5: Case-Insensitive Username
- **Source**: `users.ts` line 71-72
- **Behavior**: `buscarUsuarioPorUsername` trims and lowercases before search
- **Test**: Username "Admin" and "admin" refer to same user

## Configuration Rules

### Rule CF-1: Default Parameters
- **Source**: `parametros.ts` lines 22-32
- **Defaults applied when table empty**:
  - `capacidad_maxima`: 25
  - `hora_apertura`: 07:00
  - `hora_cierre`: 22:00
  - `duracion_turno_min`: 60
  - `cierre_anticipado_min`: 10 (legacy parameter; attendance admission no longer uses it)

### Rule CF-2: Parameter Update Propagation
- **Source**: `parametros.ts` lines 159-220
- **When `capacidad_maxima` updates**:
  - Propagates to today's turnos
  - Updates capacidadMax field
  - Recalculates estado (abierto/lleno/cerrado)
  - Respects existing capacity counts

### Rule CF-3: Horario Configuration
- **Source**: `parametros.ts` lines 123-157
- **Fields affected**:
  - `horaApertura` → opens system at this time
  - `horaCierre` → closes system at this time
  - `duracionTurnoMin` → session length
  - `cierreAnticipadoMin` → legacy setting; not used to determine attendance admission

### Rule TS-2: Attendance Admission Windows
- Current-turn admission closes when capacity is full or 15 minutes after the turn starts, whichever comes first.
- Admission to the next scheduled turn opens 15 minutes before that turn starts.
- The next-turn request is accepted only for the immediately following configured slot; the server checks the window using `America/Santiago`.
- The rule follows configured turn durations, including 30, 60, and 120 minutes.

## Turn/Session Rules

### Rule TS-1: Turn Creation
- **Source**: `db-local.ts` line 282-376, `obtenerOCrearTurnoActual`
- **Behavior**: One turn per day with horaInicio from config
- **If no existing turn**: Creates new turn with configured start time
- **If turn exists**: Returns existing turn record
- **Test**: Creating turn for same day returns same ID

### Rule TS-2: Turn Closure
- **Source**: `db-local.ts` line 200-241, `cerrarTurnosVencidos`
- **Close turns from previous days**: Automatically marked 'cerrado'
- **Close turns from today**: If `horaFin <= horaActual`, mark 'cerrado'
- **Business hour check**: Turns only open between `horaApertura` and `horaCierre`

### Rule TS-3: Capacity Tracking
- **Source**: `db-local.ts` line 460-530, `contarPresentesEnTurno`
- **`capacidadActual`**: Counts present attendees
- **`estado`**: 'abierto' if capacity not reached, 'lleno' if reached
- **Update**: Automatically updated on attendance registration/cancellation

## Special Date Rules

### Rule SD-1: Special Date Types
- **Source**: `schema.ts` line 59, `parametros.ts` lines 22-32
- **Tipo values**:
  - `mantenimiento` - Facility closed
  - `cerrado` - General closure
  - `feriado` - Holiday (no activity)
  - `actividad` - Special activity day

### Rule SD-2: Jornada Types
- **Source**: `schema.ts` line 60, `parametros.ts` lines 22-32
- **Jornada values**:
  - `dia_completo` - Full day
  - `manana` - Morning session
  - `tarde` - Afternoon session

### Rule SD-3: Special Date Effect
- **Behavior**: Affects turn/reservation availability
- **Implementation**: Likely prevents turn creation or marks as closed
- **Test**: Special date "mantenimiento" prevents normal operations

## Attendance Rules

### Rule AT-1: Attendance Registration
- **Source**: `db-local.ts` line 465-530, `registrarAsistencia`
- **Behavior**: Registers student attendance for a turn
- **Updates**: `turnos.capacidadActual` incremented
- **Estado**: Defaults to 'presente'
- **Test**: Attendance recorded, capacity updated

### Rule AT-2: Attendance Cancellation
- **Source**: `db-local.ts` line 637-678, `eliminarAsistencia`
- **Behavior**: Removes attendance record
- **Updates**: `turnos.capacidadActual` decremented
- **Test**: Canceling attendance reduces capacity count

### Rule AT-3: Attendance Requires an Available Space
- **Source**: `app/api/asistentes/route.ts` POST and `lib/espacios.ts` `obtenerEspacioPorId`
- **Behavior**: Before creating an attendance, the server re-reads the selected space and rejects it if it is inactive, under maintenance, or out of service.
- **UI**: The dashboard and quick-entry form show the room status and prevent submission; time-closed turns remain separately marked as `Cerrado`.
- **Test**: A stale client cannot register into a space whose operational state changed after the page loaded.

## Data Integrity Rules

### Rule DI-1: RUT Uniqueness
- **Source**: `schema.ts` line 7, `users.ts` line 70-77
- **Field**: `rut` in `alumnos` table is unique
- **Format**: Stored without dots/hyphens (e.g., `123456785`)
- **Test**: Duplicate RUT → error on creation

### Rule DI-2: Reservation-User Association
- **Source**: `reservasEspacios` schema, `ReservasPanel` form
- **Field**: `solicitante` links reservation to user
- **Optional**: `rut` field for identifier
- **Test**: Reservation always has valid solicitante

### Rule DI-3: Soft Delete Pattern
- **Source**: `users.ts` `activo` field, not physical deletion in many cases
- **Behavior**: Users marked inactive (`activo: 0`) rather than deleted
- **Test**: Deleted users may remain in DB with activo=0

## Summary of Business Rules Priority

| Priority | Rule ID | Rule Name | Criticality |
|----------|---------|-----------|-------------|
| P0 | RF-2, RF-3 | Time validation, overlap conflict | Critical - prevents double-booking |
| P0 | UM-1 | Username uniqueness | Critical - identity management |
| P1 | RF-1 | Session duration 8h | High - security/safety |
| P1 | CF-1 | Default parameters | High - system configuration |
| P2 | RF-8 | Tipo de uso options | Medium - data categorization |
| P2 | UM-3 | Role assignment | Medium - access control |
| P3 | TS-2 | Turn closure logic | Medium - scheduling |
| P3 | SD-1, SD-2 | Special date types | Low - calendar management |
| P4 | DI-1 | RUT uniqueness | Low - data integrity |
