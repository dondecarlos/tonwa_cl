import { NextRequest, NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDb, type CloudflareEnv, type DB } from '@/lib/db';
import { listarHorarios, registrarAuditoria } from '@/lib/espacios';
import { profesoresHorarios } from '@/lib/schema';

const MIN_MINUTES = 7 * 60; // 07:00
const MAX_MINUTES = 22 * 60; // 22:00
const STEP_MINUTES = 30;

interface HorarioRow {
  id: number;
  espacio_id: number;
  dia_semana: number;
  hora_inicio: string;
  hora_fin: string;
  activo: number;
}

interface TimeInterval {
  start: number;
  end: number;
}

interface MemoryStoreShape {
  horarios?: HorarioRow[];
}

function parseTimeToMinutes(timeStr: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec((timeStr || '').trim());
  if (!match) return null;
  const h = Number.parseInt(match[1], 10);
  const m = Number.parseInt(match[2], 10);
  if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return h * 60 + m;
}

function minutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function snapToHalfHour(minutes: number): number {
  return Math.round(minutes / STEP_MINUTES) * STEP_MINUTES;
}

function overlapsAny(start: number, end: number, placed: TimeInterval[]): TimeInterval[] {
  return placed.filter((p) => start < p.end && end > p.start);
}

function findEarliestFreeGap(placed: TimeInterval[], duration: number): number | null {
  const sorted = [...placed].sort((a, b) => a.start - b.start || a.end - b.end);
  let cursor = MIN_MINUTES;
  for (const interval of sorted) {
    if (cursor + duration <= interval.start) {
      return cursor;
    }
    if (interval.end > cursor) {
      cursor = interval.end;
    }
  }
  if (cursor + duration <= MAX_MINUTES) {
    return cursor;
  }
  return null;
}

function planReorganizacion(rows: HorarioRow[]): Array<{ id: number; hora_inicio: string; hora_fin: string }> {
  const groups = new Map<string, HorarioRow[]>();
  for (const row of rows) {
    const key = `${row.espacio_id}:${row.dia_semana}`;
    const list = groups.get(key);
    if (list) {
      list.push(row);
    } else {
      groups.set(key, [row]);
    }
  }

  const updates: Array<{ id: number; hora_inicio: string; hora_fin: string }> = [];

  for (const group of groups.values()) {
    group.sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio) || a.id - b.id);

    const placed: TimeInterval[] = [];
    let prevEnd = MIN_MINUTES;

    for (const row of group) {
      const parsedStart = parseTimeToMinutes(row.hora_inicio);
      const parsedEnd = parseTimeToMinutes(row.hora_fin);

      const rawStart = parsedStart ?? MIN_MINUTES;
      const rawEnd = parsedEnd !== null && parsedEnd > rawStart ? parsedEnd : rawStart + STEP_MINUTES;

      const snappedDuration = Math.min(
        MAX_MINUTES - MIN_MINUTES,
        Math.max(STEP_MINUTES, snapToHalfHour(rawEnd - rawStart))
      );

      const snappedStart = Math.max(
        MIN_MINUTES,
        Math.min(MAX_MINUTES - snappedDuration, snapToHalfHour(rawStart))
      );
      const snappedEnd = snappedStart + snappedDuration;

      let finalStart = snappedStart;
      let finalEnd = snappedEnd;

      const directConflicts = overlapsAny(finalStart, finalEnd, placed);
      if (finalStart < prevEnd || directConflicts.length > 0) {
        let candidateStart = Math.max(
          prevEnd,
          ...directConflicts.map((c) => c.end)
        );
        let candidateEnd = candidateStart + snappedDuration;

        // Advance past any subsequent placed intervals until clear or exceeding MAX_MINUTES
        while (candidateEnd <= MAX_MINUTES) {
          const conflicts = overlapsAny(candidateStart, candidateEnd, placed);
          if (conflicts.length === 0) break;
          candidateStart = Math.max(...conflicts.map((c) => c.end));
          candidateEnd = candidateStart + snappedDuration;
        }

        if (candidateEnd <= MAX_MINUTES) {
          finalStart = candidateStart;
          finalEnd = candidateEnd;
        } else {
          const gapStart = findEarliestFreeGap(placed, snappedDuration);
          if (gapStart !== null) {
            finalStart = gapStart;
            finalEnd = gapStart + snappedDuration;
          } else {
            // Day is completely full; keep snapped/clamped original
            finalStart = snappedStart;
            finalEnd = snappedEnd;
          }
        }
      }

      placed.push({ start: finalStart, end: finalEnd });
      if (finalEnd > prevEnd) {
        prevEnd = finalEnd;
      }

      const nextInicio = minutesToHHMM(finalStart);
      const nextFin = minutesToHHMM(finalEnd);
      if (nextInicio !== row.hora_inicio || nextFin !== row.hora_fin) {
        updates.push({
          id: row.id,
          hora_inicio: nextInicio,
          hora_fin: nextFin,
        });
      }
    }
  }

  return updates;
}

