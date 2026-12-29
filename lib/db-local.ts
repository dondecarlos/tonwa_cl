// Capa de acceso a datos compatible con Cloudflare D1 (producción) y fallback en memoria (desarrollo local)

import { eq, and, desc, lt, lte, ne, or, sql } from 'drizzle-orm';
import { getDb, getDbAsync, type DB } from './db';
import { alumnos, turnos, asistencias } from './schema';
import { obtenerCapacidadMaxima, obtenerConfigHorarios, type ConfigHorarios } from './parametros';
import {
  obtenerFechaChileHoy,
  obtenerFechaHoraChile,
  horaAMinutos,
  minutosAHora,
  restarMinutos,
} from './chile-time';

export type SexoAlumno = 'H' | 'M';

export function normalizarSexo(value: unknown): SexoAlumno | null {
  if (value === 'H' || value === 'M') return value;
  return null;
}

export interface Alumno {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  sexo: SexoAlumno | null;
  estado: string;
  createdAt: string | null;
  nivelAlerta?: 'verde' | 'amarillo' | 'rojo';
  suspendidoHasta?: string | null;
}

export interface Turno {
  id: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  capacidadMax: number;
  capacidadActual: number;
  estado: string;
}

export interface Asistencia {
  id: number;
  alumnoId: number;
  turnoId: number;
  estado: string;
  entrada: string | null;
  salida: string | null;
  notas: string | null;
  espacio_id: number | null;
  espacio_nombre: string;
}

export type AsistenciaConAlumno = Asistencia & { alumno: Alumno };

let asistenciasEspacioColumnsReady = false;
let asistenciasEspacioColumnsPromise: Promise<void> | null = null;

/**
 * Garantiza de forma idempotente que la tabla `asistencias` en D1 tenga las
 * columnas e índice de espacio por turno. Se cachea por isolate para evitar
 * múltiples DDL redundantes en cada request.
 */
export async function ensureAsistenciasEspacioColumns(
  db: DB | { prepare: (query: string) => { run: () => Promise<unknown> } }
): Promise<void> {
  if (asistenciasEspacioColumnsReady) return;
  if (asistenciasEspacioColumnsPromise) return asistenciasEspacioColumnsPromise;

  const statements = [
    'ALTER TABLE asistencias ADD COLUMN espacio_id INTEGER',
    "ALTER TABLE asistencias ADD COLUMN espacio_nombre TEXT NOT NULL DEFAULT ''",
    'CREATE INDEX IF NOT EXISTS idx_asistencias_turno_espacio ON asistencias(turnoId, espacio_id)',
  ];

  asistenciasEspacioColumnsPromise = (async () => {
    for (const statement of statements) {
      try {
        if ('prepare' in db && typeof db.prepare === 'function') {
          await db.prepare(statement).run();
        } else {
          await (db as DB).run(sql.raw(statement));
        }
      } catch {
        // Columna o índice ya existe en tabla D1 previa
      }
    }
    asistenciasEspacioColumnsReady = true;
  })().finally(() => {
    asistenciasEspacioColumnsPromise = null;
  });

  return asistenciasEspacioColumnsPromise;
}

let alumnosSexoColumnReady = false;
let alumnosSexoColumnPromise: Promise<void> | null = null;

/**
 * Garantiza de forma idempotente que la tabla `alumnos` en D1/SQLite tenga la
 * columna `sexo` e índice asociado. Se cachea por isolate para evitar DDL
 * redundantes en cada request.
 */
export async function ensureAlumnosSexoColumn(
  db: DB | { prepare: (query: string) => { run: () => Promise<unknown> } }
): Promise<void> {
  if (alumnosSexoColumnReady) return;
  if (alumnosSexoColumnPromise) return alumnosSexoColumnPromise;

  const statements = [
    'ALTER TABLE alumnos ADD COLUMN sexo TEXT',
    'CREATE INDEX IF NOT EXISTS idx_alumnos_sexo ON alumnos(sexo)',
  ];

  alumnosSexoColumnPromise = (async () => {
    for (const statement of statements) {
      try {
        if ('prepare' in db && typeof db.prepare === 'function') {
          await db.prepare(statement).run();
        } else {
          await (db as DB).run(sql.raw(statement));
        }
      } catch {
        // Columna o índice ya existe en tabla D1 previa
      }
    }
    alumnosSexoColumnReady = true;
  })().finally(() => {
    alumnosSexoColumnPromise = null;
  });

  return alumnosSexoColumnPromise;
}

