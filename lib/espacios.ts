import { and, asc, desc, eq, ne } from 'drizzle-orm';
import { getDb, type DB } from './db';
import {
  auditoria,
  espacios,
  profesoresHorarios,
  reservasEspacios,
} from './schema';

export type TipoEspacio = 'gimnasio' | 'sala_maquinas' | 'cancha_voleibol' | 'otro';
export type EstadoReservaEspacio = 'confirmada' | 'pendiente' | 'cancelada';

export const TIPOS_ESPACIO: readonly TipoEspacio[] = [
  'gimnasio',
  'sala_maquinas',
  'cancha_voleibol',
  'otro',
] as const;

export const ESTADOS_RESERVA_ESPACIO: readonly EstadoReservaEspacio[] = [
  'confirmada',
  'pendiente',
  'cancelada',
] as const;

export interface EspacioRecord {
  id: number;
  nombre: string;
  tipo: TipoEspacio;
  capacidad_default: number;
  activo: number;
  created_at: string | null;
}

export interface ProfesorHorarioRecord {
  id: number;
  espacio_id: number;
  espacio_nombre?: string;
  profesor_nombre: string;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  capacidad_clase: number;
  activo: number;
  created_at: string | null;
}

export interface ReservaEspacioRecord {
  id: number;
  espacio_id: number;
  espacio_nombre?: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  solicitante: string;
  rut: string | null;
  tipo_uso: string;
  estado: EstadoReservaEspacio;
  notas: string | null;
  llaves_entregadas: number;
  hora_entrega_llaves: string;
  obs_inicio: string;
  llaves_devueltas: number;
  hora_devolucion_llaves: string;
  obs_fin: string;
  created_at: string | null;
}

export interface AuditoriaRecord {
  id: number;
  usuario: string;
  rol: string;
  accion: string;
  entidad: string;
  detalle: string | null;
  created_at: string | null;
}

async function getD1(): Promise<DB | null> {
  try {
    const cfModuleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ cfModuleName)) as {
      env?: Record<string, unknown>;
    };
    if (cf?.env?.DB) {
      return getDb(cf.env as Parameters<typeof getDb>[0]);
    }
  } catch {
    // Fallback a memoria en entornos sin runtime Cloudflare Workers
  }
  return null;
}

async function resolveDb(env?: Record<string, unknown>): Promise<DB | null> {
  if (env?.DB) {
    return getDb(env as Parameters<typeof getDb>[0]);
  }
  return getD1();
}

interface EspaciosMemoryStore {
  espaciosNextId: number;
  espacios: EspacioRecord[];
  horariosNextId: number;
  horarios: ProfesorHorarioRecord[];
  reservasNextId: number;
  reservas: ReservaEspacioRecord[];
  auditoriaNextId: number;
  auditoria: AuditoriaRecord[];
}

const globalForEspacios = globalThis as unknown as {
  __tonwaEspaciosMemoryStore?: EspaciosMemoryStore;
};

