'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { obtenerFechaHoraChile } from '@/lib/chile-time';

type EstadoBloqueActividad = 'en_curso' | 'finalizado' | 'sin_asistencia';
type ActividadFiltro = 'todos' | 'maquinas' | 'canchas_salas' | 'sin_asistencia';

interface BloqueMaquinaItem {
  id: string;
  horaInicio: string;
  horaFin: string;
  participantes: number;
  capacidad: number;
  porcentaje: number;
  estado: EstadoBloqueActividad;
}

interface ActividadEspacioItem {
  id: string;
  espacio: string;
  horaInicio: string;
  horaFin: string;
  responsable: string;
  tipo: 'Reserva' | 'Clase';
  estado: EstadoBloqueActividad;
  participantes: number | null;
  capacidad: number | null;
}

interface ActividadHoyResumen {
  totalGeneralHoy: number;
  totalMaquinasHoy: number;
  totalCanchasHoy: number;
  canchasBloquesHoy: number;
  totalOtrasSalasHoy: number;
  otrasSalasBloquesHoy: number;
  nuevosRegistrosHoy: number;
  totalParticipantes: number;
  bloquesConPublico: number;
  bloquesSinPublico: number;
  actividadesCanchasSalas: number;
}

interface ActividadHoyState {
  horaChile: string;
  horaApertura: string;
  bloquesMaquinas: BloqueMaquinaItem[];
  canchasSalas: ActividadEspacioItem[];
  resumen: ActividadHoyResumen;
  disponible: boolean;
}

function normalizeEstadoActividad(
  rawEstado: unknown,
  participantes: number | null,
  horaInicio: string,
  horaFin: string,
  horaChile: string
): EstadoBloqueActividad {
  const norm = String(rawEstado ?? '').trim().toLowerCase();
  if (norm === 'en_curso' || norm === 'en curso' || norm === 'activo') {
    return 'en_curso';
  }
  if (
    norm === 'sin_asistencia' ||
    norm === 'sin_publico' ||
    norm === 'sin público' ||
    norm === 'sin asistencia'
  ) {
    return 'sin_asistencia';
  }
  if (norm === 'finalizado' || norm === 'cerrado' || norm === 'completado') {
    return participantes === 0 ? 'sin_asistencia' : 'finalizado';
  }

  if (horaInicio && horaFin && horaChile && horaChile >= horaInicio && horaChile < horaFin) {
    return 'en_curso';
  }
  if (participantes === 0) {
    return 'sin_asistencia';
  }
  return 'finalizado';
}

function extractArray(
  source: Record<string, unknown>,
  keys: string[]
): Array<Record<string, unknown>> {
  for (const key of keys) {
    const value = source[key];
    if (Array.isArray(value)) {
      return value as Array<Record<string, unknown>>;
    }
    if (value && typeof value === 'object') {
      const nested = value as Record<string, unknown>;
      for (const nestedKey of ['bloques', 'items', 'turnos', 'actividades', 'lista']) {
        if (Array.isArray(nested[nestedKey])) {
          return nested[nestedKey] as Array<Record<string, unknown>>;
        }
      }
    }
  }
  return [];
}

