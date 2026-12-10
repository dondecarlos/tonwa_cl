-- 0014_inventario_trazabilidad.sql
-- Tablas de inventario y trazabilidad de movimientos (ingresos, préstamos, devoluciones, dañados, perdidos, bajas),
-- seed idempotente de 4 insumos iniciales y permisos por rol para el módulo inventario.

CREATE TABLE IF NOT EXISTS inventario_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL DEFAULT '',
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK(categoria IN ('balones', 'redes', 'equipamiento', 'ropa', 'accesorios', 'limpieza', 'otro')),
  stock_total INTEGER NOT NULL DEFAULT 0,
  stock_disponible INTEGER NOT NULL DEFAULT 0,
  stock_en_uso INTEGER NOT NULL DEFAULT 0,
  stock_danado INTEGER NOT NULL DEFAULT 0,
  stock_perdido INTEGER NOT NULL DEFAULT 0,
  stock_baja INTEGER NOT NULL DEFAULT 0,
  estado_calidad TEXT NOT NULL CHECK(estado_calidad IN ('excelente', 'bueno', 'regular', 'critico')) DEFAULT 'bueno',
  ubicacion_base TEXT NOT NULL DEFAULT 'Bodega Principal',
  notas TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS inventario_movimientos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL,
  item_nombre TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK(tipo IN ('ingreso_nuevo', 'entrega_prestamo', 'devolucion', 'danado', 'perdido', 'baja')),
  cantidad INTEGER NOT NULL DEFAULT 1,
  espacio_destino TEXT NOT NULL DEFAULT '',
  responsable_nombre TEXT NOT NULL DEFAULT '',
  responsable_cargo TEXT NOT NULL DEFAULT '',
  autorizado_por TEXT NOT NULL DEFAULT '',
  estado_prestamo TEXT NOT NULL CHECK(estado_prestamo IN ('activo', 'devuelto', 'cerrado')) DEFAULT 'cerrado',
  motivo TEXT NOT NULL DEFAULT '',
  fecha TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_inv_mov_item ON inventario_movimientos(item_id, id DESC);

INSERT INTO inventario_items (
  codigo,
  nombre,
  categoria,
  stock_total,
  stock_disponible,
  stock_en_uso,
  stock_danado,
  stock_perdido,
  stock_baja,
  estado_calidad,
  ubicacion_base,
  notas
)
SELECT
  v.codigo,
  v.nombre,
  v.categoria,
  v.stock_total,
  v.stock_disponible,
  v.stock_en_uso,
  v.stock_danado,
  v.stock_perdido,
  v.stock_baja,
  v.estado_calidad,
  v.ubicacion_base,
  v.notas
FROM (
  SELECT
    'INV-001' AS codigo,
    'Balones de Vóleibol' AS nombre,
    'balones' AS categoria,
    10 AS stock_total,
    0 AS stock_disponible,
    6 AS stock_en_uso,
    2 AS stock_danado,
    2 AS stock_perdido,
    0 AS stock_baja,
    'regular' AS estado_calidad,
    'Sala 1 (4), Sala 2 (1), Sala 3 (1)' AS ubicacion_base,
    'Dotación inicial distribuida en salas; 2 unidades dañadas en revisión y 2 extraviadas.' AS notas
  UNION ALL
  SELECT
    'INV-002',
    'Redes de Arco de Fútbol',
    'redes',
    4,
    1,
    2,
    1,
    0,
    0,
    'regular',
    'Cancha Principal',
    '2 redes instaladas en cancha, 1 de repuesto en bodega y 1 con rotura parcial.'
  UNION ALL
  SELECT
    'INV-003',
    'Petos Deportivos (Ropa)',
    'ropa',
    30,
    26,
    4,
    0,
    0,
    0,
    'bueno',
    'Bodega Principal',
    'Set de petos reversibles para talleres formativos y partidos.'
  UNION ALL
  SELECT
    'INV-004',
    'Balones de Básquetbol',
    'balones',
    8,
    6,
    2,
    0,
    0,
    0,
    'excelente',
    'Bodega Principal',
    'Balones oficiales en óptimo estado para entrenamiento y competencias.'
) v
WHERE NOT EXISTS (
  SELECT 1
  FROM inventario_items i
  WHERE i.codigo = v.codigo
);

INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('administrador', 'inventario', 1, 1),
  ('digitador', 'inventario', 1, 1),
  ('usuario', 'inventario', 0, 0);
