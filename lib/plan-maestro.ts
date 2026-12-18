import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { getDb, type DB } from './db';
import {
  bitacoraIncidentes,
  centrosCosto,
  diasEspeciales,
  disciplinas,
  pendientesTurno,
  turnos,
  turnosLaborales,
} from './schema';
import { obtenerFechaHoraChile } from './chile-time';
import {
  listarEspacios,
  listarHorarios,
  listarReservasEspacios,
  type EspacioRecord,
} from './espacios';

export type EstadoTurnoLaboral = 'abierto' | 'entregado' | 'recibido' | 'cerrado';
export type PrioridadOperativa = 'baja' | 'media' | 'alta' | 'critica';
export type EstadoPendienteTurno = 'pendiente' | 'en_proceso' | 'resuelto';
export type CategoriaBitacora =
  | 'operacional'
  | 'seguridad'
  | 'infraestructura'
  | 'equipamiento'
  | 'convivencia'
  | 'cierre'
  | 'otro';
export type EstadoBitacora = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
export type TipoRegistroBitacora = 'incidente' | 'cierre_sin_novedades';
export type EstadoOperativoEspacio =
  | 'operativo'
  | 'ocupado'
  | 'lleno'
  | 'cerrado'
  | 'mantenimiento'
  | 'fuera_de_horario';

export const ESTADOS_TURNO_LABORAL: readonly EstadoTurnoLaboral[] = [
  'abierto',
  'entregado',
  'recibido',
  'cerrado',
] as const;

export const PRIORIDADES_OPERATIVAS: readonly PrioridadOperativa[] = [
  'baja',
  'media',
  'alta',
  'critica',
] as const;

export const ESTADOS_PENDIENTE_TURNO: readonly EstadoPendienteTurno[] = [
  'pendiente',
  'en_proceso',
  'resuelto',
] as const;

export const CATEGORIAS_BITACORA: readonly CategoriaBitacora[] = [
  'operacional',
  'seguridad',
  'infraestructura',
  'equipamiento',
  'convivencia',
  'cierre',
  'otro',
] as const;

export const ESTADOS_BITACORA: readonly EstadoBitacora[] = [
  'abierto',
  'en_proceso',
  'resuelto',
  'cerrado',
] as const;

export const TIPOS_REGISTRO_BITACORA: readonly TipoRegistroBitacora[] = [
  'incidente',
  'cierre_sin_novedades',
] as const;

export interface CentroCostoRecord {
  id: number;
  codigo: string;
  nombre: string;
  activo: number;
  created_at: string | null;
}

export interface DisciplinaRecord {
  id: number;
  nombre: string;
  activo: number;
  created_at: string | null;
}

export interface PendienteTurnoRecord {
  id: number;
  turno_laboral_id: number;
  espacio_id: number | null;
  espacio_nombre?: string | null;
  descripcion: string;
  prioridad: PrioridadOperativa;
  estado: EstadoPendienteTurno;
  creado_por: string;
  resuelto_por: string | null;
  created_at: string | null;
  resuelto_at: string | null;
}

export interface TurnoLaboralRecord {
  id: number;
  fecha: string;
  trabajador_saliente: string;
  trabajador_entrante: string | null;
  hora_apertura: string;
  hora_entrega: string | null;
  hora_recepcion: string | null;
  estado: EstadoTurnoLaboral;
  observaciones: string | null;
  created_at: string | null;
}

export interface TurnoLaboralConPendientes extends TurnoLaboralRecord {
  pendientes: PendienteTurnoRecord[];
}

export interface BitacoraIncidenteRecord {
  id: number;
  fecha: string;
  hora: string;
  espacio_id: number | null;
  espacio_nombre?: string | null;
  responsable_actividad: string | null;
  registrado_por: string;
  categoria: CategoriaBitacora;
  descripcion: string;
  prioridad: PrioridadOperativa;
  acciones: string | null;
  responsable_solucion: string | null;
  estado: EstadoBitacora;
  tipo_registro: TipoRegistroBitacora;
  created_at: string | null;
  resuelto_at: string | null;
}

export interface MonitoreoEspacioCard {
  espacioId: number;
  nombre: string;
  tipo: string;
  disciplina: string;
  centroCosto: string;
  capacidadMaxima: number;
  ingresosDia: number;
  personasUnicas: number;
  presenciaActual: number;
  ocupacionPct: number;
  turnoActual: string;
  proximoTurno: string;
  cuposDisponibles: number;
  reservasProgramadas: number;
  estadoOperativo: EstadoOperativoEspacio;
  incidentesPendientes: number;
}

