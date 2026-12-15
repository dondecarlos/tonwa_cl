-- Migración 0018: Historial de trazabilidad (timeline), escalamiento, cierre y referencia a ticket anterior

ALTER TABLE solicitudes_tickets ADD COLUMN ticket_referencia_id INTEGER;
ALTER TABLE solicitudes_tickets ADD COLUMN ticket_referencia_folio TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS solicitudes_tickets_historial (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  accion TEXT NOT NULL,
  estado_resultante TEXT NOT NULL,
  usuario_nombre TEXT NOT NULL,
  usuario_rol TEXT NOT NULL DEFAULT '',
  mensaje TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (ticket_id) REFERENCES solicitudes_tickets(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tickets_historial_ticket ON solicitudes_tickets_historial(ticket_id);
