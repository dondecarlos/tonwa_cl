import { asc, eq, like } from 'drizzle-orm';
import { getDb, type DB } from './db';
import { parametros, turnos } from './schema';
import { obtenerFechaChileHoy } from './chile-time';

export interface ConfigHorarios {
  capacidadMaxima: number;
  horaApertura: string;
  horaCierre: string;
  duracionTurnoMin: number;
  cierreAnticipadoMin: number;
}

export interface ParametroRecord {
  id: number;
  clave: string;
  valor: string;
  descripcion: string | null;
  updated_at: string | null;
}

const DEFAULT_PARAMETROS: Omit<ParametroRecord, 'id' | 'updated_at'>[] = [
  { clave: 'capacidad_maxima', valor: '25', descripcion: 'Cantidad máxima de público por turno' },
  { clave: 'hora_apertura', valor: '07:00', descripcion: 'Horario de apertura de la sala' },
  { clave: 'hora_cierre', valor: '22:00', descripcion: 'Horario de cierre de la sala' },
  { clave: 'duracion_turno_min', valor: '60', descripcion: 'Duración de cada turno en minutos' },
  {
    clave: 'cierre_anticipado_min',
    valor: '10',
    descripcion: 'Minutos de cierre anticipado antes del fin de turno',
  },
  {
    clave: 'correo_sistema',
    valor: 'carlos@tonwa.cl',
    descripcion: 'Correo oficial de notificaciones Cloudflare Email Routing',
  },
  {
    clave: 'correo_destino',
    valor: 'cdiaz.sentra@gmail.com',
    descripcion: 'Buzón de destino verificado en Cloudflare',
  },
  {
    clave: 'correo_alerta_aforo',
    valor: '1',
    descripcion: 'Notificar cuando una clase alcanza el 100% de aforo',
  },
  {
    clave: 'correo_alerta_incidentes',
    valor: '1',
    descripcion: 'Notificar nuevos incidentes críticos en bitácora',
  },
  {
    clave: 'correo_resumen_diario',
    valor: '1',
    descripcion: 'Enviar resumen diario de asistencias y reservas',
  },
];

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

interface ParametrosMemoryStore {
  parametros: ParametroRecord[];
}

const globalForParametros = globalThis as unknown as {
  __tonwaParametrosMemoryStore?: ParametrosMemoryStore;
};

function getMemoryParametros(): ParametrosMemoryStore {
  if (!globalForParametros.__tonwaParametrosMemoryStore) {
    const now = new Date().toISOString();
    globalForParametros.__tonwaParametrosMemoryStore = {
      parametros: DEFAULT_PARAMETROS.map((p, idx) => ({
        id: idx + 1,
        clave: p.clave,
        valor: p.valor,
        descripcion: p.descripcion,
        updated_at: now,
      })),
    };
  }
  return globalForParametros.__tonwaParametrosMemoryStore;
}

export async function listarParametros(): Promise<ParametroRecord[]> {
  const db = await getD1();
  if (db) {
    const rows = await db
      .select()
      .from(parametros)
      .orderBy(asc(parametros.id));

    return rows.map((r) => ({
      id: r.id,
      clave: r.clave,
      valor: r.valor,
      descripcion: r.descripcion ?? null,
      updated_at: r.updated_at ?? null,
    }));
  }

  return [...getMemoryParametros().parametros];
}

export async function listarParametrosPorPrefijo(prefix: string): Promise<ParametroRecord[]> {
  const db = await getD1();
  if (db) {
    const rows = await db
      .select()
      .from(parametros)
      .where(like(parametros.clave, `${prefix}%`))
      .orderBy(asc(parametros.id));

    return rows.map((r) => ({
      id: r.id,
      clave: r.clave,
      valor: r.valor,
      descripcion: r.descripcion ?? null,
      updated_at: r.updated_at ?? null,
    }));
  }

  return getMemoryParametros().parametros.filter((p) => p.clave.startsWith(prefix));
}

export async function obtenerParametro(clave: string): Promise<string | null> {
  const db = await getD1();
  if (db) {
    const rows = await db
      .select({ valor: parametros.valor })
      .from(parametros)
      .where(eq(parametros.clave, clave))
      .limit(1);
    return rows[0]?.valor ?? null;
  }

  const found = getMemoryParametros().parametros.find((p) => p.clave === clave);
  return found?.valor ?? null;
}

