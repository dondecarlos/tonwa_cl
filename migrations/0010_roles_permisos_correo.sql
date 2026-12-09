-- Matriz de permisos por rol y parámetros de correo (Cloudflare Email Routing)

CREATE TABLE IF NOT EXISTS roles_permisos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rol TEXT NOT NULL CHECK(rol IN ('usuario', 'digitador', 'administrador')),
  modulo TEXT NOT NULL,
  puede_ver INTEGER NOT NULL DEFAULT 0,
  puede_editar INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(rol, modulo)
);

CREATE INDEX IF NOT EXISTS idx_roles_permisos_rol ON roles_permisos(rol);

-- Defaults para administrador (acceso total)
INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('administrador', 'dashboard_general', 1, 1),
  ('administrador', 'asistencia', 1, 1),
  ('administrador', 'cupos', 1, 1),
  ('administrador', 'turnos_laborales', 1, 1),
  ('administrador', 'reservas', 1, 1),
  ('administrador', 'calendario', 1, 1),
  ('administrador', 'monitoreo', 1, 1),
  ('administrador', 'kpis', 1, 1),
  ('administrador', 'reportes', 1, 1),
  ('administrador', 'bitacora', 1, 1),
  ('administrador', 'usuarios', 1, 1),
  ('administrador', 'roles_permisos', 1, 1),
  ('administrador', 'parametros', 1, 1),
  ('administrador', 'correo', 1, 1);

-- Defaults para digitador
INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('digitador', 'dashboard_general', 1, 0),
  ('digitador', 'asistencia', 1, 1),
  ('digitador', 'cupos', 1, 0),
  ('digitador', 'turnos_laborales', 1, 1),
  ('digitador', 'reservas', 1, 1),
  ('digitador', 'calendario', 1, 1),
  ('digitador', 'monitoreo', 1, 1),
  ('digitador', 'kpis', 1, 0),
  ('digitador', 'reportes', 1, 0),
  ('digitador', 'bitacora', 1, 1),
  ('digitador', 'usuarios', 0, 0),
  ('digitador', 'roles_permisos', 0, 0),
  ('digitador', 'parametros', 0, 0),
  ('digitador', 'correo', 1, 0);

-- Defaults para usuario
INSERT OR IGNORE INTO roles_permisos (rol, modulo, puede_ver, puede_editar) VALUES
  ('usuario', 'dashboard_general', 1, 0),
  ('usuario', 'asistencia', 0, 0),
  ('usuario', 'cupos', 1, 0),
  ('usuario', 'turnos_laborales', 0, 0),
  ('usuario', 'reservas', 1, 0),
  ('usuario', 'calendario', 1, 0),
  ('usuario', 'monitoreo', 0, 0),
  ('usuario', 'kpis', 1, 0),
  ('usuario', 'reportes', 0, 0),
  ('usuario', 'bitacora', 0, 0),
  ('usuario', 'usuarios', 0, 0),
  ('usuario', 'roles_permisos', 0, 0),
  ('usuario', 'parametros', 0, 0),
  ('usuario', 'correo', 0, 0);

-- Parámetros de correo Cloudflare Email Routing
INSERT OR IGNORE INTO parametros (clave, valor, descripcion) VALUES
  ('correo_sistema', 'carlos@tonwa.cl', 'Correo oficial de notificaciones Cloudflare Email Routing'),
  ('correo_destino', 'cdiaz.sentra@gmail.com', 'Buzón de destino verificado en Cloudflare'),
  ('correo_alerta_aforo', '1', 'Notificar cuando una clase alcanza el 100% de aforo'),
  ('correo_alerta_incidentes', '1', 'Notificar nuevos incidentes críticos en bitácora'),
  ('correo_resumen_diario', '1', 'Enviar resumen diario de asistencias y reservas');