export interface MonitoreoDiarioResult {
  fecha: string;
  horaChile: string;
  tarjetas: MonitoreoEspacioCard[];
  disciplinas: DisciplinaRecord[];
  centrosCosto: CentroCostoRecord[];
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

interface PlanMaestroMemoryStore {
  centrosCosto: CentroCostoRecord[];
  disciplinas: DisciplinaRecord[];
  turnosLaboralesNextId: number;
  turnosLaborales: TurnoLaboralRecord[];
  pendientesNextId: number;
  pendientes: PendienteTurnoRecord[];
  bitacoraNextId: number;
  bitacora: BitacoraIncidenteRecord[];
}

const globalForPlanMaestro = globalThis as unknown as {
  __tonwaPlanMaestroMemoryStore?: PlanMaestroMemoryStore;
};

function getMemoryStore(): PlanMaestroMemoryStore {
  if (!globalForPlanMaestro.__tonwaPlanMaestroMemoryStore) {
    const now = obtenerFechaHoraChile().timestamp;
    globalForPlanMaestro.__tonwaPlanMaestroMemoryStore = {
      centrosCosto: [
        { id: 1, codigo: 'CC-DEP-01', nombre: 'Recinto Deportivo Central', activo: 1, created_at: now },
        { id: 2, codigo: 'CC-DEP-02', nombre: 'Canchas Exteriores', activo: 1, created_at: now },
      ],
      disciplinas: [
        { id: 1, nombre: 'Acondicionamiento físico', activo: 1, created_at: now },
        { id: 2, nombre: 'Vóleibol', activo: 1, created_at: now },
        { id: 3, nombre: 'Fútbol', activo: 1, created_at: now },
        { id: 4, nombre: 'Tenis', activo: 1, created_at: now },
        { id: 5, nombre: 'Básquetbol', activo: 1, created_at: now },
        { id: 6, nombre: 'Atletismo', activo: 1, created_at: now },
        { id: 7, nombre: 'Esgrima', activo: 1, created_at: now },
        { id: 8, nombre: 'Multipropósito', activo: 1, created_at: now },
      ],
      turnosLaboralesNextId: 1,
      turnosLaborales: [],
      pendientesNextId: 1,
      pendientes: [],
      bitacoraNextId: 1,
      bitacora: [],
    };
  }
  return globalForPlanMaestro.__tonwaPlanMaestroMemoryStore;
}

function inferDisciplina(espacio: EspacioRecord): string {
  const nombre = espacio.nombre.toLowerCase();
  if (espacio.tipo === 'sala_maquinas' || nombre.includes('máquina') || nombre.includes('maquina')) {
    return 'Acondicionamiento físico';
  }
  if (espacio.tipo === 'cancha_voleibol' || nombre.includes('vólei') || nombre.includes('volei')) {
    return 'Vóleibol';
  }
  if (nombre.includes('fútbol') || nombre.includes('futbol')) return 'Fútbol';
  if (nombre.includes('tenis')) return 'Tenis';
  if (nombre.includes('básquet') || nombre.includes('basquet')) return 'Básquetbol';
  if (nombre.includes('atletismo')) return 'Atletismo';
  if (nombre.includes('esgrima')) return 'Esgrima';
  return 'Multipropósito';
}

function inferCentroCosto(espacio: EspacioRecord): string {
  const nombre = espacio.nombre.toLowerCase();
  if (
    espacio.tipo === 'cancha_voleibol' ||
    nombre.includes('exterior') ||
    nombre.includes('cancha')
  ) {
    return 'CC-DEP-02 — Canchas Exteriores';
  }
  return 'CC-DEP-01 — Recinto Deportivo Central';
}

function getIsoWeekdayFromDateStr(fecha: string): number {
  const [y, m, d] = fecha.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return 1;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Dom..6=Sab
  return day === 0 ? 7 : day;
}

// ---------- Catálogos (DAT-01) ----------

export async function listarCentrosCosto(env?: Record<string, unknown>): Promise<CentroCostoRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select()
      .from(centrosCosto)
      .where(eq(centrosCosto.activo, 1))
      .orderBy(asc(centrosCosto.codigo));
    return rows.map((r) => ({
      id: r.id,
      codigo: r.codigo,
      nombre: r.nombre,
      activo: r.activo,
      created_at: r.created_at ?? null,
    }));
  }
  return getMemoryStore().centrosCosto.filter((c) => c.activo === 1);
}

export async function listarDisciplinas(env?: Record<string, unknown>): Promise<DisciplinaRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select()
      .from(disciplinas)
      .where(eq(disciplinas.activo, 1))
      .orderBy(asc(disciplinas.nombre));
    return rows.map((r) => ({
      id: r.id,
      nombre: r.nombre,
      activo: r.activo,
      created_at: r.created_at ?? null,
    }));
  }
  return getMemoryStore().disciplinas.filter((d) => d.activo === 1);
}

// ---------- Monitoreo Diario (MON-01) ----------

