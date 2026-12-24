-- Límite de intentos de login (P7). No borra ni modifica datos existentes.
CREATE TABLE IF NOT EXISTS intentos_login (
  clave TEXT PRIMARY KEY,
  cuenta INTEGER NOT NULL,
  expira INTEGER NOT NULL
);
