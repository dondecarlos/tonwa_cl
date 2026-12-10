-- 0013_mantenimiento_fase2.sql
-- Tabla de tickets de mantenimiento (espacios, equipamiento, limpieza, seguridad),
-- seed idempotente de tickets iniciales y permisos por rol para el módulo mantenimiento.

CREATE TABLE IF NOT EXISTS mantenimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  espacio_nombre TEXT NOT NULL,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK(categoria IN ('infraestructura', 'servicios_basicos', 'equipamiento', 'seguridad', 'limpieza', 'otro')),
  prioridad TEXT NOT NULL CHECK(prioridad IN ('baja', 'media', 'alta', 'critica')) DEFAULT 'media',
  estado TEXT NOT NULL CHECK(estado IN ('pendiente', 'en_proceso', 'resuelto')) DEFAULT 'pendiente',
  reportado_por TEXT NOT NULL DEFAULT '',
  asignado_a TEXT NOT NULL DEFAULT '',
  descripcion TEXT NOT NULL DEFAULT '',
  notas_resolucion TEXT NOT NULL DEFAULT '',
  incidente_id INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_mantenimientos_estado ON mantenimientos(estado, prioridad);

INSERT INTO mantenimientos (
  espacio_nombre,
  titulo,
  categoria,
  prioridad,
  estado,
  reportado_por,
  asignado_a,
  descripcion
)
SELECT
  v.espacio_nombre,
  v.titulo,
  v.categoria,
  v.prioridad,
  v.estado,
  v.reportado_por,
  v.asignado_a,
  v.descripcion
FROM (
  SELECT
    'Cancha Multiuso / Básquetbol' AS espacio_nombre,
    'Red de aro de básquetbol rota' AS titulo,
    'equipamiento' AS categoria,
    'alta' AS prioridad,
    'pendiente' AS estado,
    'Sistema' AS reportado_por,
    'Encargado de Mantención' AS asignado_a,
    'Se detectó rotura en la red del aro norte durante la jornada deportiva; requiere reemplazo.' AS descripcion
  UNION ALL
  SELECT
    'Sanitarios / Camarines',
    'Reposición de papel higiénico y jabón',
    'limpieza',
    'media',
    'en_proceso',
    'Sistema',
    'Personal de Aseo',
    'Dispensadores de camarines con bajo stock tras alta asistencia de talleres.'
  UNION ALL
  SELECT
    'Sala de Máquinas',
    'Revisión de polea en máquina dorsal',
    'infraestructura',
    'media',
    'pendiente',
    'Sistema',
    'Técnico de Equipamiento',
    'Polea superior presenta ruido y roce leve en el cable; revisar tensión y lubricación.'
) v
WHERE NOT EXISTS (
  SELECT 1
  FROM mantenimientos m
  WHERE m.espacio_nombre = v.espacio_nombre
    AND m.titulo = v.titulo
);

INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('administrador', 'mantenimiento', 1, 1),
  ('digitador', 'mantenimiento', 1, 1),
  ('usuario', 'mantenimiento', 0, 0);