export async function obtenerMonitoreoDiario(
  fechaParam?: string,
  env?: Record<string, unknown>
): Promise<MonitoreoDiarioResult> {
  const chile = obtenerFechaHoraChile();
  const fecha = fechaParam || chile.fecha;
  const horaChile = chile.hora;
  const currentHour = parseInt(horaChile.slice(0, 2), 10);
  const inServiceHours = currentHour >= 7 && currentHour < 22;
  const defaultTurnoActual = inServiceHours
    ? `${String(currentHour).padStart(2, '0')}:00 - ${String(currentHour + 1).padStart(2, '0')}:00`
    : 'Fuera de horario';
  const defaultProximoTurno =
    currentHour < 7
      ? '07:00 - 08:00'
      : currentHour < 21
        ? `${String(currentHour + 1).padStart(2, '0')}:00 - ${String(currentHour + 2).padStart(2, '0')}:00`
        : '07:00 - 08:00 (mañana)';

  const [espaciosList, reservasDia, horariosActivos, centrosList, disciplinasList, bitacoraAbierta] =
    await Promise.all([
      listarEspacios({ soloActivos: true }, env),
      listarReservasEspacios({ fecha }, env),
      listarHorarios(undefined, env),
      listarCentrosCosto(env),
      listarDisciplinas(env),
      listarBitacora({ fecha }, env),
    ]);

  const db = await resolveDb(env);
  let turnosDia: Array<typeof turnos.$inferSelect> = [];
  let asistenciasDia: Array<{
    alumnoId: number;
    turnoId: number;
    estado: string | null;
  }> = [];
  let especialesDia: Array<typeof diasEspeciales.$inferSelect> = [];

  if (db) {
    [turnosDia, asistenciasDia, especialesDia] = await Promise.all([
      db.select().from(turnos).where(eq(turnos.fecha, fecha)),
      db.all<{ alumnoId: number; turnoId: number; estado: string | null }>(sql`
        SELECT a.alumnoId, a.turnoId, a.estado
        FROM turnos t
        INNER JOIN asistencias a ON a.turnoId = t.id
        WHERE t.fecha = ${fecha}
        UNION ALL
        SELECT a.alumnoId, a.turnoId, a.estado
        FROM asistencias a
        -- shortcut: entrada uses ISO date/timestamps; widen this range if its format changes.
        WHERE a.entrada >= ${fecha}
          AND a.entrada < ${`${fecha}z`}
          AND NOT EXISTS (
            SELECT 1 FROM turnos t
            WHERE t.id = a.turnoId AND t.fecha = ${fecha}
          )
      `),
      db.select().from(diasEspeciales).where(eq(diasEspeciales.fecha, fecha)),
    ]);
  }

  // Contabilizar ingresos y personas únicas de Sala de Máquinas desde turnos/asistencias
  const currentBlockStart = `${String(currentHour).padStart(2, '0')}:00`;
  const turnoActualIds = new Set(
    turnosDia.filter((t) => t.horaInicio === currentBlockStart).map((t) => t.id)
  );

  let maquinasIngresosDia = 0;
  const maquinasPersonasUnicas = new Set<number>();
  let maquinasPresenciaActual = 0;

  for (const asis of asistenciasDia) {
    if (asis.estado === 'ausente' || asis.estado === 'error') continue;

    maquinasIngresosDia += 1;
    maquinasPersonasUnicas.add(asis.alumnoId);
    if (turnoActualIds.has(asis.turnoId) && asis.estado === 'presente') {
      maquinasPresenciaActual += 1;
    }
  }

  // Determinar si hay día especial aplicable a la hora actual
  const esManana = currentHour < 14;
  const especialActivo = especialesDia.find(
    (d) =>
      d.jornada === 'dia_completo' ||
      (esManana && d.jornada === 'manana') ||
      (!esManana && d.jornada === 'tarde')
  );

  const diaSemana = getIsoWeekdayFromDateStr(fecha);

  const tarjetas: MonitoreoEspacioCard[] = espaciosList.map((espacio) => {
    const reservasEspacio = reservasDia.filter(
      (r) => r.espacio_id === espacio.id && r.estado !== 'cancelada'
    );
    const horariosEspacio = horariosActivos
      .filter((h) => h.espacio_id === espacio.id && h.dia_semana === diaSemana)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio));

    const incidentesPendientes = bitacoraAbierta.filter(
      (b) =>
        b.tipo_registro === 'incidente' &&
        (b.estado === 'abierto' || b.estado === 'en_proceso') &&
        (b.espacio_id === espacio.id || b.espacio_id === null)
    ).length;

    const esSalaMaquinas = espacio.tipo === 'sala_maquinas';
    const capacidadMaxima = espacio.capacidad_default;

    // Bloques activos y próximos
    const reservaEnCurso = reservasEspacio.find(
      (r) => r.hora_inicio <= horaChile && r.hora_fin > horaChile
    );
    const horarioEnCurso = horariosEspacio.find(
      (h) => h.hora_inicio <= horaChile && h.hora_fin > horaChile
    );

    const proximaReserva = reservasEspacio
      .filter((r) => r.hora_inicio > horaChile)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))[0];
    const proximoHorario = horariosEspacio.find((h) => h.hora_inicio > horaChile);

    let turnoActual = defaultTurnoActual;
    if (reservaEnCurso) {
      turnoActual = `${reservaEnCurso.hora_inicio} - ${reservaEnCurso.hora_fin} (${reservaEnCurso.solicitante})`;
    } else if (horarioEnCurso) {
      turnoActual = `${horarioEnCurso.hora_inicio} - ${horarioEnCurso.hora_fin} (${horarioEnCurso.profesor_nombre})`;
    }

    let proximoTurno = defaultProximoTurno;
    if (proximaReserva && (!proximoHorario || proximaReserva.hora_inicio <= proximoHorario.hora_inicio)) {
      proximoTurno = `${proximaReserva.hora_inicio} - ${proximaReserva.hora_fin} (${proximaReserva.solicitante})`;
    } else if (proximoHorario) {
      proximoTurno = `${proximoHorario.hora_inicio} - ${proximoHorario.hora_fin} (${proximoHorario.profesor_nombre})`;
    }

    const ingresosDia = esSalaMaquinas ? maquinasIngresosDia : reservasEspacio.length;
    const personasUnicas = esSalaMaquinas
      ? maquinasPersonasUnicas.size
      : new Set(reservasEspacio.map((r) => r.rut || r.solicitante)).size;
    const presenciaActual = esSalaMaquinas
      ? maquinasPresenciaActual
      : reservaEnCurso
        ? Math.min(capacidadMaxima, 1)
        : 0;

    const ocupacionPct =
      capacidadMaxima > 0
        ? Math.min(100, Math.round((presenciaActual / capacidadMaxima) * 100))
        : 0;
    const cuposDisponibles = Math.max(0, capacidadMaxima - presenciaActual);

    let estadoOperativo: EstadoOperativoEspacio = 'operativo';
    if (especialActivo?.tipo === 'mantenimiento') {
      estadoOperativo = 'mantenimiento';
    } else if (especialActivo?.tipo === 'cerrado' || especialActivo?.tipo === 'feriado') {
      estadoOperativo = 'cerrado';
    } else if (!inServiceHours && !reservaEnCurso && !horarioEnCurso) {
      estadoOperativo = 'fuera_de_horario';
    } else if (cuposDisponibles === 0 && capacidadMaxima > 0) {
      estadoOperativo = 'lleno';
    } else if (presenciaActual > 0 || reservaEnCurso || horarioEnCurso) {
      estadoOperativo = 'ocupado';
    }

    return {
      espacioId: espacio.id,
      nombre: espacio.nombre,
      tipo: espacio.tipo,
      disciplina: inferDisciplina(espacio),
      centroCosto: inferCentroCosto(espacio),
      capacidadMaxima,
      ingresosDia,
      personasUnicas,
      presenciaActual,
      ocupacionPct,
      turnoActual,
      proximoTurno,
      cuposDisponibles,
      reservasProgramadas: reservasEspacio.length,
      estadoOperativo,
      incidentesPendientes,
    };
  });

  return {
    fecha,
    horaChile,
    tarjetas,
    disciplinas: disciplinasList,
    centrosCosto: centrosList,
  };
}