function getMemoryStore(): EspaciosMemoryStore {
  if (!globalForEspacios.__tonwaEspaciosMemoryStore) {
    const now = new Date().toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
    globalForEspacios.__tonwaEspaciosMemoryStore = {
      espaciosNextId: 5,
      espacios: [
        { id: 1, nombre: 'Gimnasio Principal', tipo: 'gimnasio', capacidad_default: 25, activo: 1, created_at: now },
        { id: 2, nombre: 'Sala de Máquinas 1', tipo: 'sala_maquinas', capacidad_default: 20, activo: 1, created_at: now },
        { id: 3, nombre: 'Sala de Máquinas 2', tipo: 'sala_maquinas', capacidad_default: 25, activo: 1, created_at: now },
        { id: 4, nombre: 'Cancha de Vóleibol', tipo: 'cancha_voleibol', capacidad_default: 14, activo: 1, created_at: now },
      ],
      horariosNextId: 5,
      horarios: [
        { id: 1, espacio_id: 1, profesor_nombre: 'Prof. Rodrigo Morales', dia_semana: 1, hora_inicio: '07:00', hora_fin: '09:00', capacidad_clase: 25, activo: 1, created_at: now },
        { id: 2, espacio_id: 2, profesor_nombre: 'Prof. Valentina Soto', dia_semana: 1, hora_inicio: '08:00', hora_fin: '12:00', capacidad_clase: 20, activo: 1, created_at: now },
        { id: 3, espacio_id: 3, profesor_nombre: 'Prof. Sebastián Rojas', dia_semana: 1, hora_inicio: '14:00', hora_fin: '21:00', capacidad_clase: 25, activo: 1, created_at: now },
        { id: 4, espacio_id: 4, profesor_nombre: 'Prof. Andrés Vega', dia_semana: 2, hora_inicio: '17:00', hora_fin: '19:00', capacidad_clase: 14, activo: 1, created_at: now },
      ],
      reservasNextId: 3,
      reservas: [
        { id: 1, espacio_id: 4, fecha: tomorrow, hora_inicio: '19:00', hora_fin: '20:30', solicitante: 'Selección Vóleibol Femenino', rut: '18.234.567-8', tipo_uso: 'entrenamiento', estado: 'confirmada', notas: 'Entrenamiento preparatorio torneo comunal', llaves_entregadas: 0, hora_entrega_llaves: '', obs_inicio: '', llaves_devueltas: 0, hora_devolucion_llaves: '', obs_fin: '', created_at: now },
        { id: 2, espacio_id: 4, fecha: dayAfter, hora_inicio: '18:00', hora_fin: '19:30', solicitante: 'Club Deportivo Tonwa', rut: '16.543.210-K', tipo_uso: 'partido_amistoso', estado: 'confirmada', notas: 'Partido amistoso mixto', llaves_entregadas: 0, hora_entrega_llaves: '', obs_inicio: '', llaves_devueltas: 0, hora_devolucion_llaves: '', obs_fin: '', created_at: now },
      ],
      auditoriaNextId: 1,
      auditoria: [],
    };
  }
  return globalForEspacios.__tonwaEspaciosMemoryStore;
}

function mapEspacio(r: typeof espacios.$inferSelect): EspacioRecord {
  return {
    id: r.id,
    nombre: r.nombre,
    tipo: r.tipo as TipoEspacio,
    capacidad_default: r.capacidad_default,
    activo: r.activo,
    created_at: r.created_at ?? null,
  };
}

function mapHorario(
  r: typeof profesoresHorarios.$inferSelect,
  espacioNombre?: string
): ProfesorHorarioRecord {
  return {
    id: r.id,
    espacio_id: r.espacio_id,
    espacio_nombre: espacioNombre,
    profesor_nombre: r.profesor_nombre,
    dia_semana: r.dia_semana,
    hora_inicio: r.hora_inicio,
    hora_fin: r.hora_fin,
    capacidad_clase: r.capacidad_clase,
    activo: r.activo,
    created_at: r.created_at ?? null,
  };
}

function mapReserva(
  r: typeof reservasEspacios.$inferSelect,
  espacioNombre?: string
): ReservaEspacioRecord {
  return {
    id: r.id,
    espacio_id: r.espacio_id,
    espacio_nombre: espacioNombre,
    fecha: r.fecha,
    hora_inicio: r.hora_inicio,
    hora_fin: r.hora_fin,
    solicitante: r.solicitante,
    rut: r.rut ?? null,
    tipo_uso: r.tipo_uso,
    estado: (r.estado as EstadoReservaEspacio) || 'confirmada',
    notas: r.notas ?? null,
    llaves_entregadas: r.llaves_entregadas ?? 0,
    hora_entrega_llaves: r.hora_entrega_llaves ?? '',
    obs_inicio: r.obs_inicio ?? '',
    llaves_devueltas: r.llaves_devueltas ?? 0,
    hora_devolucion_llaves: r.hora_devolucion_llaves ?? '',
    obs_fin: r.obs_fin ?? '',
    created_at: r.created_at ?? null,
  };
}

function mapAuditoria(r: typeof auditoria.$inferSelect): AuditoriaRecord {
  return {
    id: r.id,
    usuario: r.usuario,
    rol: r.rol,
    accion: r.accion,
    entidad: r.entidad,
    detalle: r.detalle ?? null,
    created_at: r.created_at ?? null,
  };
}

