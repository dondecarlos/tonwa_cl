'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface DailyStat {
  fecha: string;
  label: string;
  ingresos: number;
}

interface DashboardStatsResponse {
  totalAlumnos: number;
  ingresosHoy: number;
  ingresosSemana: number;
  espaciosActivos: number;
  turnoActual?: {
    horaInicio: string;
    horaFin: string;
    presentes: number;
    maximo: number;
  };
  ingresosUltimos7Dias: DailyStat[];
}

interface DashboardStatsPanelProps {
  onNavigate?: (section: 'asistencia' | 'calendario' | 'reservas' | 'reportes') => void;
  currentOccupancy?: { presentes: number; maximo: number };
}

function getShiftClock(now: Date) {
  const hour = now.getHours();
  const nextHour = (hour + 1) % 24;
  const pad = (n: number) => String(n).padStart(2, '0');
  const currentShiftStart = `${pad(hour)}:00`;
  const currentShiftEnd = `${pad(nextHour)}:00`;
  const totalSecondsRemaining = (59 - now.getMinutes()) * 60 + (60 - now.getSeconds());
  const mins = Math.floor(totalSecondsRemaining / 60);
  const secs = totalSecondsRemaining % 60;
  return {
    hour,
    currentShiftStart,
    currentShiftEnd,
    mins,
    secs,
    formattedRemaining: `${pad(mins)}:${pad(secs)}`,
    isWarning: mins < 10,
  };
}