async function resolveD1Db(): Promise<DB | null> {
  try {
    const cfModuleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ cfModuleName)) as {
      env?: CloudflareEnv;
    };
    if (cf?.env?.DB) {
      return getDb(cf.env);
    }
  } catch {
    // No Cloudflare Workers runtime; check globalThis or fallback to memory
  }

  const g = globalThis as Record<string, unknown>;
  const envObj = g.__env__ as CloudflareEnv | undefined;
  if (envObj?.DB) {
    return getDb(envObj);
  }
  if (g.DB && typeof (g.DB as { prepare?: unknown }).prepare === 'function') {
    return getDb(g.DB as Parameters<typeof getDb>[0]);
  }
  return null;
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador o digitador' },
        { status: 403 }
      );
    }

    const db = await resolveD1Db();
    let activeRows: HorarioRow[] = [];
    let updates: Array<{ id: number; hora_inicio: string; hora_fin: string }> = [];

    if (db) {
      const rows = await db
        .select({
          id: profesoresHorarios.id,
          espacio_id: profesoresHorarios.espacio_id,
          dia_semana: profesoresHorarios.dia_semana,
          hora_inicio: profesoresHorarios.hora_inicio,
          hora_fin: profesoresHorarios.hora_fin,
          activo: profesoresHorarios.activo,
        })
        .from(profesoresHorarios)
        .where(eq(profesoresHorarios.activo, 1));

      activeRows = rows;
      updates = planReorganizacion(activeRows);

      for (const u of updates) {
        await db
          .update(profesoresHorarios)
          .set({ hora_inicio: u.hora_inicio, hora_fin: u.hora_fin })
          .where(eq(profesoresHorarios.id, u.id));
      }
    } else {
      const horarios = await listarHorarios();
      activeRows = horarios
        .filter((h) => h.activo === 1)
        .map((h) => ({
          id: h.id,
          espacio_id: h.espacio_id,
          dia_semana: h.dia_semana,
          hora_inicio: h.hora_inicio,
          hora_fin: h.hora_fin,
          activo: h.activo,
        }));

      updates = planReorganizacion(activeRows);

      if (updates.length > 0) {
        const store = (globalThis as unknown as {
          __tonwaEspaciosMemoryStore?: MemoryStoreShape;
        }).__tonwaEspaciosMemoryStore;
        if (store?.horarios) {
          const updateMap = new Map(updates.map((u) => [u.id, u]));
          for (const h of store.horarios) {
            const u = updateMap.get(h.id);
            if (u) {
              h.hora_inicio = u.hora_inicio;
              h.hora_fin = u.hora_fin;
            }
          }
        }
      }
    }

    const reorganizados = updates.length;
    const total = activeRows.length;
    const message =
      reorganizados > 0
        ? reorganizados === 1
          ? 'Se organizó 1 bloque sin solapamientos'
          : `Se organizaron ${reorganizados} bloques sin solapamientos`
        : 'El calendario ya estaba ordenado';

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ORGANIZAR',
      entidad: 'calendario',
      detalle:
        reorganizados > 0
          ? `Organización automática: ${reorganizados} de ${total} bloques reorganizados`
          : `Organización automática: ${total} bloques verificados sin cambios`,
    });

    return NextResponse.json(
      { success: true, reorganizados, total, message },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
