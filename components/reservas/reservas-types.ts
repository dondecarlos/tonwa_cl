import {
  horaAMinutos,
  minutosAHora,
  obtenerFechaHoraChile,
  sumarMinutos,
} from '@/lib/chile-time';
import { obtenerFeriadoChile } from '@/lib/feriados-chile';

export type EstadoOperativo = 'operativo' | 'en_mantenimiento' | 'fuera_de_servicio';

export interface Espacio {
  id: number;
  nombre: string;
  tipo: string;
  capacidad_default: number;
  activo?: number;
  estado_operativo?: EstadoOperativo;
  motivo_estado?: string | null;
  programacion_actividades?: string;
}

export interface ResponsableOption {
  id: number;
  nombre: string;
  tipo: string;
  rut: string | null;
  activo: number;
  telefono?: string;
  correo?: string;
}

export interface ReservaEspacio {
  id: number;
  espacio_id: number;
  espacio_nombre?: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  solicitante: string;
  rut?: string | null;
  tipo_uso: string;
  estado: 'confirmada' | 'pendiente' | 'cancelada' | string;
  notas?: string | null;
  llaves_entregadas?: boolean;
  hora_entrega_llaves?: string | null;
  obs_inicio?: string | null;
  llaves_devueltas?: boolean;
  hora_devolucion_llaves?: string | null;
  obs_fin?: string | null;
  created_at?: string;
}

export type SortKey = 'espacio' | 'fecha' | 'horario' | 'solicitante' | 'tipo_uso' | 'estado';

export type SolicitanteTipo = 'interno' | 'externo';

export type PrioridadInsumos = 'normal' | 'alta' | 'urgente';

export interface TipoUsoOption {
  value: string;
  label: string;
}

export interface InsumoReservaItem {
  item_id: number | null;
  item_nombre: string;
  cantidad_solicitada: number;
}

export interface InventarioOption {
  id: number;
  nombre: string;
  stock_disponible: number;
}

export interface FeedbackState {
  type: 'error' | 'success';
  message: string;
}

export const MIN_HORA_MINUTOS = 0; // 00:00
export const MAX_HORA_MINUTOS = 23 * 60 + 30; // 23:30; límites representables por HH:mm
export const BLOQUE_MINUTOS = 30;

export const ALL_TIME_SLOTS: string[] = Array.from(
  { length: (MAX_HORA_MINUTOS - MIN_HORA_MINUTOS) / BLOQUE_MINUTOS + 1 },
  (_, idx) => minutosAHora(MIN_HORA_MINUTOS + idx * BLOQUE_MINUTOS)
);

// 00:00 .. 23:00 (bloques de inicio de 30m dentro de 00:00..23:30)
export const START_TIME_SLOTS: string[] = ALL_TIME_SLOTS.slice(0, -1);

export const DEFAULT_TIPO_USO_OPTIONS: TipoUsoOption[] = [
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'partido', label: 'Partido / Vóleibol' },
  { value: 'clase_dirigida', label: 'Clase Dirigida' },
  { value: 'evento', label: 'Evento / Torneo' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
];

export const RESERVAS_LABEL_CLASS =
  'block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5';

export const RESERVAS_LABEL_HEADER_CLASS =
  'text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400';

export const RESERVAS_INPUT_CLASS =
  'w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600';

export const RESERVAS_PRIMARY_BTN_CLASS =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';

export const RESERVAS_SECONDARY_BTN_CLASS =
  'inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer';

export const RESERVAS_BADGE_BASE_CLASS =
  'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border';

