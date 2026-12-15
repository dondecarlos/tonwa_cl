-- Migración 0017: Espacios multipropósito, nivel/piso, estado operativo y colación por espacio

ALTER TABLE espacios ADD COLUMN nivel_piso TEXT NOT NULL DEFAULT 'Piso 1';
ALTER TABLE espacios ADD COLUMN estado_operativo TEXT NOT NULL DEFAULT 'operativo'
  CHECK (estado_operativo IN ('operativo', 'en_mantenimiento', 'fuera_de_servicio'));
ALTER TABLE espacios ADD COLUMN motivo_estado TEXT NOT NULL DEFAULT '';
ALTER TABLE espacios ADD COLUMN es_multiproposito INTEGER NOT NULL DEFAULT 0;
ALTER TABLE espacios ADD COLUMN actividades_permitidas TEXT NOT NULL DEFAULT '';
ALTER TABLE espacios ADD COLUMN aplica_colacion INTEGER NOT NULL DEFAULT 0;
ALTER TABLE espacios ADD COLUMN colacion_inicio TEXT NOT NULL DEFAULT '13:00';
ALTER TABLE espacios ADD COLUMN colacion_fin TEXT NOT NULL DEFAULT '14:00';
