-- Migración 0022: Índices para optimizar Mantenedor de Registros (5.010+ alumnos)

CREATE INDEX IF NOT EXISTS idx_alumnos_nombre ON alumnos(nombre);
CREATE INDEX IF NOT EXISTS idx_alumnos_estado_nombre ON alumnos(estado, nombre);
CREATE INDEX IF NOT EXISTS idx_asistencias_alumno_id ON asistencias(alumnoId, id DESC);
