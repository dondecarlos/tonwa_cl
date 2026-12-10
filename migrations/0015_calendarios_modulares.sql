-- 0015_calendarios_modulares.sql
-- Calendarios modulares aislados por módulo (personal, inventario, mantenimiento)

CREATE TABLE IF NOT EXISTS calendario_eventos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  modulo TEXT NOT NULL CHECK(modulo IN ('personal', 'inventario', 'mantenimiento')),
  titulo TEXT NOT NULL,
  responsable_nombre TEXT NOT NULL,
  area_o_recurso TEXT NOT NULL DEFAULT '',
  fecha TEXT NOT NULL,
  hora_inicio TEXT NOT NULL,
  hora_fin TEXT NOT NULL,
  estado TEXT NOT NULL CHECK(estado IN ('programado', 'en_curso', 'completado', 'cancelado')) DEFAULT 'programado',
  color TEXT NOT NULL DEFAULT 'emerald',
  notas TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_cal_mod_fecha ON calendario_eventos(modulo, fecha, hora_inicio);

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'personal', 'Inducción Personal Nuevo', 'Natalia Peralta', 'Recepción', '2026-12-10', '09:00', '10:00', 'programado', 'emerald', 'Inducción operativa y protocolos de apertura.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'personal' AND titulo = 'Inducción Personal Nuevo' AND fecha = '2026-12-10');

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'personal', 'Reunión Coordinación Profesores', 'Lucas Díaz', 'Sala de Máquinas', '2026-12-11', '11:00', '12:00', 'programado', 'sky', 'Planificación semanal de turnos y talleres.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'personal' AND titulo = 'Reunión Coordinación Profesores' AND fecha = '2026-12-11');

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'inventario', 'Conteo Semanal Balones Vóleibol', 'Joaquín Peralta', 'Bodega Principal', '2026-12-10', '10:00', '11:00', 'programado', 'emerald', 'Verificación física de stock disponible y en uso.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'inventario' AND titulo = 'Conteo Semanal Balones Vóleibol' AND fecha = '2026-12-10');

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'inventario', 'Entrega Petos Deportivos', 'Amaro Díaz', 'Cancha Vóleibol', '2026-12-11', '15:00', '16:00', 'programado', 'violet', 'Asignación de set de petos para jornada de tarde.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'inventario' AND titulo = 'Entrega Petos Deportivos' AND fecha = '2026-12-11');

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'mantenimiento', 'Cambio Red Aro Básquetbol', 'Joaquín Peralta', 'Cancha Multiuso', '2026-12-10', '14:00', '15:30', 'programado', 'amber', 'Reemplazo de red en aro norte por desgaste.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'mantenimiento' AND titulo = 'Cambio Red Aro Básquetbol' AND fecha = '2026-12-10');

INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas)
SELECT 'mantenimiento', 'Mantención Preventiva Máquinas', 'Joaquín Peralta', 'Sala de Máquinas 1', '2026-12-11', '08:00', '09:30', 'programado', 'sky', 'Revisión de poleas, cables y lubricación general.'
WHERE NOT EXISTS (SELECT 1 FROM calendario_eventos WHERE modulo = 'mantenimiento' AND titulo = 'Mantención Preventiva Máquinas' AND fecha = '2026-12-11');

INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('administrador', 'calendario_personal', 1, 1),
  ('digitador', 'calendario_personal', 1, 1),
  ('usuario', 'calendario_personal', 0, 0),
  ('administrador', 'calendario_inventario', 1, 1),
  ('digitador', 'calendario_inventario', 1, 1),
  ('usuario', 'calendario_inventario', 0, 0),
  ('administrador', 'calendario_mantenimiento', 1, 1),
  ('digitador', 'calendario_mantenimiento', 1, 1),
  ('usuario', 'calendario_mantenimiento', 0, 0);
