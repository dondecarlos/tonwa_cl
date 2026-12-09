-- Sala de Máquinas — Parámetros configurables del sistema

CREATE TABLE IF NOT EXISTS parametros (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  clave TEXT NOT NULL UNIQUE,
  valor TEXT NOT NULL,
  descripcion TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_parametros_clave ON parametros(clave);

INSERT OR IGNORE INTO parametros (clave, valor, descripcion) VALUES
  ('capacidad_maxima', '25', 'Cantidad máxima de público por turno'),
  ('hora_apertura', '07:00', 'Horario de apertura de la sala'),
  ('hora_cierre', '22:00', 'Horario de cierre de la sala'),
  ('duracion_turno_min', '60', 'Duración de cada turno en minutos');