let alumnosSemaforoColumnsReady = false;
let alumnosSemaforoColumnsPromise: Promise<void> | null = null;

/**
 * Garantiza de forma idempotente que la tabla `alumnos` tenga las columnas de
 * semáforo de acceso (`nivel_alerta`, `suspendido_hasta`, `observaciones`).
 */
export async function ensureAlumnosSemaforoColumns(
  db: DB | { prepare: (query: string) => { run: () => Promise<unknown> } }
): Promise<void> {
  if (alumnosSemaforoColumnsReady) return;
  if (alumnosSemaforoColumnsPromise) return alumnosSemaforoColumnsPromise;

  const statements = [
    "ALTER TABLE alumnos ADD COLUMN nivel_alerta TEXT NOT NULL DEFAULT 'verde'",
    'ALTER TABLE alumnos ADD COLUMN suspendido_hasta TEXT',
    'ALTER TABLE alumnos ADD COLUMN observaciones TEXT',
    'CREATE INDEX IF NOT EXISTS idx_alumnos_nivel_alerta ON alumnos(nivel_alerta)',
  ];

  alumnosSemaforoColumnsPromise = (async () => {
    for (const statement of statements) {
      try {
        if ('prepare' in db && typeof db.prepare === 'function') {
          await db.prepare(statement).run();
        } else {
          await (db as DB).run(sql.raw(statement));
        }
      } catch {
        // Columna o índice ya existe en tabla D1 previa
      }
    }
    alumnosSemaforoColumnsReady = true;
  })().finally(() => {
    alumnosSemaforoColumnsPromise = null;
  });

  return alumnosSemaforoColumnsPromise;
}

export type NivelAlertaAcceso = 'verde' | 'amarillo' | 'rojo';

export function normalizarNivelAlerta(raw: unknown): NivelAlertaAcceso {
  if (raw === 'amarillo' || raw === 'rojo') return raw;
  return 'verde';
}

async function getD1(env?: Parameters<typeof getDb>[0]): Promise<DB | null> {
  if (env) {
    try {
      return getDb(env);
    } catch {
      // Fallback a cloudflare:workers o memoria si env no incluye binding DB
    }
  }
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

// --- Fallback en memoria para dev/tests sin D1 ---
const todayStr = () => obtenerFechaChileHoy();

interface MemoryStore {
  alumnos: Alumno[];
  turnos: Turno[];
  asistencias: Asistencia[];
  nextAlumnoId: number;
  nextTurnoId: number;
  nextAsistenciaId: number;
}

const globalForStore = globalThis as unknown as { __tonwaMemoryStore?: MemoryStore };

function getMemoryStore(): MemoryStore {
  if (!globalForStore.__tonwaMemoryStore) {
    const now = new Date().toISOString();
    globalForStore.__tonwaMemoryStore = {
      alumnos: [
        { id: 1, rut: '12345678-5', nombre: 'Juan Pérez', edad: 20, sexo: 'H', estado: 'activo', createdAt: now },
        { id: 2, rut: '11111111-1', nombre: 'María García', edad: 22, sexo: 'M', estado: 'activo', createdAt: now },
        { id: 3, rut: '22222222-2', nombre: 'Carlos López', edad: 19, sexo: 'H', estado: 'activo', createdAt: now },
      ],
      turnos: [
        {
          id: 1,
          fecha: todayStr(),
          horaInicio: '07:00',
          horaFin: '08:00',
          capacidadMax: 25,
          capacidadActual: 3,
          estado: 'abierto',
        },
      ],
      asistencias: [
        {
          id: 1,
          alumnoId: 1,
          turnoId: 1,
          estado: 'presente',
          entrada: now,
          salida: null,
          notas: null,
          espacio_id: null,
          espacio_nombre: '',
        },
        {
          id: 2,
          alumnoId: 2,
          turnoId: 1,
          estado: 'presente',
          entrada: now,
          salida: null,
          notas: null,
          espacio_id: null,
          espacio_nombre: '',
        },
        {
          id: 3,
          alumnoId: 3,
          turnoId: 1,
          estado: 'presente',
          entrada: now,
          salida: null,
          notas: null,
          espacio_id: null,
          espacio_nombre: '',
        },
      ],
      nextAlumnoId: 4,
      nextTurnoId: 2,
      nextAsistenciaId: 4,
    };
  }
  return globalForStore.__tonwaMemoryStore;
}

export async function buscarAlumnoPorRut(rut: string): Promise<Alumno | null> {
  const db = await getD1();
  if (db) {
    await Promise.all([ensureAlumnosSexoColumn(db), ensureAlumnosSemaforoColumns(db)]);
    const rows = await db.select().from(alumnos).where(eq(alumnos.rut, rut)).limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      rut: row.rut,
      nombre: row.nombre,
      edad: row.edad,
      sexo: normalizarSexo(row.sexo),
      estado: row.estado ?? 'activo',
      createdAt: row.createdAt,
      nivelAlerta: normalizarNivelAlerta(row.nivelAlerta),
      suspendidoHasta: row.suspendidoHasta,
    };
  }
  const store = getMemoryStore();
  return store.alumnos.find((a) => a.rut === rut) ?? null;
}

