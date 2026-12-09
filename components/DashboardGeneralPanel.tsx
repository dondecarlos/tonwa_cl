'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthUser } from '@/lib/auth';
import {
  getDefaultPermisosPorRol,
  type NavSection,
  type PermisosPorModulo,
} from '@/lib/permisos';

interface DashboardGeneralPanelProps {
  user: AuthUser;
  onNavigate: (tab: NavSection) => void;
  currentOccupancy?: {
    presentes: number;
    maximo: number;
    turnoInicio?: string;
    turnoFin?: string;
  };
  permisos?: PermisosPorModulo | null;
}

interface StatsSummary {
  totalAlumnos: number;
  ingresosHoy: number;
  ingresosSemana: number;
  ocupacionActual: number;
  espaciosActivos: number;
  turnoActual: string;
}

interface ReservaSummary {
  activas: number;
  pendientes: number;
  hoyCount: number;
  proximaLabel: string | null;
}

interface MonitoreoSummary {
  espaciosMonitoreados: number;
  espaciosOcupados: number;
  bloquesHoy: number;
  incidentesPendientes: number;
  estadoGeneral: 'Operativo' | 'Atención' | 'Cerrado';
}

interface CorreoSummary {
  alias: string;
  destino: string;
  proveedor: string;
  activo: boolean;
  alertasActivas: number;
}

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