// ==================== ESPACIOS ====================

export async function listarEspacios(
  options?: { soloActivos?: boolean },
  env?: Record<string, unknown>
): Promise<EspacioRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const query = options?.soloActivos
      ? db.select().from(espacios).where(eq(espacios.activo, 1)).orderBy(asc(espacios.id))
      : db.select().from(espacios).orderBy(asc(espacios.id));
    const rows = await query;
    return rows.map(mapEspacio);
  }

  const items = getMemoryStore().espacios;
  return (options?.soloActivos ? items.filter((e) => e.activo === 1) : [...items]).sort(
    (a, b) => a.id - b.id
  );
}

export async function obtenerEspacioPorId(
  id: number,
  env?: Record<string, unknown>
): Promise<EspacioRecord | null> {
  const db = await resolveDb(env);
  if (db) {
    const rows = await db.select().from(espacios).where(eq(espacios.id, id)).limit(1);
    return rows[0] ? mapEspacio(rows[0]) : null;
  }
  return getMemoryStore().espacios.find((e) => e.id === id) ?? null;
}

export async function crearEspacio(
  input: {
    nombre: string;
    tipo: TipoEspacio;
    capacidad_default?: number;
    activo?: number;
  },
  env?: Record<string, unknown>
): Promise<EspacioRecord> {
  const capacidad = input.capacidad_default ?? 25;
  const activo = input.activo ?? 1;
  const db = await resolveDb(env);
  if (db) {
    const [inserted] = await db
      .insert(espacios)
      .values({
        nombre: input.nombre,
        tipo: input.tipo,
        capacidad_default: capacidad,
        activo,
      })
      .returning();
    return mapEspacio(inserted);
  }

  const store = getMemoryStore();
  if (store.espacios.some((e) => e.nombre.toLowerCase() === input.nombre.toLowerCase())) {
    throw new Error('UNIQUE constraint failed: espacios.nombre');
  }
  const record: EspacioRecord = {
    id: store.espaciosNextId++,
    nombre: input.nombre,
    tipo: input.tipo,
    capacidad_default: capacidad,
    activo,
    created_at: new Date().toISOString(),
  };
  store.espacios.push(record);
  return record;
}

export async function actualizarEspacio(
  id: number,
  updates: {
    nombre?: string;
    tipo?: TipoEspacio;
    capacidad_default?: number;
    activo?: number;
  },
  env?: Record<string, unknown>
): Promise<EspacioRecord | null> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db.select().from(espacios).where(eq(espacios.id, id)).limit(1);
    if (!existing[0]) return null;
    if (Object.keys(updates).length === 0) return mapEspacio(existing[0]);

    const [updated] = await db
      .update(espacios)
      .set(updates)
      .where(eq(espacios.id, id))
      .returning();
    return updated ? mapEspacio(updated) : null;
  }

  const store = getMemoryStore();
  const idx = store.espacios.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  store.espacios[idx] = { ...store.espacios[idx], ...updates };
  return store.espacios[idx];
}

export async function eliminarEspacio(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db.select().from(espacios).where(eq(espacios.id, id)).limit(1);
    if (!existing[0]) return false;
    await db.delete(espacios).where(eq(espacios.id, id));
    return true;
  }

  const store = getMemoryStore();
  const prevLen = store.espacios.length;
  store.espacios = store.espacios.filter((e) => e.id !== id);
  return store.espacios.length < prevLen;
}

// ==================== PROFESORES / HORARIOS ====================

