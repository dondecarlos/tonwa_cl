'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface EspacioMonitoreo {
  id: number | string;
  nombre: string;
  disciplina: string;
  tipo?: string;
  ingresosDia: number;
  personasUnicas: number;
  presenciaActual: number;
  capacidadMaxima: number;
  ocupacionPct: number;
  turnoActual: string;
  proximoTurno: string;
  cuposDisponibles: number;
  reservasProgramadas: number;
  estadoOperativo: string;
  incidentesPendientes: number;
}

type SortOption = 'ocupacion' | 'ingresos' | 'disponibilidad' | 'nombre';

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeEspacio(raw: Record<string, unknown>, idx: number): EspacioMonitoreo {
  const capacidadMaxima = Number(
    raw.capacidadMaxima ?? raw.capacidad_maxima ?? raw.capacidad ?? raw.capacidad_default ?? 25
  );
  const presenciaActual = Number(
    raw.presenciaActual ?? raw.presencia_actual ?? raw.presentes ?? 0
  );
  const ocupacionPctRaw = raw.ocupacionPct ?? raw.ocupacion_pct;
  const ocupacionPct =
    ocupacionPctRaw !== undefined && ocupacionPctRaw !== null
      ? Math.min(100, Math.max(0, Math.round(Number(ocupacionPctRaw))))
      : capacidadMaxima > 0
      ? Math.min(100, Math.round((presenciaActual / capacidadMaxima) * 100))
      : 0;
  const cuposDispRaw = raw.cuposDisponibles ?? raw.cupos_disponibles;
  const cuposDisponibles =
    cuposDispRaw !== undefined && cuposDispRaw !== null
      ? Math.max(0, Number(cuposDispRaw))
      : Math.max(0, capacidadMaxima - presenciaActual);

  return {
    id: (raw.id ?? raw.espacioId ?? raw.espacio_id ?? idx) as number | string,
    nombre: String(raw.nombre ?? raw.espacio ?? `Espacio ${idx + 1}`),
    disciplina: String(raw.disciplina ?? raw.tipo ?? 'General'),
    tipo: raw.tipo ? String(raw.tipo) : undefined,
    ingresosDia: Number(raw.ingresosDia ?? raw.ingresos_dia ?? 0),
    personasUnicas: Number(raw.personasUnicas ?? raw.personas_unicas ?? 0),
    presenciaActual,
    capacidadMaxima,
    ocupacionPct,
    turnoActual: String(raw.turnoActual ?? raw.turno_actual ?? '—'),
    proximoTurno: String(raw.proximoTurno ?? raw.proximo_turno ?? '—'),
    cuposDisponibles,
    reservasProgramadas: Number(raw.reservasProgramadas ?? raw.reservas_programadas ?? 0),
    estadoOperativo: String(raw.estadoOperativo ?? raw.estado_operativo ?? 'operativo'),
    incidentesPendientes: Number(raw.incidentesPendientes ?? raw.incidentes_pendientes ?? 0),
  };
}

function formatDisciplinaLabel(d: string): string {
  const map: Record<string, string> = {
    sala_maquinas: 'Sala de Máquinas',
    gimnasio: 'Gimnasio',
    cancha_voleibol: 'Cancha Vóleibol',
    otro: 'Otro',
  };
  return map[d.toLowerCase()] ?? d.charAt(0).toUpperCase() + d.slice(1).replace(/_/g, ' ');
}

function getEstadoBadge(estado: string): { label: string; className: string; dotClass: string } {
  const norm = estado.toLowerCase();
  if (norm.includes('cerrado') || norm.includes('inactivo')) {
    return {
      label: 'Cerrado',
      className:
        'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
      dotClass: 'bg-zinc-400',
    };
  }
  if (norm.includes('mantenimiento')) {
    return {
      label: 'Mantenimiento',
      className:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
      dotClass: 'bg-amber-500',
    };
  }
  if (norm.includes('lleno') || norm.includes('completo') || norm.includes('critico')) {
    return {
      label: 'Completo',
      className:
        'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
      dotClass: 'bg-red-500',
    };
  }
  if (norm.includes('alta') || norm.includes('alerta')) {
    return {
      label: 'Alta demanda',
      className:
        'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
      dotClass: 'bg-amber-500',
    };
  }
  return {
    label: 'Operativo',
    className:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  };
}