export async function listarAlumnos(estado?: string, query?: string): Promise<Alumno[]> {
  const db = await getD1();
  let list: Alumno[];
  if (db) {
    await ensureAlumnosSexoColumn(db);
    const rows = estado
      ? await db.select().from(alumnos).where(eq(alumnos.estado, estado))
      : await db.select().from(alumnos);
    list = rows.map((row) => ({
      id: row.id,
      rut: row.rut,
      nombre: row.nombre,
      edad: row.edad,
      sexo: normalizarSexo(row.sexo),
      estado: row.estado ?? 'activo',
      createdAt: row.createdAt,
    }));
  } else {
    const store = getMemoryStore();
    list = estado ? store.alumnos.filter((a) => a.estado === estado) : [...store.alumnos];
  }

  if (query) {
    const q = query.toLowerCase();
    list = list.filter(
      (a) => a.nombre.toLowerCase().includes(q) || a.rut.toLowerCase().includes(q)
    );
  }
  return list;
}

export async function crearAlumno(
  rut: string,
  nombre: string,
  edad: number,
  sexo?: 'H' | 'M' | null
): Promise<Alumno> {
  const sexoNormalizado = normalizarSexo(sexo);
  const db = await getD1();
  if (db) {
    await ensureAlumnosSexoColumn(db);
    await db.insert(alumnos).values({
      rut,
      nombre: nombre.trim(),
      edad,
      sexo: sexoNormalizado,
      estado: 'activo',
    });
    const created = await buscarAlumnoPorRut(rut);
    if (!created) throw new Error('Error al crear alumno');
    return created;
  }

  const store = getMemoryStore();
  const nuevo: Alumno = {
    id: store.nextAlumnoId++,
    rut,
    nombre: nombre.trim(),
    edad,
    sexo: sexoNormalizado,
    estado: 'activo',
    createdAt: new Date().toISOString(),
  };
  store.alumnos.push(nuevo);
  return nuevo;
}

export interface TurnoEvaluado {
  turno: Turno | null;
  sinTurnosDisponibles: boolean;
  horaLimiteIngreso: string | null;
  ingresoCerrado: boolean;
  horaActualChile: string;
  fechaChile: string;
  siguienteTurno: { horaInicio: string; horaFin: string; habilitadoDesde: string } | null;
  siguienteTurnoDisponible: boolean;
  turnoSolicitadoPermitido: boolean;
}