export async function listarHorarios(
  filters?: { espacioId?: number; diaSemana?: number },
  env?: Record<string, unknown>
): Promise<ProfesorHorarioRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const conditions = [];
    if (filters?.espacioId) conditions.push(eq(profesoresHorarios.espacio_id, filters.espacioId));
    if (filters?.diaSemana) conditions.push(eq(profesoresHorarios.dia_semana, filters.diaSemana));

    const query = db
      .select({
        horario: profesoresHorarios,
        espacioNombre: espacios.nombre,
      })
      .from(profesoresHorarios)
      .leftJoin(espacios, eq(profesoresHorarios.espacio_id, espacios.id));

    const rows =
      conditions.length > 0
        ? await query
            .where(and(...conditions))
            .orderBy(asc(profesoresHorarios.dia_semana), asc(profesoresHorarios.hora_inicio))
        : await query.orderBy(
            asc(profesoresHorarios.dia_semana),
            asc(profesoresHorarios.hora_inicio)
          );

    return rows.map((r) => mapHorario(r.horario, r.espacioNombre ?? undefined));
  }

  const store = getMemoryStore();
  const espacioMap = new Map(store.espacios.map((e) => [e.id, e.nombre]));
  return store.horarios
    .filter((h) => {
      if (filters?.espacioId && h.espacio_id !== filters.espacioId) return false;
      if (filters?.diaSemana && h.dia_semana !== filters.diaSemana) return false;
      return true;
    })
    .map((h) => ({ ...h, espacio_nombre: espacioMap.get(h.espacio_id) }))
    .sort((a, b) =>
      a.dia_semana !== b.dia_semana
        ? a.dia_semana - b.dia_semana
        : a.hora_inicio.localeCompare(b.hora_inicio)
    );
}

export class HorarioSolapadoError extends Error {
  public readonly status = 409;
  public readonly conflicto: ProfesorHorarioRecord;

  constructor(message: string, conflicto: ProfesorHorarioRecord) {
    super(message);
    this.name = 'HorarioSolapadoError';
    this.conflicto = conflicto;
  }
}

export class HorarioInvalidoError extends Error {
  public readonly status = 400;

  constructor(message: string) {
    super(message);
    this.name = 'HorarioInvalidoError';
  }
}

export async function verificarSolapamientoHorario(
  espacio_id: number,
  dia_semana: number,
  hora_inicio: string,
  hora_fin: string,
  excludeId?: number,
  env?: Record<string, unknown>
): Promise<void> {
  const db = await resolveDb(env);

  let existentes: ProfesorHorarioRecord[] = [];
  if (db) {
    const rows = await db
      .select({
        horario: profesoresHorarios,
        espacioNombre: espacios.nombre,
      })
      .from(profesoresHorarios)
      .leftJoin(espacios, eq(profesoresHorarios.espacio_id, espacios.id))
      .where(
        and(
          eq(profesoresHorarios.espacio_id, espacio_id),
          eq(profesoresHorarios.dia_semana, dia_semana),
          eq(profesoresHorarios.activo, 1)
        )
      )
      .orderBy(asc(profesoresHorarios.hora_inicio));

    existentes = rows.map((r) => mapHorario(r.horario, r.espacioNombre ?? undefined));
  } else {
    const store = getMemoryStore();
    const espacioMap = new Map(store.espacios.map((e) => [e.id, e.nombre]));
    existentes = store.horarios
      .filter(
        (h) =>
          h.espacio_id === espacio_id &&
          h.dia_semana === dia_semana &&
          h.activo === 1
      )
      .map((h) => ({ ...h, espacio_nombre: espacioMap.get(h.espacio_id) }));
  }

  for (const exist of existentes) {
    if (excludeId !== undefined && exist.id === excludeId) continue;
    if (hora_inicio < exist.hora_fin && hora_fin > exist.hora_inicio) {
      let espacioNombre = exist.espacio_nombre;
      if (!espacioNombre) {
        const esp = await obtenerEspacioPorId(espacio_id, env);
        espacioNombre = esp?.nombre ?? `Espacio #${espacio_id}`;
      }
      const message = `La sala "${espacioNombre}" ya se encuentra utilizada de ${exist.hora_inicio} a ${exist.hora_fin} (${exist.profesor_nombre}). Selecciona otro horario disponible.`;
      throw new HorarioSolapadoError(message, exist);
    }
  }
}