export async function obtenerCapacidadMaxima(): Promise<number> {
  try {
    const raw = await obtenerParametro('capacidad_maxima');
    const parsed = raw ? parseInt(raw, 10) : NaN;
    if (Number.isInteger(parsed) && parsed > 0) {
      return parsed;
    }
  } catch {
    // Si la tabla aún no existe o hay error transitorio, usar default
  }
  return 25;
}

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function obtenerConfigHorarios(): Promise<ConfigHorarios> {
  const defaults: ConfigHorarios = {
    capacidadMaxima: 25,
    horaApertura: '07:00',
    horaCierre: '22:00',
    duracionTurnoMin: 60,
    cierreAnticipadoMin: 10,
  };

  try {
    const lista = await listarParametros();
    const map = new Map(lista.map((p) => [p.clave, p.valor]));

    const cap = parseInt(map.get('capacidad_maxima') ?? '', 10);
    if (Number.isInteger(cap) && cap > 0) defaults.capacidadMaxima = cap;

    const apertura = (map.get('hora_apertura') ?? '').trim();
    if (TIME_HHMM_RE.test(apertura)) defaults.horaApertura = apertura;

    const cierre = (map.get('hora_cierre') ?? '').trim();
    if (TIME_HHMM_RE.test(cierre)) defaults.horaCierre = cierre;

    const duracion = parseInt(map.get('duracion_turno_min') ?? '', 10);
    if (Number.isInteger(duracion) && duracion > 0) defaults.duracionTurnoMin = duracion;

    const anticipado = parseInt(map.get('cierre_anticipado_min') ?? '', 10);
    if (Number.isInteger(anticipado) && anticipado >= 0) {
      defaults.cierreAnticipadoMin = anticipado;
    }
  } catch {
    // Usar valores por defecto ante error transitorio
  }

  return defaults;
}

export async function actualizarParametros(
  updates: Record<string, string>
): Promise<ParametroRecord[]> {
  const now = new Date().toISOString();
  const entries = Object.entries(updates);

  const db = await getD1();
  if (db) {
    for (const [clave, valor] of entries) {
      const existing = await db
        .select({ id: parametros.id })
        .from(parametros)
        .where(eq(parametros.clave, clave))
        .limit(1);

      if (existing[0]) {
        await db
          .update(parametros)
          .set({ valor, updated_at: now })
          .where(eq(parametros.clave, clave));
      } else {
        const def = DEFAULT_PARAMETROS.find((d) => d.clave === clave);
        await db.insert(parametros).values({
          clave,
          valor,
          descripcion: def?.descripcion ?? null,
          updated_at: now,
        });
      }
    }

    // Sincronizar capacidadMax en los turnos del día actual si cambió capacidad_maxima
    if (updates.capacidad_maxima !== undefined) {
      const nuevaCapacidad = parseInt(updates.capacidad_maxima, 10);
      if (Number.isInteger(nuevaCapacidad) && nuevaCapacidad > 0) {
        const today = obtenerFechaChileHoy();
        const turnosHoy = await db
          .select()
          .from(turnos)
          .where(eq(turnos.fecha, today));

        for (const t of turnosHoy) {
          const actual = t.capacidadActual ?? 0;
          const nuevoEstado =
            t.estado === 'cerrado'
              ? 'cerrado'
              : actual >= nuevaCapacidad
                ? 'lleno'
                : 'abierto';
          await db
            .update(turnos)
            .set({
              capacidadMax: nuevaCapacidad,
              estado: nuevoEstado,
            })
            .where(eq(turnos.id, t.id));
        }
      }
    }

    return listarParametros();
  }

  // Fallback en memoria
  const store = getMemoryParametros();
  for (const [clave, valor] of entries) {
    const existing = store.parametros.find((p) => p.clave === clave);
    if (existing) {
      existing.valor = valor;
      existing.updated_at = now;
    } else {
      const def = DEFAULT_PARAMETROS.find((d) => d.clave === clave);
      store.parametros.push({
        id: store.parametros.length + 1,
        clave,
        valor,
        descripcion: def?.descripcion ?? null,
        updated_at: now,
      });
    }
  }

  return [...store.parametros];
}
