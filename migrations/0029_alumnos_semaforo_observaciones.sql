-- Semáforo de acceso (verde/amarillo/rojo), suspensión temporal y observaciones por persona
ALTER TABLE alumnos ADD COLUMN nivel_alerta TEXT NOT NULL DEFAULT 'verde';
ALTER TABLE alumnos ADD COLUMN suspendido_hasta TEXT;
ALTER TABLE alumnos ADD COLUMN observaciones TEXT;

CREATE INDEX IF NOT EXISTS idx_alumnos_nivel_alerta ON alumnos(nivel_alerta);
