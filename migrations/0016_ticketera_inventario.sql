-- Migración 0016: Ticketera Multi-Área + Equipamiento Base de Espacios
-- Soporta solicitudes de Inventario, Mantenimiento, Espacios y General,
-- con negociación de cantidades parciales y sincronización con calendario_eventos.

ALTER TABLE espacios ADD COLUMN equipamiento_base TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS solicitudes_tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  folio TEXT NOT NULL UNIQUE,
  area_destino TEXT NOT NULL DEFAULT 'inventario'
    CHECK (area_destino IN ('inventario', 'mantenimiento', 'espacios', 'general')),
  prioridad TEXT NOT NULL DEFAULT 'normal'
    CHECK (prioridad IN ('normal', 'alta', 'urgente')),
  titulo TEXT NOT NULL,
  reserva_espacio_id INTEGER,
  espacio_id INTEGER,
  espacio_nombre TEXT NOT NULL DEFAULT '',
  solicitante_nombre TEXT NOT NULL,
  solicitante_rut TEXT NOT NULL DEFAULT '',
  fecha_actividad TEXT NOT NULL DEFAULT '',
  hora_inicio TEXT NOT NULL DEFAULT '',
  hora_fin TEXT NOT NULL DEFAULT '',
  estado TEXT NOT NULL DEFAULT 'pendiente'
    CHECK (estado IN ('pendiente', 'observada_parcial', 'aprobada', 'rechazada', 'cancelada', 'entregada', 'devuelta')),
  observacion_solicitante TEXT NOT NULL DEFAULT '',
  observacion_respuesta TEXT NOT NULL DEFAULT '',
  respondido_por TEXT NOT NULL DEFAULT '',
  calendario_evento_id INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS solicitudes_tickets_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  item_id INTEGER,
  item_nombre TEXT NOT NULL,
  cantidad_solicitada INTEGER NOT NULL CHECK (cantidad_solicitada > 0),
  cantidad_aprobada INTEGER,
  observacion_item TEXT NOT NULL DEFAULT '',
  FOREIGN KEY (ticket_id) REFERENCES solicitudes_tickets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tickets_area_estado ON solicitudes_tickets(area_destino, estado);
CREATE INDEX IF NOT EXISTS idx_tickets_reserva ON solicitudes_tickets(reserva_espacio_id);
CREATE INDEX IF NOT EXISTS idx_tickets_fecha ON solicitudes_tickets(fecha_actividad);
CREATE INDEX IF NOT EXISTS idx_tickets_items_ticket ON solicitudes_tickets_items(ticket_id);