export function sumarDiasYMD(ymd: string, dias: number): string {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function sumarMesesClamped(ymd: string, meses: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const targetFirst = new Date(Date.UTC(year, month - 1 + meses, 1));
  const lastDay = new Date(
    Date.UTC(targetFirst.getUTCFullYear(), targetFirst.getUTCMonth() + 1, 0)
  ).getUTCDate();
  return `${targetFirst.getUTCFullYear()}-${String(targetFirst.getUTCMonth() + 1).padStart(2, '0')}-${String(
    Math.min(day, lastDay)
  ).padStart(2, '0')}`;
}

export function diaProgramacion(fecha: string): string {
  const [year, month, day] = fecha.split('-').map(Number);
  return ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
}

interface RangoMinutos {
  inicio: number;
  fin: number;
}

function formatMinutosFin(mins: number): string {
  return mins === 1440 ? '24:00' : minutosAHora(mins);
}

function extraerRangosActividad(
  actividad: Record<string, unknown>,
  fecha: string,
  dia: string
): RangoMinutos[] {
  const rangos: RangoMinutos[] = [];
  if (actividad.tipo_frecuencia === 'aleatoria') {
    const puntuales = Array.isArray(actividad.fechas_aleatorias) ? actividad.fechas_aleatorias : [];
    for (const item of puntuales) {
      const row = item as Record<string, unknown>;
      if (row.fecha === fecha && typeof row.inicio === 'string' && typeof row.fin === 'string') {
        const inicio = horaAMinutos(row.inicio);
        const fin = horaAMinutos(row.fin);
        if (inicio < fin) rangos.push({ inicio, fin });
      }
    }
    return rangos;
  }

  const dias = Array.isArray(actividad.dias) ? actividad.dias : [];
  const porDia =
    actividad.horarios_por_dia && typeof actividad.horarios_por_dia === 'object'
      ? (actividad.horarios_por_dia as Record<string, unknown>)[dia]
      : null;
  if (!dias.includes(dia) && !Array.isArray(porDia)) return rangos;
  const horarios = Array.isArray(porDia)
    ? porDia
    : Array.isArray(actividad.horarios)
    ? actividad.horarios
    : [];
  for (const item of horarios) {
    const row = item as Record<string, unknown>;
    if (typeof row.inicio === 'string' && typeof row.fin === 'string') {
      const inicio = horaAMinutos(row.inicio);
      const fin = horaAMinutos(row.fin);
      if (inicio < fin) rangos.push({ inicio, fin });
    }
  }
  return rangos;
}

function restarIntervalo(rangos: RangoMinutos[], bloqueo: RangoMinutos): RangoMinutos[] {
  const resultado: RangoMinutos[] = [];
  for (const rango of rangos) {
    if (bloqueo.fin <= rango.inicio || bloqueo.inicio >= rango.fin) {
      resultado.push(rango);
      continue;
    }
    if (bloqueo.inicio > rango.inicio) {
      resultado.push({ inicio: rango.inicio, fin: bloqueo.inicio });
    }
    if (bloqueo.fin < rango.fin) {
      resultado.push({ inicio: bloqueo.fin, fin: rango.fin });
    }
  }
  return resultado;
}

export function rangosProgramados(
  espacio: Espacio | undefined,
  fecha: string
): Array<{ inicio: string; fin: string }> {
  if (!espacio?.programacion_actividades || !fecha) return [];
  try {
    const actividades = JSON.parse(espacio.programacion_actividades) as Array<Record<string, unknown>>;
    if (!Array.isArray(actividades)) return [];

    const feriado = obtenerFeriadoChile(fecha);
    let feriadoMedioDiaRango: RangoMinutos | null = null;
    if (feriado) {
      const entryFeriados = actividades.find(
        (a) => a && typeof a === 'object' && a.tipo_frecuencia === 'feriados'
      );
      const generalModo =
        entryFeriados?.feriado_modo === 'medio_dia' ||
        entryFeriados?.feriado_modo === 'normal' ||
        entryFeriados?.feriado_modo === 'cerrado'
          ? entryFeriados.feriado_modo
          : 'cerrado';
      const generalInicio =
        typeof entryFeriados?.feriado_inicio === 'string' && entryFeriados.feriado_inicio
          ? entryFeriados.feriado_inicio
          : '09:00';
      const generalFin =
        typeof entryFeriados?.feriado_fin === 'string' && entryFeriados.feriado_fin
          ? entryFeriados.feriado_fin
          : '14:00';

      const excepciones = Array.isArray(entryFeriados?.feriado_excepciones)
        ? entryFeriados.feriado_excepciones
        : [];
      const excepcion = excepciones.find(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === 'object' && (item as Record<string, unknown>).fecha === fecha
      );

      const modo =
        excepcion &&
        (excepcion.modo === 'cerrado' ||
          excepcion.modo === 'medio_dia' ||
          excepcion.modo === 'normal')
          ? excepcion.modo
          : generalModo;

      if (modo === 'cerrado') {
        return [];
      }
      if (modo === 'medio_dia') {
        const inicioStr =
          excepcion && typeof excepcion.inicio === 'string' && excepcion.inicio
            ? excepcion.inicio
            : generalInicio;
        const finStr =
          excepcion && typeof excepcion.fin === 'string' && excepcion.fin
            ? excepcion.fin
            : generalFin;
        const inicioMin = horaAMinutos(inicioStr);
        const finMin = horaAMinutos(finStr);
        if (inicioMin >= finMin) return [];
        feriadoMedioDiaRango = { inicio: inicioMin, fin: finMin };
      }
    }

    const dia = diaProgramacion(fecha);
    let disponibles: RangoMinutos[] = [];
    const bloqueosFijos: RangoMinutos[] = [];

    for (const actividad of actividades) {
      if (!actividad || typeof actividad !== 'object') continue;
      if (actividad.tipo_frecuencia === 'feriados') continue;
      const rangos = extraerRangosActividad(actividad, fecha, dia);
      if (actividad.es_clase_fija === true) {
        bloqueosFijos.push(...rangos);
      } else {
        disponibles.push(...rangos);
      }
    }

    if (feriadoMedioDiaRango) {
      disponibles = disponibles
        .map((r) => ({
          inicio: Math.max(r.inicio, feriadoMedioDiaRango.inicio),
          fin: Math.min(r.fin, feriadoMedioDiaRango.fin),
        }))
        .filter((r) => r.inicio < r.fin);
    }

    for (const bloqueo of bloqueosFijos) {
      disponibles = restarIntervalo(disponibles, bloqueo);
    }

    return disponibles
      .filter((r) => r.inicio < r.fin)
      .sort((a, b) => a.inicio - b.inicio || a.fin - b.fin)
      .map((r) => ({
        inicio: minutosAHora(r.inicio),
        fin: formatMinutosFin(r.fin),
      }));
  } catch {
    return [];
  }
}

export function getDefaultHoraFin(inicioHHMM: string): string {
  const plus60 = sumarMinutos(inicioHHMM, 60);
  if (horaAMinutos(plus60) <= MAX_HORA_MINUTOS && ALL_TIME_SLOTS.includes(plus60)) {
    return plus60;
  }
  const plus30 = sumarMinutos(inicioHHMM, 30);
  if (horaAMinutos(plus30) <= MAX_HORA_MINUTOS && ALL_TIME_SLOTS.includes(plus30)) {
    return plus30;
  }
  return '23:30';
}

export function getInitialSchedule(): { fecha: string; horaInicio: string; horaFin: string } {
  const nowChile = obtenerFechaHoraChile();
  const fecha = sumarDiasYMD(nowChile.fecha, 1);
  return {
    fecha,
    horaInicio: '07:00',
    horaFin: '08:00',
  };
}

export function formatTipoResponsableLabel(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (clean === 'profesor') return 'Profesor';
  if (clean === 'encargado_area' || clean === 'encargado de area' || clean === 'encargado') {
    return 'Encargado de Área';
  }
  if (clean === 'club') return 'Club';
  if (clean === 'particular') return 'Particular';
  return raw || 'Responsable';
}

function normalizeTipoUsoKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\s]+/g, ' ');
}