export default function MonitoreoPanel() {
  const [fecha, setFecha] = useState<string>(getTodayYMD);
  const [espacios, setEspacios] = useState<EspacioMonitoreo[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string>('');

  // Filters
  const [disciplinaFilter, setDisciplinaFilter] = useState<string>('todas');
  const [selectedEspacios, setSelectedEspacios] = useState<Array<string | number>>([]);
  const [sortBy, setSortBy] = useState<SortOption>('ocupacion');

  const cargarMonitoreo = useCallback(async (targetFecha: string, silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/monitoreo-diario?fecha=${encodeURIComponent(targetFecha)}`,
        { cache: 'no-store' }
      );
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawList = Array.isArray(data)
        ? data
        : Array.isArray(data.espacios)
        ? data.espacios
        : Array.isArray(data.items)
        ? data.items
        : Array.isArray(data.data)
        ? data.data
        : [];
      setEspacios(
        rawList.map((item: Record<string, unknown>, i: number) => normalizeEspacio(item, i))
      );
      setLastUpdated(
        new Date().toLocaleTimeString('es-CL', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el monitoreo diario');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the initial monitoring request; state is updated after the response.
    cargarMonitoreo(fecha, false);
    const interval = setInterval(() => {
      cargarMonitoreo(fecha, true);
    }, 15000);
    return () => clearInterval(interval);
  }, [fecha, cargarMonitoreo]);

  const disciplinas = useMemo(() => {
    const set = new Set<string>();
    espacios.forEach((e) => {
      if (e.disciplina) set.add(e.disciplina);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [espacios]);

  const toggleEspacio = (id: string | number) => {
    setSelectedEspacios((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const filteredEspacios = useMemo(() => {
    return espacios
      .filter((e) => {
        if (disciplinaFilter !== 'todas' && e.disciplina !== disciplinaFilter) return false;
        if (selectedEspacios.length > 0 && !selectedEspacios.includes(e.id)) return false;
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case 'ocupacion':
            return b.ocupacionPct - a.ocupacionPct;
          case 'ingresos':
            return b.ingresosDia - a.ingresosDia;
          case 'disponibilidad':
            return b.cuposDisponibles - a.cuposDisponibles;
          case 'nombre':
            return a.nombre.localeCompare(b.nombre);
        }
      });
  }, [espacios, disciplinaFilter, selectedEspacios, sortBy]);

  const totals = useMemo(() => {
    const ingresos = filteredEspacios.reduce((acc, e) => acc + e.ingresosDia, 0);
    const presencia = filteredEspacios.reduce((acc, e) => acc + e.presenciaActual, 0);
    const capacidad = filteredEspacios.reduce((acc, e) => acc + e.capacidadMaxima, 0);
    const incidentes = filteredEspacios.reduce((acc, e) => acc + e.incidentesPendientes, 0);
    const ocupacionGlobal = capacidad > 0 ? Math.round((presencia / capacidad) * 100) : 0;
    return { ingresos, presencia, capacidad, incidentes, ocupacionGlobal };
  }, [filteredEspacios]);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Monitoreo Operativo Diario
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Actualización automática cada 15s
              {lastUpdated ? ` · Última actualización ${lastUpdated}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => cargarMonitoreo(fecha, false)}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="23 4 23 10 17 10" />
              <polyline points="1 20 1 14 7 14" />
              <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
            </svg>
            Actualizar
          </button>
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Fecha de consulta
            </label>
            <input
              type="date"
              value={fecha}
              onChange={(e) => setFecha(e.target.value || getTodayYMD())}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Disciplina
            </label>
            <select
              value={disciplinaFilter}
              onChange={(e) => setDisciplinaFilter(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="todas">Todas las disciplinas</option>
              {disciplinas.map((d) => (
                <option key={d} value={d}>
                  {formatDisciplinaLabel(d)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Ordenar por
            </label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full px-3 py-2 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="ocupacion">Ocupación (%)</option>
              <option value="ingresos">Ingresos del día</option>
              <option value="disponibilidad">Disponibilidad (cupos)</option>
              <option value="nombre">Nombre (A–Z)</option>
            </select>
          </div>
        </div>

        {/* Multi-space filter pills */}
        {espacios.length > 0 && (
          <div className="pt-1 flex items-center gap-2 flex-wrap">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500 mr-1">
              Espacios:
            </span>
            <button
              type="button"
              onClick={() => setSelectedEspacios([])}
              className={`px-3 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                selectedEspacios.length === 0
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              Todos ({espacios.length})
            </button>
            {espacios.map((e) => {
              const active = selectedEspacios.includes(e.id);
              return (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => toggleEspacio(e.id)}
                  className={`px-3 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                    active
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {e.nombre}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Ingresos del Día
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums mt-1.5">
            {totals.ingresos}
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Presencia Actual
          </div>
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums mt-1.5">
            {totals.presencia}
            <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400 ml-1">
              / {totals.capacidad}
            </span>
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Ocupación Global
          </div>
          <div className="text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums mt-1.5">
            {totals.ocupacionGlobal}%
          </div>
        </div>
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            Incidentes Pendientes
          </div>
          <div
            className={`text-2xl font-semibold tracking-tight tabular-nums mt-1.5 ${
              totals.incidentes > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-zinc-900 dark:text-zinc-50'
            }`}
          >
            {totals.incidentes}
          </div>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs sm:text-sm font-medium"
        >
          {error}
        </div>
      )}

      {/* Space Cards */}
      {loading && espacios.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 animate-pulse h-60"
            />
          ))}
        </div>
      ) : filteredEspacios.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            No hay espacios que coincidan con los filtros seleccionados.
          </p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Prueba cambiando la fecha, disciplina o selección de espacios.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredEspacios.map((esp) => {
            const badge = getEstadoBadge(esp.estadoOperativo);
            const barColor =
              esp.ocupacionPct >= 95
                ? 'bg-red-500'
                : esp.ocupacionPct >= 75
                ? 'bg-amber-500'
                : 'bg-emerald-600 dark:bg-emerald-500';

            return (
              <div
                key={esp.id}
                className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
                      {esp.nombre}
                    </h3>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {formatDisciplinaLabel(esp.disciplina)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex items-center gap-2 px-2 py-1 rounded-md text-xs font-medium border ${badge.className}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${badge.dotClass}`} />
                      {badge.label}
                    </span>
                    {esp.incidentesPendientes > 0 && (
                      <span
                        title={`${esp.incidentesPendientes} incidente(s) pendiente(s)`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium tabular-nums border bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60"
                      >
                        <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                          <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                          <line x1="12" y1="9" x2="12" y2="13" />
                          <line x1="12" y1="17" x2="12.01" y2="17" />
                        </svg>
                        {esp.incidentesPendientes}
                      </span>
                    )}
                  </div>
                </div>

                {/* Occupancy Progress */}
                <div>
                  <div className="flex items-baseline justify-between text-xs mb-2 tabular-nums">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Presencia{' '}
                      <strong className="text-zinc-900 dark:text-zinc-100 font-semibold">
                        {esp.presenciaActual}
                      </strong>{' '}
                      / {esp.capacidadMaxima}
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {esp.ocupacionPct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className={`h-2 rounded-full transition-all ${barColor}`}
                      style={{ width: `${esp.ocupacionPct}%` }}
                    />
                  </div>
                </div>

                {/* Operational Metrics Grid */}
                <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Ingresos Día
                    </div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {esp.ingresosDia}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Personas Únicas
                    </div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {esp.personasUnicas}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Cupos Libres
                    </div>
                    <div className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {esp.cuposDisponibles}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-zinc-50 dark:bg-zinc-950/70 border border-zinc-100 dark:border-zinc-800/80">
                    <div className="text-xs uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Reservas Prog.
                    </div>
                    <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {esp.reservasProgramadas}
                    </div>
                  </div>
                </div>

                {/* Shift footer */}
                <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>
                    Actual: <strong className="text-zinc-700 dark:text-zinc-300">{esp.turnoActual}</strong>
                  </span>
                  <span>
                    Próximo: <strong className="text-zinc-700 dark:text-zinc-300">{esp.proximoTurno}</strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
