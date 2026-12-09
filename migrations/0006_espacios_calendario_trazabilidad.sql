-- 0006_espacios_calendario_trazabilidad.sql
-- Espacios físicos, calendario de profesores/horarios, reservas de espacios y trazabilidad (auditoría)

CREATE TABLE IF NOT EXISTS espacios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL UNIQUE,
  tipo TEXT NOT NULL CHECK (tipo IN ('gimnasio', 'sala_maquinas', 'cancha_voleibol', 'otro')),
  capacidad_default INTEGER NOT NULL DEFAULT 25,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS profesores_horarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  espacio_id INTEGER NOT NULL REFERENCES espacios(id) ON DELETE CASCADE,
  profesor_nombre TEXT NOT NULL,
  dia_semana INTEGER NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),
  hora_inicio TEXT NOT NULL,
  hora_fin TEXT NOT NULL,
  capacidad_clase INTEGER NOT NULL DEFAULT 25,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_profesores_horarios_espacio_dia
  ON profesores_horarios(espacio_id, dia_semana);

CREATE TABLE IF NOT EXISTS reservas_espacios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  espacio_id INTEGER NOT NULL REFERENCES espacios(id) ON DELETE CASCADE,
  fecha TEXT NOT NULL,
  hora_inicio TEXT NOT NULL,
  hora_fin TEXT NOT NULL,
  solicitante TEXT NOT NULL,
  rut TEXT,
  tipo_uso TEXT NOT NULL DEFAULT 'entrenamiento',
  estado TEXT NOT NULL DEFAULT 'confirmada',
  notas TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_reservas_espacios_espacio_fecha
  ON reservas_espacios(espacio_id, fecha);

CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT NOT NULL,
  rol TEXT NOT NULL,
  accion TEXT NOT NULL,
  entidad TEXT NOT NULL,
  detalle TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_auditoria_created_at
  ON auditoria(created_at DESC);

-- Seed idempotente de espacios
INSERT OR IGNORE INTO espacios (nombre, tipo, capacidad_default, activo) VALUES
  ('Gimnasio Principal', 'gimnasio', 25, 1),
  ('Sala de Máquinas 1', 'sala_maquinas', 20, 1),
  ('Sala de Máquinas 2', 'sala_maquinas', 25, 1),
  ('Cancha de Vóleibol', 'cancha_voleibol', 14, 1);

-- Seed idempotente de profesores_horarios (Lunes=1 .. Sábado=6)
WITH seed_horarios(espacio_nombre, profesor_nombre, dia_semana, hora_inicio, hora_fin, capacidad_clase) AS (
  VALUES
    ('Gimnasio Principal', 'Prof. Rodrigo Morales', 1, '07:00', '09:00', 25),
    ('Gimnasio Principal', 'Prof. Camila Fuentes', 1, '18:00', '20:00', 25),
    ('Gimnasio Principal', 'Prof. Rodrigo Morales', 3, '07:00', '09:00', 25),
    ('Gimnasio Principal', 'Prof. Camila Fuentes', 3, '18:00', '20:00', 25),
    ('Gimnasio Principal', 'Prof. Rodrigo Morales', 5, '07:00', '09:00', 25),
    ('Gimnasio Principal', 'Prof. Matías Herrera', 6, '09:00', '12:00', 25),
    ('Sala de Máquinas 1', 'Prof. Valentina Soto', 1, '08:00', '12:00', 20),
    ('Sala de Máquinas 1', 'Prof. Diego Paredes', 2, '08:00', '12:00', 20),
    ('Sala de Máquinas 1', 'Prof. Valentina Soto', 3, '08:00', '12:00', 20),
    ('Sala de Máquinas 1', 'Prof. Diego Paredes', 4, '08:00', '12:00', 20),
    ('Sala de Máquinas 1', 'Prof. Valentina Soto', 5, '08:00', '12:00', 20),
    ('Sala de Máquinas 2', 'Prof. Sebastián Rojas', 1, '14:00', '21:00', 25),
    ('Sala de Máquinas 2', 'Prof. Javiera Castro', 2, '14:00', '21:00', 25),
    ('Sala de Máquinas 2', 'Prof. Sebastián Rojas', 3, '14:00', '21:00', 25),
    ('Sala de Máquinas 2', 'Prof. Javiera Castro', 4, '14:00', '21:00', 25),
    ('Sala de Máquinas 2', 'Prof. Sebastián Rojas', 5, '14:00', '21:00', 25),
    ('Sala de Máquinas 2', 'Prof. Javiera Castro', 6, '10:00', '14:00', 25),
    ('Cancha de Vóleibol', 'Prof. Andrés Vega', 2, '17:00', '19:00', 14),
    ('Cancha de Vóleibol', 'Prof. Andrés Vega', 4, '17:00', '19:00', 14),
    ('Cancha de Vóleibol', 'Prof. Francisca Silva', 6, '10:00', '13:00', 14)
)
INSERT INTO profesores_horarios (espacio_id, profesor_nombre, dia_semana, hora_inicio, hora_fin, capacidad_clase, activo)
SELECT e.id, s.profesor_nombre, s.dia_semana, s.hora_inicio, s.hora_fin, s.capacidad_clase, 1
FROM espacios e
JOIN seed_horarios s ON e.nombre = s.espacio_nombre
WHERE NOT EXISTS (
  SELECT 1 FROM profesores_horarios ph
  WHERE ph.espacio_id = e.id
    AND ph.dia_semana = s.dia_semana
    AND ph.hora_inicio = s.hora_inicio
    AND ph.hora_fin = s.hora_fin
);

-- Seed idempotente de 2 reservas demo para Cancha de Vóleibol
INSERT INTO reservas_espacios (espacio_id, fecha, hora_inicio, hora_fin, solicitante, rut, tipo_uso, estado, notas)
SELECT e.id, r.fecha, r.hora_inicio, r.hora_fin, r.solicitante, r.rut, r.tipo_uso, r.estado, r.notas
FROM espacios e
JOIN (
  SELECT 'Cancha de Vóleibol' AS espacio_nombre, date('now', '+1 day') AS fecha, '19:00' AS hora_inicio, '20:30' AS hora_fin, 'Selección Vóleibol Femenino' AS solicitante, '18.234.567-8' AS rut, 'entrenamiento' AS tipo_uso, 'confirmada' AS estado, 'Entrenamiento preparatorio torneo comunal' AS notas
  UNION ALL
  SELECT 'Cancha de Vóleibol', date('now', '+2 days'), '18:00', '19:30', 'Club Deportivo Tonwa', '16.543.210-K', 'partido_amistoso', 'confirmada', 'Partido amistoso mixto'
) r ON e.nombre = r.espacio_nombre
WHERE NOT EXISTS (
  SELECT 1 FROM reservas_espacios re
  WHERE re.espacio_id = e.id
    AND re.solicitante = r.solicitante
    AND re.hora_inicio = r.hora_inicio
);
