'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  horaAMinutos,
  obtenerFechaHoraChile,
  type ChileDateTime,
} from '@/lib/chile-time';

export type SalasAsistenciaMode = 'jornada_actual' | 'total_hoy';

export interface SalasAsistenciaDashboardProps {
  mode: SalasAsistenciaMode;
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
}: SalasAsistenciaDashboardProps) {
  const [espacios, setEspacios] = useState<EspacioNormalized[]>([]);
  const [actividadHoy, setActividadHoy] = useState<ActividadHoyNormalized | null>(null);
  const [asistentes, setAsistentes] = useState<AsistentesNormalized | null>(null);
  const [chileTime, setChileTime] = useState<ChileDateTime | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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

  useEffect(() => {
    let cancelled = false;
    void loadDashboardSnapshot().then((snapshot) => {
      if (!cancelled) {
        applySnapshot(snapshot);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [applySnapshot]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const snapshot = await loadDashboardSnapshot();
      applySnapshot(snapshot);
    } finally {
      setRefreshing(false);
    }
  }, [applySnapshot]);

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
    };
  }, [rows, actividadHoy, asistentes]);

  const title =
    mode === 'jornada_actual' ? 'Salas Activas Ahora' : 'Total Público Hoy';
  const subtitle =
    mode === 'jornada_actual'
      ? asistentes && !asistentes.sinTurnosDisponibles && asistentes.horaInicio
        ? `Monitoreo en vivo por espacio · Turno ${asistentes.horaInicio}–${asistentes.horaFin}`
        : 'Monitoreo en vivo de ocupación, estado operativo y colación por espacio'
      : 'Consolidado diario de asistencia, capacidad y participación por sala';

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Chile Clock */}
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300 shadow-xs"
            aria-label="Reloj Chile"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="font-medium text-zinc-500 dark:text-zinc-400">
              Chile
            </span>
            <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
              {effectiveChile.fecha} · {effectiveChile.hora}:{effectiveChile.segundos}
            </span>
          </div>

          {/* Manual Refresh */}
          <button
            type="button"
            onClick={() => void handleRefresh()}
            disabled={refreshing || loading}
            className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors disabled:opacity-50 disabled:pointer-events-none cursor-pointer shadow-xs"
          >
            <svg
              className={`w-3.5 h-3.5 text-zinc-600 dark:text-zinc-300 ${
                refreshing ? 'animate-spin' : ''
              }`}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <polyline points="21 3 21 9 15 9" />
            </svg>
            <span>{refreshing ? 'Actualizando...' : 'Actualizar'}</span>
          </button>
        </div>
      </div>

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

          {/* Responsive Card Grid */}
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No hay espacios disponibles para mostrar en la jornada actual.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {rows.map((row) => {
                const { espacio } = row;
                const estadoMeta = ESTADO_OPERATIVO_META[espacio.estado_operativo];
                const barWidthPct = Math.min(100, Math.max(0, row.ocupacionPct));

                return (
                  <article
                    key={espacio.id}
                    className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                            {espacio.nombre}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-medium">
                              {espacio.nivel_piso}
                            </span>
                            <span>·</span>
                            <span>{normalizeTipoLabel(espacio.tipo)}</span>
                          </div>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${estadoMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`} />
                          <span>{estadoMeta.label}</span>
                        </span>
                      </div>

                      {row.enColacionAhora && (
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-xs font-medium text-amber-700 dark:text-amber-300 tabular-nums">
                          <span>Colación</span>
                          <span>
                            ({espacio.colacion_inicio}–{espacio.colacion_fin})
                          </span>
                        </div>
                      )}

                      {espacio.motivo_estado &&
                        espacio.estado_operativo !== 'operativo' && (
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-lg px-3 py-2">
                            {espacio.motivo_estado}
                          </p>
                        )}
                    </div>

                    {/* Occupancy Meter */}
                    <div className="space-y-2 pt-2 border-t border-zinc-100 dark:border-zinc-800/80">
                      <div className="flex items-baseline justify-between gap-2 text-xs">
                        <span className="font-medium text-zinc-500 dark:text-zinc-400">
                          Ocupación actual
                        </span>
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-sm font-bold text-zinc-900 dark:text-zinc-50">
                            {row.presentesActual} / {row.capacidad}
                          </span>
                          <span
                            className={`text-xs font-semibold ${getOccupancyTextColor(
                              row.ocupacionPct
                            )}`}
                          >
                            {row.ocupacionPct}%
                          </span>
                        </div>
                      </div>

                      <div
                        className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden"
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

                      {row.actividadActualLabel && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate tabular-nums">
                          {row.actividadActualLabel}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* ================= MODE: TOTAL HOY ================= */
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                Total Público Hoy
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {kpis.totalPublicoHoy}
                </span>
                <span className="text-xs text-emerald-700/80 dark:text-emerald-300/80">
                  visitas hoy
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Salas Activas Hoy
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {kpis.salasActivasHoy}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  {kpis.salasConPublicoHoy} con visitas
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Ingresos en Jornada Actual
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {kpis.ingresosJornadaActual}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  en curso
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-4 shadow-xs">
              <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Capacidad Disponible
              </div>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-3xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                  {kpis.capacidadDisponible}
                </span>
                <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                  cupos libres ahora
                </span>
              </div>
            </div>
          </div>

          {/* 2-Column Card Grid */}
          {rows.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No hay espacios registrados para mostrar el resumen diario.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {rows.map((row) => {
                  const { espacio } = row;
                  const estadoMeta = ESTADO_OPERATIVO_META[espacio.estado_operativo];
                  const shareWidth = Math.min(100, Math.max(0, row.participacionPct));

                  return (
                    <article
                      key={espacio.id}
                      className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl p-5 shadow-xs space-y-4"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 truncate">
                            {espacio.nombre}
                          </h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {espacio.nivel_piso} · {normalizeTipoLabel(espacio.tipo)}
                          </p>
                        </div>

                        <span
                          className={`inline-flex shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${estadoMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`} />
                          <span>{estadoMeta.label}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-3 pt-1">
                        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3">
                          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Público Hoy
                          </div>
                          <div className="mt-0.5 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {row.totalHoy}
                          </div>
                        </div>

                        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3">
                          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Capacidad
                          </div>
                          <div className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                            {row.capacidad}
                          </div>
                        </div>

                        <div className="rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 p-3">
                          <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                            Participación
                          </div>
                          <div className="mt-0.5 text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                            {row.participacionPct}%
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                          <span>Participación en visitas del día</span>
                          <span className="font-semibold tabular-nums text-zinc-700 dark:text-zinc-300">
                            {row.participacionPct}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                            style={{ width: `${shareWidth}%` }}
                          />
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Summary Table */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-xs">
                <div className="px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                    Resumen Diario por Sala
                  </h3>
                  <span className="text-xs tabular-nums text-zinc-500 dark:text-zinc-400">
                    {rows.length} espacios
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      <tr>
                        <th scope="col" className="px-4 py-3 text-left font-medium">
                          Sala / Espacio
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-medium">
                          Nivel
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-medium">
                          Estado
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">
                          Público Hoy
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">
                          Capacidad
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-medium">
                          % Visitas
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                      {rows.map((row) => {
                        const estadoMeta =
                          ESTADO_OPERATIVO_META[row.espacio.estado_operativo];
                        return (
                          <tr
                            key={row.espacio.id}
                            className="hover:bg-zinc-50 dark:hover:bg-zinc-800/50 transition-colors"
                          >
                            <td className="px-4 py-3 font-medium text-zinc-900 dark:text-zinc-100">
                              {row.espacio.nombre}
                            </td>
                            <td className="px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
                              {row.espacio.nivel_piso}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${estadoMeta.badgeClass}`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`}
                                />
                                <span>{estadoMeta.label}</span>
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {row.totalHoy}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-zinc-700 dark:text-zinc-300">
                              {row.capacidad}
                            </td>
                            <td className="px-4 py-3 text-right font-medium tabular-nums text-zinc-900 dark:text-zinc-100">
                              {row.participacionPct}%
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      <tr>
                        <td colSpan={3} className="px-4 py-3 text-left">
                          Total Consolidado
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                          {kpis.totalPublicoHoy}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {kpis.capacidadTotal}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {kpis.totalPublicoHoy > 0 ? '100%' : '0%'}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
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