export async function crearHorario(
  input: {
    espacio_id: number;
    profesor_nombre: string;
    dia_semana: number;
    hora_inicio: string;
    hora_fin: string;
    capacidad_clase?: number;
    activo?: number;
  },
  env?: Record<string, unknown>
): Promise<ProfesorHorarioRecord> {
  const capacidad_clase = input.capacidad_clase ?? 25;
  const activo = input.activo ?? 1;

  if (activo === 1) {
    await verificarSolapamientoHorario(
      input.espacio_id,
      input.dia_semana,
      input.hora_inicio,
      input.hora_fin,
      undefined,
      env
    );
  }

  const db = await resolveDb(env);
  if (db) {
    const [inserted] = await db
      .insert(profesoresHorarios)
      .values({
        espacio_id: input.espacio_id,
        profesor_nombre: input.profesor_nombre,
        dia_semana: input.dia_semana,
        hora_inicio: input.hora_inicio,
        hora_fin: input.hora_fin,
        capacidad_clase,
        activo,
      })
      .returning();
    const esp = await obtenerEspacioPorId(inserted.espacio_id, env);
    return mapHorario(inserted, esp?.nombre);
  }

  const store = getMemoryStore();
  const esp = store.espacios.find((e) => e.id === input.espacio_id);
  const record: ProfesorHorarioRecord = {
    id: store.horariosNextId++,
    espacio_id: input.espacio_id,
    espacio_nombre: esp?.nombre,
    profesor_nombre: input.profesor_nombre,
    dia_semana: input.dia_semana,
    hora_inicio: input.hora_inicio,
    hora_fin: input.hora_fin,
    capacidad_clase,
    activo,
    created_at: new Date().toISOString(),
  };
  store.horarios.push(record);
  return record;
}

export async function actualizarHorario(
  id: number,
  updates: {
    espacio_id?: number;
    profesor_nombre?: string;
    dia_semana?: number;
    hora_inicio?: string;
    hora_fin?: string;
    capacidad_clase?: number;
    activo?: number;
  },
  env?: Record<string, unknown>
): Promise<ProfesorHorarioRecord | null> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select()
      .from(profesoresHorarios)
      .where(eq(profesoresHorarios.id, id))
      .limit(1);
    if (!existing[0]) return null;
    if (Object.keys(updates).length === 0) {
      const esp = await obtenerEspacioPorId(existing[0].espacio_id, env);
      return mapHorario(existing[0], esp?.nombre);
    }

    const nextEspacioId = updates.espacio_id ?? existing[0].espacio_id;
    const nextDia = updates.dia_semana ?? existing[0].dia_semana;
    const nextInicio = updates.hora_inicio ?? existing[0].hora_inicio;
    const nextFin = updates.hora_fin ?? existing[0].hora_fin;
    const nextActivo = updates.activo ?? existing[0].activo;

    if (nextInicio >= nextFin) {
      throw new HorarioInvalidoError('hora_inicio debe ser menor que hora_fin');
    }

    if (nextActivo === 1) {
      await verificarSolapamientoHorario(
        nextEspacioId,
        nextDia,
        nextInicio,
        nextFin,
        id,
        env
      );
    }

    const [updated] = await db
      .update(profesoresHorarios)
      .set(updates)
      .where(eq(profesoresHorarios.id, id))
      .returning();
    if (!updated) return null;
    const esp = await obtenerEspacioPorId(updated.espacio_id, env);
    return mapHorario(updated, esp?.nombre);
  }

  const store = getMemoryStore();
  const idx = store.horarios.findIndex((h) => h.id === id);
  if (idx === -1) return null;
  const current = store.horarios[idx];
  const nextEspacioId = updates.espacio_id ?? current.espacio_id;
  const nextDia = updates.dia_semana ?? current.dia_semana;
  const nextInicio = updates.hora_inicio ?? current.hora_inicio;
  const nextFin = updates.hora_fin ?? current.hora_fin;
  const nextActivo = updates.activo ?? current.activo;

  if (nextInicio >= nextFin) {
    throw new HorarioInvalidoError('hora_inicio debe ser menor que hora_fin');
  }

  if (nextActivo === 1) {
    await verificarSolapamientoHorario(
      nextEspacioId,
      nextDia,
      nextInicio,
      nextFin,
      id,
      env
    );
  }

  store.horarios[idx] = { ...current, ...updates };
  const esp = store.espacios.find((e) => e.id === store.horarios[idx].espacio_id);
  return { ...store.horarios[idx], espacio_nombre: esp?.nombre };
}

