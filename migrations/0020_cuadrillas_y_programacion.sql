-- Migración 0020: Programación de actividades por espacio y espacios asignados por usuario (cuadrillas)

ALTER TABLE espacios ADD COLUMN programacion_actividades TEXT NOT NULL DEFAULT '[]';
ALTER TABLE usuarios ADD COLUMN espacios_asignados TEXT NOT NULL DEFAULT '[]';
