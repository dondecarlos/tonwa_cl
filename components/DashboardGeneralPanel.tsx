'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthUser } from '@/lib/auth';
import { obtenerFechaHoraChile } from '@/lib/chile-time';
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
  totalParticipantes: number;
  bloquesConPublico: number;
  bloquesSinPublico: number;
  actividadesCanchasSalas: number;
}

interface ActividadHoyState {
  horaChile: string;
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
    resumenObj.totalParticipantesHoy;
  const bloquesConPublicoRaw =
    resumenObj.bloques_con_publico ?? resumenObj.bloquesConPublico;
  const bloquesSinPublicoRaw =
    resumenObj.bloques_sin_publico ?? resumenObj.bloquesSinPublico;
  const actividadesCanchasRaw =
    resumenObj.actividades_canchas_salas ??
    resumenObj.actividadesCanchasSalas ??
    resumenObj.total_canchas_salas ??
    resumenObj.totalCanchasSalas;

  return {
    horaChile,
    bloquesMaquinas,
    canchasSalas,
    resumen: {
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
  const [actividadFiltro, setActividadFiltro] = useState<ActividadFiltro>('todos');
  const [actividadHoy, setActividadHoy] = useState<ActividadHoyState>(() => ({
    horaChile: obtenerFechaHoraChile().hora,
    bloquesMaquinas: [],
    canchasSalas: [],
    resumen: {
      totalParticipantes: 0,
      bloquesConPublico: 0,
      bloquesSinPublico: 0,
      actividadesCanchasSalas: 0,
    },
    disponible: false,
  }));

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

    const [statsRes, reservasRes, monitoreoRes, correoRes, actividadHoyRes] =
      await Promise.allSettled([
        fetchJsonWithFallback('/api/dashboard-stats'),
        fetchJsonWithFallback('/api/reservas-espacios'),
        fetchJsonWithFallback('/api/monitoreo-diario'),
        fetchJsonWithFallback('/api/correo-estado'),
        fetchJsonWithFallback('/api/actividad-hoy'),
      ]);

    return { today, statsRes, reservasRes, monitoreoRes, correoRes, actividadHoyRes };
  }, []);

  const applyResumenData = useCallback(
    ({
      today,
      statsRes,
      reservasRes,
      monitoreoRes,
      correoRes,
      actividadHoyRes,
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

      if (actividadHoyRes.status === 'fulfilled' && actividadHoyRes.value) {
        setActividadHoy(parseActividadHoyPayload(actividadHoyRes.value));
      } else {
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

      {/* Actividad de Hoy por Horario (Hora Chile) */}
      <section
        aria-label="Actividad de Hoy por Horario"
        className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 space-y-5"
      >
        {/* Encabezado, filtros y resumen compacto */}
        <div className="flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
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
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  Actividad de Hoy por Horario
                </h3>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
                Desde las 07:00 hasta las {actividadHoy.horaChile} hrs (Chile) · Sala de Máquinas, Vóleibol y Salas
              </p>
            </div>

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
          </div>

          {/* Resumen compacto */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Total participantes hoy
              </p>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {loading && !actividadHoy.disponible ? '—' : actividadHoy.resumen.totalParticipantes}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Bloques con público
              </p>
              <p className="text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums mt-0.5">
                {loading && !actividadHoy.disponible ? '—' : actividadHoy.resumen.bloquesConPublico}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Bloques sin público (0)
              </p>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {loading && !actividadHoy.disponible ? '—' : actividadHoy.resumen.bloquesSinPublico}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 px-3.5 py-2.5">
              <p className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                Actividades en Canchas/Salas
              </p>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {loading && !actividadHoy.disponible
                  ? '—'
                  : actividadHoy.resumen.actividadesCanchasSalas}
              </p>
            </div>
          </div>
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
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Sala de Máquinas
                </h4>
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
                <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Canchas y Salas (Vóleibol, Salas, Clases)
                </h4>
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
                          <h5 className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
                            {act.espacio}
                          </h5>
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
    </div>
  );
}