export async function cerrarTurnosVencidos(): Promise<number> {
  const { fecha, hora, minutosDelDia } = obtenerFechaHoraChile();
  let cerrados = 0;

  const db = await getD1();
  if (db) {
    // Un solo UPDATE por conjunto: fechas anteriores + turnos de hoy ya finalizados.
    // Reemplaza SELECT + UPDATE por fila (N+1) que corría en cada GET de /api/asistentes.
    const actualizados = await db
      .update(turnos)
      .set({ estado: 'cerrado' })
      .where(
        and(
          ne(turnos.estado, 'cerrado'),
          or(lt(turnos.fecha, fecha), and(eq(turnos.fecha, fecha), lte(turnos.horaFin, hora)))
        )
      )
      .returning({ id: turnos.id });
    return actualizados.length;
  }

  const store = getMemoryStore();
  for (const t of store.turnos) {
    if (t.estado === 'cerrado') continue;
    if (t.fecha < fecha || (t.fecha === fecha && horaAMinutos(t.horaFin) <= minutosDelDia)) {
      t.estado = 'cerrado';
      cerrados++;
    }
  }
  return cerrados;
}

/**
 * Cierra automáticamente asistencias abiertas (`estado = 'presente'` sin `salida`)
 * cuyos turnos ya finalizaron según la fecha y hora actuales de Chile,
 * asignando como `salida` la `horaFin` del turno correspondiente.
 */
export async function finalizarAsistenciasVencidasChile(fechaFiltro?: string): Promise<void> {
  try {
    const { fecha, hora } = obtenerFechaHoraChile();
    if (fechaFiltro && fechaFiltro > fecha) return;

    const db = await getDbAsync();
    const turnosVencidos =
      fechaFiltro === undefined
        ? sql`SELECT id FROM turnos WHERE fecha < ${fecha} OR (fecha = ${fecha} AND horaFin <= ${hora})`
        : fechaFiltro < fecha
          ? sql`SELECT id FROM turnos WHERE fecha = ${fechaFiltro}`
          : sql`SELECT id FROM turnos WHERE fecha = ${fechaFiltro} AND horaFin <= ${hora}`;

    await db.run(sql`
      UPDATE asistencias
      SET salida = (SELECT t.horaFin FROM turnos t WHERE t.id = asistencias.turnoId),
          updatedAt = CURRENT_TIMESTAMP
      WHERE estado = 'presente'
        AND (salida IS NULL OR TRIM(salida) = '')
        AND turnoId IN (${turnosVencidos})
    `);
  } catch (error) {
    console.error('Error en finalizarAsistenciasVencidasChile:', error);
  }
}

function resolverBloqueHorario(
  config: ConfigHorarios,
  minutosActuales: number,
  horaInicioSolicitada?: string | null
): { horaInicio: string; horaFin: string } | null {
  const aperturaMin = horaAMinutos(config.horaApertura);
  const cierreMin = horaAMinutos(config.horaCierre);
  const duracion = Math.max(15, config.duracionTurnoMin);

  if (horaInicioSolicitada && /^\d{2}:\d{2}$/.test(horaInicioSolicitada)) {
    const iniMin = horaAMinutos(horaInicioSolicitada);
    if (iniMin < aperturaMin || iniMin >= cierreMin) return null;
    const finMin = Math.min(iniMin + duracion, cierreMin);
    return {
      horaInicio: horaInicioSolicitada,
      horaFin: minutosAHora(finMin),
    };
  }

  if (minutosActuales >= cierreMin) {
    return null;
  }

  // Generar bloques dentro de hora_apertura..hora_cierre
  let cursor = aperturaMin;
  while (cursor < cierreMin) {
    const fin = Math.min(cursor + duracion, cierreMin);
    // Turno activo actual o próximo turno disponible (si aún no abre)
    if (minutosActuales < fin) {
      return {
        horaInicio: minutosAHora(cursor),
        horaFin: minutosAHora(fin),
      };
    }
    cursor = fin;
  }

  return null;
}

