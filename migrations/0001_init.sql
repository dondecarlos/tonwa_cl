-- Sala de Máquinas — Cloudflare D1 Schema & Seed Data
-- Alineado con REQUERIMIENTO_COMPLETO_PRODUCCION.md §2.3

-- Tabla: alumnos
CREATE TABLE IF NOT EXISTS alumnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rut TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  edad INTEGER NOT NULL CHECK (edad > 15),
  estado TEXT DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME
);
CREATE INDEX IF NOT EXISTS idx_alumnos_rut ON alumnos(rut);

-- Tabla: turnos
CREATE TABLE IF NOT EXISTS turnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha DATE NOT NULL,
  horaInicio TEXT NOT NULL, -- HH:MM
  horaFin TEXT NOT NULL,    -- HH:MM
  capacidadMax INTEGER DEFAULT 25,
  capacidadActual INTEGER DEFAULT 0,
  estado TEXT DEFAULT 'abierto' CHECK (estado IN ('abierto', 'lleno', 'cerrado')),
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_turnos_fecha ON turnos(fecha);

-- Tabla: asistencias
CREATE TABLE IF NOT EXISTS asistencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alumnoId INTEGER NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  turnoId INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
  estado TEXT DEFAULT 'presente' CHECK (estado IN ('presente', 'ausente', 'cancelado')),
  entrada DATETIME,
  salida DATETIME,
  notas TEXT,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME
);
CREATE INDEX IF NOT EXISTS idx_asistencias_alumno ON asistencias(alumnoId);
CREATE INDEX IF NOT EXISTS idx_asistencias_turno ON asistencias(turnoId);
CREATE INDEX IF NOT EXISTS idx_asistencias_fecha ON asistencias(entrada);

-- Seed Data (Demo, idempotente)
INSERT OR IGNORE INTO alumnos (rut, nombre, edad, estado) VALUES
  ('12345678-9', 'Juan Pérez', 20, 'activo'),
  ('11111111-1', 'María García', 22, 'activo'),
  ('22222222-2', 'Carlos López', 19, 'activo');

INSERT OR IGNORE INTO turnos (fecha, horaInicio, horaFin, capacidadMax, capacidadActual, estado)
SELECT DATE('now'), '07:00', '08:00', 25, 3, 'abierto'
WHERE NOT EXISTS (
  SELECT 1 FROM turnos WHERE fecha = DATE('now') AND horaInicio = '07:00'
);

INSERT OR IGNORE INTO turnos (fecha, horaInicio, horaFin, capacidadMax, capacidadActual, estado)
SELECT DATE('now'), '08:00', '09:00', 25, 0, 'abierto'
WHERE NOT EXISTS (
  SELECT 1 FROM turnos WHERE fecha = DATE('now') AND horaInicio = '08:00'
);

INSERT OR IGNORE INTO asistencias (alumnoId, turnoId, estado, entrada)
SELECT a.id, t.id, 'presente', DATETIME('now')
FROM alumnos a
JOIN turnos t ON t.fecha = DATE('now') AND t.horaInicio = '07:00'
WHERE a.rut IN ('12345678-9', '11111111-1', '22222222-2')
  AND NOT EXISTS (
    SELECT 1 FROM asistencias ex
    WHERE ex.alumnoId = a.id AND ex.turnoId = t.id
  );