export async function eliminarHorario(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select()
      .from(profesoresHorarios)
      .where(eq(profesoresHorarios.id, id))
      .limit(1);
    if (!existing[0]) return false;
    await db.delete(profesoresHorarios).where(eq(profesoresHorarios.id, id));
    return true;
  }

  const store = getMemoryStore();
  const prevLen = store.horarios.length;
  store.horarios = store.horarios.filter((h) => h.id !== id);
  return store.horarios.length < prevLen;
}

// ==================== RESERVAS DE ESPACIOS ====================

export class ReservaSolapadaError extends Error {
  public readonly status = 409;
  public readonly conflicto: ReservaEspacioRecord;

  constructor(message: string, conflicto: ReservaEspacioRecord) {
    super(message);
    this.name = 'ReservaSolapadaError';
    this.conflicto = conflicto;
  }
}

export async function verificarSolapamientoReserva(
  params: {
    espacio_id: number;
    fecha: string;
    hora_inicio: string;
    hora_fin: string;
    excludeId?: number;
  },
  env?: Record<string, unknown>
): Promise<void> {
  const { espacio_id, fecha, hora_inicio, hora_fin, excludeId } = params;
  const db = await resolveDb(env);

  let existentes: ReservaEspacioRecord[] = [];
  if (db) {
    const rows = await db
      .select({
        reserva: reservasEspacios,
        espacioNombre: espacios.nombre,
      })
      .from(reservasEspacios)
      .leftJoin(espacios, eq(reservasEspacios.espacio_id, espacios.id))
      .where(
        and(
          eq(reservasEspacios.espacio_id, espacio_id),
          eq(reservasEspacios.fecha, fecha),
          ne(reservasEspacios.estado, 'cancelada')
        )
      )
      .orderBy(asc(reservasEspacios.hora_inicio));

    existentes = rows.map((r) => mapReserva(r.reserva, r.espacioNombre ?? undefined));
  } else {
    const store = getMemoryStore();
    const espacioMap = new Map(store.espacios.map((e) => [e.id, e.nombre]));
    existentes = store.reservas
      .filter(
        (r) =>
          r.espacio_id === espacio_id &&
          r.fecha === fecha &&
          r.estado !== 'cancelada'
      )
      .map((r) => ({ ...r, espacio_nombre: espacioMap.get(r.espacio_id) }));
  }

  for (const existente of existentes) {
    if (excludeId !== undefined && existente.id === excludeId) continue;
    // Solapamiento estricto de intervalos: nuevaInicio < existenteFin && nuevaFin > existenteInicio
    if (hora_inicio < existente.hora_fin && hora_fin > existente.hora_inicio) {
      let espacioNombre = existente.espacio_nombre;
      if (!espacioNombre) {
        const esp = await obtenerEspacioPorId(espacio_id, env);
        espacioNombre = esp?.nombre ?? `Espacio #${espacio_id}`;
      }
      const existInicio = existente.hora_inicio;
      const existFin = existente.hora_fin;
      const message = `No es posible confirmar esta reserva. ${espacioNombre} ya está ocupada entre ${existInicio} y ${existFin}. Seleccione otro horario disponible.`;
      throw new ReservaSolapadaError(message, existente);
    }
  }
}

