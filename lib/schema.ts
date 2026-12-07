import { sqliteTable, text, integer, primaryKey } from 'drizzle-orm/sqlite-core';

export const usuarios = sqliteTable('usuarios', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  password: text('password').notNull(),
  nombre: text('nombre').notNull(),
  rol: text('rol').default('usuario'),
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
  updatedAt: text('updatedAt'),
});

export const asistentes = sqliteTable('asistentes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  userId: integer('userId').references(() => usuarios.id),
  nombre: text('nombre').notNull(),
  email: text('email').notNull(),
  telefono: text('telefono'),
  estado: text('estado').default('activo'),
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
});

export const reservas = sqliteTable('reservas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  asistenteId: integer('asistenteId').references(() => asistentes.id),
  fecha: text('fecha').notNull(),
  hora: text('hora').notNull(),
  duracion: integer('duracion').default(60),
  descripcion: text('descripcion'),
  estado: text('estado').default('pendiente'),
  createdAt: text('createdAt').default('CURRENT_TIMESTAMP'),
  updatedAt: text('updatedAt'),
});