export function dedupeTiposUso(items: TipoUsoOption[]): TipoUsoOption[] {
  const seen = new Set<string>();
  const result: TipoUsoOption[] = [];
  for (const item of items) {
    const labelClean = item.label.trim();
    const valueClean = item.value.trim();
    if (!labelClean || !valueClean) continue;
    const labelKey = normalizeTipoUsoKey(labelClean);
    const valueKey = normalizeTipoUsoKey(valueClean);
    if (seen.has(labelKey) || seen.has(valueKey)) continue;
    seen.add(labelKey);
    seen.add(valueKey);
    result.push({ value: valueClean, label: labelClean });
  }
  return result;
}

export function normalizeEstadoOperativo(raw: unknown): EstadoOperativo {
  if (raw === 'en_mantenimiento' || raw === 'fuera_de_servicio') return raw;
  return 'operativo';
}

export function getEstadoOperativoOptionLabel(estado?: EstadoOperativo): string {
  if (estado === 'en_mantenimiento') return '(En mantención)';
  if (estado === 'fuera_de_servicio') return '(Fuera de servicio)';
  return '';
}

export function estadoReservaBadgeClass(estado: string): string {
  if (estado === 'cancelada') {
    return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60';
  }
  if (estado === 'pendiente') {
    return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60';
  }
  return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60';
}
