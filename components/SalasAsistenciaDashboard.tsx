'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  horaAMinutos,
  obtenerFechaHoraChile,
  type ChileDateTime,
} from '@/lib/chile-time';

export type SalasAsistenciaMode = 'jornada_actual' | 'total_hoy';

export interface SalasAsistenciaDashboardProps {
  mode: SalasAsistenciaMode;
  refreshKey?: number;
}

type EstadoOperativoKey = 'operativo' | 'en_mantenimiento' | 'fuera_de_servicio';

interface EspacioNormalized {
  id: string;
  nombre: string;
  tipo: string;
  capacidad_default: number;
  activo: boolean;
  nivel_piso: string;
  estado_operativo: EstadoOperativoKey;
  motivo_estado: string;
  aplica_colacion: boolean;
  colacion_inicio: string;
  colacion_fin: string;
  presentesOpcional: number | null;
  totalHoyOpcional: number | null;
}

interface BloqueMaquinaNormalized {
  hora_inicio: string;
  hora_fin: string;
  participantes: number;
  capacidad: number;
  estado: 'en_curso' | 'finalizado' | 'sin_asistencia';
}

interface ActividadEspacioNormalized {
  id: string;
  espacio_nombre: string;
  espacio_tipo: string;
  titulo: string;
  responsable: string;
  hora_inicio: string;
  hora_fin: string;
  participantes: number;
  capacidad: number;
  estado: 'en_curso' | 'finalizado' | 'sin_asistencia';
}

interface ActividadHoyNormalized {
  horaChile: string;
  totalGeneralHoy: number;
  totalMaquinasHoy: number;
  bloquesMaquinas: BloqueMaquinaNormalized[];
  actividadEspacios: ActividadEspacioNormalized[];
}

interface AsistentesNormalized {
  sinTurnosDisponibles: boolean;
  ingresoCerrado: boolean;
  horaInicio: string;
  horaFin: string;
  presentes: number;
  maximo: number;
  estadoTurno: string;
}

interface SalaComputedRow {
  espacio: EspacioNormalized;
  presentesActual: number;
  capacidad: number;
  ocupacionPct: number;
  totalHoy: number;
  participacionPct: number;
  enColacionAhora: boolean;
  actividadActualLabel: string | null;
  bloquesHoyCount: number;
}

interface TotalHoyChartDatum {
  id: string;
  name: string;
  shortName: string;
  piso: string;
  visitas: number;
  participacionPct: number;
}

interface TotalHoyDonutDatum {
  name: string;
  value: number;
  color: string;
  isEmptyPlaceholder: boolean;
}

interface TotalHoyDonutTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: TotalHoyDonutDatum;
  }>;
}

function TotalHoyDonutTooltip({ active, payload }: TotalHoyDonutTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum || datum.isEmptyPlaceholder) return null;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 shadow-sm text-xs">
      <div className="flex items-center gap-2">
        <span
          className={`w-2 h-2 rounded-full ${
            datum.name === 'Usados'
              ? 'bg-emerald-500'
              : 'bg-zinc-300 dark:bg-zinc-600'
          }`}
        />
        <span className="font-semibold text-zinc-900 dark:text-zinc-50">
          {datum.name}
        </span>
      </div>
      <div className="mt-1 font-bold tabular-nums text-zinc-700 dark:text-zinc-300">
        {datum.value} {datum.value === 1 ? 'cupo' : 'cupos'}
      </div>
    </div>
  );
}

interface TotalHoyTooltipProps {
  active?: boolean;
  payload?: ReadonlyArray<{
    payload?: TotalHoyChartDatum;
  }>;
}

function TotalHoyTooltip({ active, payload }: TotalHoyTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 shadow-sm text-xs">
      <div className="font-semibold text-zinc-900 dark:text-zinc-50">
        {datum.name}
      </div>
      <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
        {datum.piso}
      </div>
      <div className="mt-1.5 flex items-center gap-2 tabular-nums">
        <span className="font-bold text-emerald-600 dark:text-emerald-400">
          {datum.visitas} {datum.visitas === 1 ? 'visita' : 'visitas'}
        </span>
        <span className="text-zinc-400 dark:text-zinc-500">·</span>
        <span className="font-medium text-zinc-700 dark:text-zinc-300">
          {datum.participacionPct}%
        </span>
      </div>
    </div>
  );
}

const ESTADO_OPERATIVO_META: Record<
  EstadoOperativoKey,
  { label: string; badgeClass: string; dotClass: string }