async function obtenerOCrearTurnoActual(
  horaInicio: string,
  config: ConfigHorarios,
  ahora: ReturnType<typeof obtenerFechaHoraChile>
): Promise<Turno> {
  const fecha = ahora.fecha;

  const bloque =
    resolverBloqueHorario(config, ahora.minutosDelDia, horaInicio) ?? {
      horaInicio: horaInicio && /^\d{2}:\d{2}$/.test(horaInicio) ? horaInicio : config.horaApertura,
      horaFin: minutosAHora(
        Math.min(
          horaAMinutos(
            horaInicio && /^\d{2}:\d{2}$/.test(horaInicio) ? horaInicio : config.horaApertura
          ) + config.duracionTurnoMin,
          1439
        )
      ),
    };

  const { horaInicio: hIni, horaFin: hFin } = bloque;
  const capacidadMaxConfig = config.capacidadMaxima;
  const yaTermino = horaAMinutos(hFin) <= ahora.minutosDelDia;

  const db = await getD1();
  if (db) {
    const existing = await db
      .select()
      .from(turnos)
      .where(and(eq(turnos.fecha, fecha), eq(turnos.horaInicio, hIni)))
      .limit(1);

    if (existing[0]) {
      const t = existing[0];
      let estado = t.estado ?? 'abierto';
      if (yaTermino && estado !== 'cerrado') {
        estado = 'cerrado';
        await db.update(turnos).set({ estado: 'cerrado' }).where(eq(turnos.id, t.id));
      }
      return {
        id: t.id,
        fecha: t.fecha,
        horaInicio: t.horaInicio,
        horaFin: t.horaFin,
        capacidadMax: t.capacidadMax ?? capacidadMaxConfig,
        capacidadActual: t.capacidadActual ?? 0,
        estado,
      };
    }

    const estadoInicial = yaTermino ? 'cerrado' : 'abierto';
    await db.insert(turnos).values({
      fecha,
      horaInicio: hIni,
      horaFin: hFin,
      capacidadMax: capacidadMaxConfig,
      capacidadActual: 0,
      estado: estadoInicial,
    });

    const created = await db
      .select()
      .from(turnos)
      .where(and(eq(turnos.fecha, fecha), eq(turnos.horaInicio, hIni)))
      .limit(1);
    const t = created[0];
    return {
      id: t.id,
      fecha: t.fecha,
      horaInicio: t.horaInicio,
      horaFin: t.horaFin,
      capacidadMax: t.capacidadMax ?? capacidadMaxConfig,
      capacidadActual: t.capacidadActual ?? 0,
      estado: t.estado ?? estadoInicial,
    };
  }

  const store = getMemoryStore();
  let turno = store.turnos.find((t) => t.fecha === fecha && t.horaInicio === hIni);
  if (!turno) {
    turno = {
      id: store.nextTurnoId++,
      fecha,
      horaInicio: hIni,
      horaFin: hFin,
      capacidadMax: capacidadMaxConfig,
      capacidadActual: 0,
      estado: yaTermino ? 'cerrado' : 'abierto',
    };
    store.turnos.push(turno);
  } else if (yaTermino && turno.estado !== 'cerrado') {
    turno.estado = 'cerrado';
  }
  return turno;
}

