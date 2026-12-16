-- Migración 0021: Soporte de espacio por asistencia (evitar doble presencia simultánea en salas)

ALTER TABLE asistencias ADD COLUMN espacio_id INTEGER;
ALTER TABLE asistencias ADD COLUMN espacio_nombre TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_asistencias_turno_espacio ON asistencias(turnoId, espacio_id);
