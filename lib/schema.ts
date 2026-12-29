import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';

// Sala de Máquinas — Gestión de alumnos y turnos

export const alumnos = sqliteTable('alumnos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  rut: text('rut').notNull().unique(), // RUT sin puntos ni guiones (ej: 12345678-9)
  nombre: text('nombre').notNull(), // NOMBRE APELLIDOS
  edad: integer('edad').notNull(),
  sexo: text('sexo'), // 'H' | 'M' | null
  estado: text('estado').default('activo'), // 'activo' | 'inactivo'
  nivelAlerta: text('nivel_alerta').notNull().default('verde'), // 'verde' | 'amarillo' | 'rojo'
  suspendidoHasta: text('suspendido_hasta'), // YYYY-MM-DD opcional
  observaciones: text('observaciones'),
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
  updatedAt: text('updatedAt'),
});

export const turnos = sqliteTable('turnos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fecha: text('fecha').notNull(), // YYYY-MM-DD
  horaInicio: text('horaInicio').notNull(), // HH:mm (ej: 07:00)
  horaFin: text('horaFin').notNull(), // HH:mm (ej: 08:00)
  capacidadMax: integer('capacidadMax').default(25),
  capacidadActual: integer('capacidadActual').default(0),
  estado: text('estado').default('abierto'), // 'abierto' | 'lleno' | 'cerrado'
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
});

export const asistencias = sqliteTable('asistencias', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  alumnoId: integer('alumnoId').references(() => alumnos.id).notNull(),
  turnoId: integer('turnoId').references(() => turnos.id).notNull(),
  estado: text('estado').default('presente'), // 'presente' | 'ausente' | 'retirado' | 'error'
  entrada: text('entrada'), // ISO timestamp (ej: 2024-12-07T07:00:00Z)
  salida: text('salida'), // ISO timestamp
  notas: text('notas'),
  espacio_id: integer('espacio_id'),
  espacio_nombre: text('espacio_nombre').notNull().default(''),
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
  updatedAt: text('updatedAt'),
});

export const usuarios = sqliteTable('usuarios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  usuario: text('usuario').notNull().unique(),
  nombre: text('nombre').notNull(),
  password_hash: text('password_hash').notNull(),
  rol: text('rol').notNull(), // 'usuario' | 'digitador' | 'administrador'
  activo: integer('activo').default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const parametros = sqliteTable('parametros', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  clave: text('clave').notNull().unique(),
  valor: text('valor').notNull(),
  descripcion: text('descripcion'),
  updated_at: text('updated_at').default('CURRENT_TIMESTAMP'),
});