export async function resolverTurnoActualChile(
  horaInicioSolicitada?: string | null
): Promise<TurnoEvaluado> {
  const config = await obtenerConfigHorarios();
  const ahora = obtenerFechaHoraChile();

  await cerrarTurnosVencidos();

  const bloqueActual = resolverBloqueHorario(config, ahora.minutosDelDia);
  const duracionTurno = Math.max(15, config.duracionTurnoMin);
  const cierreMin = horaAMinutos(config.horaCierre);
  const siguienteTurno = bloqueActual && horaAMinutos(bloqueActual.horaFin) < cierreMin
    ? {
        horaInicio: bloqueActual.horaFin,
        horaFin: minutosAHora(
          Math.min(horaAMinutos(bloqueActual.horaFin) + duracionTurno, cierreMin)
        ),
        habilitadoDesde: restarMinutos(bloqueActual.horaFin, 15),
      }
    : null;
  const siguienteTurnoDisponible = Boolean(
    bloqueActual &&
      siguienteTurno &&
      ahora.minutosDelDia >= horaAMinutos(siguienteTurno.habilitadoDesde) &&
      ahora.minutosDelDia < horaAMinutos(bloqueActual.horaFin)
  );
  const turnoSolicitadoPermitido =
    !horaInicioSolicitada ||
    horaInicioSolicitada === bloqueActual?.horaInicio ||
    (horaInicioSolicitada === siguienteTurno?.horaInicio && siguienteTurnoDisponible);
  const bloque = turnoSolicitadoPermitido
    ? resolverBloqueHorario(config, ahora.minutosDelDia, horaInicioSolicitada)
    : null;
  if (!bloque) {
    return {
      turno: null,
      sinTurnosDisponibles: true,
      horaLimiteIngreso: null,
      ingresoCerrado: true,
      horaActualChile: ahora.hora,
      fechaChile: ahora.fecha,
      siguienteTurno,
      siguienteTurnoDisponible,
      turnoSolicitadoPermitido,
    };
  }

  const turno = await obtenerOCrearTurnoActual(bloque.horaInicio, config, ahora);
  const limiteMin = Math.min(
    horaAMinutos(turno.horaInicio) + 15,
    horaAMinutos(turno.horaFin)
  );
  const horaLimiteIngreso = minutosAHora(limiteMin);
  const ingresoCerrado =
    turno.estado === 'cerrado' || ahora.minutosDelDia >= limiteMin;

  return {
    turno,
    sinTurnosDisponibles: false,
    horaLimiteIngreso,
    ingresoCerrado,
    horaActualChile: ahora.hora,
    fechaChile: ahora.fecha,
    siguienteTurno,
    siguienteTurnoDisponible,
    turnoSolicitadoPermitido,
  };
}

export async function obtenerAsistenciasPorTurno(
  turnoId: number,
  espacioId?: number | null
): Promise<AsistenciaConAlumno[]> {
  const filtrarPorEspacio = typeof espacioId === 'number' && Number.isInteger(espacioId) && espacioId > 0;

  const db = await getD1();
  if (db) {
    await Promise.all([
      ensureAsistenciasEspacioColumns(db),
      ensureAlumnosSexoColumn(db),
    ]);
    const whereClause = filtrarPorEspacio
      ? and(eq(asistencias.turnoId, turnoId), eq(asistencias.espacio_id, espacioId))
      : eq(asistencias.turnoId, turnoId);

    const rows = await db
      .select({
        asistencia: asistencias,
        alumno: alumnos,
      })
      .from(asistencias)
      .innerJoin(alumnos, eq(asistencias.alumnoId, alumnos.id))
      .where(whereClause)
      .orderBy(desc(asistencias.entrada));

    return rows.map(({ asistencia, alumno }) => ({
      id: asistencia.id,
      alumnoId: asistencia.alumnoId,
      turnoId: asistencia.turnoId,
      estado: asistencia.estado ?? 'presente',
      entrada: asistencia.entrada,
      salida: asistencia.salida,
      notas: asistencia.notas,
      espacio_id: asistencia.espacio_id ?? null,
      espacio_nombre: asistencia.espacio_nombre ?? '',
      alumno: {
        id: alumno.id,
        rut: alumno.rut,
        nombre: alumno.nombre,
        edad: alumno.edad,
        sexo: normalizarSexo(alumno.sexo),
        estado: alumno.estado ?? 'activo',
        createdAt: alumno.createdAt,
      },
    }));
  }

  const store = getMemoryStore();
  return store.asistencias
    .filter((a) => a.turnoId === turnoId && (!filtrarPorEspacio || a.espacio_id === espacioId))
    .sort((a, b) => (b.entrada ?? '').localeCompare(a.entrada ?? ''))
    .map((a) => {
      const alumno = store.alumnos.find((u) => u.id === a.alumnoId)!;
      return { ...a, alumno };
    })
    .filter((a) => Boolean(a.alumno));
}

export async function contarPresentesEnTurno(turnoId: number): Promise<number> {
  const list = await obtenerAsistenciasPorTurno(turnoId);
  return list.filter((a) => a.estado === 'presente').length;
}