export async function listarReservasEspacios(
  filters?: { espacioId?: number; fecha?: string; estado?: string },
  env?: Record<string, unknown>
): Promise<ReservaEspacioRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const conditions = [];
    if (filters?.espacioId) conditions.push(eq(reservasEspacios.espacio_id, filters.espacioId));
    if (filters?.fecha) conditions.push(eq(reservasEspacios.fecha, filters.fecha));
    if (filters?.estado) conditions.push(eq(reservasEspacios.estado, filters.estado));

    const query = db
      .select({
        reserva: reservasEspacios,
        espacioNombre: espacios.nombre,
      })
      .from(reservasEspacios)
      .leftJoin(espacios, eq(reservasEspacios.espacio_id, espacios.id));

    const rows =
      conditions.length > 0
        ? await query
            .where(and(...conditions))
            .orderBy(desc(reservasEspacios.fecha), asc(reservasEspacios.hora_inicio))
        : await query.orderBy(
            desc(reservasEspacios.fecha),
            asc(reservasEspacios.hora_inicio)
          );

    return rows.map((r) => mapReserva(r.reserva, r.espacioNombre ?? undefined));
  }

  const store = getMemoryStore();
  const espacioMap = new Map(store.espacios.map((e) => [e.id, e.nombre]));
  return store.reservas
    .filter((r) => {
      if (filters?.espacioId && r.espacio_id !== filters.espacioId) return false;
      if (filters?.fecha && r.fecha !== filters.fecha) return false;
      if (filters?.estado && r.estado !== filters.estado) return false;
      return true;
    })
    .map((r) => ({ ...r, espacio_nombre: espacioMap.get(r.espacio_id) }))
    .sort((a, b) =>
      b.fecha !== a.fecha
        ? b.fecha.localeCompare(a.fecha)
        : a.hora_inicio.localeCompare(b.hora_inicio)
    );
}

export async function crearReservaEspacio(
  input: {
    espacio_id: number;
    fecha: string;
    hora_inicio: string;
    hora_fin: string;
    solicitante: string;
    rut?: string | null;
    tipo_uso?: string;
    estado?: EstadoReservaEspacio;
    notas?: string | null;
  },
  env?: Record<string, unknown>
): Promise<ReservaEspacioRecord> {
  const tipo_uso = input.tipo_uso || 'entrenamiento';
  const estado = input.estado || 'confirmada';

  if (estado !== 'cancelada') {
    await verificarSolapamientoReserva(
      {
        espacio_id: input.espacio_id,
        fecha: input.fecha,
        hora_inicio: input.hora_inicio,
        hora_fin: input.hora_fin,
      },
      env
    );
  }

  const db = await resolveDb(env);
  if (db) {
    const [inserted] = await db
      .insert(reservasEspacios)
      .values({
        espacio_id: input.espacio_id,
        fecha: input.fecha,
        hora_inicio: input.hora_inicio,
        hora_fin: input.hora_fin,
        solicitante: input.solicitante,
        rut: input.rut ?? null,
        tipo_uso,
        estado,
        notas: input.notas ?? null,
      })
      .returning();
    const esp = await obtenerEspacioPorId(inserted.espacio_id, env);
    return mapReserva(inserted, esp?.nombre);
  }

  const store = getMemoryStore();
  const esp = store.espacios.find((e) => e.id === input.espacio_id);
  const record: ReservaEspacioRecord = {
    id: store.reservasNextId++,
    espacio_id: input.espacio_id,
    espacio_nombre: esp?.nombre,
    fecha: input.fecha,
    hora_inicio: input.hora_inicio,
    hora_fin: input.hora_fin,
    solicitante: input.solicitante,
    rut: input.rut ?? null,
    tipo_uso,
    estado,
    notas: input.notas ?? null,
    llaves_entregadas: 0,
    hora_entrega_llaves: '',
    obs_inicio: '',
    llaves_devueltas: 0,
    hora_devolucion_llaves: '',
    obs_fin: '',
    created_at: new Date().toISOString(),
  };
  store.reservas.push(record);
  return record;
}