export const diasEspeciales = sqliteTable('dias_especiales', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fecha: text('fecha').notNull(), // YYYY-MM-DD
  tipo: text('tipo').notNull(), // 'mantenimiento' | 'cerrado' | 'feriado' | 'actividad'
  jornada: text('jornada').notNull().default('dia_completo'), // 'dia_completo' | 'manana' | 'tarde'
  motivo: text('motivo').notNull(),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const tiposEspacio = sqliteTable('tipos_espacio', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const tiposUsoReserva = sqliteTable('tipos_uso_reserva', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const espacios = sqliteTable('espacios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  tipo: text('tipo').notNull(), // 'gimnasio' | 'sala_maquinas' | 'cancha_voleibol' | 'otro'
  tipo_personalizado_id: integer('tipo_personalizado_id').references(() => tiposEspacio.id),
  capacidad_default: integer('capacidad_default').notNull().default(25),
  activo: integer('activo').notNull().default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const profesoresHorarios = sqliteTable('profesores_horarios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  espacio_id: integer('espacio_id').references(() => espacios.id).notNull(),
  profesor_nombre: text('profesor_nombre').notNull(),
  dia_semana: integer('dia_semana').notNull(), // 1..7 (Lunes..Domingo)
  hora_inicio: text('hora_inicio').notNull(), // HH:mm
  hora_fin: text('hora_fin').notNull(), // HH:mm
  capacidad_clase: integer('capacidad_clase').notNull().default(25),
  activo: integer('activo').notNull().default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const reservasEspacios = sqliteTable('reservas_espacios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  espacio_id: integer('espacio_id').references(() => espacios.id).notNull(),
  fecha: text('fecha').notNull(), // YYYY-MM-DD
  hora_inicio: text('hora_inicio').notNull(), // HH:mm
  hora_fin: text('hora_fin').notNull(), // HH:mm
  solicitante: text('solicitante').notNull(),
  rut: text('rut'),
  solicitante_tipo: text('solicitante_tipo').notNull().default('interno'),
  responsable_id: integer('responsable_id'),
  telefono: text('telefono').notNull().default(''),
  correo: text('correo').notNull().default(''),
  solicitud_id: text('solicitud_id'),
  solicitud_hash: text('solicitud_hash').notNull().default(''),
  tipo_uso: text('tipo_uso').notNull().default('entrenamiento'),
  estado: text('estado').notNull().default('confirmada'), // 'confirmada' | 'pendiente' | 'cancelada'
  notas: text('notas'),
  llaves_entregadas: integer('llaves_entregadas').notNull().default(0),
  hora_entrega_llaves: text('hora_entrega_llaves').default(''),
  obs_inicio: text('obs_inicio').notNull().default(''),
  llaves_devueltas: integer('llaves_devueltas').notNull().default(0),
  hora_devolucion_llaves: text('hora_devolucion_llaves').default(''),
  obs_fin: text('obs_fin').notNull().default(''),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const responsables = sqliteTable('responsables', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull(),
  tipo: text('tipo').notNull(), // 'profesor' | 'encargado_area' | 'club' | 'particular'
  rut: text('rut').notNull().default(''),
  telefono: text('telefono').notNull().default(''),
  correo: text('correo').notNull().default(''),
  especialidades: text('especialidades').notNull().default(''),
  activo: integer('activo').notNull().default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const auditoria = sqliteTable('auditoria', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  usuario: text('usuario').notNull(),
  rol: text('rol').notNull(),
  accion: text('accion').notNull(),
  entidad: text('entidad').notNull(),
  detalle: text('detalle'),
  solicitud_id: text('solicitud_id'),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

// Plan Maestro Gestión Deportiva — Catálogos, Turnos Laborales y Bitácora

export const centrosCosto = sqliteTable('centros_costo', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  codigo: text('codigo').notNull().unique(),
  nombre: text('nombre').notNull(),
  activo: integer('activo').notNull().default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const disciplinas = sqliteTable('disciplinas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  nombre: text('nombre').notNull().unique(),
  activo: integer('activo').notNull().default(1),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const turnosLaborales = sqliteTable('turnos_laborales', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fecha: text('fecha').notNull(), // YYYY-MM-DD
  trabajador_saliente: text('trabajador_saliente').notNull(),
  trabajador_entrante: text('trabajador_entrante'),
  hora_apertura: text('hora_apertura').notNull(), // HH:mm
  hora_entrega: text('hora_entrega'), // HH:mm
  hora_recepcion: text('hora_recepcion'), // HH:mm
  estado: text('estado').notNull().default('abierto'), // 'abierto' | 'entregado' | 'recibido' | 'cerrado'
  observaciones: text('observaciones'),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
});

export const pendientesTurno = sqliteTable('pendientes_turno', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  turno_laboral_id: integer('turno_laboral_id')
    .references(() => turnosLaborales.id)
    .notNull(),
  espacio_id: integer('espacio_id').references(() => espacios.id),
  descripcion: text('descripcion').notNull(),
  prioridad: text('prioridad').notNull().default('media'), // 'baja' | 'media' | 'alta' | 'critica'
  estado: text('estado').notNull().default('pendiente'), // 'pendiente' | 'en_proceso' | 'resuelto'
  creado_por: text('creado_por').notNull(),
  resuelto_por: text('resuelto_por'),
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
  resuelto_at: text('resuelto_at'),
});

export const bitacoraIncidentes = sqliteTable('bitacora_incidentes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  fecha: text('fecha').notNull(), // YYYY-MM-DD
  hora: text('hora').notNull(), // HH:mm
  espacio_id: integer('espacio_id').references(() => espacios.id),
  responsable_actividad: text('responsable_actividad'),
  registrado_por: text('registrado_por').notNull(),
  categoria: text('categoria').notNull().default('operacional'), // 'operacional' | 'seguridad' | 'infraestructura' | 'equipamiento' | 'convivencia' | 'cierre' | 'otro'
  descripcion: text('descripcion').notNull(),
  prioridad: text('prioridad').notNull().default('media'), // 'baja' | 'media' | 'alta' | 'critica'
  acciones: text('acciones'),
  responsable_solucion: text('responsable_solucion'),
  estado: text('estado').notNull().default('abierto'), // 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado'
  tipo_registro: text('tipo_registro').notNull().default('incidente'), // 'incidente' | 'cierre_sin_novedades'
  created_at: text('created_at').default('CURRENT_TIMESTAMP'),
  resuelto_at: text('resuelto_at'),
});

export const rolesPermisos = sqliteTable(
  'roles_permisos',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    rol: text('rol').notNull(), // 'usuario' | 'digitador' | 'administrador'
    modulo: text('modulo').notNull(),
    puede_ver: integer('puede_ver').notNull().default(0),
    puede_editar: integer('puede_editar').notNull().default(0),
    updated_at: text('updated_at').default('CURRENT_TIMESTAMP'),
  },
  (table) => [uniqueIndex('idx_roles_permisos_rol_modulo').on(table.rol, table.modulo)]
);
