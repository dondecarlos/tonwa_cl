-- Plan Maestro Gestión Deportiva: DAT-01, MON-01, LAB-01, BIT-01, CIE-01

CREATE TABLE IF NOT EXISTS centros_costo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO centros_costo (codigo, nombre, activo) VALUES
  ('CC-DEP-01', 'Recinto Deportivo Central', 1),
  ('CC-DEP-02', 'Canchas Exteriores', 1);

CREATE TABLE IF NOT EXISTS disciplinas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO disciplinas (nombre, activo) VALUES
  ('Acondicionamiento físico', 1),
  ('Vóleibol', 1),
  ('Fútbol', 1),
  ('Tenis', 1),
  ('Básquetbol', 1),
  ('Atletismo', 1),
  ('Esgrima', 1),
  ('Multipropósito', 1);

CREATE TABLE IF NOT EXISTS turnos_laborales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  trabajador_saliente TEXT NOT NULL,
  trabajador_entrante TEXT,
  hora_apertura TEXT NOT NULL,
  hora_entrega TEXT,
  hora_recepcion TEXT,
  estado TEXT NOT NULL DEFAULT 'abierto',
  observaciones TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_turnos_laborales_fecha_estado
  ON turnos_laborales (fecha, estado);

CREATE TABLE IF NOT EXISTS pendientes_turno (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  turno_laboral_id INTEGER NOT NULL REFERENCES turnos_laborales(id) ON DELETE CASCADE,
  espacio_id INTEGER REFERENCES espacios(id),
  descripcion TEXT NOT NULL,
  prioridad TEXT NOT NULL DEFAULT 'media',
  estado TEXT NOT NULL DEFAULT 'pendiente',
  creado_por TEXT NOT NULL,
  resuelto_por TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  resuelto_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_pendientes_turno_turno_estado
  ON pendientes_turno (turno_laboral_id, estado);

CREATE TABLE IF NOT EXISTS bitacora_incidentes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  fecha TEXT NOT NULL,
  hora TEXT NOT NULL,
  espacio_id INTEGER REFERENCES espacios(id),
  responsable_actividad TEXT,
  registrado_por TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'operacional',
  descripcion TEXT NOT NULL,
  prioridad TEXT NOT NULL DEFAULT 'media',
  acciones TEXT,
  responsable_solucion TEXT,
  estado TEXT NOT NULL DEFAULT 'abierto',
  tipo_registro TEXT NOT NULL DEFAULT 'incidente',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  resuelto_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_bitacora_incidentes_fecha_estado
  ON bitacora_incidentes (fecha, estado);
