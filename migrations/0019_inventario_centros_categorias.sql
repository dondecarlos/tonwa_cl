-- 0019_inventario_centros_categorias.sql
-- Tablas de configuración para Centros de Costo y Categorías de Inventario,
-- columna centro_costo_codigo en inventario_items y seeds iniciales idempotentes.

CREATE TABLE IF NOT EXISTS inventario_centros_costo (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS inventario_categorias (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  codigo TEXT NOT NULL UNIQUE,
  nombre TEXT NOT NULL,
  activo INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE inventario_items ADD COLUMN centro_costo_codigo TEXT NOT NULL DEFAULT 'BOD';

INSERT OR IGNORE INTO inventario_centros_costo (codigo, nombre) VALUES
  ('BOD', 'Bodega Central'),
  ('GYM', 'Sala de Máquinas'),
  ('CAN', 'Cancha Multipropósito'),
  ('ESG', 'Sala de Esgrima'),
  ('ADM', 'Administración');

INSERT OR IGNORE INTO inventario_categorias (codigo, nombre) VALUES
  ('BAL', 'Balones'),
  ('RED', 'Redes y Mallas'),
  ('EQP', 'Equipamiento Deportivo'),
  ('ROP', 'Indumentaria / Petos'),
  ('ACC', 'Accesorios y Conos'),
  ('LIM', 'Limpieza'),
  ('OTR', 'Otro');
