'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

interface DailyStat {
  fecha: string;
  label: string;
  total: number;
}

interface WeeklyStat {
  semana: string;
  label: string;
  total: number;
}

interface DashboardStatsState {
  totalAlumnos: number;
  ingresosHoy: number;
  ingresosSemana: number;
  ocupacionActual: number;
  espaciosActivos: number;
  turnoActualLabel: string | null;
  minutosRestantesApi: number | null;
  proximoTurnoApi: string | null;
  ingresosPorDia: DailyStat[];
  ingresosPorSemana: WeeklyStat[];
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

function formatShortDay(ymd: string): string {
  if (!ymd || ymd.length < 10) return ymd;
  const parts = ymd.split('-');
  return `${parts[2]}/${parts[1]}`;
}

interface SpeedometerGaugeProps {
  title: string;
  subtitle: string;
  percentage: number;
  valueLabel: string;
  detailLabel: string;
  tone: 'emerald' | 'amber' | 'red' | 'sky';
}

function SpeedometerGauge({
  title,
  subtitle,
  percentage,
  valueLabel,
  detailLabel,
  tone,
}: SpeedometerGaugeProps) {
  const clamped = Math.max(0, Math.min(100, percentage));
  const r = 74;
  const cx = 100;
  const cy = 96;
  const semiCircumference = Math.PI * r;
  const dashOffset = semiCircumference * (1 - clamped / 100);
  // Needle angle: -90deg (left, 0%) to +90deg (right, 100%)
  const needleAngle = -90 + (clamped / 100) * 180;

  const arcColorClass =
    tone === 'red'
      ? 'stroke-red-500'
      : tone === 'amber'
      ? 'stroke-amber-500'
      : tone === 'sky'
      ? 'stroke-sky-500'
      : 'stroke-emerald-500';

  const badgeClass =
    tone === 'red'
      ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
      : tone === 'amber'
      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60'
      : tone === 'sky'
      ? 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60'
      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60';

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-2 mb-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            {subtitle}
          </p>
        </div>
        <span
          className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-semibold tabular-nums border ${badgeClass}`}
        >
          {clamped}%
        </span>
      </div>

      <div className="flex flex-col items-center justify-center my-1">
        <svg
          viewBox="0 0 200 118"
          className="w-full max-w-[230px] h-auto select-none"
          role="img"
          aria-label={`${title}: ${clamped}%`}
        >
          {/* Background semicircle track */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            className="stroke-zinc-100 dark:stroke-zinc-800"
            strokeWidth={14}
            strokeLinecap="round"
          />
          {/* Active semicircle arc */}
          <path
            d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
            fill="none"
            className={`${arcColorClass} transition-all duration-500`}
            strokeWidth={14}
            strokeLinecap="round"
            strokeDasharray={semiCircumference}
            strokeDashoffset={dashOffset}
          />
          {/* Scale labels */}
          <text
            x={cx - r}
            y={cy + 16}
            textAnchor="middle"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono"
          >
            0%
          </text>
          <text
            x={cx}
            y={cy - r - 8}
            textAnchor="middle"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono"
          >
            50%
          </text>
          <text
            x={cx + r}
            y={cy + 16}
            textAnchor="middle"
            className="fill-zinc-400 dark:fill-zinc-500 text-[9px] font-mono"
          >
            100%
          </text>

          {/* Needle */}
          <g
            transform={`rotate(${needleAngle} ${cx} ${cy})`}
            className="transition-transform duration-500"
          >
            <line
              x1={cx}
              y1={cy}
              x2={cx}
              y2={cy - r + 16}
              className="stroke-zinc-800 dark:stroke-zinc-200"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
          </g>
          <circle cx={cx} cy={cy} r={5} className="fill-zinc-900 dark:fill-zinc-100" />
          <circle cx={cx} cy={cy} r={2} className="fill-white dark:fill-zinc-900" />
        </svg>

        <div className="text-center -mt-1">
          <div className="text-2xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {valueLabel}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
            {detailLabel}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardStatsPanel({
  onNavigate,
  currentOccupancy,
}: DashboardStatsPanelProps) {
  const [stats, setStats] = useState<DashboardStatsState | null>(null);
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

      const dailyRaw = Array.isArray(raw.ingresosPorDia)
        ? raw.ingresosPorDia
        : Array.isArray(raw.ingresosUltimos7Dias)
        ? raw.ingresosUltimos7Dias
        : [];

      const ingresosPorDia: DailyStat[] = dailyRaw.map(
        (item: { fecha?: string; label?: string; total?: number; ingresos?: number }) => {
          const fecha = String(item.fecha ?? '');
          return {
            fecha,
            label: item.label ?? formatShortDay(fecha),
            total: Number(item.total ?? item.ingresos ?? 0),
          };
        }
      );

      const weeklyRaw = Array.isArray(raw.ingresosPorSemana) ? raw.ingresosPorSemana : [];
      const ingresosPorSemana: WeeklyStat[] = weeklyRaw.map(
        (item: { semana?: string; label?: string; total?: number }, idx: number) => {
          const semana = String(item.semana ?? `S${idx + 1}`);
          return {
            semana,
            label: item.label ?? semana,
            total: Number(item.total ?? 0),
          };
        }
      );

      const turnoActualLabel =
        typeof raw.turnoActual === 'string'
          ? raw.turnoActual
          : raw.turnoActual?.horaInicio && raw.turnoActual?.horaFin
          ? `${raw.turnoActual.horaInicio} - ${raw.turnoActual.horaFin}`
          : null;

      setStats({
        totalAlumnos: Number(raw.totalAlumnos ?? 0),
        ingresosHoy: Number(raw.ingresosHoy ?? 0),
        ingresosSemana: Number(raw.ingresosSemana ?? 0),
        ocupacionActual: Number(raw.ocupacionActual ?? 0),
        espaciosActivos: Number(raw.espaciosActivos ?? 0),
        turnoActualLabel,
        minutosRestantesApi:
          raw.minutosRestantes !== undefined && raw.minutosRestantes !== null
            ? Number(raw.minutosRestantes)
            : null,
        proximoTurnoApi: typeof raw.proximoTurno === 'string' ? raw.proximoTurno : null,
        ingresosPorDia,
        ingresosPorSemana,
      });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error de conexión');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the initial stats request; state is updated after the response.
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

  const presentes = currentOccupancy?.presentes ?? stats?.ocupacionActual ?? 0;
  const maximo = currentOccupancy?.maximo ?? 25;
  const occupancyPct = maximo > 0 ? Math.min(100, Math.round((presentes / maximo) * 100)) : 0;
  const isFull = maximo > 0 && presentes >= maximo;
  const isHighOccupancy = occupancyPct >= 80 && !isFull;

  const ingresosHoy = stats?.ingresosHoy ?? 0;
  const metaDiaria = Math.max(maximo * 4, 100);
  const ritmoDiarioPct = metaDiaria > 0 ? Math.min(100, Math.round((ingresosHoy / metaDiaria) * 100)) : 0;

  const dailyData = stats?.ingresosPorDia ?? [];
  const dailyMax = Math.max(5, ...dailyData.map((d) => d.total));

  const weeklyData = stats?.ingresosPorSemana ?? [];
  const weeklyMax = Math.max(5, ...weeklyData.map((w) => w.total));

  const chartHeight = 190;
  const chartWidth = 480;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 20;
  const padBottom = 32;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  return (
    <div className="space-y-6">
      {/* Live 60-minute shift countdown banner */}
      <div
        role="status"
        className={`rounded-xl border px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors shadow-xs ${
          isFull
            ? 'bg-red-50/80 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200'
            : clock.isWarning
            ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
              isFull
                ? 'bg-red-100 dark:bg-red-950/70 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400'
                : clock.isWarning
                ? 'bg-amber-100 dark:bg-amber-950/70 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-900/60 text-emerald-600 dark:text-emerald-400'
            }`}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold tracking-tight flex flex-wrap items-center gap-2 tabular-nums">
              <span>
                Turno en curso {stats?.turnoActualLabel ?? `${clock.currentShiftStart} – ${clock.currentShiftEnd}`}
              </span>
              {isFull && (
                <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-semibold uppercase tracking-wider bg-red-600 text-white">
                  Capacidad llena ({presentes}/{maximo})
                </span>
              )}
              {!isFull && clock.isWarning && (
                <span className="inline-flex items-center px-2 py-1 rounded-md text-xs font-semibold uppercase tracking-wider bg-amber-600 text-white">
                  Cambio próximo
                </span>
              )}
            </div>
            <p className="text-xs opacity-80 mt-0.5">
              {isFull
                ? `Aforo completo (${presentes}/${maximo}). Próximo turno inicia a las ${stats?.proximoTurnoApi ?? clock.currentShiftEnd}.`
                : clock.isWarning
                ? `Quedan menos de 10 minutos para el cambio de turno a las ${stats?.proximoTurnoApi ?? clock.currentShiftEnd}.`
                : `Bloque de 60 minutos · Próximo turno: ${stats?.proximoTurnoApi ?? clock.currentShiftEnd} (avance automático).`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0 self-end sm:self-center">
          <div className="text-right">
            <div className="text-xs font-medium uppercase tracking-wider opacity-70">
              Countdown 60 min
            </div>
            <div className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums tracking-tight">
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

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Alumnos
            </span>
            <span className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </span>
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
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Ingresos Hoy
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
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
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Ingresos Semana
            </span>
            <span className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" />
                <path d="M18 17V9" />
                <path d="M13 17V5" />
                <path d="M8 17v-3" />
              </svg>
            </span>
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
            <span className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Espacios Activos
            </span>
            <span className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-400">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
              </svg>
            </span>
          </div>
          <div className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {loading ? '—' : stats?.espaciosActivos ?? 0}
          </div>
          <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Salas y canchas habilitadas
          </div>
        </div>
      </div>

      {/* Gráficos de Velocidad (Speedometer Gauges) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <SpeedometerGauge
          title="Ocupación de Sala (%)"
          subtitle="Aforo en tiempo real del turno activo"
          percentage={occupancyPct}
          valueLabel={`${presentes} / ${maximo}`}
          detailLabel={
            isFull
              ? 'Sala completa · Sin cupos disponibles'
              : `${Math.max(0, maximo - presentes)} cupos disponibles ahora`
          }
          tone={isFull ? 'red' : isHighOccupancy ? 'amber' : 'emerald'}
        />
        <SpeedometerGauge
          title="Ritmo Diario de Ingresos"
          subtitle={`Avance diario frente a meta de ${metaDiaria} ingresos`}
          percentage={ritmoDiarioPct}
          valueLabel={`${ingresosHoy} / ${metaDiaria}`}
          detailLabel={
            ingresosHoy >= metaDiaria
              ? 'Meta diaria alcanzada'
              : `Faltan ${Math.max(0, metaDiaria - ingresosHoy)} ingresos para la meta`
          }
          tone={ritmoDiarioPct >= 85 ? 'emerald' : ritmoDiarioPct >= 45 ? 'sky' : 'amber'}
        />
      </div>

      {/* Visual Ocupación Actual Progress Bar */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Ocupación Actual de Sala
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {presentes} presentes de {maximo} cupos máximos ({Math.max(0, maximo - presentes)} disponibles)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-semibold tabular-nums border ${
                isFull
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                  : isHighOccupancy
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60'
                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isFull ? 'bg-red-500' : isHighOccupancy ? 'bg-amber-500' : 'bg-emerald-500'
                }`}
              />
              {occupancyPct}% ocupado
            </span>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('asistencia')}
                className="px-3 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
              >
                Control de Sala
              </button>
            )}
          </div>
        </div>
        <div className="w-full h-3 bg-zinc-100 dark:bg-zinc-800 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              isFull
                ? 'bg-red-500'
                : isHighOccupancy
                ? 'bg-amber-500'
                : 'bg-emerald-600 dark:bg-emerald-500'
            }`}
            style={{ width: `${occupancyPct}%` }}
          />
        </div>
      </div>

      {/* Dual SVG Bar Charts: Últimos 7 días & Últimas 4 semanas */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Últimos 7 días */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Últimos 7 días
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                Ingresos diarios registrados
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('calendario')}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
              >
                Calendario
              </button>
            )}
          </div>

          {loading ? (
            <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
              Cargando gráfico...
            </div>
          ) : dailyData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
              Sin datos de ingresos en los últimos 7 días.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-52 min-w-[340px] select-none"
                role="img"
                aria-label="Gráfico de barras de ingresos de los últimos 7 días"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padTop + innerH * (1 - ratio);
                  const val = Math.round(dailyMax * ratio);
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
                        className="fill-zinc-400 dark:fill-zinc-500 text-xs font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {dailyData.map((d, idx) => {
                  const slotW = innerW / dailyData.length;
                  const barW = Math.min(38, slotW * 0.56);
                  const x = padLeft + idx * slotW + (slotW - barW) / 2;
                  const barH = Math.max(3, (d.total / dailyMax) * innerH);
                  const y = padTop + innerH - barH;
                  const isLast = idx === dailyData.length - 1;

                  return (
                    <g key={d.fecha || idx}>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={5}
                        className={
                          isLast
                            ? 'fill-emerald-600 dark:fill-emerald-500'
                            : 'fill-emerald-600/70 dark:fill-emerald-500/65 hover:fill-emerald-600 dark:hover:fill-emerald-400 transition-colors'
                        }
                      />
                      <text
                        x={x + barW / 2}
                        y={y - 6}
                        textAnchor="middle"
                        className="fill-zinc-700 dark:fill-zinc-300 text-xs font-semibold font-mono"
                      >
                        {d.total}
                      </text>
                      <text
                        x={x + barW / 2}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        className="fill-zinc-500 dark:fill-zinc-400 text-xs font-medium"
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

        {/* Últimas 4 semanas */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Últimas 4 semanas
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                Tendencia semanal acumulada
              </p>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('reportes')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
              >
                Ir a Reportes
              </button>
            )}
          </div>

          {loading ? (
            <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
              Cargando gráfico...
            </div>
          ) : weeklyData.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-zinc-500 dark:text-zinc-400">
              Sin datos semanales disponibles.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-52 min-w-[340px] select-none"
                role="img"
                aria-label="Gráfico de barras de ingresos de las últimas 4 semanas"
              >
                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                  const y = padTop + innerH * (1 - ratio);
                  const val = Math.round(weeklyMax * ratio);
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
                        className="fill-zinc-400 dark:fill-zinc-500 text-xs font-mono"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {weeklyData.map((w, idx) => {
                  const slotW = innerW / weeklyData.length;
                  const barW = Math.min(54, slotW * 0.52);
                  const x = padLeft + idx * slotW + (slotW - barW) / 2;
                  const barH = Math.max(3, (w.total / weeklyMax) * innerH);
                  const y = padTop + innerH - barH;
                  const isLast = idx === weeklyData.length - 1;

                  return (
                    <g key={w.semana || idx}>
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx={5}
                        className={
                          isLast
                            ? 'fill-sky-600 dark:fill-sky-500'
                            : 'fill-sky-600/70 dark:fill-sky-500/65 hover:fill-sky-600 dark:hover:fill-sky-400 transition-colors'
                        }
                      />
                      <text
                        x={x + barW / 2}
                        y={y - 6}
                        textAnchor="middle"
                        className="fill-zinc-700 dark:fill-zinc-300 text-xs font-semibold font-mono"
                      >
                        {w.total}
                      </text>
                      <text
                        x={x + barW / 2}
                        y={chartHeight - 10}
                        textAnchor="middle"
                        className="fill-zinc-500 dark:fill-zinc-400 text-xs font-medium"
                      >
                        {w.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