async function fetchJsonWithFallback(
  primaryUrl: string,
  fallbackUrl?: string
): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(primaryUrl, { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const isStubReservas =
        primaryUrl === '/api/reservas' &&
        data &&
        Array.isArray(data.reservas) &&
        data.reservas.length === 0 &&
        typeof data.message === 'string' &&
        data.message.includes('TODO');
      if (data && !isStubReservas) {
        return data;
      }
    }
  } catch {
    // fallback handled below
  }

  if (!fallbackUrl) return null;

  try {
    const fallbackRes = await fetch(fallbackUrl, { cache: 'no-store' });
    if (!fallbackRes.ok) return null;
    return (await fallbackRes.json().catch(() => null)) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

export default function DashboardGeneralPanel({
  user,
  onNavigate,
  currentOccupancy,
  permisos,
}: DashboardGeneralPanelProps) {
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [stats, setStats] = useState<StatsSummary>({
    totalAlumnos: 0,
    ingresosHoy: 0,
    ingresosSemana: 0,
    ocupacionActual: currentOccupancy?.presentes ?? 0,
    espaciosActivos: 4,
    turnoActual:
      currentOccupancy?.turnoInicio && currentOccupancy?.turnoFin
        ? `${currentOccupancy.turnoInicio} - ${currentOccupancy.turnoFin}`
        : 'Turno en curso',
  });
  const [reservas, setReservas] = useState<ReservaSummary>({
    activas: 0,
    pendientes: 0,
    hoyCount: 0,
    proximaLabel: null,
  });
  const [monitoreo, setMonitoreo] = useState<MonitoreoSummary>({
    espaciosMonitoreados: 0,
    espaciosOcupados: 0,
    bloquesHoy: 0,
    incidentesPendientes: 0,
    estadoGeneral: 'Operativo',
  });
  const [correo, setCorreo] = useState<CorreoSummary>({
    alias: 'carlos@tonwa.cl',
    destino: 'cdiaz.sentra@gmail.com',
    proveedor: 'Cloudflare Email Routing',
    activo: true,
    alertasActivas: 3,
  });

  const effectivePermisos = useMemo<PermisosPorModulo>(() => {
    if (permisos && Object.keys(permisos).length > 0) return permisos;
    return getDefaultPermisosPorRol(user.rol);
  }, [permisos, user.rol]);

  const canView = useCallback(
    (section: NavSection) => Boolean(effectivePermisos[section]?.puede_ver),
    [effectivePermisos]
  );

  const fetchResumenData = useCallback(async () => {
    const today = getTodayYMD();

    const [statsRes, reservasRes, monitoreoRes, correoRes] = await Promise.allSettled([
      fetchJsonWithFallback('/api/dashboard/stats', '/api/dashboard-stats'),
      fetchJsonWithFallback('/api/reservas', '/api/reservas-espacios'),
      fetchJsonWithFallback('/api/monitoreo', '/api/monitoreo-diario'),
      fetchJsonWithFallback('/api/correo-estado'),
    ]);

    return { today, statsRes, reservasRes, monitoreoRes, correoRes };
  }, []);

  const applyResumenData = useCallback(
    ({
      today,
      statsRes,
      reservasRes,
      monitoreoRes,
      correoRes,
    }: Awaited<ReturnType<typeof fetchResumenData>>) => {
      if (statsRes.status === 'fulfilled' && statsRes.value) {
        const s = statsRes.value;
        setStats((prev) => ({
          totalAlumnos: Number(s.totalAlumnos ?? s.total_alumnos ?? 0),
          ingresosHoy: Number(s.ingresosHoy ?? s.ingresos_hoy ?? 0),
          ingresosSemana: Number(s.ingresosSemana ?? s.ingresos_semana ?? 0),
          ocupacionActual: Number(
            s.ocupacionActual ?? s.ocupacion_actual ?? prev.ocupacionActual
          ),
          espaciosActivos: Number(s.espaciosActivos ?? s.espacios_activos ?? 4),
          turnoActual: String(s.turnoActual ?? s.turno_actual ?? prev.turnoActual),
        }));
      }

      if (reservasRes.status === 'fulfilled' && reservasRes.value) {
        const rawList = Array.isArray(reservasRes.value.reservas)
          ? reservasRes.value.reservas
          : Array.isArray(reservasRes.value.items)
          ? reservasRes.value.items
          : [];
        const parsed = rawList as Array<Record<string, unknown>>;
        const activasList = parsed.filter(
          (r) => String(r.estado ?? 'confirmada').toLowerCase() !== 'cancelada'
        );
        const pendientes = activasList.filter(
          (r) => String(r.estado ?? '').toLowerCase() === 'pendiente'
        ).length;
        const hoyList = activasList.filter((r) => String(r.fecha ?? '') === today);
        const next = activasList.find((r) => String(r.fecha ?? '') >= today);
        setReservas({
          activas: activasList.length,
          pendientes,
          hoyCount: hoyList.length,
          proximaLabel: next
            ? `${String(next.espacio_nombre ?? 'Espacio')} · ${String(
                next.hora_inicio ?? next.hora ?? ''
              )}`
            : null,
        });
      }

      if (monitoreoRes.status === 'fulfilled' && monitoreoRes.value) {
        const m = monitoreoRes.value;
        const tarjetas = Array.isArray(m.tarjetas)
          ? (m.tarjetas as Array<Record<string, unknown>>)
          : Array.isArray(m.espacios)
          ? (m.espacios as Array<Record<string, unknown>>)
          : [];
        const incidentes = tarjetas.reduce(
          (acc, t) => acc + Number(t.incidentesPendientes ?? t.incidentes_pendientes ?? 0),
          0
        );
        const ocupados = tarjetas.filter((t) => {
          const est = String(t.estadoOperativo ?? t.estado_operativo ?? '').toLowerCase();
          return est === 'ocupado' || est === 'lleno' || Number(t.presenciaActual ?? 0) > 0;
        }).length;
        const bloquesHoy = tarjetas.reduce(
          (acc, t) => acc + Number(t.reservasProgramadas ?? t.reservas_programadas ?? 0),
          0
        );
        const hayCerrado =
          tarjetas.length > 0 &&
          tarjetas.every((t) =>
            String(t.estadoOperativo ?? '').toLowerCase().includes('cerrado')
          );

        setMonitoreo({
          espaciosMonitoreados: tarjetas.length,
          espaciosOcupados: ocupados,
          bloquesHoy,
          incidentesPendientes: incidentes,
          estadoGeneral: hayCerrado ? 'Cerrado' : incidentes > 0 ? 'Atención' : 'Operativo',
        });
      }

      if (correoRes.status === 'fulfilled' && correoRes.value) {
        const c = correoRes.value;
        const alertasObj =
          c.alertas && typeof c.alertas === 'object'
            ? (c.alertas as Record<string, unknown>)
            : c;
        const flags = [
          alertasObj.aforo ?? alertasObj.aforo_100 ?? alertasObj.aforo100 ?? true,
          alertasObj.incidentes ??
            alertasObj.incidentes_criticos ??
            alertasObj.incidentesCriticos ??
            true,
          alertasObj.resumen_diario ?? alertasObj.resumenDiario ?? true,
        ];
        const estadoStr = typeof c.estado === 'string' ? c.estado.trim().toLowerCase() : '';
        setCorreo({
          alias: String(c.correo_sistema ?? c.alias ?? c.origen ?? 'carlos@tonwa.cl'),
          destino: String(c.correo_destino ?? c.destino ?? 'cdiaz.sentra@gmail.com'),
          proveedor: String(c.proveedor ?? 'Cloudflare Email Routing'),
          activo:
            c.activo !== undefined
              ? Boolean(c.activo)
              : estadoStr
              ? estadoStr === 'activo'
              : true,
          alertasActivas: flags.filter(Boolean).length,
        });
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

  const cargarResumen = useCallback(async () => {
    setLoading(true);
    const payload = await fetchResumenData();
    applyResumenData(payload);
  }, [applyResumenData, fetchResumenData]);

  useEffect(() => {
    let active = true;
    void fetchResumenData().then((payload) => {
      if (active) applyResumenData(payload);
    });
    return () => {
      active = false;
    };
  }, [applyResumenData, fetchResumenData]);

  const presentes = currentOccupancy?.presentes ?? stats.ocupacionActual;
  const maximo = currentOccupancy?.maximo ?? 25;
  const cuposPct = maximo > 0 ? Math.min(100, Math.round((presentes / maximo) * 100)) : 0;
  const turnoLabel =
    currentOccupancy?.turnoInicio && currentOccupancy?.turnoFin
      ? `${currentOccupancy.turnoInicio} - ${currentOccupancy.turnoFin}`
      : stats.turnoActual;

  const asistenciaTarget: NavSection = canView('asistencia') ? 'asistencia' : 'cupos';

  interface ExecutiveCard {
    key: string;
    visible: boolean;
    target: NavSection;
    title: string;
    subtitle: string;
    metric: string;
    detail: string;
    badgeLabel: string;
    badgeTone: 'emerald' | 'amber' | 'red' | 'zinc';
    icon: ReactNode;
    quickLinks?: Array<{ label: string; target: NavSection; visible: boolean }>;
  }

  const cards: ExecutiveCard[] = [
    {
      key: 'asistencia',
      visible: canView('asistencia') || canView('cupos'),
      target: asistenciaTarget,
      title: 'Control de Asistencia',
      subtitle: `Turno ${turnoLabel}`,
      metric: `${presentes} / ${maximo}`,
      detail: `${cuposPct}% ocupación en sala · ${stats.ingresosHoy} ingresos hoy`,
      badgeLabel: cuposPct >= 100 ? 'Sala llena' : 'En curso',
      badgeTone: cuposPct >= 100 ? 'red' : 'emerald',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="M9 14l2 2 4-4" />
        </svg>
      ),
    },
    {
      key: 'reservas',
      visible: canView('reservas'),
      target: 'reservas',
      title: 'Reservas de Salas y Vóleibol',
      subtitle: 'Cancha y recintos deportivos',
      metric: `${reservas.activas}`,
      detail: reservas.proximaLabel
        ? `Próxima: ${reservas.proximaLabel}`
        : `${reservas.hoyCount} para hoy · ${reservas.pendientes} pendientes`,
      badgeLabel: reservas.pendientes > 0 ? `${reservas.pendientes} pend.` : 'Activas',
      badgeTone: reservas.pendientes > 0 ? 'amber' : 'emerald',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <path d="M12 2a14.5 14.5 0 0 0 0 20" />
          <path d="M2 12h20" />
        </svg>
      ),
    },
    {
      key: 'calendario',
      visible: canView('calendario'),
      target: 'calendario',
      title: 'Calendario y Salas',
      subtitle: 'Bloques de hoy y semana',
      metric: `${stats.espaciosActivos} salas`,
      detail: `${Math.max(monitoreo.bloquesHoy, reservas.hoyCount)} bloques hoy · Grilla semanal`,
      badgeLabel: 'Programado',
      badgeTone: 'zinc',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      ),
    },
    {
      key: 'monitoreo',
      visible: canView('monitoreo') || canView('turnos_laborales'),
      target: canView('monitoreo') ? 'monitoreo' : 'turnos_laborales',
      title: 'Monitoreo Diario & Turnos Laborales',
      subtitle: 'Estado en vivo y relevos',
      metric: `${monitoreo.espaciosMonitoreados || stats.espaciosActivos} espacios`,
      detail: `${monitoreo.espaciosOcupados} activos ahora · Entrega y recepción de turno`,
      badgeLabel: monitoreo.estadoGeneral,
      badgeTone:
        monitoreo.estadoGeneral === 'Cerrado'
          ? 'zinc'
          : monitoreo.estadoGeneral === 'Atención'
          ? 'amber'
          : 'emerald',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
        </svg>
      ),
      quickLinks: [
        { label: 'Monitoreo', target: 'monitoreo', visible: canView('monitoreo') },
        { label: 'Turnos Laborales', target: 'turnos_laborales', visible: canView('turnos_laborales') },
      ],
    },
    {
      key: 'bitacora',
      visible: canView('bitacora'),
      target: 'bitacora',
      title: 'Bitácora e Incidentes',
      subtitle: 'Novedades y cierres de recinto',
      metric: `${monitoreo.incidentesPendientes}`,
      detail:
        monitoreo.incidentesPendientes > 0
          ? 'Incidentes abiertos o en proceso'
          : 'Sin incidentes pendientes reportados',
      badgeLabel: monitoreo.incidentesPendientes > 0 ? 'Revisar' : 'Al día',
      badgeTone: monitoreo.incidentesPendientes > 0 ? 'amber' : 'emerald',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
          <line x1="8" y1="7" x2="16" y2="7" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      ),
    },
    {
      key: 'reportes',
      visible: canView('reportes'),
      target: 'reportes',
      title: 'Reportes PDF / Excel',
      subtitle: 'Trazabilidad y auditoría',
      metric: `${stats.ingresosSemana}`,
      detail: `Ingresos últimos 7 días · ${stats.totalAlumnos} alumnos registrados`,
      badgeLabel: 'Exportable',
      badgeTone: 'zinc',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
        </svg>
      ),
    },
    {
      key: 'administracion',
      visible: canView('usuarios') || canView('roles_permisos') || canView('parametros'),
      target: canView('usuarios')
        ? 'usuarios'
        : canView('roles_permisos')
        ? 'roles_permisos'
        : 'parametros',
      title: 'Administración',
      subtitle: 'Usuarios, Roles y Permisos, Parámetros',
      metric: '3 módulos',
      detail: 'Gestión de accesos, matriz RBAC y reglas operativas',
      badgeLabel: 'Configuración',
      badgeTone: 'zinc',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      ),
      quickLinks: [
        { label: 'Usuarios', target: 'usuarios', visible: canView('usuarios') },
        { label: 'Roles', target: 'roles_permisos', visible: canView('roles_permisos') },
        { label: 'Parámetros', target: 'parametros', visible: canView('parametros') },
      ],
    },
    {
      key: 'correo',
      visible: canView('correo'),
      target: 'correo',
      title: 'Correo Institucional',
      subtitle: correo.proveedor,
      metric: correo.alias,
      detail: `Reenvío hacia ${correo.destino} · ${correo.alertasActivas}/3 alertas activas`,
      badgeLabel: correo.activo ? 'Activo' : 'Inactivo',
      badgeTone: correo.activo ? 'emerald' : 'zinc',
      icon: (
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      ),
    },
  ];

  const visibleCards = cards.filter((c) => c.visible);

  const badgeClassFor = (tone: ExecutiveCard['badgeTone']) => {
    switch (tone) {
      case 'emerald':
        return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60';
      case 'amber':
        return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60';
      case 'red':
        return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60';
      default:
        return 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Centro de Comando · Tonwa Gym
            </span>
          </div>
          <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight mt-1">
            Vista Consolidada del Recinto
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            Selecciona cualquier tarjeta para ir directamente al módulo operativo correspondiente.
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
            onClick={cargarResumen}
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

      {/* Executive Action Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {visibleCards.map((card) => {
          const activeQuickLinks = (card.quickLinks ?? []).filter((ql) => ql.visible);
          return (
            <div
              key={card.key}
              role="button"
              tabIndex={0}
              onClick={() => onNavigate(card.target)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigate(card.target);
                }
              }}
              className="group bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-emerald-500/60 dark:hover:border-emerald-500/50 p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 group-hover:bg-emerald-600/10 dark:group-hover:bg-emerald-500/15 border border-zinc-200 dark:border-zinc-700 group-hover:border-emerald-500/30 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors shrink-0">
                    {card.icon}
                  </div>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border tabular-nums ${badgeClassFor(
                      card.badgeTone
                    )}`}
                  >
                    {card.badgeLabel}
                  </span>
                </div>

                <div className="mt-3.5">
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                    {card.title}
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                    {card.subtitle}
                  </p>
                </div>

                <div className="mt-3 text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums truncate">
                  {loading ? '—' : card.metric}
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1 tabular-nums line-clamp-2">
                  {card.detail}
                </p>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 flex-wrap">
                {activeQuickLinks.length > 0 ? (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeQuickLinks.map((ql) => (
                      <button
                        key={ql.target}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onNavigate(ql.target);
                        }}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-600/10 dark:hover:bg-emerald-500/15 text-zinc-700 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-emerald-400 border border-zinc-200 dark:border-zinc-700 transition cursor-pointer"
                      >
                        {ql.label}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    Abrir módulo
                  </span>
                )}
                <svg
                  className="w-4 h-4 text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="5" y1="12" x2="19" y2="12" />
                  <polyline points="12 5 19 12 12 19" />
                </svg>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