export default function DashboardStatsPanel({
  onNavigate,
  currentOccupancy,
}: DashboardStatsPanelProps) {
  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [clock, setClock] = useState(() => getShiftClock(new Date()));
  const lastHourRef = useRef<number>(new Date().getHours());

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard-stats', { cache: 'no-store' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'No se pudieron cargar las estadísticas');
      }
      const raw = await res.json();
      const seriesRaw = Array.isArray(raw.ingresosUltimos7Dias)
        ? raw.ingresosUltimos7Dias
        : Array.isArray(raw.ultimos7Dias)
        ? raw.ultimos7Dias
        : Array.isArray(raw.porDia)
        ? raw.porDia
        : [];

      const normalizedSeries: DailyStat[] = seriesRaw.map(
        (item: { fecha?: string; label?: string; dia?: string; ingresos?: number; total?: number; count?: number }) => ({
          fecha: item.fecha ?? '',
          label: item.label ?? item.dia ?? (item.fecha ? item.fecha.slice(5) : ''),
          ingresos: Number(item.ingresos ?? item.total ?? item.count ?? 0),
        })
      );

      setStats({
        totalAlumnos: Number(raw.totalAlumnos ?? raw.kpis?.totalAlumnos ?? 0),
        ingresosHoy: Number(raw.ingresosHoy ?? raw.kpis?.ingresosHoy ?? 0),
        ingresosSemana: Number(raw.ingresosSemana ?? raw.kpis?.ingresosSemana ?? 0),
        espaciosActivos: Number(raw.espaciosActivos ?? raw.kpis?.espaciosActivos ?? 0),
        turnoActual: raw.turnoActual,
        ingresosUltimos7Dias: normalizedSeries,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const poll = setInterval(fetchStats, 30000);
    return () => clearInterval(poll);
  }, [fetchStats]);

  // Live 1s countdown & auto-advance on hour rollover
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      const nextClock = getShiftClock(now);
      setClock(nextClock);
      if (now.getHours() !== lastHourRef.current) {
        lastHourRef.current = now.getHours();
        fetchStats();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [fetchStats]);

  const presentes = currentOccupancy?.presentes ?? stats?.turnoActual?.presentes ?? 0;
  const maximo = currentOccupancy?.maximo ?? stats?.turnoActual?.maximo ?? 25;
  const isFull = maximo > 0 && presentes >= maximo;

  const chartData = stats?.ingresosUltimos7Dias ?? [];
  const maxVal = Math.max(5, ...chartData.map((d) => d.ingresos));
  const chartHeight = 180;
  const chartWidth = 560;
  const padLeft = 36;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 32;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  return (
    <div className="space-y-6">
      {/* Live 60-minute shift countdown banner */}
      <div
        role="status"
        className={`rounded-xl border px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
          isFull
            ? 'bg-red-50/80 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
            : clock.isWarning
            ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div
            className={`w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 ${
              isFull
                ? 'bg-red-100 dark:bg-red-950/70 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400'
                : clock.isWarning
                ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight flex flex-wrap items-center gap-2 tabular-nums">
              <span>
                Turno en curso {clock.currentShiftStart} – {clock.currentShiftEnd}
              </span>
              {isFull && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-red-600 text-white">
                  Capacidad llena ({presentes}/{maximo})
                </span>
              )}
              {!isFull && clock.isWarning && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-amber-600 text-white">
                  Cambio próximo
                </span>
              )}
            </div>
            <p className="text-xs opacity-80 mt-0.5">
              {isFull
                ? `Aforo completo (${presentes}/${maximo}). Próximo turno inicia a las ${clock.currentShiftEnd} (avance automático).`
                : clock.isWarning
                ? `Quedan menos de 10 minutos para el cambio de turno a las ${clock.currentShiftEnd}.`
                : `Bloque de 60 minutos · Avance automático al cambiar la hora (${clock.currentShiftEnd}).`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
          <div className="text-right">
            <div className="text-[10px] font-medium uppercase tracking-wider opacity-70">
              Tiempo restante
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums tracking-tight">
              {clock.formattedRemaining}
            </div>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl border bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchStats}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Alumnos
            </span>
            <svg className="w-4 h-4 text-zinc-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
            </svg>
          </div>
          <div className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {loading ? '—' : stats?.totalAlumnos ?? 0}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Registrados en el sistema
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Ingresos Hoy
            </span>
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
              Hoy
            </span>
          </div>
          <div className="text-3xl font-semibold text-emerald-600 dark:text-emerald-400 tracking-tight tabular-nums">
            {loading ? '—' : stats?.ingresosHoy ?? 0}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Asistencias registradas hoy
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Ingresos Semana
            </span>
            <svg className="w-4 h-4 text-zinc-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3v18h18" />
              <path d="M18 17V9" />
              <path d="M13 17V5" />
              <path d="M8 17v-3" />
            </svg>
          </div>
          <div className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {loading ? '—' : stats?.ingresosSemana ?? 0}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Acumulado últimos 7 días
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Espacios Activos
            </span>
            <svg className="w-4 h-4 text-zinc-400 dark:text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <rect x="3" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="3" width="7" height="7" rx="1" />
              <rect x="14" y="14" width="7" height="7" rx="1" />
              <rect x="3" y="14" width="7" height="7" rx="1" />
            </svg>
          </div>
          <div className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {loading ? '—' : stats?.espaciosActivos ?? 0}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Salas y canchas habilitadas
          </div>
        </div>
      </div>

      {/* SVG Bar Chart: Ingresos últimos 7 días */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Ingresos por Semana · Últimos 7 días
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              Distribución diaria de asistencias registradas
            </p>
          </div>
          {onNavigate && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('calendario')}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
              >
                Ver Calendario
              </button>
              <button
                type="button"
                onClick={() => onNavigate('reportes')}
                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
              >
                Ir a Reportes
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Cargando gráfico...
          </div>
        ) : chartData.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
            Sin datos de ingresos en los últimos 7 días.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="w-full h-52 min-w-[420px] select-none"
              role="img"
              aria-label="Gráfico de barras de ingresos de los últimos 7 días"
            >
              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = padTop + innerH * (1 - ratio);
                const val = Math.round(maxVal * ratio);
                return (
                  <g key={ratio}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={chartWidth - padRight}
                      y2={y}
                      className="stroke-zinc-200 dark:stroke-zinc-800"
                      strokeDasharray={ratio === 0 ? undefined : '3 3'}
                      strokeWidth={1}
                    />
                    <text
                      x={padLeft - 8}
                      y={y + 4}
                      textAnchor="end"
                      className="fill-zinc-400 dark:fill-zinc-500 text-[10px] font-mono"
                    >
                      {val}
                    </text>
                  </g>
                );
              })}

              {/* Bars */}
              {chartData.map((d, idx) => {
                const slotW = innerW / chartData.length;
                const barW = Math.min(44, slotW * 0.56);
                const x = padLeft + idx * slotW + (slotW - barW) / 2;
                const barH = Math.max(2, (d.ingresos / maxVal) * innerH);
                const y = padTop + innerH - barH;
                const isLast = idx === chartData.length - 1;

                return (
                  <g key={d.fecha || idx}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={4}
                      className={
                        isLast
                          ? 'fill-emerald-600 dark:fill-emerald-500'
                          : 'fill-emerald-600/75 dark:fill-emerald-500/70 hover:fill-emerald-600 dark:hover:fill-emerald-400 transition-colors'
                      }
                    />
                    <text
                      x={x + barW / 2}
                      y={y - 5}
                      textAnchor="middle"
                      className="fill-zinc-700 dark:fill-zinc-300 text-[10px] font-semibold font-mono"
                    >
                      {d.ingresos}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={chartHeight - 10}
                      textAnchor="middle"
                      className="fill-zinc-500 dark:fill-zinc-400 text-[10px] font-medium"
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>
    </div>
  );
}
