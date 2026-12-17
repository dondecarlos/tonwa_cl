-- Índice invertido Full-Text Search (FTS5) para búsqueda instantánea estilo Google en alumnos
-- Soporta búsqueda multi-token por prefijo, sin tildes (unicode61 remove_diacritics 2) y ranking BM25 nativo en C.

CREATE VIRTUAL TABLE IF NOT EXISTS alumnos_fts USING fts5(
  rut,
  rut_clean,
  nombre,
  tokenize = 'unicode61 remove_diacritics 2'
);

-- Sincronización automática en INSERT
CREATE TRIGGER IF NOT EXISTS alumnos_fts_ai AFTER INSERT ON alumnos BEGIN
  INSERT INTO alumnos_fts(rowid, rut, rut_clean, nombre)
  VALUES (
    new.id,
    new.rut,
    REPLACE(REPLACE(LOWER(new.rut), '.', ''), '-', ''),
    new.nombre
  );
END;

-- Sincronización automática en DELETE
CREATE TRIGGER IF NOT EXISTS alumnos_fts_ad AFTER DELETE ON alumnos BEGIN
  DELETE FROM alumnos_fts WHERE rowid = old.id;
END;

-- Sincronización automática en UPDATE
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

-- Poblar índice inicial con todos los alumnos existentes
DELETE FROM alumnos_fts;
INSERT INTO alumnos_fts(rowid, rut, rut_clean, nombre)
SELECT
  id,
  rut,
  REPLACE(REPLACE(LOWER(rut), '.', ''), '-', ''),
  nombre
FROM alumnos;
