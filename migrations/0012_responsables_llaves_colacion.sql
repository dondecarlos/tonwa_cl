-- 0012_responsables_llaves_colacion.sql
-- Tabla de responsables, control de llaves/observaciones en reservas de espacios,
-- parámetros de horario de colación y permisos para el módulo responsables.

CREATE TABLE IF NOT EXISTS responsables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK(tipo IN ('profesor', 'encargado_area', 'club', 'particular')),
  rut TEXT NOT NULL DEFAULT '',
  telefono TEXT NOT NULL DEFAULT '',
  correo TEXT NOT NULL DEFAULT '',
  especialidades TEXT NOT NULL DEFAULT '',
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO responsables (nombre, tipo, especialidades)
SELECT v.nombre, v.tipo, v.especialidades
FROM (
  SELECT 'Lucas Díaz' AS nombre, 'profesor' AS tipo, 'Sala de Máquinas' AS especialidades
  UNION ALL
  SELECT 'Amaro Díaz', 'profesor', 'Sala de Máquinas, Zumba, Baile Entretenido'
  UNION ALL
  SELECT 'Natalia Peralta', 'encargado_area', 'Cancha de Fútbol, Cancha de Vóleibol'
  UNION ALL
  SELECT 'Club Deportivo Tonwa', 'club', 'Vóleibol, Fútbol'
) v
WHERE NOT EXISTS (
  SELECT 1 FROM responsables r WHERE r.nombre = v.nombre
);

ALTER TABLE reservas_espacios ADD COLUMN llaves_entregadas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reservas_espacios ADD COLUMN hora_entrega_llaves TEXT DEFAULT '';
ALTER TABLE reservas_espacios ADD COLUMN obs_inicio TEXT NOT NULL DEFAULT '';
ALTER TABLE reservas_espacios ADD COLUMN llaves_devueltas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE reservas_espacios ADD COLUMN hora_devolucion_llaves TEXT DEFAULT '';
ALTER TABLE reservas_espacios ADD COLUMN obs_fin TEXT NOT NULL DEFAULT '';

INSERT OR IGNORE INTO parametros (clave, valor, descripcion) VALUES
  ('colacion_activa', '1', 'Habilitar pausa de horario de colación'),
  ('colacion_inicio', '13:00', 'Hora inicio de colación'),
  ('colacion_fin', '14:00', 'Hora término de colación');

INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('administrador', 'responsables', 1, 1),
  ('digitador', 'responsables', 1, 1),
  ('usuario', 'responsables', 0, 0);
