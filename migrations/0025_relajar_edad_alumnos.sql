-- Relajar restricción de edad mínima en alumnos de > 15 a >= 10 años
-- para permitir el ingreso de los 411 asistentes de 10 a 15 años.
PRAGMA foreign_keys = OFF;

DROP TRIGGER IF EXISTS alumnos_fts_ai;
DROP TRIGGER IF EXISTS alumnos_fts_ad;
DROP TRIGGER IF EXISTS alumnos_fts_au;

CREATE TABLE alumnos_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rut TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  edad INTEGER NOT NULL CHECK (edad >= 10),
  estado TEXT DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME,
  sexo TEXT
);

INSERT INTO alumnos_new (id, rut, nombre, edad, estado, createdAt, updatedAt, sexo)
SELECT id, rut, nombre, edad, estado, createdAt, updatedAt, sexo FROM alumnos;

DROP TABLE alumnos;
ALTER TABLE alumnos_new RENAME TO alumnos;

CREATE INDEX IF NOT EXISTS idx_alumnos_nombre ON alumnos(nombre);
CREATE INDEX IF NOT EXISTS idx_alumnos_estado_nombre ON alumnos(estado, nombre);
CREATE INDEX IF NOT EXISTS idx_alumnos_sexo ON alumnos(sexo);

CREATE TRIGGER IF NOT EXISTS alumnos_fts_ai AFTER INSERT ON alumnos BEGIN
  INSERT INTO alumnos_fts(rowid, rut, rut_clean, nombre)
  VALUES (
    new.id,
    new.rut,
    REPLACE(REPLACE(LOWER(new.rut), '.', ''), '-', ''),
    new.nombre
  );
END;

CREATE TRIGGER IF NOT EXISTS alumnos_fts_ad AFTER DELETE ON alumnos BEGIN
  DELETE FROM alumnos_fts WHERE rowid = old.id;
END;

CREATE TRIGGER IF NOT EXISTS alumnos_fts_au AFTER UPDATE ON alumnos BEGIN
  DELETE FROM alumnos_fts WHERE rowid = old.id;
  INSERT INTO alumnos_fts(rowid, rut, rut_clean, nombre)
  VALUES (
    new.id,
    new.rut,
    REPLACE(REPLACE(LOWER(new.rut), '.', ''), '-', ''),
    new.nombre
  );
END;

PRAGMA foreign_keys = ON;
