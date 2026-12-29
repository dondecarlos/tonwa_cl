-- Permitir estado 'retirado' en tabla asistencias (corrige CHECK constraint al marcar Salida)
PRAGMA foreign_keys = OFF;

CREATE TABLE IF NOT EXISTS asistencias_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  alumnoId INTEGER NOT NULL REFERENCES alumnos(id) ON DELETE CASCADE,
  turnoId INTEGER NOT NULL REFERENCES turnos(id) ON DELETE CASCADE,
  estado TEXT DEFAULT 'presente' CHECK (estado IN ('presente', 'ausente', 'retirado', 'cancelado')),
  entrada DATETIME,
  salida DATETIME,
  notas TEXT,
  espacio_id INTEGER,
  espacio_nombre TEXT NOT NULL DEFAULT '',
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME
);

INSERT INTO asistencias_new (
  id, alumnoId, turnoId, estado, entrada, salida, notas, espacio_id, espacio_nombre, createdAt, updatedAt
)
SELECT
  id, alumnoId, turnoId, estado, entrada, salida, notas,
  COALESCE(espacio_id, NULL),
  COALESCE(espacio_nombre, ''),
  createdAt, updatedAt
FROM asistencias;

DROP TABLE asistencias;
ALTER TABLE asistencias_new RENAME TO asistencias;

CREATE INDEX IF NOT EXISTS idx_asistencias_alumno ON asistencias(alumnoId);
CREATE INDEX IF NOT EXISTS idx_asistencias_turno ON asistencias(turnoId);
CREATE INDEX IF NOT EXISTS idx_asistencias_fecha ON asistencias(entrada);
CREATE INDEX IF NOT EXISTS idx_asistencias_turno_espacio ON asistencias(turnoId, espacio_id);
CREATE INDEX IF NOT EXISTS idx_asistencias_alumno_id ON asistencias(alumnoId, id DESC);

PRAGMA foreign_keys = ON;
