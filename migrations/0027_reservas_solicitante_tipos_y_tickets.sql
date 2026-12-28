-- Datos de contacto e idempotencia para reservas, y vínculo del ticket con su evento.
ALTER TABLE reservas_espacios ADD COLUMN solicitante_tipo TEXT NOT NULL DEFAULT 'interno';
ALTER TABLE reservas_espacios ADD COLUMN responsable_id INTEGER;
ALTER TABLE reservas_espacios ADD COLUMN telefono TEXT NOT NULL DEFAULT '';
ALTER TABLE reservas_espacios ADD COLUMN correo TEXT NOT NULL DEFAULT '';
ALTER TABLE reservas_espacios ADD COLUMN solicitud_id TEXT;
ALTER TABLE reservas_espacios ADD COLUMN solicitud_hash TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX IF NOT EXISTS idx_reservas_solicitud_id
  ON reservas_espacios(solicitud_id) WHERE solicitud_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS tipos_uso_reserva (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nombre TEXT NOT NULL COLLATE NOCASE UNIQUE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO tipos_uso_reserva (nombre) VALUES
  ('Entrenamiento'),
  ('Partido / Vóleibol'),
  ('Clase dirigida'),
  ('Evento / Torneo'),
  ('Mantenimiento');

ALTER TABLE solicitudes_tickets ADD COLUMN solicitud_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_tickets_solicitud_id
  ON solicitudes_tickets(solicitud_id) WHERE solicitud_id IS NOT NULL;

ALTER TABLE solicitudes_tickets_items ADD COLUMN solicitud_linea TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_items_solicitud_linea
  ON solicitudes_tickets_items(solicitud_linea) WHERE solicitud_linea IS NOT NULL;

ALTER TABLE solicitudes_tickets_historial ADD COLUMN solicitud_id TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ticket_historial_solicitud_id
  ON solicitudes_tickets_historial(solicitud_id) WHERE solicitud_id IS NOT NULL;

ALTER TABLE calendario_eventos ADD COLUMN ticket_id INTEGER;
CREATE UNIQUE INDEX IF NOT EXISTS idx_calendario_ticket_id
  ON calendario_eventos(ticket_id) WHERE ticket_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_responsables_internos_activos
  ON responsables(activo, tipo, nombre);

CREATE TRIGGER IF NOT EXISTS reservas_espacios_no_solapadas_insert
BEFORE INSERT ON reservas_espacios
WHEN NEW.estado != 'cancelada'
 AND EXISTS (
   SELECT 1 FROM reservas_espacios r
   WHERE r.espacio_id = NEW.espacio_id
     AND r.fecha = NEW.fecha
     AND r.estado != 'cancelada'
     AND r.hora_inicio < NEW.hora_fin
     AND r.hora_fin > NEW.hora_inicio
 )
BEGIN
  SELECT RAISE(ABORT, 'RESERVA_SOLAPADA');
END;

CREATE TRIGGER IF NOT EXISTS reservas_espacios_no_solapadas_update
BEFORE UPDATE OF espacio_id, fecha, hora_inicio, hora_fin, estado ON reservas_espacios
WHEN NEW.estado != 'cancelada'
 AND EXISTS (
   SELECT 1 FROM reservas_espacios r
   WHERE r.id != NEW.id
     AND r.espacio_id = NEW.espacio_id
     AND r.fecha = NEW.fecha
     AND r.estado != 'cancelada'
     AND r.hora_inicio < NEW.hora_fin
     AND r.hora_fin > NEW.hora_inicio
 )
BEGIN
  SELECT RAISE(ABORT, 'RESERVA_SOLAPADA');
END;
