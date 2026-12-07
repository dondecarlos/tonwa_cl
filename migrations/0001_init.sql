-- Sala de Máquinas Schema

CREATE TABLE IF NOT EXISTS alumnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rut TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  edad INTEGER NOT NULL,
  estado TEXT DEFAULT 'activo',
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT
);

CREATE TABLE IF NOT EXISTS turnos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  horaInicio TEXT NOT NULL,
  horaFin TEXT NOT NULL,
  capacidadMax INTEGER DEFAULT 25,
  capacidadActual INTEGER DEFAULT 0,
  estado TEXT DEFAULT 'abierto',
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS asistencias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alumnoId INTEGER NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  turnoId INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
  estado TEXT DEFAULT 'presente',
  entrada TEXT,
  salida TEXT,
  notas TEXT,
  createdAt TEXT DEFAULT CURRENT_TIMESTAMP,
  updatedAt TEXT
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_alumnos_rut ON alumnos(rut);
CREATE INDEX IF NOT EXISTS idx_asistencias_alumnoId ON asistencias(alumnoId);
CREATE INDEX IF NOT EXISTS idx_asistencias_turnoId ON asistencias(turnoId);
CREATE INDEX IF NOT EXISTS idx_turnos_fecha ON turnos(fecha);

-- Seed data: turno demo hoy
INSERT OR IGNORE INTO turnos (fecha, horaInicio, horaFin, capacidadMax, capacidadActual, estado)
VALUES (DATE('now'), '07:00', '08:00', 25, 3, 'abierto');

-- Seed data: alumnos demo
INSERT OR IGNORE INTO alumnos (rut, nombre, edad, estado)
VALUES
  ('12345678-9', 'Juan Pérez García', 25, 'activo'),
  ('14567890-K', 'María García López', 23, 'activo'),
  ('16789012-3', 'Carlos López Martínez', 26, 'activo');

-- Seed data: asistencias demo (hoy en turno 07:00)
INSERT OR IGNORE INTO asistencias (alumnoId, turnoId, estado, entrada, notas)
SELECT a.id, t.id, 'presente', datetime('now', '-5 minutes'), NULL
FROM alumnos a, turnos t
WHERE a.rut IN ('12345678-9', '14567890-K', '16789012-3')
AND t.fecha = DATE('now')
AND t.horaInicio = '07:00';