> = {
  operativo: {
    label: 'Operativo',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
    dotClass: 'bg-emerald-500',
  },
  en_mantenimiento: {
    label: 'En Mantención',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
    dotClass: 'bg-amber-500',
  },
  fuera_de_servicio: {
    label: 'Fuera de Servicio',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800/70',
    dotClass: 'bg-red-500',
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toSafeNumber(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : null;
}

function toSafeBool(value: unknown, fallback = false): boolean {
  if (value === undefined || value === null) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  const clean = String(value).trim().toLowerCase();
  if (clean === '1' || clean === 'true' || clean === 'si' || clean === 'sí') return true;
  if (clean === '0' || clean === 'false' || clean === 'no') return false;
  return fallback;
}

function normalizeNivelPiso(raw: unknown): string {
  if (raw === null || raw === undefined) return 'Sin piso';
  const clean = String(raw).trim();
  if (!clean) return 'Sin piso';
  if (/^\d+$/.test(clean)) return `Piso ${clean}`;
  const lower = clean.toLowerCase();
  if (
    lower.includes('piso') ||
    lower.includes('subter') ||
    lower.includes('zócalo') ||
    lower.includes('zocalo') ||
    lower.includes('nivel') ||
    lower.includes('azotea')
  ) {
    return clean.charAt(0).toUpperCase() + clean.slice(1);
  }
  return `Piso ${clean}`;
}

function normalizeEstadoOperativo(
  rawEstado: unknown,
  activo: boolean
): EstadoOperativoKey {
  const clean = String(rawEstado ?? '').trim().toLowerCase();
  if (
    clean.includes('manten') ||
    clean === 'en_mantenimiento' ||
    clean === 'en_mantencion'
  ) {
    return 'en_mantenimiento';
  }
  if (
    clean.includes('fuera') ||
    clean === 'cerrado' ||
    clean === 'inactivo' ||
    !activo
  ) {
    return 'fuera_de_servicio';
  }
  return 'operativo';
}

function normalizeTipoLabel(tipo: string): string {
  const clean = tipo.trim().toLowerCase();
  if (clean === 'sala_maquinas') return 'Sala de Máquinas';
  if (clean === 'gimnasio') return 'Gimnasio';
  if (clean === 'cancha_voleibol') return 'Cancha Vóleibol';
  if (!clean || clean === 'otro') return 'Espacio';
  return clean.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function isTimeHHMM(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function isWithinColacionWindow(
  aplicaColacion: boolean,
  inicio: string,
  fin: string,
  minutosActual: number
): boolean {
  if (!aplicaColacion) return false;
  if (!isTimeHHMM(inicio) || !isTimeHHMM(fin)) return false;
  const startMin = horaAMinutos(inicio);
  const endMin = horaAMinutos(fin);
  if (startMin === endMin) return false;
  if (startMin < endMin) {
    return minutosActual >= startMin && minutosActual < endMin;
  }
  return minutosActual >= startMin || minutosActual < endMin;
}

function parseEspaciosPayload(payload: unknown): EspacioNormalized[] {
  let rawList: unknown[] = [];
  if (Array.isArray(payload)) {
    rawList = payload;
  } else if (isRecord(payload)) {
    if (Array.isArray(payload.espacios)) rawList = payload.espacios;
    else if (Array.isArray(payload.data)) rawList = payload.data;
    else if (Array.isArray(payload.items)) rawList = payload.items;
  }

  return rawList.filter(isRecord).map((raw, index) => {
    const activo = toSafeBool(raw.activo, true);
    const capacidad = Math.max(
      1,
      Math.round(toSafeNumber(raw.capacidad_default ?? raw.capacidad, 25))
    );
    const colacionInicio = String(raw.colacion_inicio ?? '13:00').trim().slice(0, 5);
    const colacionFin = String(raw.colacion_fin ?? '14:00').trim().slice(0, 5);

    return {
      id: String(raw.id ?? `espacio-${index}`),
      nombre: String(raw.nombre ?? `Sala ${index + 1}`).trim() || `Sala ${index + 1}`,
      tipo: String(raw.tipo ?? 'otro').trim(),
      capacidad_default: capacidad,
      activo,
      nivel_piso: normalizeNivelPiso(raw.nivel_piso ?? raw.piso),
      estado_operativo: normalizeEstadoOperativo(raw.estado_operativo, activo),
      motivo_estado:
        typeof raw.motivo_estado === 'string' ? raw.motivo_estado.trim() : '',
      aplica_colacion: toSafeBool(raw.aplica_colacion, false),
      colacion_inicio: isTimeHHMM(colacionInicio) ? colacionInicio : '13:00',
      colacion_fin: isTimeHHMM(colacionFin) ? colacionFin : '14:00',
      presentesOpcional: toNullableNumber(
        raw.presentes ?? raw.ocupacion_actual ?? raw.presencia_actual
      ),
      totalHoyOpcional: toNullableNumber(
        raw.total_hoy ?? raw.asistentes_hoy ?? raw.ingresos_hoy
      ),
    };
  });
}

function normalizeEstadoActividad(
  rawEstado: unknown,
  participantes: number,
  horaInicio: string,
  horaFin: string,
  horaChile: string
): 'en_curso' | 'finalizado' | 'sin_asistencia' {
  const clean = String(rawEstado ?? '').trim().toLowerCase();
  if (clean === 'en_curso' || clean === 'en curso' || clean === 'activo') {
    return 'en_curso';
  }
  if (
    clean === 'sin_asistencia' ||
    clean === 'sin asistencia' ||
    clean === 'sin_publico'
  ) {
    return 'sin_asistencia';
  }
  if (clean === 'finalizado' || clean === 'cerrado' || clean === 'completado') {
    return participantes > 0 ? 'finalizado' : 'sin_asistencia';
  }
  if (isTimeHHMM(horaInicio) && isTimeHHMM(horaFin) && horaChile >= horaInicio && horaChile < horaFin) {
    return 'en_curso';
  }
  return participantes > 0 ? 'finalizado' : 'sin_asistencia';
}

function parseActividadHoyPayload(
  payload: unknown,
  fallbackHoraChile: string
): ActividadHoyNormalized {
  if (!isRecord(payload)) {
    return {
      horaChile: fallbackHoraChile,
      totalGeneralHoy: 0,
      totalMaquinasHoy: 0,
      bloquesMaquinas: [],
      actividadEspacios: [],
    };
  }

  const horaChile = String(
    payload.hora_chile ?? payload.horaChile ?? fallbackHoraChile
  )
    .trim()
    .slice(0, 5);

  const rawBloques = Array.isArray(payload.bloques_maquinas)
    ? payload.bloques_maquinas
    : Array.isArray(payload.bloquesMaquinas)
    ? payload.bloquesMaquinas
    : [];

  const bloquesMaquinas: BloqueMaquinaNormalized[] = rawBloques
    .filter(isRecord)
    .map((b) => {
      const hora_inicio = String(b.hora_inicio ?? b.horaInicio ?? '00:00').slice(0, 5);
      const hora_fin = String(b.hora_fin ?? b.horaFin ?? '00:00').slice(0, 5);
      const participantes = Math.max(
        0,
        Math.round(toSafeNumber(b.participantes ?? b.presentes, 0))
      );
      const capacidad = Math.max(
        1,
        Math.round(toSafeNumber(b.capacidad ?? b.maximo, 25))
      );
      return {
        hora_inicio,
        hora_fin,
        participantes,
        capacidad,
        estado: normalizeEstadoActividad(
          b.estado,
          participantes,
          hora_inicio,
          hora_fin,
          horaChile || fallbackHoraChile
        ),
      };
    });

  const rawActividadEspacios = Array.isArray(payload.actividad_espacios)
    ? payload.actividad_espacios
    : Array.isArray(payload.actividadEspacios)
    ? payload.actividadEspacios
    : [];

  const actividadEspacios: ActividadEspacioNormalized[] = rawActividadEspacios
    .filter(isRecord)
    .map((a, idx) => {
      const hora_inicio = String(a.hora_inicio ?? a.horaInicio ?? '00:00').slice(0, 5);
      const hora_fin = String(a.hora_fin ?? a.horaFin ?? '00:00').slice(0, 5);
      const participantes = Math.max(
        0,
        Math.round(toSafeNumber(a.participantes ?? a.presentes, 0))
      );
      const capacidad = Math.max(
        0,
        Math.round(toSafeNumber(a.capacidad ?? a.capacidad_clase, 0))
      );
      return {
        id: String(a.id ?? `act-${idx}`),
        espacio_nombre: String(
          a.espacio_nombre ?? a.espacioNombre ?? a.espacio ?? ''
        ).trim(),
        espacio_tipo: String(a.espacio_tipo ?? a.espacioTipo ?? '').trim(),
        titulo: String(a.titulo ?? a.tipo ?? 'Actividad').trim(),
        responsable: String(a.responsable ?? a.solicitante ?? '').trim(),
        hora_inicio,
        hora_fin,
        participantes,
        capacidad,
        estado: normalizeEstadoActividad(
          a.estado,
          participantes,
          hora_inicio,
          hora_fin,
          horaChile || fallbackHoraChile
        ),
      };
    });

  const resumen = isRecord(payload.resumen) ? payload.resumen : {};
  const computedMaquinas = bloquesMaquinas.reduce((sum, b) => sum + b.participantes, 0);
  const totalMaquinasHoy = Math.max(
    0,
    Math.round(
      toSafeNumber(
        resumen.total_maquinas_hoy ?? resumen.total_participantes_maquinas,
        computedMaquinas
      )
    )
  );
  const totalGeneralHoy = Math.max(
    0,
    Math.round(toSafeNumber(resumen.total_general_hoy, totalMaquinasHoy))
  );

  return {
    horaChile: isTimeHHMM(horaChile) ? horaChile : fallbackHoraChile,
    totalGeneralHoy,
    totalMaquinasHoy,
    bloquesMaquinas,
    actividadEspacios,
  };
}

function parseAsistentesPayload(payload: unknown): AsistentesNormalized | null {
  if (!isRecord(payload)) return null;
  const turno = isRecord(payload.turno) ? payload.turno : null;
  const asistencias = Array.isArray(payload.asistencias)
    ? payload.asistencias.filter(isRecord)
    : [];

  const presentesFromList = asistencias.filter(
    (a) => String(a.estado ?? 'presente').toLowerCase() === 'presente'
  ).length;

  const presentes = turno
    ? Math.max(0, Math.round(toSafeNumber(turno.presente, presentesFromList)))
    : presentesFromList;

  const maximo = turno
    ? Math.max(1, Math.round(toSafeNumber(turno.maximo, 25)))
    : 25;

  return {
    sinTurnosDisponibles: toSafeBool(payload.sinTurnosDisponibles, !turno),
    ingresoCerrado: toSafeBool(payload.ingresoCerrado, false),
    horaInicio: turno ? String(turno.horaInicio ?? turno.hora_inicio ?? '') : '',
    horaFin: turno ? String(turno.horaFin ?? turno.hora_fin ?? '') : '',
    presentes,
    maximo,
    estadoTurno: turno ? String(turno.estado ?? 'abierto') : 'sin_turno',
  };
}

function getOccupancyBarColor(pct: number): string {
  if (pct >= 90) return 'bg-red-500 dark:bg-red-500';
  if (pct >= 75) return 'bg-amber-500 dark:bg-amber-500';
  return 'bg-emerald-500 dark:bg-emerald-500';
}

function getOccupancyTextColor(pct: number): string {
  if (pct >= 90) return 'text-red-700 dark:text-red-400';
  if (pct >= 75) return 'text-amber-700 dark:text-amber-400';
  return 'text-emerald-700 dark:text-emerald-400';
}

async function fetchEndpointJson(url: string): Promise<unknown> {
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`${url} (${res.status})`);
  }
  return res.json();
}

const FALLBACK_CHILE_TIME: ChileDateTime = {
  fecha: '----/--/--',
  hora: '--:--',
  segundos: '--',
  minutosDelDia: -1,
  timestamp: '',
  isoLocal: '',
};

async function loadDashboardSnapshot(): Promise<{
  espacios: EspacioNormalized[] | null;
  actividadHoy: ActividadHoyNormalized | null;
  asistentes: AsistentesNormalized | null;
  warnings: string[];
}> {
  const nowChile = obtenerFechaHoraChile();
  const [espRes, actRes, asiRes] = await Promise.allSettled([
    fetchEndpointJson('/api/espacios'),
    fetchEndpointJson('/api/actividad-hoy'),
    fetchEndpointJson('/api/asistentes'),
  ]);

  const warnings: string[] = [];

  const espacios =
    espRes.status === 'fulfilled' ? parseEspaciosPayload(espRes.value) : null;
  if (espRes.status === 'rejected') {
    warnings.push('No se pudo cargar /api/espacios');
  }

  const actividadHoy =
    actRes.status === 'fulfilled'
      ? parseActividadHoyPayload(actRes.value, nowChile.hora)
      : null;
  if (actRes.status === 'rejected') {
    warnings.push('No se pudo cargar /api/actividad-hoy');
  }

  const asistentes =
    asiRes.status === 'fulfilled' ? parseAsistentesPayload(asiRes.value) : null;
  if (asiRes.status === 'rejected') {
    warnings.push('No se pudo cargar /api/asistentes');
  }

  return { espacios, actividadHoy, asistentes, warnings };
}

export function SalasAsistenciaDashboard({
  mode,
  refreshKey,
}: SalasAsistenciaDashboardProps) {
  const [espacios, setEspacios] = useState<EspacioNormalized[]>([]);
  const [actividadHoy, setActividadHoy] = useState<ActividadHoyNormalized | null>(null);
  const [asistentes, setAsistentes] = useState<AsistentesNormalized | null>(null);
  const [chileTime, setChileTime] = useState<ChileDateTime | null>(null);
  const [loading, setLoading] = useState(true);
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      setChileTime(obtenerFechaHoraChile());
    }, 0);
    const interval = setInterval(() => {
      setChileTime(obtenerFechaHoraChile());
    }, 1000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, []);

  const applySnapshot = useCallback(
    (snapshot: Awaited<ReturnType<typeof loadDashboardSnapshot>>) => {
      if (snapshot.espacios !== null) setEspacios(snapshot.espacios);
      if (snapshot.actividadHoy !== null) setActividadHoy(snapshot.actividadHoy);
      if (snapshot.asistentes !== null) setAsistentes(snapshot.asistentes);
      setWarnings(snapshot.warnings);
      setLoading(false);
    },
    []
  );

  const cargarDatos = useCallback(async () => {
    const snapshot = await loadDashboardSnapshot();
    applySnapshot(snapshot);
  }, [applySnapshot]);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return cargarDatos();
      }
    });
    const interval = setInterval(() => {
      if (!cancelled && !document.hidden) {
        void cargarDatos();
      }
    }, 20000);
    const onVisibilityChange = () => {
      if (!cancelled && !document.hidden) {
        void cargarDatos();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [cargarDatos, refreshKey]);

  const effectiveChile = chileTime ?? FALLBACK_CHILE_TIME;

  const rows = useMemo<SalaComputedRow[]>(() => {
    const minutosActual =
      effectiveChile.minutosDelDia >= 0
        ? effectiveChile.minutosDelDia
        : horaAMinutos(actividadHoy?.horaChile ?? '00:00');

    const horaRef =
      effectiveChile.minutosDelDia >= 0
        ? effectiveChile.hora
        : actividadHoy?.horaChile ?? '00:00';

    const bloquesMaquinas = actividadHoy?.bloquesMaquinas ?? [];
    const bloqueMaquinaEnCurso = bloquesMaquinas.find((b) => b.estado === 'en_curso');
    const actividades = actividadHoy?.actividadEspacios ?? [];

    const firstMaquinasIdx = espacios.findIndex(
      (e) =>
        e.tipo.toLowerCase() === 'sala_maquinas' ||
        e.nombre.toLowerCase().includes('máquina') ||
        e.nombre.toLowerCase().includes('maquina')
    );

    const draftRows = espacios.map((esp, idx) => {
      const nombreNorm = esp.nombre.trim().toLowerCase();
      const matchedActs = actividades.filter(
        (a) => a.espacio_nombre.trim().toLowerCase() === nombreNorm
      );
      const isPrimaryMaquinas = idx === firstMaquinasIdx;

      const enColacionAhora = isWithinColacionWindow(
        esp.aplica_colacion,
        esp.colacion_inicio,
        esp.colacion_fin,
        minutosActual
      );

      let presentesActual = 0;
      let capacidad = esp.capacidad_default;
      let actividadActualLabel: string | null = null;

      if (esp.presentesOpcional !== null) {
        presentesActual = esp.presentesOpcional;
      } else if (isPrimaryMaquinas) {
        if (asistentes && !asistentes.sinTurnosDisponibles) {
          presentesActual = asistentes.presentes;
          if (asistentes.maximo > 0) capacidad = asistentes.maximo;
          if (asistentes.horaInicio && asistentes.horaFin) {
            actividadActualLabel = `Turno ${asistentes.horaInicio}–${asistentes.horaFin}`;
          }
        } else if (bloqueMaquinaEnCurso) {
          presentesActual = bloqueMaquinaEnCurso.participantes;
          if (bloqueMaquinaEnCurso.capacidad > 0) {
            capacidad = bloqueMaquinaEnCurso.capacidad;
          }
          actividadActualLabel = `Turno ${bloqueMaquinaEnCurso.hora_inicio}–${bloqueMaquinaEnCurso.hora_fin}`;
        }
      } else {
        const actEnCurso = matchedActs.find(
          (a) =>
            a.estado === 'en_curso' ||
            (isTimeHHMM(a.hora_inicio) &&
              isTimeHHMM(a.hora_fin) &&
              horaRef >= a.hora_inicio &&
              horaRef < a.hora_fin)
        );
        if (actEnCurso) {
          presentesActual =
            actEnCurso.participantes > 0
              ? actEnCurso.participantes
              : actEnCurso.capacidad > 0
              ? actEnCurso.capacidad
              : esp.capacidad_default;
          actividadActualLabel = `${actEnCurso.titulo} · ${actEnCurso.hora_inicio}–${actEnCurso.hora_fin}`;
        }
      }

      if (esp.estado_operativo !== 'operativo') {
        presentesActual = 0;
      }

      let totalHoy = 0;
      if (esp.totalHoyOpcional !== null) {
        totalHoy = esp.totalHoyOpcional;
      } else if (isPrimaryMaquinas) {
        const fromBloques = bloquesMaquinas.reduce((acc, b) => acc + b.participantes, 0);
        const maquinasTotal = Math.max(actividadHoy?.totalMaquinasHoy ?? 0, fromBloques);
        totalHoy = Math.max(maquinasTotal, presentesActual);
      } else {
        totalHoy = matchedActs.reduce((acc, a) => {
          if (a.estado === 'sin_asistencia' && a.participantes === 0) return acc;
          const count =
            a.participantes > 0
              ? a.participantes
              : a.capacidad > 0
              ? a.capacidad
              : esp.capacidad_default;
          return acc + count;
        }, 0);
      }

      const ocupacionPct =
        capacidad > 0 ? Math.round((presentesActual / capacidad) * 100) : 0;

      const bloquesHoyCount = isPrimaryMaquinas
        ? bloquesMaquinas.filter((b) => b.participantes > 0).length
        : matchedActs.filter((a) => a.estado !== 'sin_asistencia' || a.participantes > 0).length;

      return {
        espacio: esp,
        presentesActual,
        capacidad,
        ocupacionPct,
        totalHoy,
        participacionPct: 0,
        enColacionAhora,
        actividadActualLabel,
        bloquesHoyCount,
      };
    });

    const totalVisitasSpaces = draftRows.reduce((acc, r) => acc + r.totalHoy, 0);

    return draftRows.map((row) => ({
      ...row,
      participacionPct:
        totalVisitasSpaces > 0
          ? Math.round((row.totalHoy / totalVisitasSpaces) * 100)
          : 0,
    }));
  }, [espacios, actividadHoy, asistentes, effectiveChile]);

  const kpis = useMemo(() => {
    const totalSalas = rows.length;
    const salasOperativas = rows.filter(
      (r) => r.espacio.estado_operativo === 'operativo'
    ).length;
    const publicoJornadaActual = rows.reduce(
      (acc, r) => acc + r.presentesActual,
      0
    );
    const capacidadTotal = rows.reduce((acc, r) => acc + r.capacidad, 0);
    const capacidadOperativa = rows
      .filter((r) => r.espacio.estado_operativo === 'operativo' && !r.enColacionAhora)
      .reduce((acc, r) => acc + r.capacidad, 0);

    const enMantencion = rows.filter(
      (r) => r.espacio.estado_operativo === 'en_mantenimiento'
    ).length;
    const fueraServicio = rows.filter(
      (r) => r.espacio.estado_operativo === 'fuera_de_servicio'
    ).length;
    const enColacion = rows.filter((r) => r.enColacionAhora).length;
    const mantencionOColacion = rows.filter(
      (r) =>
        r.espacio.estado_operativo === 'en_mantenimiento' || r.enColacionAhora
    ).length;

    const sumTotalHoyRows = rows.reduce((acc, r) => acc + r.totalHoy, 0);
    const totalPublicoHoy =
      rows.length > 0
        ? sumTotalHoyRows
        : actividadHoy?.totalGeneralHoy ?? 0;

    const salasActivasHoy = rows.filter(
      (r) => r.totalHoy > 0 || r.espacio.estado_operativo === 'operativo'
    ).length;
    const salasConPublicoHoy = rows.filter((r) => r.totalHoy > 0).length;

    const ingresosJornadaActual =
      rows.length > 0
        ? publicoJornadaActual
        : asistentes?.presentes ?? 0;

    const capacidadDisponible = Math.max(
      0,
      capacidadOperativa - ingresosJornadaActual
    );

    const ocupacionGlobalPct =
      capacidadTotal > 0
        ? Math.round((totalPublicoHoy / capacidadTotal) * 100)
        : 0;

    return {
      totalSalas,
      salasOperativas,
      publicoJornadaActual,
      capacidadTotal,
      capacidadOperativa,
      enMantencion,
      fueraServicio,
      enColacion,
      mantencionOColacion,
      totalPublicoHoy,
      salasActivasHoy,
      salasConPublicoHoy,
      ingresosJornadaActual,
      capacidadDisponible,
      ocupacionGlobalPct,
    };
  }, [rows, actividadHoy, asistentes]);

  const rankedRowsHoy = useMemo(
    () => [...rows].sort((a, b) => b.totalHoy - a.totalHoy),
    [rows]
  );

  const chartDataHoy = useMemo<TotalHoyChartDatum[]>(
    () =>
      rankedRowsHoy.map((row) => ({
        id: row.espacio.id,
        name: row.espacio.nombre,
        shortName:
          row.espacio.nombre.length > 15
            ? `${row.espacio.nombre.slice(0, 14)}…`
            : row.espacio.nombre,
        piso: row.espacio.nivel_piso,
        visitas: row.totalHoy,
        participacionPct: row.participacionPct,
      })),
    [rankedRowsHoy]
  );

  const ocupacionLibres = Math.max(0, kpis.capacidadTotal - kpis.totalPublicoHoy);

  const ocupacionDonutData = useMemo<TotalHoyDonutDatum[]>(() => {
    const usados = Math.max(0, kpis.totalPublicoHoy);
    if (usados === 0 && ocupacionLibres === 0) {
      return [
        {
          name: 'Libres',
          value: 1,
          color: '#e4e4e7',
          isEmptyPlaceholder: true,
        },
      ];
    }
    return [
      {
        name: 'Usados',
        value: usados,
        color: '#10b981',
        isEmptyPlaceholder: false,
      },
      {
        name: 'Libres',
        value: ocupacionLibres,
        color: '#e4e4e7',
        isEmptyPlaceholder: false,
      },
    ];
  }, [kpis.totalPublicoHoy, ocupacionLibres]);

  const topSalaHoy =
    rankedRowsHoy[0] && rankedRowsHoy[0].totalHoy > 0 ? rankedRowsHoy[0] : null;
  const salasActividadPct =
    kpis.totalSalas > 0
      ? Math.min(100, Math.round((kpis.salasConPublicoHoy / kpis.totalSalas) * 100))
      : 0;
  const ocupacionGlobalBarPct = Math.min(100, Math.max(0, kpis.ocupacionGlobalPct));

  return (
    <section className="space-y-6">
      {/* Defensive partial-API warnings */}
      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Datos parciales: {warnings.join(' · ')}. Se muestran los registros disponibles.
          </span>
        </div>
      )}

      {/* Loading skeleton */}
      {loading ? (
        mode === 'total_hoy' ? (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-32 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 animate-pulse"
                >
                  <div className="h-3 w-28 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-8 w-24 rounded bg-zinc-200 dark:bg-zinc-800 mt-3" />
                  <div className="h-2.5 w-32 rounded bg-zinc-200 dark:bg-zinc-800 mt-3" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-4 h-80 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 animate-pulse">
                <div className="h-4 w-36 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-44 w-44 mx-auto rounded-full bg-zinc-100 dark:bg-zinc-800/60 mt-6" />
              </div>
              <div className="lg:col-span-8 h-80 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 animate-pulse">
                <div className="h-4 w-44 rounded bg-zinc-200 dark:bg-zinc-800" />
                <div className="h-[240px] w-full rounded-xl bg-zinc-100 dark:bg-zinc-800/60 mt-4" />
              </div>
            </div>
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 animate-pulse space-y-3">
              <div className="h-4 w-36 rounded bg-zinc-200 dark:bg-zinc-800" />
              {[0, 1, 2, 3].map((r) => (
                <div
                  key={r}
                  className="h-10 rounded-lg bg-zinc-100 dark:bg-zinc-800/60"
                />
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-24 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 animate-pulse"
                >
                  <div className="h-3 w-24 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-7 w-16 rounded bg-zinc-200 dark:bg-zinc-800 mt-3" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2].map((k) => (
                <div
                  key={k}
                  className="h-40 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 animate-pulse"
                >
                  <div className="h-4 w-36 rounded bg-zinc-200 dark:bg-zinc-800" />
                  <div className="h-3 w-20 rounded bg-zinc-200 dark:bg-zinc-800 mt-2" />
                  <div className="h-2.5 w-full rounded-full bg-zinc-200 dark:bg-zinc-800 mt-8" />
                </div>
              ))}
            </div>
          </div>
        )
      ) : mode === 'jornada_actual' ? (
        /* ================= MODE: JORNADA ACTUAL ================= */
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Salas Operativas
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {kpis.salasOperativas}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  / {kpis.totalSalas} totales
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Público en Jornada Actual
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {kpis.publicoJornadaActual}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  personas ahora
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Capacidad Total
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {kpis.capacidadTotal}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  cupos ({kpis.capacidadOperativa} disp.)
                </span>
              </div>
            </div>

            <div className="bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-amber-800 dark:text-amber-300">
                En Mantención / Colación
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                  {kpis.mantencionOColacion}
                </span>
                <span className="text-xs tabular-nums text-amber-700/80 dark:text-amber-300/80">
                  {kpis.enMantencion} mant. · {kpis.enColacion} colac.
                </span>
              </div>
            </div>
          </div>

          {/* Responsive Table */}
          {rows.length === 0 ? (
            <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No hay espacios disponibles para mostrar en la jornada actual.
            </div>
          ) : (
            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        Sala / Espacio
                      </th>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        Piso / Tipo
                      </th>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        Estado
                      </th>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                        Presentes / Cupos
                      </th>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap min-w-[160px]">
                        Ocupación
                      </th>
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                        Hoy
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {rows.map((row) => {
                      const { espacio } = row;
                      const estadoMeta = ESTADO_OPERATIVO_META[espacio.estado_operativo];
                      const barWidthPct = Math.min(100, Math.max(0, row.ocupacionPct));

                      return (
                        <tr
                          key={espacio.id}
                          className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                        >
                          <td className="px-4 py-3.5 align-middle">
                            <div className="min-w-[160px] max-w-[260px]">
                              <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                                {espacio.nombre}
                              </div>
                              {row.actividadActualLabel && (
                                <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                                  {row.actividadActualLabel}
                                </div>
                              )}
                              {espacio.motivo_estado &&
                                espacio.estado_operativo !== 'operativo' && (
                                  <div className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                    {espacio.motivo_estado}
                                  </div>
                                )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                                {espacio.nivel_piso}
                              </span>
                              <span className="text-zinc-300 dark:text-zinc-700">·</span>
                              <span>{normalizeTipoLabel(espacio.tipo)}</span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex shrink-0 items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${estadoMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`}
                                />
                                <span>{estadoMeta.label}</span>
                              </span>
                              {row.enColacionAhora && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[11px] font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                                  Colación ({espacio.colacion_inicio}–{espacio.colacion_fin})
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap tabular-nums">
                            <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                              {row.presentesActual}
                            </span>
                            <span className="text-xs text-zinc-400 dark:text-zinc-500">
                              {' '}
                              / {row.capacidad}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-2.5 min-w-[140px]">
                              <div
                                className="h-2 flex-1 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
                                role="progressbar"
                                aria-valuenow={row.presentesActual}
                                aria-valuemin={0}
                                aria-valuemax={row.capacidad}
                                aria-label={`Ocupación de ${espacio.nombre}`}
                              >
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${getOccupancyBarColor(
                                    row.ocupacionPct
                                  )}`}
                                  style={{ width: `${barWidthPct}%` }}
                                />
                              </div>
                              <span
                                className={`w-10 text-right text-xs font-semibold tabular-nums ${getOccupancyTextColor(
                                  row.ocupacionPct
                                )}`}
                              >
                                {row.ocupacionPct}%
                              </span>
                            </div>
                          </td>

                          <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap tabular-nums">
                            <span
                              className={`text-sm font-semibold ${
                                row.totalHoy > 0
                                  ? 'text-zinc-900 dark:text-zinc-50'
                                  : 'text-zinc-400 dark:text-zinc-500'
                              }`}
                            >
                              {row.totalHoy}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        /* ================= MODE: TOTAL HOY ================= */
        <>
          {/* Top Row: 4 Executive KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Visitas del Día
              </div>
              <div className="mt-2 text-3xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {kpis.totalPublicoHoy}
              </div>
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                ingresos acumulados hoy
              </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Salas con Actividad
              </div>
              <div className="mt-2 text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {kpis.salasConPublicoHoy} / {kpis.totalSalas}
              </div>
              <div className="mt-2.5 space-y-1.5">
                <div
                  className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={kpis.salasConPublicoHoy}
                  aria-valuemin={0}
                  aria-valuemax={Math.max(1, kpis.totalSalas)}
                  aria-label="Salas con actividad hoy"
                >
                  <div
                    className="h-full rounded-full bg-emerald-500 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${salasActividadPct}%` }}
                  />
                </div>
                <p className="text-[11px] tabular-nums text-zinc-500 dark:text-zinc-400">
                  {salasActividadPct}% de espacios activos
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Ocupación Global
              </div>
              <div className="mt-2 text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                {kpis.ocupacionGlobalPct}%
              </div>
              <div className="mt-2 space-y-1.5">
                <div
                  className="h-1.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
                  role="progressbar"
                  aria-valuenow={kpis.ocupacionGlobalPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Ocupación global hoy"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${getOccupancyBarColor(
                      kpis.ocupacionGlobalPct
                    )}`}
                    style={{ width: `${ocupacionGlobalBarPct}%` }}
                  />
                </div>
                <p className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {kpis.totalPublicoHoy} / {kpis.capacidadTotal} cupos
                </p>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Sala Más Concurrida
              </div>
              {topSalaHoy ? (
                <>
                  <div
                    className="mt-2 text-xl font-bold text-zinc-900 dark:text-zinc-50 truncate"
                    title={topSalaHoy.espacio.nombre}
                  >
                    {topSalaHoy.espacio.nombre}
                  </div>
                  <p className="mt-1.5 text-xs tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                    {topSalaHoy.totalHoy}{' '}
                    {topSalaHoy.totalHoy === 1 ? 'visita' : 'visitas'} ·{' '}
                    {topSalaHoy.participacionPct}% del total
                  </p>
                </>
              ) : (
                <>
                  <div className="mt-2 text-xl font-bold text-zinc-400 dark:text-zinc-500">
                    Sin visitas aún
                  </div>
                  <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                    Esperando registros de hoy
                  </p>
                </>
              )}
            </div>
          </div>

          {rankedRowsHoy.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No hay espacios registrados para mostrar el resumen diario.
            </div>
          ) : (
            <>
              {/* Middle Row: 2-Column Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left (4 cols): Ocupación Global Donut */}
                <div className="lg:col-span-4 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs flex flex-col">
                  <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      Ocupación Global
                    </h3>
                    <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                      {kpis.capacidadTotal} cupos
                    </span>
                  </div>

                  <div className="p-5 flex-1 flex flex-col items-center justify-between gap-4">
                    <div className="relative h-[200px] w-full max-w-[220px] flex items-center justify-center">
                      <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                          <Pie
                            data={ocupacionDonutData}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={62}
                            outerRadius={86}
                            startAngle={90}
                            endAngle={-270}
                            stroke="none"
                          >
                            {ocupacionDonutData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip content={<TotalHoyDonutTooltip />} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                          {kpis.ocupacionGlobalPct}%
                        </span>
                        <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                          ocupación
                        </span>
                      </div>
                    </div>

                    <div className="w-full grid grid-cols-2 gap-3 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 text-xs">
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 px-3 py-2 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                          Usados
                        </span>
                        <span className="font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                          {kpis.totalPublicoHoy}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 px-3 py-2 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="inline-flex items-center gap-1.5 text-zinc-600 dark:text-zinc-400 font-medium">
                          <span className="w-2.5 h-2.5 rounded-full bg-zinc-200 dark:bg-zinc-700 shrink-0" />
                          Libres
                        </span>
                        <span className="font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                          {ocupacionLibres}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right (8 cols): Visitas por Sala Vertical BarChart */}
                <div className="lg:col-span-8 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs flex flex-col">
                  <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      Visitas por Sala
                    </h3>
                    <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        Con visitas
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-zinc-200 dark:bg-zinc-700" />
                        Sin visitas
                      </span>
                    </div>
                  </div>

                  <div className="p-5 flex-1 flex items-center">
                    <div className="h-[240px] w-full">
                      <ResponsiveContainer width="100%" height={240}>
                        <BarChart
                          data={chartDataHoy}
                          margin={{ top: 8, right: 12, left: -12, bottom: 8 }}
                        >
                          <CartesianGrid
                            strokeDasharray="3 3"
                            vertical={false}
                            stroke="#e4e4e7"
                            strokeOpacity={0.5}
                          />
                          <XAxis
                            dataKey="shortName"
                            interval={0}
                            tick={{ fontSize: 11, fill: '#71717a' }}
                            axisLine={false}
                            tickLine={false}
                            tickMargin={8}
                          />
                          <YAxis
                            allowDecimals={false}
                            tick={{ fontSize: 11, fill: '#71717a' }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            cursor={{ fill: 'rgba(113, 113, 122, 0.08)' }}
                            content={<TotalHoyTooltip />}
                          />
                          <Bar
                            dataKey="visitas"
                            radius={[6, 6, 0, 0]}
                            maxBarSize={44}
                            minPointSize={4}
                          >
                            {chartDataHoy.map((entry) => (
                              <Cell
                                key={entry.id}
                                fill={entry.visitas > 0 ? '#10b981' : '#e4e4e7'}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Executive Room Cards Grid */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                      Rendimiento por Sala
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Comparativa visual de visitas, ocupación y participación del día
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      {kpis.salasConPublicoHoy} con visitas
                    </span>
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700">
                      {rankedRowsHoy.length}{' '}
                      {rankedRowsHoy.length === 1 ? 'espacio' : 'espacios'}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap w-12">
                          #
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Sala / Espacio
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Piso
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                          Estado
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                          Visitas Hoy
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                          Capacidad
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap min-w-[160px]">
                          Ocupación
                        </th>
                        <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                          % Día
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {rankedRowsHoy.map((row, index) => {
                        const { espacio } = row;
                        const estadoMeta = ESTADO_OPERATIVO_META[espacio.estado_operativo];
                        const isLeader = index === 0 && row.totalHoy > 0;
                        const hasVisits = row.totalHoy > 0;
                        const ocupacionPct =
                          row.capacidad > 0
                            ? Math.round((row.totalHoy / row.capacidad) * 100)
                            : 0;
                        const barWidth = Math.min(100, Math.max(0, ocupacionPct));
                        const barColorClass = !hasVisits
                          ? 'bg-zinc-300 dark:bg-zinc-700'
                          : ocupacionPct >= 90
                          ? 'bg-red-500 dark:bg-red-500'
                          : ocupacionPct >= 75
                          ? 'bg-amber-500 dark:bg-amber-500'
                          : 'bg-emerald-600 dark:bg-emerald-500';
                        const ocupacionTextClass = !hasVisits
                          ? 'text-zinc-500 dark:text-zinc-400'
                          : ocupacionPct >= 90
                          ? 'text-red-600 dark:text-red-400'
                          : ocupacionPct >= 75
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400';

                        return (
                          <tr
                            key={espacio.id}
                            className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors ${
                              isLeader ? 'bg-emerald-50/30 dark:bg-emerald-950/15' : ''
                            }`}
                          >
                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span
                                className={`inline-flex items-center justify-center min-w-6 h-5 px-1.5 rounded text-[11px] font-bold tabular-nums ${
                                  isLeader
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                #{index + 1}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-middle">
                              <div className="min-w-[150px] max-w-[260px]">
                                <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                                  {espacio.nombre}
                                </div>
                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {normalizeTipoLabel(espacio.tipo)}
                                </div>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium">
                                {espacio.nivel_piso}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-middle whitespace-nowrap">
                              <span
                                className={`inline-flex shrink-0 items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium border ${estadoMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`}
                                />
                                <span>{estadoMeta.label}</span>
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap tabular-nums">
                              <span
                                className={`text-sm font-bold ${
                                  hasVisits
                                    ? 'text-zinc-900 dark:text-zinc-50'
                                    : 'text-zinc-400 dark:text-zinc-600'
                                }`}
                              >
                                {row.totalHoy}
                              </span>
                            </td>

                            <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap tabular-nums text-sm text-zinc-600 dark:text-zinc-400">
                              {row.capacidad}
                            </td>

                            <td className="px-4 py-3.5 align-middle">
                              <div className="flex items-center gap-2.5 min-w-[140px]">
                                <div
                                  className="h-2 flex-1 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden"
                                  role="progressbar"
                                  aria-valuenow={row.totalHoy}
                                  aria-valuemin={0}
                                  aria-valuemax={row.capacidad}
                                  aria-label={`Ocupación diaria de ${espacio.nombre}`}
                                >
                                  <div
                                    className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                                    style={{ width: `${barWidth}%` }}
                                  />
                                </div>
                                <span
                                  className={`w-10 text-right text-xs font-semibold tabular-nums ${ocupacionTextClass}`}
                                >
                                  {ocupacionPct}%
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap">
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums border ${
                                  hasVisits
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                                }`}
                              >
                                {row.participacionPct}%
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="px-5 py-3.5 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-xs tabular-nums">
                  <span className="font-medium text-zinc-600 dark:text-zinc-400">
                    Consolidado del Complejo
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Visitas:{' '}
                      <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {kpis.totalPublicoHoy}
                      </strong>
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Capacidad:{' '}
                      <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                        {kpis.capacidadTotal} cupos
                      </strong>
                    </span>
                    <span className="text-zinc-600 dark:text-zinc-400">
                      Ocupación:{' '}
                      <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {kpis.ocupacionGlobalPct}%
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default SalasAsistenciaDashboard;
