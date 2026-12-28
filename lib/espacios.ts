import { and, asc, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { getDb, type DB } from './db';
import { obtenerFeriadoChile, type FeriadoChile } from './feriados-chile';
import {
  auditoria,
  espacios,
  profesoresHorarios,
  reservasEspacios,
  tiposEspacio,
  tiposUsoReserva,
} from './schema';

export type TipoEspacio = 'gimnasio' | 'sala_maquinas' | 'cancha_voleibol' | 'otro';
export type EstadoOperativoEspacio =
  | 'operativo'
  | 'en_mantenimiento'
  | 'fuera_de_servicio';
export type EstadoReservaEspacio = 'confirmada' | 'pendiente' | 'cancelada';

export const TIPOS_ESPACIO: readonly TipoEspacio[] = [
  'gimnasio',
  'sala_maquinas',
  'cancha_voleibol',
  'otro',
] as const;

export const ESTADOS_OPERATIVOS_ESPACIO: readonly EstadoOperativoEspacio[] = [
  'operativo',
  'en_mantenimiento',
  'fuera_de_servicio',
] as const;

export const ESTADOS_RESERVA_ESPACIO: readonly EstadoReservaEspacio[] = [
  'confirmada',
  'pendiente',
  'cancelada',
] as const;

export type TipoFrecuenciaActividad = 'continuada' | 'aleatoria' | 'feriados';
export type FeriadoModoActividad = 'cerrado' | 'medio_dia' | 'normal';
export type DiaProgramacionActividad = 'L' | 'M' | 'X' | 'J' | 'V' | 'S' | 'D';

export interface ProgramacionActividadHorario {
  inicio: string;
  fin: string;
}

export interface ProgramacionFechaAleatoria {
  fecha: string;
  inicio: string;
  fin: string;
}

export interface FeriadoExcepcionActividad {
  fecha: string;
  modo: FeriadoModoActividad;
  inicio?: string;
  fin?: string;
}

export interface ProgramacionActividadItem {
  actividad: string;
  tipo_frecuencia?: TipoFrecuenciaActividad;
  dias: string[];
  horarios: ProgramacionActividadHorario[];
  horarios_por_dia?: Partial<Record<DiaProgramacionActividad, ProgramacionActividadHorario[]>>;
  fechas_aleatorias?: Array<{ fecha: string; inicio: string; fin: string }>;
  es_clase_fija?: boolean;
  responsable_id?: number | null;
  responsable_nombre?: string;
  color?: string;
  feriado_modo?: FeriadoModoActividad;
  feriado_inicio?: string;
  feriado_fin?: string;
  feriado_excepciones?: Array<{
    fecha: string;
    modo: FeriadoModoActividad;
    inicio?: string;
    fin?: string;
  }>;
}

export interface EspacioRecord {
  id: number;
  nombre: string;
  tipo: TipoEspacio;
  tipo_personalizado_id: number | null;
  tipo_personalizado: string | null;
  capacidad_default: number;
  activo: number;
  nivel_piso: string;
  estado_operativo: EstadoOperativoEspacio;
  motivo_estado: string;
  es_multiproposito: number;
  actividades_permitidas: string;
  programacion_actividades?: string;
  aplica_colacion: number;
  colacion_inicio: string;
  colacion_fin: string;
  created_at: string | null;
}

export type EspacioRow = EspacioRecord;

export interface TipoEspacioPersonalizadoRecord {
  id: number;
  nombre: string;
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
  solicitante_tipo?: 'interno' | 'externo';
  responsable_id?: number | null;
  telefono?: string;
  correo?: string;
  solicitud_id?: string | null;
  solicitud_hash?: string;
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

export interface TipoUsoReservaRecord {
  id: number;
  nombre: string;
  created_at: string | null;
}

const TIPO_USO_INICIAL = [
  'Entrenamiento',
  'Partido / Vóleibol',
  'Clase dirigida',
  'Evento / Torneo',
  'Mantenimiento',
];

const globalForTiposUso = globalThis as unknown as {
  __tonwaTiposUsoReserva?: TipoUsoReservaRecord[];
  __tonwaTiposUsoReservaNextId?: number;
};

function getTiposUsoMemory(): TipoUsoReservaRecord[] {
  if (!globalForTiposUso.__tonwaTiposUsoReserva) {
    globalForTiposUso.__tonwaTiposUsoReserva = TIPO_USO_INICIAL.map((nombre, index) => ({
      id: index + 1,
      nombre,
      created_at: null,
    }));
    globalForTiposUso.__tonwaTiposUsoReservaNextId = TIPO_USO_INICIAL.length + 1;
  }
  return globalForTiposUso.__tonwaTiposUsoReserva;
}

export async function listarTiposUsoReserva(
  env?: Record<string, unknown>
): Promise<TipoUsoReservaRecord[]> {
  const db = await resolveDb(env);
  if (!db) return [...getTiposUsoMemory()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  return db
    .select({
      id: tiposUsoReserva.id,
      nombre: tiposUsoReserva.nombre,
      created_at: tiposUsoReserva.created_at,
    })
    .from(tiposUsoReserva)
    .orderBy(asc(tiposUsoReserva.nombre));
}

export async function crearTipoUsoReserva(
  nombre: string,
  env?: Record<string, unknown>
): Promise<TipoUsoReservaRecord> {
  const limpio = nombre.normalize('NFC').trim().replace(/\s+/g, ' ');
  if (limpio.length < 3 || limpio.length > 60) {
    throw new Error('El tipo de uso debe tener entre 3 y 60 caracteres');
  }
  const db = await resolveDb(env);
  if (db) {
    const [created] = await db
      .insert(tiposUsoReserva)
      .values({ nombre: limpio })
      .returning({
        id: tiposUsoReserva.id,
        nombre: tiposUsoReserva.nombre,
        created_at: tiposUsoReserva.created_at,
      });
    if (!created) throw new Error('No se pudo crear el tipo de uso');
    return { ...created, created_at: created.created_at ?? null };
  }
  const items = getTiposUsoMemory();
  if (items.some((item) => item.nombre.toLocaleLowerCase() === limpio.toLocaleLowerCase())) {
    throw new Error('UNIQUE constraint failed: tipos_uso_reserva.nombre');
  }
  const created = {
    id: globalForTiposUso.__tonwaTiposUsoReservaNextId ?? items.length + 1,
    nombre: limpio,
    created_at: new Date().toISOString(),
  };
  globalForTiposUso.__tonwaTiposUsoReservaNextId = created.id + 1;
  items.push(created);
  return created;
}

const CODIGO_DIA_POR_UTC: DiaProgramacionActividad[] = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];

function parseProgramacionArray(programacionRaw: string | null | undefined): unknown[] | null {
  if (!programacionRaw) return null;
  try {
    const parsed: unknown = JSON.parse(programacionRaw);
    return Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function rangosActividadEnFecha(
  actividad: Partial<ProgramacionActividadItem>,
  fecha: string,
  codigoDia: DiaProgramacionActividad
): ProgramacionActividadHorario[] {
  const rangos: ProgramacionActividadHorario[] = [];
  if (actividad.tipo_frecuencia === 'feriados') {
    return rangos;
  }
  if (actividad.tipo_frecuencia === 'aleatoria') {
    for (const evento of actividad.fechas_aleatorias ?? []) {
      if (
        evento &&
        evento.fecha === fecha &&
        HORA_HHMM_REGEX.test(evento.inicio) &&
        HORA_HHMM_REGEX.test(evento.fin) &&
        evento.inicio < evento.fin
      ) {
        rangos.push({ inicio: evento.inicio, fin: evento.fin });
      }
    }
    return rangos;
  }

  const rangosDia = actividad.horarios_por_dia?.[codigoDia];
  const aplicaDia = actividad.dias?.includes(codigoDia);
  const fuente = rangosDia ?? (aplicaDia ? actividad.horarios : []);
  for (const rango of fuente ?? []) {
    if (
      rango &&
      HORA_HHMM_REGEX.test(rango.inicio) &&
      HORA_HHMM_REGEX.test(rango.fin) &&
      rango.inicio < rango.fin
    ) {
      rangos.push({ inicio: rango.inicio, fin: rango.fin });
    }
  }
  return rangos;
}

export function rangosProgramacionParaFecha(
  programacionRaw: string | null | undefined,
  fecha: string
): ProgramacionActividadHorario[] {
  if (!programacionRaw || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return [];
  const actividades = parseProgramacionArray(programacionRaw);
  if (!actividades) return [];
  const codigoDia = CODIGO_DIA_POR_UTC[new Date(`${fecha}T12:00:00Z`).getUTCDay()];
  if (!codigoDia) return [];
  const rangos: ProgramacionActividadHorario[] = [];
  for (const value of actividades) {
    if (!value || typeof value !== 'object') continue;
    const actividad = value as Partial<ProgramacionActividadItem>;
    if (actividad.tipo_frecuencia === 'feriados' || actividad.es_clase_fija === true) {
      continue;
    }
    rangos.push(...rangosActividadEnFecha(actividad, fecha, codigoDia));
  }

  return rangos.sort((a, b) => a.inicio.localeCompare(b.inicio) || a.fin.localeCompare(b.fin));
}

export interface PoliticaFeriadoFecha {
  feriado: FeriadoChile;
  modo: FeriadoModoActividad;
  inicio: string;
  fin: string;
}

export function obtenerPoliticaFeriadoParaFecha(
  espacio: EspacioRow | string | null | undefined,
  fecha: string
): PoliticaFeriadoFecha | null {
  const feriado = obtenerFeriadoChile(fecha);
  if (!feriado) return null;

  const programacionRaw =
    typeof espacio === 'string' || espacio == null
      ? espacio
      : espacio.programacion_actividades;
  const actividades = parseProgramacionArray(programacionRaw);

  let entradaFeriados: Partial<ProgramacionActividadItem> | undefined;
  if (actividades) {
    for (const value of actividades) {
      if (!value || typeof value !== 'object') continue;
      const item = value as Partial<ProgramacionActividadItem>;
      if (item.tipo_frecuencia === 'feriados') {
        entradaFeriados = item;
        break;
      }
    }
  }

  const generalModo: FeriadoModoActividad =
    entradaFeriados?.feriado_modo === 'medio_dia' ||
    entradaFeriados?.feriado_modo === 'normal' ||
    entradaFeriados?.feriado_modo === 'cerrado'
      ? entradaFeriados.feriado_modo
      : 'cerrado';
  const generalInicio =
    entradaFeriados?.feriado_inicio && HORA_HHMM_REGEX.test(entradaFeriados.feriado_inicio)
      ? entradaFeriados.feriado_inicio
      : '09:00';
  const generalFin =
    entradaFeriados?.feriado_fin && HORA_HHMM_REGEX.test(entradaFeriados.feriado_fin)
      ? entradaFeriados.feriado_fin
      : '14:00';

  const excepcion = Array.isArray(entradaFeriados?.feriado_excepciones)
    ? entradaFeriados.feriado_excepciones.find(
        (exc) => exc && typeof exc === 'object' && exc.fecha === fecha
      )
    : undefined;

  if (
    excepcion &&
    (excepcion.modo === 'cerrado' ||
      excepcion.modo === 'medio_dia' ||
      excepcion.modo === 'normal')
  ) {
    return {
      feriado,
      modo: excepcion.modo,
      inicio:
        excepcion.inicio && HORA_HHMM_REGEX.test(excepcion.inicio)
          ? excepcion.inicio
          : generalInicio,
      fin:
        excepcion.fin && HORA_HHMM_REGEX.test(excepcion.fin)
          ? excepcion.fin
          : generalFin,
    };
  }

  return {
    feriado,
    modo: generalModo,
    inicio: generalInicio,
    fin: generalFin,
  };
}

export function intervaloDentroDeProgramacion(
  programacionRawOrEspacio: string | EspacioRecord | null | undefined,
  fecha: string,
  inicio: string,
  fin: string
): boolean {
  if (!/^([01]\d|2[0-3]):(00|30)$/.test(inicio) || !/^([01]\d|2[0-3]):(00|30)$/.test(fin) || inicio >= fin) {
    return false;
  }
  const politicaFeriado = obtenerPoliticaFeriadoParaFecha(programacionRawOrEspacio, fecha);
  if (politicaFeriado) {
    if (politicaFeriado.modo === 'cerrado') {
      return false;
    }
    if (politicaFeriado.modo === 'medio_dia') {
      const inicioMin = horaEnMinutos(inicio);
      const finMin = horaEnMinutos(fin);
      const feriadoInicioMin = horaEnMinutos(politicaFeriado.inicio);
      const feriadoFinMin = horaEnMinutos(politicaFeriado.fin);
      if (
        feriadoInicioMin >= feriadoFinMin ||
        inicioMin < feriadoInicioMin ||
        finMin > feriadoFinMin
      ) {
        return false;
      }
    }
  }
  const programacionRaw =
    typeof programacionRawOrEspacio === 'string' || programacionRawOrEspacio == null
      ? programacionRawOrEspacio
      : programacionRawOrEspacio.programacion_actividades;
  const rangos = rangosProgramacionParaFecha(programacionRaw, fecha);
  const inicioMin = horaEnMinutos(inicio);
  const finMin = horaEnMinutos(fin);
  let cursor = inicioMin;
  for (const rango of rangos) {
    const rangoInicio = horaEnMinutos(rango.inicio);
    const rangoFin = horaEnMinutos(rango.fin);
    if (rangoFin <= cursor) continue;
    if (rangoInicio > cursor) return false;
    cursor = Math.max(cursor, rangoFin);
    if (cursor >= finMin) return true;
  }
  return false;
}

export interface ChoqueClaseFija {
  actividad: string;
  responsable: string;
  inicio: string;
  fin: string;
}

export function verificarChoqueClaseFija(
  espacio: EspacioRow | null | undefined,
  fecha: string,
  horaInicio: string,
  horaFin: string
): ChoqueClaseFija | null {
  if (
    !espacio?.programacion_actividades ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    !HORA_HHMM_REGEX.test(horaInicio) ||
    !HORA_HHMM_REGEX.test(horaFin) ||
    horaEnMinutos(horaInicio) >= horaEnMinutos(horaFin)
  ) {
    return null;
  }

  const actividades = parseProgramacionArray(espacio.programacion_actividades);
  if (!actividades) return null;
  const codigoDia = CODIGO_DIA_POR_UTC[new Date(`${fecha}T12:00:00Z`).getUTCDay()];
  if (!codigoDia) return null;

  const reqInicio = horaEnMinutos(horaInicio);
  const reqFin = horaEnMinutos(horaFin);

  for (const value of actividades) {
    if (!value || typeof value !== 'object') continue;
    const actividad = value as Partial<ProgramacionActividadItem>;
    if (actividad.es_clase_fija !== true || actividad.tipo_frecuencia === 'feriados') {
      continue;
    }

    const rangos = rangosActividadEnFecha(actividad, fecha, codigoDia);
    for (const rango of rangos) {
      const rInicio = horaEnMinutos(rango.inicio);
      const rFin = horaEnMinutos(rango.fin);
      if (reqInicio < rFin && reqFin > rInicio) {
        return {
          actividad: actividad.actividad?.trim() || 'Clase fija',
          responsable: actividad.responsable_nombre?.trim() || 'Sin responsable',
          inicio: rango.inicio,
          fin: rango.fin,
        };
      }
    }
  }

  return null;
}

function horaEnMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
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
  tiposEspacioNextId: number;
  tiposEspacio: TipoEspacioPersonalizadoRecord[];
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
      tiposEspacioNextId: 1,
      tiposEspacio: [],
      espacios: [
        {
          id: 1,
          nombre: 'Gimnasio Principal',
          tipo: 'gimnasio',
          tipo_personalizado_id: null,
          tipo_personalizado: null,
          capacidad_default: 25,
          activo: 1,
          nivel_piso: 'Piso 1',
          estado_operativo: 'operativo',
          motivo_estado: '',
          es_multiproposito: 0,
          actividades_permitidas: '',
          programacion_actividades: '[]',
          aplica_colacion: 0,
          colacion_inicio: '13:00',
          colacion_fin: '14:00',
          created_at: now,
        },
        {
          id: 2,
          nombre: 'Sala de Máquinas 1',
          tipo: 'sala_maquinas',
          tipo_personalizado_id: null,
          tipo_personalizado: null,
          capacidad_default: 20,
          activo: 1,
          nivel_piso: 'Piso 1',
          estado_operativo: 'operativo',
          motivo_estado: '',
          es_multiproposito: 0,
          actividades_permitidas: '',
          programacion_actividades: '[]',
          aplica_colacion: 0,
          colacion_inicio: '13:00',
          colacion_fin: '14:00',
          created_at: now,
        },
        {
          id: 3,
          nombre: 'Sala de Máquinas 2',
          tipo: 'sala_maquinas',
          tipo_personalizado_id: null,
          tipo_personalizado: null,
          capacidad_default: 25,
          activo: 1,
          nivel_piso: 'Piso 1',
          estado_operativo: 'operativo',
          motivo_estado: '',
          es_multiproposito: 0,
          actividades_permitidas: '',
          programacion_actividades: '[]',
          aplica_colacion: 0,
          colacion_inicio: '13:00',
          colacion_fin: '14:00',
          created_at: now,
        },
        {
          id: 4,
          nombre: 'Cancha de Vóleibol',
          tipo: 'cancha_voleibol',
          tipo_personalizado_id: null,
          tipo_personalizado: null,
          capacidad_default: 14,
          activo: 1,
          nivel_piso: 'Piso 1',
          estado_operativo: 'operativo',
          motivo_estado: '',
          es_multiproposito: 0,
          actividades_permitidas: '',
          programacion_actividades: '[]',
          aplica_colacion: 0,
          colacion_inicio: '13:00',
          colacion_fin: '14:00',
          created_at: now,
        },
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

export function buscarReservaEnMemoriaPorSolicitud(
  solicitudId: string
): ReservaEspacioRecord | null {
  return getMemoryStore().reservas.find((item) => item.solicitud_id === solicitudId) ?? null;
}

export function eliminarReservaEnMemoria(id: number): void {
  const store = getMemoryStore();
  store.reservas = store.reservas.filter((item) => item.id !== id);
}

interface RawEspacioRow {
  id: number;
  nombre: string;
  tipo: string;
  tipo_personalizado_id?: number | null;
  tipo_personalizado?: string | null;
  capacidad_default: number;
  activo: number;
  nivel_piso?: string | null;
  estado_operativo?: string | null;
  motivo_estado?: string | null;
  es_multiproposito?: number | null;
  actividades_permitidas?: string | null;
  programacion_actividades?: string | null;
  aplica_colacion?: number | null;
  colacion_inicio?: string | null;
  colacion_fin?: string | null;
  created_at?: string | null;
}

export interface CrearEspacioInput {
  nombre: string;
  tipo: TipoEspacio;
  tipo_personalizado_id?: number | null;
  capacidad_default?: number;
  activo?: number;
  nivel_piso?: string;
  estado_operativo?: EstadoOperativoEspacio;
  motivo_estado?: string;
  es_multiproposito?: number;
  actividades_permitidas?: string;
  programacion_actividades?: string;
  aplica_colacion?: number;
  colacion_inicio?: string;
  colacion_fin?: string;
}

export interface ActualizarEspacioInput {
  nombre?: string;
  tipo?: TipoEspacio;
  tipo_personalizado_id?: number | null;
  capacidad_default?: number;
  activo?: number;
  nivel_piso?: string;
  estado_operativo?: EstadoOperativoEspacio;
  motivo_estado?: string;
  es_multiproposito?: number;
  actividades_permitidas?: string;
  programacion_actividades?: string;
  aplica_colacion?: number;
  colacion_inicio?: string;
  colacion_fin?: string;
}

function normalizeEstadoOperativo(value?: string | null): EstadoOperativoEspacio {
  if (
    value === 'operativo' ||
    value === 'en_mantenimiento' ||
    value === 'fuera_de_servicio'
  ) {
    return value;
  }
  return 'operativo';
}

function parseFlagInput(value: unknown): number {
  return value === true || value === 1 || value === '1' || value === 'true' ? 1 : 0;
}

const HORA_HHMM_REGEX = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/; // 24:00 = fin de día (bloque que termina a medianoche)
const FECHA_YYYYMMDD_REGEX = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const DIAS_PROGRAMACION = new Set<DiaProgramacionActividad>(['L', 'M', 'X', 'J', 'V', 'S', 'D']);

function serializeProgramacionActividades(
  raw: unknown
): { value: string } | { error: string } {
  if (raw === null || raw === undefined) {
    return { value: '[]' };
  }

  let items: unknown;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) {
      return { value: '[]' };
    }
    try {
      items = JSON.parse(trimmed);
    } catch {
      return { error: 'programacion_actividades debe ser un JSON válido o un arreglo' };
    }
  } else if (Array.isArray(raw)) {
    items = raw;
  } else {
    return { error: 'programacion_actividades debe ser un arreglo o JSON válido' };
  }

  if (!Array.isArray(items)) {
    return { error: 'programacion_actividades debe ser un arreglo de actividades' };
  }

  const normalized: ProgramacionActividadItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') {
      return { error: 'Cada elemento de programacion_actividades debe ser un objeto' };
    }
    const rec = item as Record<string, unknown>;
    const rawActividad =
      typeof rec.actividad === 'string' && rec.actividad.trim()
        ? rec.actividad.trim()
        : typeof rec.nombre === 'string'
        ? rec.nombre.trim()
        : '';
    const tipo_frecuencia: TipoFrecuenciaActividad =
      rec.tipo_frecuencia === 'aleatoria'
        ? 'aleatoria'
        : rec.tipo_frecuencia === 'feriados'
        ? 'feriados'
        : 'continuada';
    const actividad =
      rawActividad || (tipo_frecuencia === 'feriados' ? 'Política de feriados' : '');
    if (!actividad) {
      continue;
    }

    const diasRaw = Array.isArray(rec.dias)
      ? rec.dias
          .filter((d): d is string => typeof d === 'string')
          .map((d) => d.trim())
          .filter(Boolean)
      : [];
    const dias = tipo_frecuencia === 'continuada' ? diasRaw : [];

    const horariosRaw = Array.isArray(rec.horarios) ? rec.horarios : [];
    const horarios: ProgramacionActividadHorario[] = [];
    if (tipo_frecuencia === 'continuada') {
      for (const h of horariosRaw) {
        if (!h || typeof h !== 'object') continue;
        const hRec = h as Record<string, unknown>;
        const inicio = typeof hRec.inicio === 'string' ? hRec.inicio.trim() : '';
        const fin = typeof hRec.fin === 'string' ? hRec.fin.trim() : '';
        if (!inicio && !fin) continue;
        if (!HORA_HHMM_REGEX.test(inicio) || !HORA_HHMM_REGEX.test(fin) || inicio >= fin) {
          return {
            error: `Horario inválido en programación de "${actividad}" (use HH:mm con inicio < fin)`,
          };
        }
        horarios.push({ inicio, fin });
      }
    }

    const horarios_por_dia: Partial<Record<DiaProgramacionActividad, ProgramacionActividadHorario[]>> = {};
    if (tipo_frecuencia === 'continuada' && rec.horarios_por_dia !== undefined) {
      if (!rec.horarios_por_dia || typeof rec.horarios_por_dia !== 'object' || Array.isArray(rec.horarios_por_dia)) {
        return { error: `horarios_por_dia inválido en programación de "${actividad}"` };
      }
      const diasProgramados = rec.dias as unknown[];
      if (
        diasProgramados.some(
          (dia) => typeof dia !== 'string' || !DIAS_PROGRAMACION.has(dia as DiaProgramacionActividad)
        )
      ) {
        return { error: `Día inválido en programación de "${actividad}"` };
      }
      const diasMapa = Object.keys(rec.horarios_por_dia);
      if (
        diasMapa.length !== new Set(diasProgramados).size ||
        diasMapa.some((dia) => !diasProgramados.includes(dia))
      ) {
        return { error: `Los días y horarios no coinciden en la programación de "${actividad}"` };
      }
      for (const [dia, rangosRaw] of Object.entries(rec.horarios_por_dia)) {
        if (!DIAS_PROGRAMACION.has(dia as DiaProgramacionActividad) || !Array.isArray(rangosRaw)) {
          return { error: `Día u horarios inválidos en programación de "${actividad}"` };
        }
        const rangos: ProgramacionActividadHorario[] = [];
        for (const rango of rangosRaw) {
          if (!rango || typeof rango !== 'object') continue;
          const hRec = rango as Record<string, unknown>;
          const inicio = typeof hRec.inicio === 'string' ? hRec.inicio.trim() : '';
          const fin = typeof hRec.fin === 'string' ? hRec.fin.trim() : '';
          if (!inicio && !fin) continue;
          if (!HORA_HHMM_REGEX.test(inicio) || !HORA_HHMM_REGEX.test(fin) || inicio >= fin) {
            return {
              error: `Horario inválido para ${dia} en programación de "${actividad}" (use HH:mm con inicio < fin)`,
            };
          }
          rangos.push({ inicio, fin });
        }
        horarios_por_dia[dia as DiaProgramacionActividad] = rangos;
      }
    }

    const fechasRaw = Array.isArray(rec.fechas_aleatorias) ? rec.fechas_aleatorias : [];
    const fechas_aleatorias: ProgramacionFechaAleatoria[] = [];
    if (tipo_frecuencia === 'aleatoria') {
      for (const f of fechasRaw) {
        if (!f || typeof f !== 'object') continue;
        const fRec = f as Record<string, unknown>;
        const fecha = typeof fRec.fecha === 'string' ? fRec.fecha.trim() : '';
        const inicio = typeof fRec.inicio === 'string' ? fRec.inicio.trim() : '';
        const fin = typeof fRec.fin === 'string' ? fRec.fin.trim() : '';
        if (!fecha && !inicio && !fin) continue;
        if (!FECHA_YYYYMMDD_REGEX.test(fecha)) {
          return {
            error: `Fecha inválida en programación de "${actividad}" (use formato YYYY-MM-DD)`,
          };
        }
        if (!HORA_HHMM_REGEX.test(inicio) || !HORA_HHMM_REGEX.test(fin) || inicio >= fin) {
          return {
            error: `Horario inválido en fecha ${fecha} de "${actividad}" (use HH:mm con inicio < fin)`,
          };
        }
        fechas_aleatorias.push({ fecha, inicio, fin });
      }
    }

    const normalizedItem: ProgramacionActividadItem = {
      actividad,
      tipo_frecuencia,
      dias,
      horarios,
    };
    if (Object.keys(horarios_por_dia).length > 0) {
      normalizedItem.horarios_por_dia = horarios_por_dia;
    }
    if (tipo_frecuencia === 'aleatoria') {
      normalizedItem.fechas_aleatorias = fechas_aleatorias;
    }
    if (typeof rec.es_clase_fija === 'boolean') {
      normalizedItem.es_clase_fija = rec.es_clase_fija;
    }
    if (rec.responsable_id !== undefined) {
      if (rec.responsable_id === null || rec.responsable_id === '') {
        normalizedItem.responsable_id = null;
      } else if (
        typeof rec.responsable_id === 'number' &&
        Number.isInteger(rec.responsable_id) &&
        rec.responsable_id > 0
      ) {
        normalizedItem.responsable_id = rec.responsable_id;
      } else {
        return {
          error: `responsable_id inválido en programación de "${actividad}"`,
        };
      }
    }
    if (typeof rec.responsable_nombre === 'string' && rec.responsable_nombre.trim()) {
      normalizedItem.responsable_nombre = rec.responsable_nombre.trim();
    }
    if (typeof rec.color === 'string' && rec.color.trim()) {
      normalizedItem.color = rec.color.trim();
    }
    if (rec.feriado_modo !== undefined && rec.feriado_modo !== null && rec.feriado_modo !== '') {
      if (
        rec.feriado_modo !== 'cerrado' &&
        rec.feriado_modo !== 'medio_dia' &&
        rec.feriado_modo !== 'normal'
      ) {
        return {
          error: `feriado_modo inválido en programación de "${actividad}" (use cerrado, medio_dia o normal)`,
        };
      }
      normalizedItem.feriado_modo = rec.feriado_modo;
    }
    if (rec.feriado_inicio !== undefined && rec.feriado_inicio !== null && rec.feriado_inicio !== '') {
      const feriadoInicio =
        typeof rec.feriado_inicio === 'string' ? rec.feriado_inicio.trim() : '';
      if (!HORA_HHMM_REGEX.test(feriadoInicio)) {
        return {
          error: `feriado_inicio inválido en programación de "${actividad}" (use formato HH:mm)`,
        };
      }
      normalizedItem.feriado_inicio = feriadoInicio;
    }
    if (rec.feriado_fin !== undefined && rec.feriado_fin !== null && rec.feriado_fin !== '') {
      const feriadoFin = typeof rec.feriado_fin === 'string' ? rec.feriado_fin.trim() : '';
      if (!HORA_HHMM_REGEX.test(feriadoFin)) {
        return {
          error: `feriado_fin inválido en programación de "${actividad}" (use formato HH:mm)`,
        };
      }
      normalizedItem.feriado_fin = feriadoFin;
    }
    if (
      normalizedItem.feriado_inicio &&
      normalizedItem.feriado_fin &&
      normalizedItem.feriado_inicio >= normalizedItem.feriado_fin
    ) {
      return {
        error: `Horario de feriado inválido en "${actividad}" (use HH:mm con inicio < fin)`,
      };
    }
    if (rec.feriado_excepciones !== undefined && rec.feriado_excepciones !== null) {
      if (!Array.isArray(rec.feriado_excepciones)) {
        return {
          error: `feriado_excepciones inválido en programación de "${actividad}"`,
        };
      }
      const excepcionesMap = new Map<string, FeriadoExcepcionActividad>();
      for (const exc of rec.feriado_excepciones) {
        if (!exc || typeof exc !== 'object') {
          return {
            error: `Cada excepción de feriado en "${actividad}" debe ser un objeto`,
          };
        }
        const excRec = exc as Record<string, unknown>;
        const excFecha = typeof excRec.fecha === 'string' ? excRec.fecha.trim() : '';
        if (!FECHA_YYYYMMDD_REGEX.test(excFecha)) {
          return {
            error: `Fecha de excepción de feriado inválida en "${actividad}" (use YYYY-MM-DD)`,
          };
        }
        if (
          excRec.modo !== 'cerrado' &&
          excRec.modo !== 'medio_dia' &&
          excRec.modo !== 'normal'
        ) {
          return {
            error: `Modo de excepción de feriado inválido para ${excFecha} en "${actividad}"`,
          };
        }
        const excItem: FeriadoExcepcionActividad = {
          fecha: excFecha,
          modo: excRec.modo,
        };
        const excInicio = typeof excRec.inicio === 'string' ? excRec.inicio.trim() : '';
        const excFin = typeof excRec.fin === 'string' ? excRec.fin.trim() : '';
        if (excInicio) {
          if (!HORA_HHMM_REGEX.test(excInicio)) {
            return {
              error: `Hora de inicio inválida en excepción de feriado ${excFecha} de "${actividad}"`,
            };
          }
          excItem.inicio = excInicio;
        }
        if (excFin) {
          if (!HORA_HHMM_REGEX.test(excFin)) {
            return {
              error: `Hora de fin inválida en excepción de feriado ${excFecha} de "${actividad}"`,
            };
          }
          excItem.fin = excFin;
        }
        if (excItem.inicio && excItem.fin && excItem.inicio >= excItem.fin) {
          return {
            error: `Horario inválido en excepción de feriado ${excFecha} de "${actividad}" (use HH:mm con inicio < fin)`,
          };
        }
        excepcionesMap.set(excFecha, excItem);
      }
      if (excepcionesMap.size > 0) {
        normalizedItem.feriado_excepciones = Array.from(excepcionesMap.values()).sort((a, b) =>
          a.fecha.localeCompare(b.fecha)
        );
      }
    }

    normalized.push(normalizedItem);
  }

  return { value: JSON.stringify(normalized) };
}

function normalizeProgramacionActividadesSafe(raw?: unknown): string {
  const res = serializeProgramacionActividades(raw);
  return 'value' in res ? res.value : '[]';
}

function sanitizeEspacioUpdates(updates: ActualizarEspacioInput): ActualizarEspacioInput {
  const clean: ActualizarEspacioInput = {};
  if (updates.nombre !== undefined) clean.nombre = updates.nombre;
  if (updates.tipo !== undefined) clean.tipo = updates.tipo;
  if (updates.tipo_personalizado_id !== undefined) {
    clean.tipo_personalizado_id = updates.tipo_personalizado_id;
  }
  if (updates.capacidad_default !== undefined) clean.capacidad_default = updates.capacidad_default;
  if (updates.activo !== undefined) clean.activo = updates.activo ? 1 : 0;
  if (updates.nivel_piso !== undefined) clean.nivel_piso = updates.nivel_piso.trim() || 'Piso 1';
  if (updates.estado_operativo !== undefined) {
    clean.estado_operativo = normalizeEstadoOperativo(updates.estado_operativo);
  }
  if (updates.motivo_estado !== undefined) clean.motivo_estado = updates.motivo_estado.trim();
  if (updates.es_multiproposito !== undefined) {
    clean.es_multiproposito = updates.es_multiproposito ? 1 : 0;
  }
  if (updates.actividades_permitidas !== undefined) {
    clean.actividades_permitidas = updates.actividades_permitidas.trim();
  }
  if (updates.programacion_actividades !== undefined) {
    clean.programacion_actividades = normalizeProgramacionActividadesSafe(
      updates.programacion_actividades
    );
  }
  if (updates.aplica_colacion !== undefined) {
    clean.aplica_colacion = updates.aplica_colacion ? 1 : 0;
  }
  if (updates.colacion_inicio !== undefined) {
    clean.colacion_inicio = updates.colacion_inicio.trim() || '13:00';
  }
  if (updates.colacion_fin !== undefined) {
    clean.colacion_fin = updates.colacion_fin.trim() || '14:00';
  }
  return clean;
}

/**
 * Valida y normaliza los campos extendidos de espacio recibidos en payloads HTTP.
 */
export function parseEspacioExtraPayload(
  body: Record<string, unknown>,
  mode: 'create' | 'update'
): { data: Omit<ActualizarEspacioInput, 'nombre' | 'tipo' | 'capacidad_default' | 'activo'> } | { error: string } {
  const data: Omit<ActualizarEspacioInput, 'nombre' | 'tipo' | 'capacidad_default' | 'activo'> = {};
  const horaRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

  if (body.nivel_piso !== undefined) {
    if (body.nivel_piso !== null && typeof body.nivel_piso !== 'string') {
      return { error: 'nivel_piso debe ser texto' };
    }
    const nivel = typeof body.nivel_piso === 'string' ? body.nivel_piso.trim() : '';
    if (nivel.length > 60) {
      return { error: 'nivel_piso no puede superar 60 caracteres' };
    }
    data.nivel_piso = nivel || 'Piso 1';
  } else if (mode === 'create') {
    data.nivel_piso = 'Piso 1';
  }

  if (body.estado_operativo !== undefined) {
    const estado = typeof body.estado_operativo === 'string' ? body.estado_operativo.trim() : '';
    if (!ESTADOS_OPERATIVOS_ESPACIO.includes(estado as EstadoOperativoEspacio)) {
      return {
        error: 'estado_operativo inválido (use operativo, en_mantenimiento o fuera_de_servicio)',
      };
    }
    data.estado_operativo = estado as EstadoOperativoEspacio;
  } else if (mode === 'create') {
    data.estado_operativo = 'operativo';
  }

  if (body.motivo_estado !== undefined) {
    if (body.motivo_estado !== null && typeof body.motivo_estado !== 'string') {
      return { error: 'motivo_estado debe ser texto' };
    }
    const motivo = typeof body.motivo_estado === 'string' ? body.motivo_estado.trim() : '';
    if (motivo.length > 300) {
      return { error: 'motivo_estado no puede superar 300 caracteres' };
    }
    data.motivo_estado = motivo;
  } else if (mode === 'create') {
    data.motivo_estado = '';
  }

  if (body.es_multiproposito !== undefined) {
    data.es_multiproposito = parseFlagInput(body.es_multiproposito);
  } else if (mode === 'create') {
    data.es_multiproposito = 0;
  }

  if (body.actividades_permitidas !== undefined) {
    let actividades = '';
    if (Array.isArray(body.actividades_permitidas)) {
      actividades = body.actividades_permitidas
        .map((item) => (typeof item === 'string' ? item.trim() : ''))
        .filter(Boolean)
        .join(', ');
    } else if (body.actividades_permitidas === null) {
      actividades = '';
    } else if (typeof body.actividades_permitidas === 'string') {
      actividades = body.actividades_permitidas.trim();
    } else {
      return { error: 'actividades_permitidas debe ser texto o lista de textos' };
    }
    if (actividades.length > 500) {
      return { error: 'actividades_permitidas no puede superar 500 caracteres' };
    }
    data.actividades_permitidas = actividades;
  } else if (mode === 'create') {
    data.actividades_permitidas = '';
  }

  if (body.programacion_actividades !== undefined) {
    const parsedProg = serializeProgramacionActividades(body.programacion_actividades);
    if ('error' in parsedProg) {
      return { error: parsedProg.error };
    }
    data.programacion_actividades = parsedProg.value;
  } else if (mode === 'create') {
    data.programacion_actividades = '[]';
  }

  if (body.aplica_colacion !== undefined) {
    data.aplica_colacion = parseFlagInput(body.aplica_colacion);
  } else if (mode === 'create') {
    data.aplica_colacion = 0;
  }

  if (body.colacion_inicio !== undefined) {
    if (body.colacion_inicio !== null && typeof body.colacion_inicio !== 'string') {
      return { error: 'colacion_inicio debe ser texto en formato HH:mm' };
    }
    const inicio =
      typeof body.colacion_inicio === 'string' ? body.colacion_inicio.trim() : '';
    const resolvedInicio = inicio || '13:00';
    if (!horaRegex.test(resolvedInicio)) {
      return { error: 'colacion_inicio debe tener formato HH:mm' };
    }
    data.colacion_inicio = resolvedInicio;
  } else if (mode === 'create') {
    data.colacion_inicio = '13:00';
  }

  if (body.colacion_fin !== undefined) {
    if (body.colacion_fin !== null && typeof body.colacion_fin !== 'string') {
      return { error: 'colacion_fin debe ser texto en formato HH:mm' };
    }
    const fin = typeof body.colacion_fin === 'string' ? body.colacion_fin.trim() : '';
    const resolvedFin = fin || '14:00';
    if (!horaRegex.test(resolvedFin)) {
      return { error: 'colacion_fin debe tener formato HH:mm' };
    }
    data.colacion_fin = resolvedFin;
  } else if (mode === 'create') {
    data.colacion_fin = '14:00';
  }

  if (
    data.colacion_inicio !== undefined &&
    data.colacion_fin !== undefined &&
    data.aplica_colacion !== 0 &&
    data.colacion_inicio >= data.colacion_fin
  ) {
    return { error: 'colacion_inicio debe ser menor que colacion_fin' };
  }

  return { data };
}

function mapEspacio(r: RawEspacioRow): EspacioRecord {
  return {
    id: Number(r.id),
    nombre: r.nombre,
    tipo: r.tipo as TipoEspacio,
    tipo_personalizado_id: r.tipo_personalizado_id ?? null,
    tipo_personalizado: r.tipo_personalizado ?? null,
    capacidad_default: Number(r.capacidad_default ?? 25),
    activo: Number(r.activo ?? 1),
    nivel_piso: r.nivel_piso && r.nivel_piso.trim() ? r.nivel_piso : 'Piso 1',
    estado_operativo: normalizeEstadoOperativo(r.estado_operativo),
    motivo_estado: r.motivo_estado ?? '',
    es_multiproposito: Number(r.es_multiproposito ?? 0) ? 1 : 0,
    actividades_permitidas: r.actividades_permitidas ?? '',
    programacion_actividades: normalizeProgramacionActividadesSafe(r.programacion_actividades),
    aplica_colacion: Number(r.aplica_colacion ?? 0) ? 1 : 0,
    colacion_inicio:
      r.colacion_inicio && r.colacion_inicio.trim() ? r.colacion_inicio : '13:00',
    colacion_fin: r.colacion_fin && r.colacion_fin.trim() ? r.colacion_fin : '14:00',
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
    solicitante_tipo: r.solicitante_tipo === 'externo' ? 'externo' : 'interno',
    responsable_id: r.responsable_id ?? null,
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

/**
 * Garantiza de forma idempotente que la tabla `espacios` en D1 tenga las
 * columnas extendidas de multipropósito, piso, estado operativo y colación.
 */
export async function ensureEspaciosExtraColumns(
  db: DB | { prepare: (query: string) => { run: () => Promise<unknown> } }
): Promise<void> {
  const statements = [
    "ALTER TABLE espacios ADD COLUMN nivel_piso TEXT NOT NULL DEFAULT 'Piso 1'",
    "ALTER TABLE espacios ADD COLUMN estado_operativo TEXT NOT NULL DEFAULT 'operativo'",
    "ALTER TABLE espacios ADD COLUMN motivo_estado TEXT NOT NULL DEFAULT ''",
    'ALTER TABLE espacios ADD COLUMN es_multiproposito INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE espacios ADD COLUMN actividades_permitidas TEXT NOT NULL DEFAULT ''",
    "ALTER TABLE espacios ADD COLUMN programacion_actividades TEXT NOT NULL DEFAULT '[]'",
    'ALTER TABLE espacios ADD COLUMN aplica_colacion INTEGER NOT NULL DEFAULT 0',
    "ALTER TABLE espacios ADD COLUMN colacion_inicio TEXT NOT NULL DEFAULT '13:00'",
    "ALTER TABLE espacios ADD COLUMN colacion_fin TEXT NOT NULL DEFAULT '14:00'",
  ];

  for (const statement of statements) {
    try {
      if ('prepare' in db && typeof db.prepare === 'function') {
        await db.prepare(statement).run();
      } else {
        await (db as DB).run(sql.raw(statement));
      }
    } catch {
      // Columna ya existe en tabla D1 previa
    }
  }
}

export async function listarTiposEspacioPersonalizados(
  env?: Record<string, unknown>
): Promise<TipoEspacioPersonalizadoRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    const rows = await db
      .select({ id: tiposEspacio.id, nombre: tiposEspacio.nombre, created_at: tiposEspacio.created_at })
      .from(tiposEspacio)
      .orderBy(asc(tiposEspacio.nombre));
    return rows.map((row) => ({ ...row, created_at: row.created_at ?? null }));
  }

  return [...getMemoryStore().tiposEspacio].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export async function crearTipoEspacioPersonalizado(
  nombre: string,
  env?: Record<string, unknown>
): Promise<TipoEspacioPersonalizadoRecord> {
  const nombreNormalizado = nombre.trim();
  if (!nombreNormalizado) throw new Error('El nombre del tipo de espacio es obligatorio');

  const db = await resolveDb(env);
  if (db) {
    const created = await db
      .insert(tiposEspacio)
      .values({ nombre: nombreNormalizado })
      .returning({
        id: tiposEspacio.id,
        nombre: tiposEspacio.nombre,
        created_at: tiposEspacio.created_at,
      })
      .get();
    if (!created) throw new Error('No se pudo crear el tipo de espacio');
    return { ...created, created_at: created.created_at ?? null };
  }

  const store = getMemoryStore();
  const nombreKey = nombreNormalizado.toLocaleLowerCase();
  if (store.tiposEspacio.some((tipo) => tipo.nombre.trim().toLocaleLowerCase() === nombreKey)) {
    throw new Error('UNIQUE constraint failed: tipos_espacio.nombre');
  }
  const record: TipoEspacioPersonalizadoRecord = {
    id: store.tiposEspacioNextId++,
    nombre: nombreNormalizado,
    created_at: new Date().toISOString(),
  };
  store.tiposEspacio.push(record);
  return record;
}

export async function existeTipoEspacioPersonalizado(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  if (!Number.isInteger(id) || id <= 0) return false;
  const db = await resolveDb(env);
  if (db) {
    const row = await db
      .select({ id: tiposEspacio.id })
      .from(tiposEspacio)
      .where(eq(tiposEspacio.id, id))
      .limit(1);
    return row.length > 0;
  }
  return getMemoryStore().tiposEspacio.some((tipo) => tipo.id === id);
}

export async function actualizarTipoEspacioPersonalizado(
  id: number,
  nombre: string,
  env?: Record<string, unknown>
): Promise<TipoEspacioPersonalizadoRecord | null> {
  const nombreNormalizado = nombre.trim();
  if (nombreNormalizado.length < 2 || nombreNormalizado.length > 60) {
    throw new Error('El nombre del tipo de espacio debe tener entre 2 y 60 caracteres');
  }
  if (!Number.isInteger(id) || id <= 0) return null;

  const nombreKey = nombreNormalizado.toLocaleLowerCase();
  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select({ id: tiposEspacio.id })
      .from(tiposEspacio)
      .where(eq(tiposEspacio.id, id))
      .limit(1);
    if (existing.length === 0) return null;

    const others = await db
      .select({ id: tiposEspacio.id, nombre: tiposEspacio.nombre })
      .from(tiposEspacio)
      .where(ne(tiposEspacio.id, id));
    if (others.some((item) => item.nombre.trim().toLocaleLowerCase() === nombreKey)) {
      throw new Error('UNIQUE constraint failed: tipos_espacio.nombre');
    }

    const [updated] = await db
      .update(tiposEspacio)
      .set({ nombre: nombreNormalizado })
      .where(eq(tiposEspacio.id, id))
      .returning({
        id: tiposEspacio.id,
        nombre: tiposEspacio.nombre,
        created_at: tiposEspacio.created_at,
      });
    if (!updated) return null;
    return { ...updated, created_at: updated.created_at ?? null };
  }

  const store = getMemoryStore();
  const idx = store.tiposEspacio.findIndex((tipo) => tipo.id === id);
  if (idx === -1) return null;
  if (
    store.tiposEspacio.some(
      (tipo) => tipo.id !== id && tipo.nombre.trim().toLocaleLowerCase() === nombreKey
    )
  ) {
    throw new Error('UNIQUE constraint failed: tipos_espacio.nombre');
  }
  const updated: TipoEspacioPersonalizadoRecord = {
    ...store.tiposEspacio[idx],
    nombre: nombreNormalizado,
  };
  store.tiposEspacio[idx] = updated;
  for (const espacio of store.espacios) {
    if (espacio.tipo_personalizado_id === id) {
      espacio.tipo_personalizado = nombreNormalizado;
    }
  }
  return updated;
}

export async function eliminarTipoEspacioPersonalizado(
  id: number,
  env?: Record<string, unknown>
): Promise<boolean> {
  if (!Number.isInteger(id) || id <= 0) return false;

  const db = await resolveDb(env);
  if (db) {
    const existing = await db
      .select({ id: tiposEspacio.id })
      .from(tiposEspacio)
      .where(eq(tiposEspacio.id, id))
      .limit(1);
    if (existing.length === 0) return false;

    const [usage] = await db
      .select({ count: sql<number>`count(*)` })
      .from(espacios)
      .where(eq(espacios.tipo_personalizado_id, id));
    const espaciosEnUso = Number(usage?.count ?? 0);
    if (espaciosEnUso > 0) {
      throw new Error(
        `EN_USO: No se puede eliminar este tipo porque está asignado a ${espaciosEnUso} ${
          espaciosEnUso === 1 ? 'espacio' : 'espacios'
        }`
      );
    }

    await db.delete(tiposEspacio).where(eq(tiposEspacio.id, id));
    return true;
  }

  const store = getMemoryStore();
  const idx = store.tiposEspacio.findIndex((tipo) => tipo.id === id);
  if (idx === -1) return false;

  const espaciosEnUso = store.espacios.filter(
    (espacio) => espacio.tipo_personalizado_id === id
  ).length;
  if (espaciosEnUso > 0) {
    throw new Error(
      `EN_USO: No se puede eliminar este tipo porque está asignado a ${espaciosEnUso} ${
        espaciosEnUso === 1 ? 'espacio' : 'espacios'
      }`
    );
  }

  store.tiposEspacio.splice(idx, 1);
  return true;
}

export async function listarEspacios(
  options?: { soloActivos?: boolean },
  env?: Record<string, unknown>
): Promise<EspacioRecord[]> {
  const db = await resolveDb(env);
  if (db) {
    await ensureEspaciosExtraColumns(db);
    const rows = options?.soloActivos
      ? await db.all<RawEspacioRow>(
          sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id WHERE e.activo = 1 ORDER BY e.id ASC`
        )
      : await db.all<RawEspacioRow>(
          sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id ORDER BY e.id ASC`
        );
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
    await ensureEspaciosExtraColumns(db);
    const row = await db.get<RawEspacioRow>(
      sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id WHERE e.id = ${id} LIMIT 1`
    );
    return row ? mapEspacio(row) : null;
  }
  return getMemoryStore().espacios.find((e) => e.id === id) ?? null;
}

export async function crearEspacio(
  input: CrearEspacioInput,
  env?: Record<string, unknown>
): Promise<EspacioRecord> {
  const capacidad = input.capacidad_default ?? 25;
  const activo = input.activo ?? 1;
  const nivel_piso = input.nivel_piso?.trim() || 'Piso 1';
  const estado_operativo = normalizeEstadoOperativo(input.estado_operativo);
  const motivo_estado = (input.motivo_estado ?? '').trim();
  const es_multiproposito = input.es_multiproposito ? 1 : 0;
  const actividades_permitidas = (input.actividades_permitidas ?? '').trim();
  const programacion_actividades = normalizeProgramacionActividadesSafe(
    input.programacion_actividades
  );
  const aplica_colacion = input.aplica_colacion ? 1 : 0;
  const colacion_inicio = input.colacion_inicio?.trim() || '13:00';
  const colacion_fin = input.colacion_fin?.trim() || '14:00';

  const db = await resolveDb(env);
  if (db) {
    await ensureEspaciosExtraColumns(db);
    const inserted = await db.get<RawEspacioRow>(
      sql`INSERT INTO espacios (
        nombre, tipo, tipo_personalizado_id, capacidad_default, activo,
        nivel_piso, estado_operativo, motivo_estado,
        es_multiproposito, actividades_permitidas, programacion_actividades,
        aplica_colacion, colacion_inicio, colacion_fin
      ) VALUES (
        ${input.nombre}, ${input.tipo}, ${input.tipo === 'otro' ? input.tipo_personalizado_id ?? null : null}, ${capacidad}, ${activo},
        ${nivel_piso}, ${estado_operativo}, ${motivo_estado},
        ${es_multiproposito}, ${actividades_permitidas}, ${programacion_actividades},
        ${aplica_colacion}, ${colacion_inicio}, ${colacion_fin}
      ) RETURNING id`
    );
    if (!inserted) {
      throw new Error('No se pudo crear el espacio');
    }
    const created = await db.get<RawEspacioRow>(
      sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id WHERE e.id = ${inserted.id} LIMIT 1`
    );
    if (!created) throw new Error('No se pudo recuperar el espacio creado');
    return mapEspacio(created);
  }

  const store = getMemoryStore();
  if (store.espacios.some((e) => e.nombre.toLowerCase() === input.nombre.toLowerCase())) {
    throw new Error('UNIQUE constraint failed: espacios.nombre');
  }
  const record: EspacioRecord = {
    id: store.espaciosNextId++,
    nombre: input.nombre,
    tipo: input.tipo,
    tipo_personalizado_id: input.tipo === 'otro' ? input.tipo_personalizado_id ?? null : null,
    tipo_personalizado:
      input.tipo === 'otro'
        ? store.tiposEspacio.find((tipo) => tipo.id === input.tipo_personalizado_id)?.nombre ?? null
        : null,
    capacidad_default: capacidad,
    activo,
    nivel_piso,
    estado_operativo,
    motivo_estado,
    es_multiproposito,
    actividades_permitidas,
    programacion_actividades,
    aplica_colacion,
    colacion_inicio,
    colacion_fin,
    created_at: new Date().toISOString(),
  };
  store.espacios.push(record);
  return record;
}

export async function actualizarEspacio(
  id: number,
  updates: ActualizarEspacioInput,
  env?: Record<string, unknown>
): Promise<EspacioRecord | null> {
  const cleanUpdates = sanitizeEspacioUpdates(updates);
  const db = await resolveDb(env);
  if (db) {
    await ensureEspaciosExtraColumns(db);
    const existing = await db.get<RawEspacioRow>(
      sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id WHERE e.id = ${id} LIMIT 1`
    );
    if (!existing) return null;

    const assignments: SQL[] = [];
    if (cleanUpdates.nombre !== undefined) assignments.push(sql`nombre = ${cleanUpdates.nombre}`);
    if (cleanUpdates.tipo !== undefined) assignments.push(sql`tipo = ${cleanUpdates.tipo}`);
    if (cleanUpdates.tipo_personalizado_id !== undefined) {
      assignments.push(
        sql`tipo_personalizado_id = ${
          (cleanUpdates.tipo ?? existing.tipo) === 'otro' ? cleanUpdates.tipo_personalizado_id : null
        }`
      );
    } else if (cleanUpdates.tipo !== undefined && cleanUpdates.tipo !== 'otro') {
      assignments.push(sql`tipo_personalizado_id = NULL`);
    }
    if (cleanUpdates.capacidad_default !== undefined) {
      assignments.push(sql`capacidad_default = ${cleanUpdates.capacidad_default}`);
    }
    if (cleanUpdates.activo !== undefined) assignments.push(sql`activo = ${cleanUpdates.activo}`);
    if (cleanUpdates.nivel_piso !== undefined) {
      assignments.push(sql`nivel_piso = ${cleanUpdates.nivel_piso}`);
    }
    if (cleanUpdates.estado_operativo !== undefined) {
      assignments.push(sql`estado_operativo = ${cleanUpdates.estado_operativo}`);
    }
    if (cleanUpdates.motivo_estado !== undefined) {
      assignments.push(sql`motivo_estado = ${cleanUpdates.motivo_estado}`);
    }
    if (cleanUpdates.es_multiproposito !== undefined) {
      assignments.push(sql`es_multiproposito = ${cleanUpdates.es_multiproposito}`);
    }
    if (cleanUpdates.actividades_permitidas !== undefined) {
      assignments.push(sql`actividades_permitidas = ${cleanUpdates.actividades_permitidas}`);
    }
    if (cleanUpdates.programacion_actividades !== undefined) {
      assignments.push(
        sql`programacion_actividades = ${cleanUpdates.programacion_actividades}`
      );
    }
    if (cleanUpdates.aplica_colacion !== undefined) {
      assignments.push(sql`aplica_colacion = ${cleanUpdates.aplica_colacion}`);
    }
    if (cleanUpdates.colacion_inicio !== undefined) {
      assignments.push(sql`colacion_inicio = ${cleanUpdates.colacion_inicio}`);
    }
    if (cleanUpdates.colacion_fin !== undefined) {
      assignments.push(sql`colacion_fin = ${cleanUpdates.colacion_fin}`);
    }

    if (assignments.length === 0) return mapEspacio(existing);

    const updated = await db.get<{ id: number }>(
      sql`UPDATE espacios SET ${sql.join(assignments, sql`, `)} WHERE id = ${id} RETURNING id`
    );
    if (!updated) return null;
    const refreshed = await db.get<RawEspacioRow>(
      sql`SELECT e.id, e.nombre, e.tipo, e.tipo_personalizado_id, t.nombre AS tipo_personalizado, e.capacidad_default, e.activo, e.nivel_piso, e.estado_operativo, e.motivo_estado, e.es_multiproposito, e.actividades_permitidas, e.programacion_actividades, e.aplica_colacion, e.colacion_inicio, e.colacion_fin, e.created_at FROM espacios e LEFT JOIN tipos_espacio t ON t.id = e.tipo_personalizado_id WHERE e.id = ${id} LIMIT 1`
    );
    return refreshed ? mapEspacio(refreshed) : null;
  }

  const store = getMemoryStore();
  const idx = store.espacios.findIndex((e) => e.id === id);
  if (idx === -1) return null;
  const updatedTipo = cleanUpdates.tipo ?? store.espacios[idx].tipo;
  const updatedTipoPersonalizadoId =
    updatedTipo !== 'otro'
      ? null
      : cleanUpdates.tipo_personalizado_id === undefined
        ? store.espacios[idx].tipo_personalizado_id
        : cleanUpdates.tipo_personalizado_id;
  store.espacios[idx] = {
    ...store.espacios[idx],
    ...cleanUpdates,
    tipo_personalizado_id: updatedTipoPersonalizadoId,
    tipo_personalizado:
      updatedTipoPersonalizadoId === store.espacios[idx].tipo_personalizado_id
        ? store.espacios[idx].tipo_personalizado
        : store.tiposEspacio.find((tipo) => tipo.id === updatedTipoPersonalizadoId)?.nombre ?? null,
  };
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
    .map((r) => {
      const publicRecord = { ...r };
      delete publicRecord.telefono;
      delete publicRecord.correo;
      delete publicRecord.solicitud_id;
      delete publicRecord.solicitud_hash;
      return { ...publicRecord, espacio_nombre: espacioMap.get(r.espacio_id) };
    })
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
    solicitante_tipo?: 'interno' | 'externo';
    responsable_id?: number | null;
    telefono?: string;
    correo?: string;
    solicitud_id?: string;
    solicitud_hash?: string;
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
        solicitante_tipo: input.solicitante_tipo ?? 'interno',
        responsable_id: input.responsable_id ?? null,
        telefono: input.telefono ?? '',
        correo: input.correo ?? '',
        solicitud_id: input.solicitud_id ?? null,
        solicitud_hash: input.solicitud_hash ?? '',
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
    solicitante_tipo: input.solicitante_tipo ?? 'interno',
    responsable_id: input.responsable_id ?? null,
    telefono: input.telefono ?? '',
    correo: input.correo ?? '',
    solicitud_id: input.solicitud_id ?? null,
    solicitud_hash: input.solicitud_hash ?? '',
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
