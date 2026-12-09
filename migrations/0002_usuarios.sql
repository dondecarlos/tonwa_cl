-- Sala de Máquinas — Usuarios y RBAC (3 roles: usuario, digitador, administrador)

CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario TEXT UNIQUE NOT NULL,
  nombre TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol IN ('usuario', 'digitador', 'administrador')),
  activo INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_usuarios_usuario ON usuarios(usuario);

-- Cuentas demo idempotentes (SHA-256 hex)
-- digitador / digitador123
-- usuario / usuario123
INSERT OR IGNORE INTO usuarios (usuario, nombre, password_hash, rol, activo) VALUES
  ('digitador', 'Digitador Sala', '19a815ae8107d57ebf8af8fdaa87db538a56b6e3ba20bc5e2eb1ad0e26fbc587', 'digitador', 1),
  ('usuario', 'Usuario Consulta', 'dfa7a2273567dcd1efffb9a46308e91c20fa13c44c3441bc69cd6a7869b3f7fd', 'usuario', 1);
