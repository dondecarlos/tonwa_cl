-- Catálogo de tipos personalizados para espacios.
CREATE TABLE IF NOT EXISTS tipos_espacio (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE espacios
  ADD COLUMN tipo_personalizado_id INTEGER REFERENCES tipos_espacio(id);
