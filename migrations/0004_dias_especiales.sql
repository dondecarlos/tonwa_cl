-- Sala de Máquinas — Días Especiales (Mantenimiento, Cierres, Feriados, Actividades)

CREATE TABLE IF NOT EXISTS dias_especiales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('mantenimiento', 'cerrado', 'feriado', 'actividad')),
  motivo TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dias_especiales_fecha ON dias_especiales(fecha);