// ---------- Turnos Laborales y Pendientes (LAB-01) ----------

export async function listarTurnosLaborales(
  filtros?: { fecha?: string; estado?: string },
  env?: Record<string, unknown>
): Promise<TurnoLaboralConPendientes[]> {
  const espaciosList = await listarEspacios(undefined, env);
  const espacioMap = new Map(espaciosList.map((e) => [e.id, e.nombre]));
  const db = await resolveDb(env);

  if (db) {
    const conditions = [];
    if (filtros?.fecha) conditions.push(eq(turnosLaborales.fecha, filtros.fecha));
    if (filtros?.estado) conditions.push(eq(turnosLaborales.estado, filtros.estado));

    const shifts =
      conditions.length > 0
        ? await db
            .select()
            .from(turnosLaborales)
            .where(and(...conditions))
            .orderBy(desc(turnosLaborales.fecha), desc(turnosLaborales.id))
        : await db
            .select()
            .from(turnosLaborales)
            .orderBy(desc(turnosLaborales.fecha), desc(turnosLaborales.id));

    const allPendientes = await db
      .select()
      .from(pendientesTurno)
      .orderBy(asc(pendientesTurno.id));

    const pendientesByTurno = new Map<number, PendienteTurnoRecord[]>();
    for (const p of allPendientes) {
      const list = pendientesByTurno.get(p.turno_laboral_id) ?? [];
      list.push({
        id: p.id,
        turno_laboral_id: p.turno_laboral_id,
        espacio_id: p.espacio_id ?? null,
        espacio_nombre: p.espacio_id ? espacioMap.get(p.espacio_id) ?? null : null,
        descripcion: p.descripcion,
        prioridad: p.prioridad as PrioridadOperativa,
        estado: p.estado as EstadoPendienteTurno,
        creado_por: p.creado_por,
        resuelto_por: p.resuelto_por ?? null,
        created_at: p.created_at ?? null,
        resuelto_at: p.resuelto_at ?? null,
      });
      pendientesByTurno.set(p.turno_laboral_id, list);
    }

    return shifts.map((s) => ({
      id: s.id,
      fecha: s.fecha,
      trabajador_saliente: s.trabajador_saliente,
      trabajador_entrante: s.trabajador_entrante ?? null,
      hora_apertura: s.hora_apertura,
      hora_entrega: s.hora_entrega ?? null,
      hora_recepcion: s.hora_recepcion ?? null,
      estado: s.estado as EstadoTurnoLaboral,
      observaciones: s.observaciones ?? null,
      created_at: s.created_at ?? null,
      pendientes: pendientesByTurno.get(s.id) ?? [],
    }));
  }

  const store = getMemoryStore();
  let shifts = [...store.turnosLaborales];
  if (filtros?.fecha) shifts = shifts.filter((s) => s.fecha === filtros.fecha);
  if (filtros?.estado) shifts = shifts.filter((s) => s.estado === filtros.estado);
  shifts.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);

  return shifts.map((s) => ({
    ...s,
    pendientes: store.pendientes
      .filter((p) => p.turno_laboral_id === s.id)
      .map((p) => ({
        ...p,
        espacio_nombre: p.espacio_id ? espacioMap.get(p.espacio_id) ?? null : null,
      })),
  }));
}

