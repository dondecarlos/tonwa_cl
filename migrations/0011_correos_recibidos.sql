-- 0011_correos_recibidos.sql
-- Bandeja de entrada de correos recibidos en carlos@tonwa.cl vía Cloudflare Email Worker

CREATE TABLE IF NOT EXISTS correos_recibidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  remitente TEXT NOT NULL,
  destinatario TEXT NOT NULL,
  asunto TEXT NOT NULL DEFAULT '(Sin asunto)',
  cuerpo TEXT NOT NULL DEFAULT '',
  leido INTEGER NOT NULL DEFAULT 0,
  recibido_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_correos_recibidos_fecha
  ON correos_recibidos(recibido_at DESC);