export async function actualizarReservaEspacio(
  id: number,
  updates: {
    espacio_id?: number;
    fecha?: string;
    hora_inicio?: string;
    hora_fin?: string;
    solicitante?: string;
    rut?: string | null;
    tipo_uso?: string;
    estado?: EstadoReservaEspacio;
    notas?: string | null;
    llaves_entregadas?: number;
    hora_entrega_llaves?: string;
    obs_inicio?: string;
    llaves_devueltas?: number;
    hora_devolucion_llaves?: string;
    obs_fin?: string;
  },
  env?: Record<string, unknown>
): Promise<ReservaEspacioRecord | null> {
  const needsOverlapCheck =
    updates.espacio_id !== undefined ||
    updates.fecha !== undefined ||
    updates.hora_inicio !== undefined ||
    updates.hora_fin !== undefined ||
    updates.estado !== undefined;

  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select()
      .from(reservasEspacios)
      .where(eq(reservasEspacios.id, id))
      .limit(1);
    if (!existing[0]) return null;
    if (Object.keys(updates).length === 0) {
      const esp = await obtenerEspacioPorId(existing[0].espacio_id, env);
      return mapReserva(existing[0], esp?.nombre);
    }

    const nextEstado = (updates.estado ?? existing[0].estado) as EstadoReservaEspacio;
    if (needsOverlapCheck && nextEstado !== 'cancelada') {
      await verificarSolapamientoReserva(
        {
          espacio_id: updates.espacio_id ?? existing[0].espacio_id,
          fecha: updates.fecha ?? existing[0].fecha,
          hora_inicio: updates.hora_inicio ?? existing[0].hora_inicio,
          hora_fin: updates.hora_fin ?? existing[0].hora_fin,
          excludeId: id,
        },
        env
      );
    }

    const [updated] = await db
      .update(reservasEspacios)
      .set(updates)
      .where(eq(reservasEspacios.id, id))
      .returning();
    if (!updated) return null;
    const esp = await obtenerEspacioPorId(updated.espacio_id, env);
    return mapReserva(updated, esp?.nombre);
  }

  const store = getMemoryStore();
  const idx = store.reservas.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  const current = store.reservas[idx];
  const nextEstado = updates.estado ?? current.estado;
  if (needsOverlapCheck && nextEstado !== 'cancelada') {
    await verificarSolapamientoReserva(
      {
        espacio_id: updates.espacio_id ?? current.espacio_id,
        fecha: updates.fecha ?? current.fecha,
        hora_inicio: updates.hora_inicio ?? current.hora_inicio,
        hora_fin: updates.hora_fin ?? current.hora_fin,
        excludeId: id,
      },
      env
    );
  }
  store.reservas[idx] = { ...current, ...updates };
  const esp = store.espacios.find((e) => e.id === store.reservas[idx].espacio_id);
  return { ...store.reservas[idx], espacio_nombre: esp?.nombre };
}

export async function cancelarReservaEspacio(
  id: number,
  env?: Record<string, unknown>
): Promise<ReservaEspacioRecord | null> {
  return actualizarReservaEspacio(id, { estado: 'cancelada' }, env);
}

export async function eliminarReservaEspacio(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select()
      .from(reservasEspacios)
      .where(eq(reservasEspacios.id, id))
      .limit(1);
    if (!existing[0]) return false;
    await db.delete(reservasEspacios).where(eq(reservasEspacios.id, id));
    return true;
  }

  const store = getMemoryStore();
  const prevLen = store.reservas.length;
  store.reservas = store.reservas.filter((r) => r.id !== id);
  return store.reservas.length < prevLen;
}

// ==================== AUDITORÍA ====================

export async function registrarAuditoria(
  input: {
    usuario: string;
    rol: string;
    accion: string;
    entidad: string;
    detalle?: string | null;
  },
  env?: Record<string, unknown>
): Promise<AuditoriaRecord | null> {
  try {
    const db = await resolveDb(env);
    if (db) {
      const [inserted] = await db
        .insert(auditoria)
        .values({
          usuario: input.usuario,
          rol: input.rol,
          accion: input.accion,
          entidad: input.entidad,
          detalle: input.detalle ?? null,
        })
        .returning();
      return mapAuditoria(inserted);
    }

    const store = getMemoryStore();
    const record: AuditoriaRecord = {
      id: store.auditoriaNextId++,
      usuario: input.usuario,
      rol: input.rol,
      accion: input.accion,
      entidad: input.entidad,
      detalle: input.detalle ?? null,
      created_at: new Date().toISOString(),
    };
    store.auditoria.unshift(record);
    return record;
  } catch (err) {
    console.error('Error registrando auditoría:', err);
    return null;
  }
}

export async function listarAuditoria(
  limit = 100,
  env?: Record<string, unknown>
): Promise<AuditoriaRecord[]> {
  const safeLimit = Math.min(Math.max(1, limit), 200);
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select()
      .from(auditoria)
      .orderBy(desc(auditoria.id))
      .limit(safeLimit);
    return rows.map(mapAuditoria);
  }

  return getMemoryStore().auditoria.slice(0, safeLimit);
}