function parseActividadHoyPayload(raw: Record<string, unknown>): ActividadHoyState {
  const fallbackHoraChile = obtenerFechaHoraChile().hora;
  const rawHora =
    raw.hora_chile ??
    raw.horaChile ??
    raw.hora_actual ??
    raw.horaActual ??
    fallbackHoraChile;
  const horaChile = String(rawHora || fallbackHoraChile).slice(0, 5);
  const horaApertura = String(raw.hora_apertura ?? raw.horaApertura ?? '07:00').slice(0, 5);

  const rawMaquinas = extractArray(raw, [
    'bloques_maquinas',
    'bloquesMaquinas',
    'sala_maquinas',
    'salaMaquinas',
    'bloques_sala_maquinas',
    'bloquesSalaMaquinas',
    'maquinas',
    'bloques',
    'bloques_horarios',
    'bloquesHorarios',
  ]);

  const bloquesMaquinas: BloqueMaquinaItem[] = rawMaquinas.map((item, idx) => {
    const horarioStr = typeof item.horario === 'string' ? item.horario : '';
    const [splitInicio, splitFin] = horarioStr.includes('–')
      ? horarioStr.split('–').map((p) => p.trim())
      : horarioStr.includes('-')
      ? horarioStr.split('-').map((p) => p.trim())
      : ['', ''];

    const horaInicio = String(
      item.hora_inicio ?? item.horaInicio ?? splitInicio ?? '07:00'
    ).slice(0, 5);
    const horaFin = String(
      item.hora_fin ?? item.horaFin ?? splitFin ?? '08:00'
    ).slice(0, 5);
    const participantes = Math.max(
      0,
      Number(item.participantes ?? item.asistentes ?? item.presentes ?? item.ocupacion ?? 0)
    );
    const capacidad = Math.max(
      1,
      Number(item.capacidad ?? item.maximo ?? item.cupos ?? item.capacidad_maxima ?? 25)
    );
    const rawPct = item.porcentaje ?? item.ocupacion_pct ?? item.ocupacionPct;
    const porcentaje =
      rawPct !== undefined && rawPct !== null
        ? Math.min(100, Math.max(0, Math.round(Number(rawPct))))
        : Math.min(100, Math.round((participantes / capacidad) * 100));

    return {
      id: String(item.id ?? `${horaInicio}-${horaFin}-${idx}`),
      horaInicio,
      horaFin,
      participantes,
      capacidad,
      porcentaje,
      estado: normalizeEstadoActividad(
        item.estado,
        participantes,
        horaInicio,
        horaFin,
        horaChile
      ),
    };
  });

  const rawCanchas = extractArray(raw, [
    'actividad_espacios',
    'actividadEspacios',
    'canchas_salas',
    'canchasSalas',
    'actividades_canchas_salas',
    'actividadesCanchasSalas',
    'actividades_salas',
    'actividadesSalas',
    'reservas_clases',
    'reservasClases',
    'otros_espacios',
    'otrosEspacios',
    'canchas',
    'actividades',
    'espacios',
  ]);

  const canchasSalas: ActividadEspacioItem[] = rawCanchas.map((item, idx) => {
    const espacio = String(
      item.espacio_nombre ??
        item.espacioNombre ??
        item.espacio ??
        item.nombre_espacio ??
        item.nombreEspacio ??
        item.nombre ??
        'Espacio'
    );
    const horaInicio = String(
      item.hora_inicio ?? item.horaInicio ?? item.inicio ?? '00:00'
    ).slice(0, 5);
    const horaFin = String(
      item.hora_fin ?? item.horaFin ?? item.fin ?? '00:00'
    ).slice(0, 5);
    const responsable = String(
      item.profesor ??
        item.profesor_nombre ??
        item.profesorNombre ??
        item.responsable ??
        item.solicitante ??
        item.instructor ??
        'Sin asignar'
    );
    const rawTipo = String(item.tipo ?? item.origen ?? item.categoria ?? 'Reserva').toLowerCase();
    const tipo: 'Reserva' | 'Clase' = rawTipo.includes('clase') ? 'Clase' : 'Reserva';

    const rawPart =
      item.participantes ?? item.asistentes ?? item.inscritos ?? item.ocupados ?? item.presentes;
    const participantes =
      rawPart !== undefined && rawPart !== null && !Number.isNaN(Number(rawPart))
        ? Math.max(0, Number(rawPart))
        : null;

    const rawCap =
      item.capacidad ??
      item.cupos ??
      item.cupos_maximos ??
      item.cuposMaximos ??
      item.capacidad_clase ??
      item.capacidad_default;
    const capacidad =
      rawCap !== undefined && rawCap !== null && !Number.isNaN(Number(rawCap))
        ? Math.max(0, Number(rawCap))
        : null;

    return {
      id: String(item.id ?? `${espacio}-${horaInicio}-${idx}`),
      espacio,
      horaInicio,
      horaFin,
      responsable,
      tipo,
      estado: normalizeEstadoActividad(
        item.estado,
        participantes,
        horaInicio,
        horaFin,
        horaChile
      ),
      participantes,
      capacidad,
    };
  });

  const resumenObj =
    raw.resumen && typeof raw.resumen === 'object'
      ? (raw.resumen as Record<string, unknown>)
      : raw;

  const computedParticipantesMaquinas = bloquesMaquinas.reduce(
    (acc, b) => acc + b.participantes,
    0
  );
  const computedParticipantesCanchas = canchasSalas.reduce(
    (acc, c) => acc + (c.participantes ?? 0),
    0
  );
  const computedTotalParticipantes =
    computedParticipantesMaquinas + computedParticipantesCanchas;
  const computedConPublico = bloquesMaquinas.filter((b) => b.participantes > 0).length;
  const computedSinPublico = bloquesMaquinas.filter((b) => b.participantes === 0).length;

  const totalParticipantesRaw =
    resumenObj.total_participantes ??
    resumenObj.totalParticipantes ??
    resumenObj.total_participantes_hoy ??
    resumenObj.totalParticipantesHoy ??
    resumenObj.total_participantes_maquinas ??
    resumenObj.totalParticipantesMaquinas;
  const bloquesConPublicoRaw =
    resumenObj.bloques_con_publico ?? resumenObj.bloquesConPublico;
  const bloquesSinPublicoRaw =
    resumenObj.bloques_sin_publico ?? resumenObj.bloquesSinPublico;
  const actividadesCanchasRaw =
    resumenObj.total_actividad_espacios ??
    resumenObj.totalActividadEspacios ??
    resumenObj.actividades_canchas_salas ??
    resumenObj.actividadesCanchasSalas ??
    resumenObj.total_canchas_salas ??
    resumenObj.totalCanchasSalas;

  const totalGeneralHoy = Number(
    resumenObj.total_general_hoy ?? computedTotalParticipantes
  );
  const totalMaquinasHoy = Number(
    resumenObj.total_maquinas_hoy ??
      resumenObj.total_participantes_maquinas ??
      computedParticipantesMaquinas
  );
  const totalCanchasHoy = Number(resumenObj.total_canchas_hoy ?? 0);
  const canchasBloquesHoy = Number(resumenObj.canchas_bloques_hoy ?? 0);
  const totalOtrasSalasHoy = Number(resumenObj.total_otras_salas_hoy ?? 0);
  const otrasSalasBloquesHoy = Number(resumenObj.otras_salas_bloques_hoy ?? 0);
  const nuevosRegistrosHoy = Number(resumenObj.nuevos_registros_hoy ?? 0);

  return {
    horaChile,
    horaApertura,
    bloquesMaquinas,
    canchasSalas,
    resumen: {
      totalGeneralHoy,
      totalMaquinasHoy,
      totalCanchasHoy,
      canchasBloquesHoy,
      totalOtrasSalasHoy,
      otrasSalasBloquesHoy,
      nuevosRegistrosHoy,
      totalParticipantes:
        totalParticipantesRaw !== undefined && totalParticipantesRaw !== null
          ? Number(totalParticipantesRaw)
          : computedTotalParticipantes,
      bloquesConPublico:
        bloquesConPublicoRaw !== undefined && bloquesConPublicoRaw !== null
          ? Number(bloquesConPublicoRaw)
          : computedConPublico,
      bloquesSinPublico:
        bloquesSinPublicoRaw !== undefined && bloquesSinPublicoRaw !== null
          ? Number(bloquesSinPublicoRaw)
          : computedSinPublico,
      actividadesCanchasSalas:
        actividadesCanchasRaw !== undefined && actividadesCanchasRaw !== null
          ? Number(actividadesCanchasRaw)
          : canchasSalas.length,
    },
    disponible: true,
  };
}

