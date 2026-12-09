# API Inventory - TONWA GYM

## Overview
Complete listing of all API endpoints discovered in the TONWA GYM application.

## Authentication Endpoints

### POST /api/auth/login
**Description**: Authenticate user and create session token
**Request Body**:
```json
{
  "usuario": "string",
  "password": "string"
}
```
**Response (200)**:
```json
{
  "token": "base64url(HMAC_payload).signature",
  "user": {
    "usuario": "admin",
    "nombre": "Administrador",
    "rol": "administrador"
  }
}
```
**Response (401)**:
```json
{
  "error": "Credenciales inválidas"
}
```

**Security**: 
- Constant-time password comparison
- SHA-256 password hashing (or plaintext comparison if not hashed)
- HMAC-signed tokens

### POST /api/auth/logout
**Description**: Invalidate current session
**Response**: 200 OK

### GET /api/auth/status
**Description**: Check authentication status
**Response (200)**:
```json
{
  "authenticated": true,
  "user": { "usuario": "...", "rol": "..." }
}
```
**Response (401)**:
```json
{
  "authenticated": false
}
```

## User Management Endpoints

### GET /api/usuarios
**Description**: List all users
**Query Parameters**: None required
**Response (200)**:
```json
{
  "usuarios": [
    {
      "id": number,
      "usuario": "string",
      "nombre": "string",
      "rol": "usuario" | "digitador" | "administrador",
      "activo": number (0|1),
      "created_at": "string | null"
    }
  ]
}
```

### POST /api/usuarios
**Description**: Create new user
**Request Body**:
```json
{
  "usuario": "string",
  "nombre": "string",
  "password": "string",
  "rol": "usuario" | "digitador" | "administrador"
}
```
**Response (201)**:
```json
{
  "id": number,
  "usuario": "string",
  "nombre": "string",
  "rol": "usuario" | "digitador" | "administrador",
  "activo": 1
}
```
**Response (400)**:
```json
{
  "error": "Validation error message"
}
```

### PUT /api/usuarios/[id]
**Description**: Update user by ID
**Request Body** (partial allowed):
```json
{
  "nombre": "string",
  "rol": "usuario" | "digitador" | "administrador",
  "activo": 0 | 1,
  "password": "string" (optional, empty to keep current)
}
```

### DELETE /api/usuarios/[id]
**Description**: Delete user by ID
**Response (200)**:
```json
{
  "success": true
}
```

## Space/Resource Endpoints

### GET /api/espacios
**Description**: List all available spaces
**Response (200)**:
```json
{
  "espacios": [
    {
      "id": number,
      "nombre": "string",
      "tipo": "gimnasio" | "sala_maquinas" | "cancha_voleibol" | "otro",
      "capacidad_default": number,
      "activo": number (0|1)
    }
  ]
}
```

## Reservation Endpoints

### GET /api/reservas-espacios
**Description**: List reservations with optional filters
**Query Parameters**:
- `asistenteId`: Filter by assistant ID
- `fecha`: Filter by date (YYYY-MM-DD)

**Response (200)**:
```json
{
  "reservas": [
    {
      "id": number,
      "espacio_id": number,
      "espacio_nombre": "string",
      "fecha": "string (YYYY-MM-DD)",
      "hora_inicio": "string (HH:mm)",
      "hora_fin": "string (HH:mm)",
      "solicitante": "string",
      "rut": "string | null",
      "tipo_uso": "entrenamiento" | "partido" | "clase_dirigida" | "evento" | "mantenimiento",
      "estado": "confirmada" | "pendiente" | "cancelada",
      "notas": "string | null",
      "created_at": "string | null"
    }
  ],
  "filters": { "asistenteId": "...", "fecha": "..." },
  "message": "string"
}
```

### POST /api/reservas-espacios
**Description**: Create new reservation
**Request Body**:
```json
{
  "asistenteId": number,
  "fecha": "string (YYYY-MM-DD)",
  "hora": "string (HH:mm)",  // Note: schema uses 'hora' but code uses 'hora_inicio'
  "duracion": number (optional, default 60),
  "descripcion": "string (optional)"
}
```
**Response (201)**:
```json
{
  "reserva": {
    "id": number,
    "asistenteId": number,
    "fecha": "string",
    "hora": "string",
    "duracion": number,
    "descripcion": "string | null",
    "estado": "pendiente"
  },
  "message": "Reserva creada"
}
```
**Response (400)**:
```json
{
  "error": "AistenteId, fecha y hora requeridos"
```

### DELETE /api/reservas-espacios/[id]
**Description**: Cancel/delete reservation
**Response (200)**:
```json
{
  "success": true
}
```
**Response (403/404)**:
```json
{
  "error": "No se pudo cancelar la reserva"  
}
```

## Configuration Endpoints

### GET /api/parametros
**Description**: List all configuration parameters
**Response (200)**:
```json
{
  "parametros": [
    {
      "id": number,
      "clave": "string",
      "valor": "string",
      "descripcion": "string | null",
      "updated_at": "string | null"
    }
  ]
}
```

### PUT /api/parametros
**Description**: Update configuration parameters
**Request Body**:
```json
{
  "clave": "string",
  "valor": "string"
}
```

## Special Dates Endpoint

### GET /api/dias-especiales
**Description**: List special dates
**Response (200)**:
```json
{
  "dias_especiales": [
    {
      "id": number,
      "fecha": "string (YYYY-MM-DD)",
      "tipo": "mantenimiento" | "cerrado" | "feriado" | "actividad",
      "jornada": "dia_completo" | "manana" | "tarde",
      "motivo": "string",
      "created_at": "string | null"
    }
  ]
}
```

### POST /api/dias-especiales
**Description**: Create special date
**Request Body**:
```json
{
  "fecha": "string (YYYY-MM-DD)",
  "tipo": "mantenimiento" | "cerrado" | "feriado" | "actividad",
  "jornada": "dia_completo" | "manana" | "tarde",
  "motivo": "string"
}
```

## Database Schema Endpoints (Informational)

These endpoints reflect the underlying Drizzle schema:

| Table | Primary Key | Key Columns |
|-------|------------|-------------|
| `usuarios` | id (autoincrement) | usuario (unique), rol, activo |
| `espacios` | id (autoincrement) | nombre (unique), tipo, capacidad_default, activo |
| `reservas_espacios` | id (autoincrement) | espacio_id (FK), fecha, hora_inicio, hora_fin, solicitante, rut (opt), tipo_uso, estado |
| `dias_especiales` | id (autoincrement) | fecha (unique), tipo, jornada, motivo |
| `parametros` | id (autoincrement) | clave (unique), valor, descripcion |
| `turnos` | id (autoincrement) | fecha, horaInicio, horaFin, capacidadMax, capacidadActual, estado |
| `alumnos` | id (autoincrement) | rut (unique), nombre, edad, estado |
| `asistencias` | id (autoincrement) | alumnoId (FK), turnoId (FK), estado, entrada, salida |
| `profesores_horarios` | id (autoincrement) | espacio_id (FK), profesor_nombre, dia_semana, hora_inicio, hora_fin |

## Notes on API Status

⚠️ **Several endpoints are partially implemented** (marked "TODO" in source):
- `/api/reservas/route.ts` - GET/POST without DB persistence, returns placeholder data
- Some endpoints rely on memory store for testing purposes
- Full database integration needed for production readiness

⚠️ **Authentication required** on most endpoints - verified via session cookie `auth-token`

⚠️ **Role-based access** - admin/digitador endpoints differ from usuario endpoints