export async function registrarAsistencia(
  alumnoId: number,
  turnoId: number,
  entrada: string,
  espacio?: {
    espacio_id?: number | null;
    espacio_nombre?: string | null;
  }
): Promise<Asistencia> {
  const espacioId =
    typeof espacio?.espacio_id === 'number' && Number.isInteger(espacio.espacio_id) && espacio.espacio_id > 0
      ? espacio.espacio_id
      : null;
  const espacioNombre = typeof espacio?.espacio_nombre === 'string' ? espacio.espacio_nombre.trim() : '';

  const db = await getD1();
  if (db) {
    await Promise.all([
      ensureAsistenciasEspacioColumns(db),
      ensureAlumnosSexoColumn(db),
    ]);
    await db.insert(asistencias).values({
      alumnoId,
      turnoId,
      estado: 'presente',
      entrada,
      salida: null,
      notas: null,
      espacio_id: espacioId,
      espacio_nombre: espacioNombre,
    });

    const rows = await db
      .select()
      .from(asistencias)
      .where(and(eq(asistencias.alumnoId, alumnoId), eq(asistencias.turnoId, turnoId)))
      .orderBy(desc(asistencias.id))
      .limit(1);

    const presente = await contarPresentesEnTurno(turnoId);
    const capacidadMaxConfig = await obtenerCapacidadMaxima();
    await db
      .update(turnos)
      .set({
        capacidadActual: presente,
        estado: presente >= capacidadMaxConfig ? 'lleno' : 'abierto',
      })
      .where(eq(turnos.id, turnoId));

    const r = rows[0];
    return {
      id: r.id,
      alumnoId: r.alumnoId,
      turnoId: r.turnoId,
      estado: r.estado ?? 'presente',
      entrada: r.entrada,
      salida: r.salida,
      notas: r.notas,
      espacio_id: r.espacio_id ?? null,
      espacio_nombre: r.espacio_nombre ?? '',
    };
  }

  const store = getMemoryStore();
  const nueva: Asistencia = {
    id: store.nextAsistenciaId++,
    alumnoId,
    turnoId,
    estado: 'presente',
    entrada,
    salida: null,
    notas: null,
    espacio_id: espacioId,
    espacio_nombre: espacioNombre,
  };
  store.asistencias.push(nueva);
  const turno = store.turnos.find((t) => t.id === turnoId);
  if (turno) {
    const presentes = store.asistencias.filter(
      (a) => a.turnoId === turnoId && a.estado === 'presente'
    ).length;
    turno.capacidadActual = presentes;
    turno.estado = presentes >= turno.capacidadMax ? 'lleno' : 'abierto';
  }
  return nueva;
}

