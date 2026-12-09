import { desc, eq } from 'drizzle-orm';
import { getDb, type DB } from './db';
import { diasEspeciales } from './schema';

export type TipoDiaEspecial = 'mantenimiento' | 'cerrado' | 'feriado' | 'actividad';
export type JornadaDiaEspecial = 'dia_completo' | 'manana' | 'tarde';

export const TIPOS_DIA_ESPECIAL: readonly TipoDiaEspecial[] = [
  'mantenimiento',
  'cerrado',
  'feriado',
  'actividad',
] as const;

export const JORNADAS_DIA_ESPECIAL: readonly JornadaDiaEspecial[] = [
  'dia_completo',
  'manana',
  'tarde',
] as const;

export interface DiaEspecialRecord {
  id: number;
  fecha: string;
  tipo: TipoDiaEspecial;
  jornada: JornadaDiaEspecial;
  motivo: string;
  created_at: string | null;
}

export function normalizeJornada(value: unknown): JornadaDiaEspecial {
  if (value === 'manana' || value === 'tarde' || value === 'dia_completo') {
    return value;
  }
  return 'dia_completo';
}

function mapRow(r: typeof diasEspeciales.$inferSelect): DiaEspecialRecord {
  return {
    id: r.id,
    fecha: r.fecha,
    tipo: r.tipo as TipoDiaEspecial,
    jornada: normalizeJornada(r.jornada),
    motivo: r.motivo,
    created_at: r.created_at ?? null,
  };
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

interface DiasEspecialesMemoryStore {
  nextId: number;
  items: DiaEspecialRecord[];
}

const globalForDiasEspeciales = globalThis as unknown as {
  __tonwaDiasEspecialesMemoryStore?: DiasEspecialesMemoryStore;
};

function getMemoryStore(): DiasEspecialesMemoryStore {
  if (!globalForDiasEspeciales.__tonwaDiasEspecialesMemoryStore) {
    globalForDiasEspeciales.__tonwaDiasEspecialesMemoryStore = {
      nextId: 1,
      items: [],
    };
  }
  return globalForDiasEspeciales.__tonwaDiasEspecialesMemoryStore;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function listarDiasEspeciales(
  env?: Record<string, unknown>
): Promise<DiaEspecialRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select()
      .from(diasEspeciales)
      .orderBy(desc(diasEspeciales.fecha), desc(diasEspeciales.id));

    return rows.map(mapRow);
  }

  return [...getMemoryStore().items].sort((a, b) => {
    if (b.fecha !== a.fecha) return b.fecha.localeCompare(a.fecha);
    return b.id - a.id;
  });
}

export async function crearDiaEspecial(
  input: {
    fecha: string;
    tipo: TipoDiaEspecial;
    jornada?: JornadaDiaEspecial;
    motivo: string;
  },
  env?: Record<string, unknown>
): Promise<DiaEspecialRecord> {
  const now = new Date().toISOString();
  const jornada = normalizeJornada(input.jornada);
  const db = await resolveDb(env);
  if (db) {
    const inserted = await db
      .insert(diasEspeciales)
      .values({
        fecha: input.fecha,
        tipo: input.tipo,
        jornada,
        motivo: input.motivo,
        created_at: now,
      })
      .returning();

    const row = inserted[0];
    return {
      ...mapRow(row),
      created_at: row.created_at ?? now,
    };
  }

  const store = getMemoryStore();
  const record: DiaEspecialRecord = {
    id: store.nextId++,
    fecha: input.fecha,
    tipo: input.tipo,
    jornada,
    motivo: input.motivo,
    created_at: now,
  };
  store.items.push(record);
  return record;
}

export async function actualizarDiaEspecial(
  id: number,
  data: {
    fecha?: string;
    tipo?: TipoDiaEspecial;
    jornada?: JornadaDiaEspecial;
    motivo?: string;
  },
  env?: Record<string, unknown>
): Promise<DiaEspecialRecord | null> {
  const db = await resolveDb(env);
  if (db) {
    const updateFields: Partial<{
      fecha: string;
      tipo: string;
      jornada: string;
      motivo: string;
    }> = {};

    if (data.fecha !== undefined) updateFields.fecha = data.fecha.trim();
    if (data.tipo !== undefined) updateFields.tipo = data.tipo;
    if (data.jornada !== undefined) updateFields.jornada = normalizeJornada(data.jornada);
    if (data.motivo !== undefined) updateFields.motivo = data.motivo.trim();

    if (Object.keys(updateFields).length === 0) {
      const existing = await db
        .select()
        .from(diasEspeciales)
        .where(eq(diasEspeciales.id, id))
        .limit(1);
      return existing[0] ? mapRow(existing[0]) : null;
    }

    const updated = await db
      .update(diasEspeciales)
      .set(updateFields)
      .where(eq(diasEspeciales.id, id))
      .returning();

    return updated[0] ? mapRow(updated[0]) : null;
  }

  const store = getMemoryStore();
  const idx = store.items.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const current = store.items[idx];
  const updatedRecord: DiaEspecialRecord = {
    ...current,
    fecha: data.fecha !== undefined ? data.fecha.trim() : current.fecha,
    tipo: data.tipo !== undefined ? data.tipo : current.tipo,
    jornada: data.jornada !== undefined ? normalizeJornada(data.jornada) : current.jornada,
    motivo: data.motivo !== undefined ? data.motivo.trim() : current.motivo,
  };
  store.items[idx] = updatedRecord;
  return updatedRecord;
}

export async function eliminarDiaEspecial(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select({ id: diasEspeciales.id })
      .from(diasEspeciales)
      .where(eq(diasEspeciales.id, id))
      .limit(1);

    if (!existing[0]) return false;

    await db.delete(diasEspeciales).where(eq(diasEspeciales.id, id));
    return true;
  }

  const store = getMemoryStore();
  const idx = store.items.findIndex((item) => item.id === id);
  if (idx === -1) return false;
  store.items.splice(idx, 1);
  return true;
}

export async function obtenerDiaEspecialHoy(
  fecha?: string,
  env?: Record<string, unknown>
): Promise<DiaEspecialRecord | null> {
  const targetFecha = fecha || getTodayDateString();
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select()
      .from(diasEspeciales)
      .where(eq(diasEspeciales.fecha, targetFecha))
      .orderBy(desc(diasEspeciales.id))
      .limit(1);

    const row = rows[0];
    return row ? mapRow(row) : null;
  }

  const matches = getMemoryStore().items
    .filter((item) => item.fecha === targetFecha)
    .sort((a, b) => b.id - a.id);
  return matches[0] ?? null;
}