export async function abrirTurnoLaboral(
  input: {
    fecha?: string;
    trabajador_saliente: string;
    trabajador_entrante?: string | null;
    hora_apertura?: string;
    hora_entrega?: string | null;
    observaciones?: string | null;
  },
  env?: Record<string, unknown>
): Promise<TurnoLaboralConPendientes> {
  const chile = obtenerFechaHoraChile();
  const fecha = input.fecha || chile.fecha;
  const hora_apertura = input.hora_apertura || chile.hora;
  const db = await resolveDb(env);

  if (db) {
    const [inserted] = await db
      .insert(turnosLaborales)
      .values({
        fecha,
        trabajador_saliente: input.trabajador_saliente,
        trabajador_entrante: input.trabajador_entrante ?? null,
        hora_apertura,
        hora_entrega: input.hora_entrega ?? null,
        estado: 'abierto',
        observaciones: input.observaciones ?? null,
        created_at: chile.timestamp,
      })
      .returning();

    return {
      id: inserted.id,
      fecha: inserted.fecha,
      trabajador_saliente: inserted.trabajador_saliente,
      trabajador_entrante: inserted.trabajador_entrante ?? null,
      hora_apertura: inserted.hora_apertura,
      hora_entrega: inserted.hora_entrega ?? null,
      hora_recepcion: inserted.hora_recepcion ?? null,
      estado: inserted.estado as EstadoTurnoLaboral,
      observaciones: inserted.observaciones ?? null,
      created_at: inserted.created_at ?? null,
      pendientes: [],
    };
  }

  const store = getMemoryStore();
  const record: TurnoLaboralRecord = {
    id: store.turnosLaboralesNextId++,
    fecha,
    trabajador_saliente: input.trabajador_saliente,
    trabajador_entrante: input.trabajador_entrante ?? null,
    hora_apertura,
    hora_entrega: input.hora_entrega ?? null,
    hora_recepcion: null,
    estado: 'abierto',
    observaciones: input.observaciones ?? null,
    created_at: chile.timestamp,
  };
  store.turnosLaborales.push(record);
  return { ...record, pendientes: [] };
}

export async function crearPendienteTurno(
  input: {
    turno_laboral_id: number;
    espacio_id?: number | null;
    descripcion: string;
    prioridad?: PrioridadOperativa;
    creado_por: string;
  },
  env?: Record<string, unknown>
): Promise<PendienteTurnoRecord> {
  const chile = obtenerFechaHoraChile();
  const prioridad = input.prioridad || 'media';
  const db = await resolveDb(env);

  if (db) {
    const [inserted] = await db
      .insert(pendientesTurno)
      .values({
        turno_laboral_id: input.turno_laboral_id,
        espacio_id: input.espacio_id ?? null,
        descripcion: input.descripcion,
        prioridad,
        estado: 'pendiente',
        creado_por: input.creado_por,
        created_at: chile.timestamp,
      })
      .returning();

    return {
      id: inserted.id,
      turno_laboral_id: inserted.turno_laboral_id,
      espacio_id: inserted.espacio_id ?? null,
      descripcion: inserted.descripcion,
      prioridad: inserted.prioridad as PrioridadOperativa,
      estado: inserted.estado as EstadoPendienteTurno,
      creado_por: inserted.creado_por,
      resuelto_por: inserted.resuelto_por ?? null,
      created_at: inserted.created_at ?? null,
      resuelto_at: inserted.resuelto_at ?? null,
    };
  }

  const store = getMemoryStore();
  const record: PendienteTurnoRecord = {
    id: store.pendientesNextId++,
    turno_laboral_id: input.turno_laboral_id,
    espacio_id: input.espacio_id ?? null,
    descripcion: input.descripcion,
    prioridad,
    estado: 'pendiente',
    creado_por: input.creado_por,
    resuelto_por: null,
    created_at: chile.timestamp,
    resuelto_at: null,
  };
  store.pendientes.push(record);
  return record;
}