export async function actualizarAsistencia(
  asistenciaId: number,
  datos: {
    entrada?: string | null;
    salida?: string | null;
    notas?: string | null;
    estado?: string;
    nombre?: string;
    edad?: number;
  },
  env?: Parameters<typeof getDb>[0]
): Promise<Asistencia | null> {
  const db = await getD1(env);
  if (db) {
    await ensureAsistenciasEspacioColumns(db);
    const existing = await db
      .select()
      .from(asistencias)
      .where(eq(asistencias.id, asistenciaId))
      .limit(1);
    if (!existing[0]) return null;

    if (datos.nombre !== undefined || datos.edad !== undefined) {
      const alumnoUpdate: Record<string, unknown> = {
        updatedAt: new Date().toISOString(),
      };
      if (datos.nombre !== undefined) alumnoUpdate.nombre = datos.nombre.trim();
      if (datos.edad !== undefined) alumnoUpdate.edad = datos.edad;
      await db.update(alumnos).set(alumnoUpdate).where(eq(alumnos.id, existing[0].alumnoId));
    }

    const updateFields: Record<string, unknown> = {
      updatedAt: new Date().toISOString(),
    };
    if (datos.entrada !== undefined) updateFields.entrada = datos.entrada;
    if (datos.salida !== undefined) updateFields.salida = datos.salida;
    if (datos.notas !== undefined) updateFields.notas = datos.notas;
    if (datos.estado !== undefined) updateFields.estado = datos.estado;

    try {
      await db.update(asistencias).set(updateFields).where(eq(asistencias.id, asistenciaId));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        updateFields.estado === 'retirado' &&
        /CHECK constraint failed/i.test(msg)
      ) {
        // Fallback temporal si D1 aún no tiene aplicada la migración 0030
        await db
          .update(asistencias)
          .set({ ...updateFields, estado: 'cancelado' })
          .where(eq(asistencias.id, asistenciaId));
      } else {
        throw err;
      }
    }

    const updated = await db
      .select()
      .from(asistencias)
      .where(eq(asistencias.id, asistenciaId))
      .limit(1);

    const turnoId = existing[0].turnoId;
    const presente = await contarPresentesEnTurno(turnoId);
    const capacidadMaxConfig = await obtenerCapacidadMaxima();
    await db
      .update(turnos)
      .set({
        capacidadActual: presente,
        estado: presente >= capacidadMaxConfig ? 'lleno' : 'abierto',
      })
      .where(eq(turnos.id, turnoId));

    const r = updated[0];
    return {
      id: r.id,
      alumnoId: r.alumnoId,
      turnoId: r.turnoId,
      estado: r.estado ?? 'presente',
      entrada: r.entrada,
      salida: r.salida,
      notas: r.notas,
      espacio_id: r.espacio_id ?? null,
      espacio_nombre: r.espacio_nombre ?? '',
    };
  }

  const store = getMemoryStore();
  const idx = store.asistencias.findIndex((a) => a.id === asistenciaId);
  if (idx === -1) return null;

  const current = store.asistencias[idx];
  if (datos.nombre !== undefined || datos.edad !== undefined) {
    const alumnoIdx = store.alumnos.findIndex((a) => a.id === current.alumnoId);
    if (alumnoIdx !== -1) {
      store.alumnos[alumnoIdx] = {
        ...store.alumnos[alumnoIdx],
        nombre: datos.nombre !== undefined ? datos.nombre.trim() : store.alumnos[alumnoIdx].nombre,
        edad: datos.edad !== undefined ? datos.edad : store.alumnos[alumnoIdx].edad,
      };
    }
  }

  const updated: Asistencia = {
    ...current,
    entrada: datos.entrada !== undefined ? datos.entrada : current.entrada,
    salida: datos.salida !== undefined ? datos.salida : current.salida,
    notas: datos.notas !== undefined ? datos.notas : current.notas,
    estado: datos.estado !== undefined ? datos.estado : current.estado,
  };
  store.asistencias[idx] = updated;

  const turno = store.turnos.find((t) => t.id === current.turnoId);
  if (turno) {
    const presentes = store.asistencias.filter(
      (a) => a.turnoId === current.turnoId && a.estado === 'presente'
    ).length;
    turno.capacidadActual = presentes;
    turno.estado = presentes >= turno.capacidadMax ? 'lleno' : 'abierto';
  }
  return updated;
}

export async function eliminarAsistencia(asistenciaId: number): Promise<boolean> {
  const db = await getD1();
  if (db) {
    await Promise.all([
      ensureAsistenciasEspacioColumns(db),
      ensureAlumnosSexoColumn(db),
    ]);
    const existing = await db
      .select()
      .from(asistencias)
      .where(eq(asistencias.id, asistenciaId))
      .limit(1);
    if (!existing[0]) return false;

    await db.delete(asistencias).where(eq(asistencias.id, asistenciaId));

    const turnoId = existing[0].turnoId;
    const presente = await contarPresentesEnTurno(turnoId);
    const capacidadMaxConfig = await obtenerCapacidadMaxima();
    await db
      .update(turnos)
      .set({
        capacidadActual: presente,
        estado: presente >= capacidadMaxConfig ? 'lleno' : 'abierto',
      })
      .where(eq(turnos.id, turnoId));

    return true;
  }

  const store = getMemoryStore();
  const idx = store.asistencias.findIndex((a) => a.id === asistenciaId);
  if (idx === -1) return false;
  const turnoId = store.asistencias[idx].turnoId;
  store.asistencias.splice(idx, 1);

  const turno = store.turnos.find((t) => t.id === turnoId);
  if (turno) {
    const presentes = store.asistencias.filter(
      (a) => a.turnoId === turnoId && a.estado === 'presente'
    ).length;
    turno.capacidadActual = presentes;
    turno.estado = presentes >= turno.capacidadMax ? 'lleno' : 'abierto';
  }
  return true;
}
