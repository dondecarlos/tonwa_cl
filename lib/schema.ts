import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';

// Sala de Máquinas — Gestión de alumnos y turnos

export const alumnos = sqliteTable('alumnos', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  rut: text('rut').notNull().unique(), // RUT sin puntos ni guiones (ej: 12345678-9)
  nombre: text('nombre').notNull(), // NOMBRE APELLIDOS
  edad: integer('edad').notNull(),
  estado: text('estado').default('activo'), // 'activo' | 'inactivo'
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
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
  updatedAt: text('updatedAt'),
});
