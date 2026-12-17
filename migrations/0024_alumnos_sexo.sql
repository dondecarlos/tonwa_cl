-- Agregar columna sexo ('H' = Hombre, 'M' = Mujer, NULL = No especificado) a alumnos
ALTER TABLE alumnos ADD COLUMN sexo TEXT;
CREATE INDEX IF NOT EXISTS idx_alumnos_sexo ON alumnos(sexo);