export async function actualizarTurnoLaboral(
  id: number,
  input: {
    accion?: 'entregar' | 'recibir' | 'cerrar' | 'resolver_pendiente';
    fecha?: string;
    hora_apertura?: string;
    hora_entrega?: string | null;
    trabajador_saliente?: string;
    trabajador_entrante?: string | null;
    observaciones?: string | null;
    estado?: EstadoTurnoLaboral;
    pendiente_id?: number;
    pendiente_estado?: EstadoPendienteTurno;
    resuelto_por?: string;
  },
  env?: Record<string, unknown>
): Promise<{ turno: TurnoLaboralConPendientes | null; pendiente?: PendienteTurnoRecord | null }> {
  const chile = obtenerFechaHoraChile();
  const db = await resolveDb(env);

  if (
    (input.accion === 'resolver_pendiente' || input.pendiente_estado !== undefined) &&
    input.pendiente_id
  ) {
    const nextPendEstado: EstadoPendienteTurno =
      input.accion === 'resolver_pendiente'
        ? 'resuelto'
        : input.pendiente_estado ?? 'pendiente';
    let updatedPendiente: PendienteTurnoRecord | null = null;
    if (db) {
      const [updated] = await db
        .update(pendientesTurno)
        .set({
          estado: nextPendEstado,
          resuelto_por:
            nextPendEstado === 'resuelto' ? input.resuelto_por ?? null : null,
          resuelto_at: nextPendEstado === 'resuelto' ? chile.timestamp : null,
        })
        .where(
          and(
            eq(pendientesTurno.id, input.pendiente_id),
            eq(pendientesTurno.turno_laboral_id, id)
          )
        )
        .returning();

      if (updated) {
        updatedPendiente = {
          id: updated.id,
          turno_laboral_id: updated.turno_laboral_id,
          espacio_id: updated.espacio_id ?? null,
          descripcion: updated.descripcion,
          prioridad: updated.prioridad as PrioridadOperativa,
          estado: updated.estado as EstadoPendienteTurno,
          creado_por: updated.creado_por,
          resuelto_por: updated.resuelto_por ?? null,
          created_at: updated.created_at ?? null,
          resuelto_at: updated.resuelto_at ?? null,
        };
      }
    } else {
      const store = getMemoryStore();
      const target = store.pendientes.find(
        (p) => p.id === input.pendiente_id && p.turno_laboral_id === id
      );
      if (target) {
        target.estado = nextPendEstado;
        target.resuelto_por =
          nextPendEstado === 'resuelto' ? input.resuelto_por ?? null : null;
        target.resuelto_at =
          nextPendEstado === 'resuelto' ? chile.timestamp : null;
        updatedPendiente = { ...target };
      }
    }

    const shifts = await listarTurnosLaborales(undefined, env);
    return {
      turno: shifts.find((s) => s.id === id) ?? null,
      pendiente: updatedPendiente,
    };
  }

  const updateFields: Partial<typeof turnosLaborales.$inferInsert> = {};
  if (input.fecha !== undefined) {
    updateFields.fecha = input.fecha;
  }
  if (input.hora_apertura !== undefined) {
    updateFields.hora_apertura = input.hora_apertura;
  }
  if (input.hora_entrega !== undefined) {
    updateFields.hora_entrega = input.hora_entrega;
  }
  if (input.trabajador_saliente !== undefined) {
    updateFields.trabajador_saliente = input.trabajador_saliente;
  }
  if (input.trabajador_entrante !== undefined) {
    updateFields.trabajador_entrante = input.trabajador_entrante;
  }
  if (input.observaciones !== undefined) {
    updateFields.observaciones = input.observaciones;
  }
  if (input.estado !== undefined) {
    updateFields.estado = input.estado;
  }

  if (input.accion === 'entregar') {
    updateFields.estado = 'entregado';
    if (updateFields.hora_entrega === undefined) {
      updateFields.hora_entrega = chile.hora;
    }
  } else if (input.accion === 'recibir') {
    updateFields.estado = 'recibido';
    updateFields.hora_recepcion = chile.hora;
  } else if (input.accion === 'cerrar') {
    updateFields.estado = 'cerrado';
    if (updateFields.hora_entrega === undefined) {
      updateFields.hora_entrega = chile.hora;
    }
  }

  if (Object.keys(updateFields).length === 0) {
    const shifts = await listarTurnosLaborales(undefined, env);
    return { turno: shifts.find((s) => s.id === id) ?? null };
  }

  if (db) {
    const [updated] = await db
      .update(turnosLaborales)
      .set(updateFields)
      .where(eq(turnosLaborales.id, id))
      .returning();
    if (!updated) return { turno: null };
    const shifts = await listarTurnosLaborales(undefined, env);
    return { turno: shifts.find((s) => s.id === id) ?? null };
  }

  const store = getMemoryStore();
  const target = store.turnosLaborales.find((s) => s.id === id);
  if (!target) return { turno: null };
  if (updateFields.fecha !== undefined) {
    target.fecha = updateFields.fecha;
  }
  if (updateFields.hora_apertura !== undefined) {
    target.hora_apertura = updateFields.hora_apertura;
  }
  if (updateFields.hora_entrega !== undefined) {
    target.hora_entrega = updateFields.hora_entrega ?? null;
  }
  if (updateFields.trabajador_saliente !== undefined) {
    target.trabajador_saliente = updateFields.trabajador_saliente;
  }
  if (updateFields.trabajador_entrante !== undefined) {
    target.trabajador_entrante = updateFields.trabajador_entrante ?? null;
  }
  if (updateFields.observaciones !== undefined) {
    target.observaciones = updateFields.observaciones ?? null;
  }
  if (updateFields.estado) {
    target.estado = updateFields.estado as EstadoTurnoLaboral;
  }
  if (updateFields.hora_recepcion) {
    target.hora_recepcion = updateFields.hora_recepcion;
  }

  const shifts = await listarTurnosLaborales(undefined, env);
  return { turno: shifts.find((s) => s.id === id) ?? null };
}