export default function ActividadHoyPanel() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [actividadFiltro, setActividadFiltro] = useState<ActividadFiltro>('todos');
  const [actividadHoy, setActividadHoy] = useState<ActividadHoyState>(() => ({
    horaChile: obtenerFechaHoraChile().hora,
    horaApertura: '07:00',
    bloquesMaquinas: [],
    canchasSalas: [],
    resumen: {
      totalGeneralHoy: 0,
      totalMaquinasHoy: 0,
      totalCanchasHoy: 0,
      canchasBloquesHoy: 0,
      totalOtrasSalasHoy: 0,
      otrasSalasBloquesHoy: 0,
      nuevosRegistrosHoy: 0,
      totalParticipantes: 0,
      bloquesConPublico: 0,
      bloquesSinPublico: 0,
      actividadesCanchasSalas: 0,
    },
    disponible: false,
  }));

  const fetchActividadHoy = useCallback(async () => {
    try {
      const res = await fetch('/api/actividad-hoy', { cache: 'no-store' });
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok || !data) {
        return {
          ok: false as const,
          error:
            (data && typeof data.error === 'string' && data.error) ||
            'No se pudo cargar la actividad de hoy.',
        };
      }
      return { ok: true as const, parsed: parseActividadHoyPayload(data) };
    } catch {
      return {
        ok: false as const,
        error: 'Error de conexión al consultar /api/actividad-hoy.',
      };
    }
  }, []);

  const applyResult = useCallback(
    (result: Awaited<ReturnType<typeof fetchActividadHoy>>) => {
      if (result.ok) {
        setActividadHoy(result.parsed);
        setError(null);
      } else {
        setError(result.error);
        setActividadHoy((prev) => ({
          ...prev,
          horaChile: obtenerFechaHoraChile().hora,
        }));
      }
      setLastUpdated(
        new Date().toLocaleTimeString('es-CL', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
      setLoading(false);
    },
    []
  );

  const cargarActividad = useCallback(async () => {
    setLoading(true);
    const result = await fetchActividadHoy();
    applyResult(result);
  }, [applyResult, fetchActividadHoy]);

  useEffect(() => {
    let active = true;
    void fetchActividadHoy().then((result) => {
      if (active) applyResult(result);
    });
    return () => {
      active = false;
    };
  }, [applyResult, fetchActividadHoy]);

  const estadoActividadBadge = (estado: EstadoBloqueActividad) => {
    switch (estado) {
      case 'en_curso':
        return {
          label: 'En curso',
          className:
            'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
          pulse: true,
        };
      case 'sin_asistencia':
        return {
          label: 'Sin público',
          className:
            'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200/80 dark:border-amber-900/50',
          pulse: false,
        };
      default:
        return {
          label: 'Finalizado',
          className:
            'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
          pulse: false,
        };
    }
  };

  const bloquesMaquinasFiltrados = useMemo(() => {
    if (actividadFiltro === 'canchas_salas') return [];
    if (actividadFiltro === 'sin_asistencia') {
      return actividadHoy.bloquesMaquinas.filter((b) => b.participantes === 0);
    }
    return actividadHoy.bloquesMaquinas;
  }, [actividadFiltro, actividadHoy.bloquesMaquinas]);

  const canchasSalasFiltradas = useMemo(() => {
    if (actividadFiltro === 'maquinas') return [];
    if (actividadFiltro === 'sin_asistencia') {
      return actividadHoy.canchasSalas.filter(
        (c) => c.participantes === 0 || c.estado === 'sin_asistencia'
      );
    }
    return actividadHoy.canchasSalas;
  }, [actividadFiltro, actividadHoy.canchasSalas]);

  const mostrarSalaMaquinas =
    actividadFiltro === 'todos' ||
    actividadFiltro === 'maquinas' ||
    actividadFiltro === 'sin_asistencia';
  const mostrarCanchasSalas =
    actividadFiltro === 'todos' ||
    actividadFiltro === 'canchas_salas' ||
    actividadFiltro === 'sin_asistencia';

  return (
    <section
      aria-label="Actividad de Hoy por Horario"
      className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-5"
    >
      {/* Encabezado, botón Actualizar, filtros y resumen KPIs */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
          <div>
            <div className="flex items-center gap-2">
              <svg
                className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Actividad de Hoy por Horario
              </h2>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              Desde las {actividadHoy.horaApertura} hasta las {actividadHoy.horaChile} hrs (Chile) · Sala de Máquinas, Vóleibol y Salas
            </p>
          </div>

          <div className="flex items-center gap-2.5 self-start sm:self-center">
            {lastUpdated && (
              <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
                Actualizado {lastUpdated}
              </span>
            )}
            <button
              type="button"
              onClick={cargarActividad}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <svg
                className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="23 4 23 10 17 10" />
                <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
              </svg>
              <span>{loading ? 'Sincronizando...' : 'Actualizar'}</span>
            </button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium flex items-center justify-between gap-3"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={cargarActividad}
              className="underline hover:opacity-80 shrink-0 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {/* Pills de filtro interactivos */}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtros de actividad">
          {(
            [
              { id: 'todos', label: 'Todos' },
              { id: 'maquinas', label: 'Sala de Máquinas' },
              { id: 'canchas_salas', label: 'Canchas y Salas' },
              { id: 'sin_asistencia', label: 'Sin asistencia (0)' },
            ] as const
          ).map((pill) => {
            const active = actividadFiltro === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActividadFiltro(pill.id)}
                aria-pressed={active}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 dark:bg-emerald-500 text-white dark:text-zinc-950 border-emerald-600 dark:border-emerald-500'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/50 hover:text-emerald-700 dark:hover:text-emerald-400'
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        {/* KPIs Generales del Día — Diseño moderno bento/orgánico */}
        {(() => {
          const total = Math.max(actividadHoy.resumen.totalGeneralHoy, 1);
          const pctMaq = Math.round((actividadHoy.resumen.totalMaquinasHoy / total) * 100);
          const pctCan = Math.round((actividadHoy.resumen.totalCanchasHoy / total) * 100);
          const pctOtr = Math.round((actividadHoy.resumen.totalOtrasSalasHoy / total) * 100);
          const isPending = loading && !actividadHoy.disponible;

          return (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3.5">
              {/* Tarjeta Hero: Total General Hoy */}
              <div className="xl:col-span-4 relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-600 via-emerald-600 to-teal-700 dark:from-emerald-600/90 dark:via-emerald-700/90 dark:to-teal-900 text-white p-5 shadow-sm shadow-emerald-950/10 flex flex-col justify-between">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-8 -top-8 w-36 h-36 rounded-full bg-white/10 blur-2xl"
                />
                <div className="flex items-start justify-between gap-3 relative">
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 backdrop-blur-xs text-[11px] font-medium tracking-wide">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                      Total General Hoy
                    </span>
                    <div className="text-4xl font-bold tracking-tight tabular-nums mt-2.5 leading-none">
                      {isPending ? '—' : actividadHoy.resumen.totalGeneralHoy}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-full bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
                    <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5 relative">
                  <div className="flex items-center justify-between text-[11px] text-emerald-50/90">
                    <span>Distribución de cupos activos hoy</span>
                    <span className="tabular-nums font-medium">100%</span>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-black/20 overflow-hidden flex gap-0.5">
                    <div className="h-full bg-white rounded-full transition-all duration-300" style={{ width: `${pctMaq}%` }} />
                    <div className="h-full bg-emerald-200 rounded-full transition-all duration-300" style={{ width: `${pctCan}%` }} />
                    <div className="h-full bg-teal-200/80 rounded-full transition-all duration-300" style={{ width: `${pctOtr}%` }} />
                  </div>
                </div>
              </div>

              {/* 4 Tarjetas Secundarias Orgánicas */}
              <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Sala de Máquinas */}
                <div className="group rounded-2xl bg-zinc-50/80 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/90 hover:border-emerald-300 dark:hover:border-emerald-800/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-8 h-8 rounded-full bg-emerald-500/10 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M6.5 6.5h11" />
                        <path d="M6.5 17.5h11" />
                        <path d="M7 5v14" />
                        <path d="M17 5v14" />
                        <path d="M3 10v4" />
                        <path d="M21 10v4" />
                      </svg>
                    </span>
                    <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {pctMaq}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Sala de Máquinas
                    </p>
                    <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums tracking-tight mt-0.5">
                      {isPending ? '—' : actividadHoy.resumen.totalMaquinasHoy}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-1">
                      {actividadHoy.resumen.bloquesConPublico} con público · {actividadHoy.resumen.bloquesSinPublico} en 0
                    </p>
                  </div>
                </div>

                {/* Canchas / Vóleibol */}
                <div className="group rounded-2xl bg-zinc-50/80 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/90 hover:border-sky-300 dark:hover:border-sky-800/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-8 h-8 rounded-full bg-sky-500/10 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10" />
                        <path d="M12 2a14.5 14.5 0 0 0 0 20" />
                        <path d="M2 12h20" />
                      </svg>
                    </span>
                    <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {pctCan}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Canchas / Vóleibol
                    </p>
                    <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums tracking-tight mt-0.5">
                      {isPending ? '—' : actividadHoy.resumen.totalCanchasHoy}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-1">
                      {actividadHoy.resumen.canchasBloquesHoy}{' '}
                      {actividadHoy.resumen.canchasBloquesHoy === 1 ? 'actividad hoy' : 'actividades hoy'}
                    </p>
                  </div>
                </div>

                {/* Otras Salas / Clases */}
                <div className="group rounded-2xl bg-zinc-50/80 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/90 hover:border-violet-300 dark:hover:border-violet-800/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-8 h-8 rounded-full bg-violet-500/10 dark:bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                        <line x1="16" y1="2" x2="16" y2="6" />
                        <line x1="8" y1="2" x2="8" y2="6" />
                        <line x1="3" y1="10" x2="21" y2="10" />
                      </svg>
                    </span>
                    <span className="text-[11px] font-medium tabular-nums px-2 py-0.5 rounded-full bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                      {pctOtr}%
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Otras Salas / Clases
                    </p>
                    <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-50 tabular-nums tracking-tight mt-0.5">
                      {isPending ? '—' : actividadHoy.resumen.totalOtrasSalasHoy}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums mt-1">
                      {actividadHoy.resumen.otrasSalasBloquesHoy}{' '}
                      {actividadHoy.resumen.otrasSalasBloquesHoy === 1 ? 'actividad hoy' : 'actividades hoy'}
                    </p>
                  </div>
                </div>

                {/* Registrados Hoy (Nuevos) */}
                <div className="group rounded-2xl bg-zinc-50/80 dark:bg-zinc-950/70 border border-zinc-200/80 dark:border-zinc-800/90 hover:border-amber-300 dark:hover:border-amber-800/80 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm flex flex-col justify-between">
                  <div className="flex items-center justify-between gap-2">
                    <span className="w-8 h-8 rounded-full bg-amber-500/10 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="8.5" cy="7" r="4" />
                        <line x1="20" y1="8" x2="20" y2="14" />
                        <line x1="23" y1="11" x2="17" y2="11" />
                      </svg>
                    </span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                      KPI
                    </span>
                  </div>
                  <div className="mt-3">
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      Registrados Hoy
                    </p>
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums tracking-tight mt-0.5">
                      {isPending ? '—' : actividadHoy.resumen.nuevosRegistrosHoy}
                    </p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                      Alumnos nuevos hoy
                    </p>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Sala de Máquinas */}
      {mostrarSalaMaquinas && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <svg
                className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6.5 6.5h11" />
                <path d="M6.5 17.5h11" />
                <path d="M4 10v4" />
                <path d="M20 10v4" />
                <path d="M7 5v14" />
                <path d="M17 5v14" />
              </svg>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                Sala de Máquinas
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {bloquesMaquinasFiltrados.length}{' '}
              {bloquesMaquinasFiltrados.length === 1 ? 'bloque' : 'bloques'}
            </span>
          </div>

          {bloquesMaquinasFiltrados.length === 0 ? (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 px-4 py-6 text-center">
              <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                {loading && !actividadHoy.disponible
                  ? 'Cargando bloques horarios de Sala de Máquinas...'
                  : actividadFiltro === 'sin_asistencia'
                  ? 'No hay bloques sin asistencia registrados hoy en Sala de Máquinas.'
                  : 'No hay bloques horarios transcurridos registrados para hoy.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {bloquesMaquinasFiltrados.map((bloque) => {
                const badge = estadoActividadBadge(bloque.estado);
                const barTone =
                  bloque.participantes === 0
                    ? 'bg-zinc-300 dark:bg-zinc-700'
                    : bloque.porcentaje >= 100
                    ? 'bg-red-500'
                    : 'bg-emerald-500';

                return (
                  <div
                    key={bloque.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60 p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                        {bloque.horaInicio} – {bloque.horaFin}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${badge.className}`}
                      >
                        {badge.pulse && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        )}
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                          {bloque.participantes}{' '}
                          <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">
                            / {bloque.capacidad} participantes
                          </span>
                        </div>
                        <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300 tabular-nums">
                          {bloque.porcentaje}%
                        </span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden mt-2">
                        <div
                          className={`h-1.5 rounded-full transition-all ${barTone}`}
                          style={{ width: `${Math.min(100, Math.max(0, bloque.porcentaje))}%` }}
                        />
                      </div>
                    </div>

                    {bloque.participantes === 0 && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        Sin asistentes registrados en este horario
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Canchas y Salas */}
      {mostrarCanchasSalas && (
        <div className="space-y-3 pt-1 border-t border-zinc-100 dark:border-zinc-800/80">
          <div className="flex items-center justify-between gap-2 pt-2">
            <div className="flex items-center gap-2">
              <svg
                className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 2a14.5 14.5 0 0 0 0 20" />
                <path d="M2 12h20" />
              </svg>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                Canchas y Salas (Vóleibol, Salas, Clases)
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
              {canchasSalasFiltradas.length}{' '}
              {canchasSalasFiltradas.length === 1 ? 'actividad' : 'actividades'}
            </span>
          </div>

          {canchasSalasFiltradas.length === 0 ? (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40 px-4 py-6 flex flex-col items-center justify-center gap-1.5 text-center">
              <svg
                className="w-4 h-4 text-zinc-400 dark:text-zinc-500"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {loading && !actividadHoy.disponible
                  ? 'Cargando actividades de canchas y salas...'
                  : actividadFiltro === 'sin_asistencia'
                  ? 'No hay actividades sin asistencia en canchas o salas hoy.'
                  : 'Sin actividades registradas aún hoy en canchas y salas.'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                Las reservas y clases iniciadas aparecerán aquí automáticamente según la hora de Chile.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {canchasSalasFiltradas.map((act) => {
                const badge = estadoActividadBadge(act.estado);
                const cuposTexto =
                  act.participantes !== null && act.capacidad !== null
                    ? `${act.participantes} / ${act.capacidad} cupos`
                    : act.participantes !== null
                    ? `${act.participantes} participantes`
                    : act.capacidad !== null
                    ? `Capacidad ${act.capacidad} cupos`
                    : 'Sin cupos informados';

                return (
                  <div
                    key={act.id}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/60 p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                            act.tipo === 'Clase'
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {act.tipo}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${badge.className}`}
                        >
                          {badge.pulse && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                          )}
                          <span>{badge.label}</span>
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
                          {act.espacio}
                        </h4>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {act.horaInicio} – {act.horaFin}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-800 flex flex-col gap-1.5">
                      <div className="flex items-center gap-1.5 text-xs text-zinc-700 dark:text-zinc-300 truncate">
                        <svg
                          className="w-4 h-4 text-zinc-400 shrink-0"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={1.75}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                          <circle cx="12" cy="7" r="4" />
                        </svg>
                        <span className="truncate">{act.responsable}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                        <span>Cupos / Asistencia</span>
                        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                          {cuposTexto}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