export async function eliminarTurnoLaboral(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select({ id: turnosLaborales.id })
      .from(turnosLaborales)
      .where(eq(turnosLaborales.id, id));
    if (existing.length === 0) return false;

    await db.delete(pendientesTurno).where(eq(pendientesTurno.turno_laboral_id, id));
    const deleted = await db
      .delete(turnosLaborales)
      .where(eq(turnosLaborales.id, id))
      .returning({ id: turnosLaborales.id });
    return deleted.length > 0;
  }

  const store = getMemoryStore();
  const idx = store.turnosLaborales.findIndex((s) => s.id === id);
  if (idx === -1) return false;
  store.turnosLaborales.splice(idx, 1);
  store.pendientes = store.pendientes.filter((p) => p.turno_laboral_id !== id);
  return true;
}

// ---------- Bitácora de Incidentes y Cierre (BIT-01 / CIE-01) ----------

export async function listarBitacora(
  filtros?: {
    fecha?: string;
    estado?: string;
    espacioId?: number;
    categoria?: string;
    tipoRegistro?: string;
  },
  env?: Record<string, unknown>
): Promise<BitacoraIncidenteRecord[]> {
  const espaciosList = await listarEspacios(undefined, env);
  const espacioMap = new Map(espaciosList.map((e) => [e.id, e.nombre]));
  const db = await resolveDb(env);

  if (db) {
    const conditions = [];
    if (filtros?.fecha) conditions.push(eq(bitacoraIncidentes.fecha, filtros.fecha));
    if (filtros?.estado) conditions.push(eq(bitacoraIncidentes.estado, filtros.estado));
    if (filtros?.espacioId) conditions.push(eq(bitacoraIncidentes.espacio_id, filtros.espacioId));
    if (filtros?.categoria) conditions.push(eq(bitacoraIncidentes.categoria, filtros.categoria));
    if (filtros?.tipoRegistro) {
      conditions.push(eq(bitacoraIncidentes.tipo_registro, filtros.tipoRegistro));
    }

    const rows =
      conditions.length > 0
        ? await db
            .select()
            .from(bitacoraIncidentes)
            .where(and(...conditions))
            .orderBy(desc(bitacoraIncidentes.fecha), desc(bitacoraIncidentes.hora), desc(bitacoraIncidentes.id))
        : await db
            .select()
            .from(bitacoraIncidentes)
            .orderBy(desc(bitacoraIncidentes.fecha), desc(bitacoraIncidentes.hora), desc(bitacoraIncidentes.id));

    return rows.map((r) => ({
      id: r.id,
      fecha: r.fecha,
      hora: r.hora,
      espacio_id: r.espacio_id ?? null,
      espacio_nombre: r.espacio_id ? espacioMap.get(r.espacio_id) ?? null : null,
      responsable_actividad: r.responsable_actividad ?? null,
      registrado_por: r.registrado_por,
      categoria: r.categoria as CategoriaBitacora,
      descripcion: r.descripcion,
      prioridad: r.prioridad as PrioridadOperativa,
      acciones: r.acciones ?? null,
      responsable_solucion: r.responsable_solucion ?? null,
      estado: r.estado as EstadoBitacora,
      tipo_registro: r.tipo_registro as TipoRegistroBitacora,
      created_at: r.created_at ?? null,
      resuelto_at: r.resuelto_at ?? null,
    }));
  }

  let list = [...getMemoryStore().bitacora];
  if (filtros?.fecha) list = list.filter((b) => b.fecha === filtros.fecha);
  if (filtros?.estado) list = list.filter((b) => b.estado === filtros.estado);
  if (filtros?.espacioId) list = list.filter((b) => b.espacio_id === filtros.espacioId);
  if (filtros?.categoria) list = list.filter((b) => b.categoria === filtros.categoria);
  if (filtros?.tipoRegistro) list = list.filter((b) => b.tipo_registro === filtros.tipoRegistro);

  list.sort(
    (a, b) =>
      b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora) || b.id - a.id
  );
  return list.map((b) => ({
    ...b,
    espacio_nombre: b.espacio_id ? espacioMap.get(b.espacio_id) ?? null : null,
  }));
}

export async function registrarBitacora(
  input: {
    fecha?: string;
    hora?: string;
    espacio_id?: number | null;
    responsable_actividad?: string | null;
    registrado_por: string;
    categoria?: CategoriaBitacora;
    descripcion: string;
    prioridad?: PrioridadOperativa;
    acciones?: string | null;
    responsable_solucion?: string | null;
    tipo_registro?: TipoRegistroBitacora;
  },
  env?: Record<string, unknown>
): Promise<BitacoraIncidenteRecord> {
  const chile = obtenerFechaHoraChile();
  const fecha = input.fecha || chile.fecha;
  const hora = input.hora || chile.hora;
  const tipo_registro: TipoRegistroBitacora = input.tipo_registro || 'incidente';
  const esCierreSinNovedades = tipo_registro === 'cierre_sin_novedades';
  const categoria: CategoriaBitacora =
    input.categoria || (esCierreSinNovedades ? 'cierre' : 'operacional');
  const prioridad: PrioridadOperativa =
    input.prioridad || (esCierreSinNovedades ? 'baja' : 'media');
  const estado: EstadoBitacora = esCierreSinNovedades ? 'cerrado' : 'abierto';
  const resuelto_at = esCierreSinNovedades ? chile.timestamp : null;

  const db = await resolveDb(env);
  if (db) {
    const [inserted] = await db
      .insert(bitacoraIncidentes)
      .values({
        fecha,
        hora,
        espacio_id: input.espacio_id ?? null,
        responsable_actividad: input.responsable_actividad ?? null,
        registrado_por: input.registrado_por,
        categoria,
        descripcion: input.descripcion,
        prioridad,
        acciones: input.acciones ?? null,
        responsable_solucion: input.responsable_solucion ?? null,
        estado,
        tipo_registro,
        created_at: chile.timestamp,
        resuelto_at,
      })
      .returning();

    return {
      id: inserted.id,
      fecha: inserted.fecha,
      hora: inserted.hora,
      espacio_id: inserted.espacio_id ?? null,
      responsable_actividad: inserted.responsable_actividad ?? null,
      registrado_por: inserted.registrado_por,
      categoria: inserted.categoria as CategoriaBitacora,
      descripcion: inserted.descripcion,
      prioridad: inserted.prioridad as PrioridadOperativa,
      acciones: inserted.acciones ?? null,
      responsable_solucion: inserted.responsable_solucion ?? null,
      estado: inserted.estado as EstadoBitacora,
      tipo_registro: inserted.tipo_registro as TipoRegistroBitacora,
      created_at: inserted.created_at ?? null,
      resuelto_at: inserted.resuelto_at ?? null,
    };
  }

  const store = getMemoryStore();
  const record: BitacoraIncidenteRecord = {
    id: store.bitacoraNextId++,
    fecha,
    hora,
    espacio_id: input.espacio_id ?? null,
    responsable_actividad: input.responsable_actividad ?? null,
    registrado_por: input.registrado_por,
    categoria,
    descripcion: input.descripcion,
    prioridad,
    acciones: input.acciones ?? null,
    responsable_solucion: input.responsable_solucion ?? null,
    estado,
    tipo_registro,
    created_at: chile.timestamp,
    resuelto_at,
  };
  store.bitacora.push(record);
  return record;
}

export async function actualizarBitacora(
  id: number,
  updates: {
    estado?: EstadoBitacora;
    acciones?: string | null;
    responsable_solucion?: string | null;
    prioridad?: PrioridadOperativa;
    descripcion?: string;
    categoria?: CategoriaBitacora;
    resuelto_at?: string | null;
  },
  env?: Record<string, unknown>
): Promise<BitacoraIncidenteRecord | null> {
  const chile = obtenerFechaHoraChile();
  const resolvedAt =
    updates.resuelto_at !== undefined
      ? updates.resuelto_at
      : updates.estado === 'resuelto' || updates.estado === 'cerrado'
        ? chile.timestamp
        : undefined;

  const db = await resolveDb(env);
  if (db) {
    const patch: Partial<typeof bitacoraIncidentes.$inferInsert> = {};
    if (updates.estado !== undefined) patch.estado = updates.estado;
    if (updates.acciones !== undefined) patch.acciones = updates.acciones;
    if (updates.responsable_solucion !== undefined) {
      patch.responsable_solucion = updates.responsable_solucion;
    }
    if (updates.prioridad !== undefined) patch.prioridad = updates.prioridad;
    if (updates.descripcion !== undefined) patch.descripcion = updates.descripcion;
    if (updates.categoria !== undefined) patch.categoria = updates.categoria;
    if (resolvedAt !== undefined) patch.resuelto_at = resolvedAt;

    const [updated] = await db
      .update(bitacoraIncidentes)
      .set(patch)
      .where(eq(bitacoraIncidentes.id, id))
      .returning();

    if (!updated) return null;
    return {
      id: updated.id,
      fecha: updated.fecha,
      hora: updated.hora,
      espacio_id: updated.espacio_id ?? null,
      responsable_actividad: updated.responsable_actividad ?? null,
      registrado_por: updated.registrado_por,
      categoria: updated.categoria as CategoriaBitacora,
      descripcion: updated.descripcion,
      prioridad: updated.prioridad as PrioridadOperativa,
      acciones: updated.acciones ?? null,
      responsable_solucion: updated.responsable_solucion ?? null,
      estado: updated.estado as EstadoBitacora,
      tipo_registro: updated.tipo_registro as TipoRegistroBitacora,
      created_at: updated.created_at ?? null,
      resuelto_at: updated.resuelto_at ?? null,
    };
  }

  const store = getMemoryStore();
  const target = store.bitacora.find((b) => b.id === id);
  if (!target) return null;
  if (updates.estado !== undefined) target.estado = updates.estado;
  if (updates.acciones !== undefined) target.acciones = updates.acciones;
  if (updates.responsable_solucion !== undefined) {
    target.responsable_solucion = updates.responsable_solucion;
  }
  if (updates.prioridad !== undefined) target.prioridad = updates.prioridad;
  if (updates.descripcion !== undefined) target.descripcion = updates.descripcion;
  if (updates.categoria !== undefined) target.categoria = updates.categoria;
  if (resolvedAt !== undefined) target.resuelto_at = resolvedAt;

  return { ...target };
}
