'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Sidebar, { type CarlosView, type NavSection } from './Sidebar';
import { InventarioEndpointsPanel, TipografiaEstilosPanel } from './carlos/CarlosPanels';
import UsuariosPanel from './UsuariosPanel';
import ParametrosPanel from './ParametrosPanel';
import QuickEntryModal from './QuickEntryModal';
import DashboardStatsPanel from './DashboardStatsPanel';
import CalendarioPanel from './CalendarioPanel';
import CalendarioModularPanel from './CalendarioModularPanel';
import EspaciosPanel from './EspaciosPanel';
import ReservasPanel from './ReservasPanel';
import ReportesPanel from './ReportesPanel';
import MonitoreoPanel from './MonitoreoPanel';
import TurnosLaboralesPanel from './TurnosLaboralesPanel';
import MantenimientoPanel from './MantenimientoPanel';
import InventarioPanel from './InventarioPanel';
import TicketeraPanel, { type AreaTicket } from './TicketeraPanel';
import ResponsablesPanel from './ResponsablesPanel';
import BitacoraPanel from './BitacoraPanel';
import DashboardGeneralPanel from './DashboardGeneralPanel';
import ActividadHoyPanel from './ActividadHoyPanel';
import RolesPermisosPanel from './RolesPermisosPanel';
import CorreoPanel from './CorreoPanel';
import GuiaUsoPanel from './GuiaUsoPanel';
import SalasAsistenciaDashboard from './SalasAsistenciaDashboard';
import MantenedorIngresosPanel from './MantenedorIngresosPanel';
import MantenedorRegistrosPanel from './MantenedorRegistrosPanel';
import type { AuthUser } from '@/lib/auth';
import { horaAMinutos, obtenerFechaHoraChile } from '@/lib/chile-time';
import {
  ALL_MODULES,
  getDefaultPermisosPorRol,
  normalizePermisosResponse,
  SECTION_TITLES,
  type MatrizPermisos,
  type PermisosPorModulo,
} from '@/lib/permisos';

interface DashboardPageProps {
  user: AuthUser;
  onLogout: () => void;
}

interface AlumnoInfo {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  estado: string;
}

interface AsistenciaRow {
  id: number;
  alumnoId: number;
  turnoId: number;
  estado: 'presente' | 'ausente' | 'retirado' | 'cancelado';
  entrada: string | null;
  salida: string | null;
  notas: string | null;
  alumno: AlumnoInfo;
}

interface TurnoInfo {
  id: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  presente: number;
  maximo: number;
  estado: 'abierto' | 'lleno' | 'cerrado';
  horaLimiteIngreso?: string | null;
  ingresoCerrado?: boolean;
  siguienteTurno?: { horaInicio: string; horaFin: string; habilitadoDesde: string } | null;
  siguienteTurnoDisponible?: boolean;
}

interface DiaEspecialInfo {
  id: number;
  fecha: string;
  tipo: 'mantenimiento' | 'cerrado' | 'feriado' | 'actividad';
  jornada?: 'dia_completo' | 'manana' | 'tarde';
  motivo: string;
}

interface EspacioSelectorInfo {
  id: number;
  nombre: string;
  activo?: number;
  tipo?: string | null;
  capacidad_default?: number | null;
  nivel_piso?: string | number | null;
  estado_operativo?: string | null;
  motivo_estado?: string | null;
  es_multiproposito?: number | null;
  actividades_permitidas?: string | string[] | null;
  aplica_colacion?: number | null;
  colacion_inicio?: string | null;
  colacion_fin?: string | null;
}

type EstadoOperativoKey = 'operativo' | 'mantencion' | 'fuera_servicio';

const ESTADO_OPERATIVO_BADGE: Record<
  EstadoOperativoKey,
  { label: string; badgeClass: string; dotClass: string }
> = {
  operativo: {
    label: 'Operativo',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  },
  mantencion: {
    label: 'En Mantención',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
    dotClass: 'bg-amber-500',
  },
  fuera_servicio: {
    label: 'Fuera de Servicio',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
    dotClass: 'bg-red-500',
  },
};

function normalizeEstadoOperativo(raw?: string | null): EstadoOperativoKey {
  const clean = (raw ?? 'operativo').trim().toLowerCase();
  if (clean.includes('mantenc') || clean === 'mantenimiento' || clean === 'en_mantencion') {
    return 'mantencion';
  }
  if (clean.includes('fuera') || clean === 'cerrado' || clean === 'inactivo') {
    return 'fuera_servicio';
  }
  return 'operativo';
}

function parseActividadesPermitidas(raw?: string | string[] | null): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  const trimmed = raw.trim();
  if (!trimmed) return [];
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      // Fallback to delimited split
    }
  }
  return trimmed
    .split(/[,;|]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

const TICKET_AREA_BY_SECTION: Partial<Record<NavSection, 'todas' | AreaTicket>> = {
  tickets_general: 'todas',
  tickets_inventario: 'inventario',
  tickets_aseo: 'aseo',
  tickets_seguridad: 'seguridad',
  tickets_mantenimiento: 'mantenimiento',
  tickets_profesores: 'profesores',
  tickets_administrativo: 'administrativo',
  tickets_comunicados: 'comunicados',
  tickets_objetos_perdidos: 'objetos_perdidos',
};

const JORNADA_LABELS: Record<'dia_completo' | 'manana' | 'tarde', string> = {
  dia_completo: 'Día completo',
  manana: 'Medio día · AM',
  tarde: 'Medio día · PM',
};

const DIA_ESPECIAL_STYLES: Record<
  DiaEspecialInfo['tipo'],
  { label: string; containerClass: string }
> = {
  mantenimiento: {
    label: 'Mantenimiento',
    containerClass:
      'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200',
  },
  cerrado: {
    label: 'No se abre (Cerrado)',
    containerClass:
      'bg-red-50/70 dark:bg-red-950/30 border-red-200 dark:border-red-900/60 text-red-900 dark:text-red-200',
  },
  feriado: {
    label: 'Feriado',
    containerClass:
      'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-200',
  },
  actividad: {
    label: 'Actividad Especial',
    containerClass:
      'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200',
  },
};

function DiaEspecialIcon({ tipo }: { tipo: DiaEspecialInfo['tipo'] }): ReactNode {
  switch (tipo) {
    case 'mantenimiento':
      return (
        <svg className="w-4 h-4 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
        </svg>
      );
    case 'cerrado':
      return (
        <svg className="w-4 h-4 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
        </svg>
      );
    case 'feriado':
      return (
        <svg className="w-4 h-4 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      );
    case 'actividad':
      return (
        <svg className="w-4 h-4 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
  }
}

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFechaActualLarga(): string {
  const formatted = new Date().toLocaleDateString('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatHora(iso: string | null): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (!trimmed) return '—';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return trimmed;
  return d.toLocaleTimeString('es-CL', {
    timeZone: 'America/Santiago',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function toDatetimeLocal(iso: string | null, fallbackFecha?: string): string {
  if (!iso) return '';
  const trimmed = iso.trim();
  if (!trimmed) return '';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    const fechaBase = fallbackFecha && /^\d{4}-\d{2}-\d{2}$/.test(fallbackFecha)
      ? fallbackFecha
      : obtenerFechaHoraChile().fecha;
    return `${fechaBase}T${trimmed.slice(0, 5)}`;
  }
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const [permisos, setPermisos] = useState<PermisosPorModulo>(() =>
    getDefaultPermisosPorRol(user.rol)
  );
  const canViewSection = useCallback(
    (section: NavSection) => Boolean(permisos[section]?.puede_ver),
    [permisos]
  );
  const canEditSection = useCallback(
    (section: NavSection) => Boolean(permisos[section]?.puede_ver && permisos[section]?.puede_editar),
    [permisos]
  );
  const canManageAttendance = canEditSection('asistencia');
  const canManageUsers = canViewSection('usuarios') || user.rol === 'administrador';

  const [activeSection, setActiveSection] = useState<NavSection>(
    user.rol === 'digitador' || user.rol === 'administrador' ? 'asistencia' : 'salas_en_vivo'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [carlosView, setCarlosView] = useState<CarlosView | null>(null);
  const [globalRefreshKey, setGlobalRefreshKey] = useState(0);

  useEffect(() => {
    let active = true;
    const cargarPermisos = async () => {
      try {
        const res = await fetch('/api/roles-permisos', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          const { rolPermisos } = normalizePermisosResponse(data, user.rol);
          setPermisos(rolPermisos);
        }
      } catch {
        // Mantener fallback razonable por rol
      }
    };
    cargarPermisos();
    const onFocus = () => void cargarPermisos();
    window.addEventListener('focus', onFocus);
    const interval = setInterval(() => void cargarPermisos(), 15000);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [user.rol]);

  const effectiveActiveSection = useMemo<NavSection>(() => {
    if (permisos[activeSection]?.puede_ver) return activeSection;
    const preferredOrder: NavSection[] = ['asistencia', 'salas_en_vivo', 'dashboard_general', ...ALL_MODULES];
    return preferredOrder.find((mod) => permisos[mod]?.puede_ver) ?? activeSection;
  }, [activeSection, permisos]);

  // Sorting for Attendance table
  type AttendanceSortKey = 'rut' | 'nombre' | 'edad' | 'entrada' | 'salida' | 'estado';
  const [attSortKey, setAttSortKey] = useState<AttendanceSortKey>('entrada');
  const [attSortDir, setAttSortDir] = useState<'asc' | 'desc'>('desc');

  const [shiftCountdown, setShiftCountdown] = useState({
    mins: 0,
    label: '00:00',
    nextShift: '--:--',
  });

  const [asistencias, setAsistencias] = useState<AsistenciaRow[]>([]);
  const [sinTurnosDisponibles, setSinTurnosDisponibles] = useState(false);
  const [exitingId, setExitingId] = useState<number | null>(null);
  const [turno, setTurno] = useState<TurnoInfo>({
    id: 1,
    fecha: new Date().toISOString().slice(0, 10),
    horaInicio: '07:00',
    horaFin: '08:00',
    presente: 0,
    maximo: 25,
    estado: 'abierto',
  });
  const duracionTurnoMin = Math.max(
    0,
    horaAMinutos(turno.horaFin) - horaAMinutos(turno.horaInicio)
  );

  useEffect(() => {
    const actualizarCuentaRegresiva = () => {
      const ahoraChile = obtenerFechaHoraChile();
      const segundosRestantes = Math.max(
        0,
        (horaAMinutos(turno.horaFin) - ahoraChile.minutosDelDia) * 60 - Number(ahoraChile.segundos)
      );
      const minutos = Math.floor(segundosRestantes / 60);
      setShiftCountdown({
        mins: minutos,
        label: `${String(minutos).padStart(2, '0')}:${String(segundosRestantes % 60).padStart(2, '0')}`,
        nextShift: turno.horaFin,
      });
    };

    actualizarCuentaRegresiva();
    const interval = setInterval(actualizarCuentaRegresiva, 1000);
    return () => clearInterval(interval);
  }, [turno.horaFin]);
  const [loadingData, setLoadingData] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);
  const [diaEspecialHoy, setDiaEspecialHoy] = useState<DiaEspecialInfo | null>(null);
  const fechaActualTexto = formatFechaActualLarga();

  // Selector de Espacio & Actividad
  const [espacios, setEspacios] = useState<EspacioSelectorInfo[]>([]);
  const [loadingEspacios, setLoadingEspacios] = useState(true);
  const [selectedEspacioId, setSelectedEspacioId] = useState<number | ''>('');
  const [selectedActividad, setSelectedActividad] = useState<string>('');

  // Modal de Ingreso Rápido (RF-2 + RF-6)
  const [quickEntryOpen, setQuickEntryOpen] = useState(false);
  const [quickEntryTargetTurno, setQuickEntryTargetTurno] = useState<TurnoInfo | null>(null);
  const [quickEntryTurnoInicio, setQuickEntryTurnoInicio] = useState('');
  const [loadingSiguienteTurno, setLoadingSiguienteTurno] = useState(false);

  // Modal de edición (RF-4 + RF-5)
  const [editing, setEditing] = useState<AsistenciaRow | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editEdad, setEditEdad] = useState('');
  const [editEntrada, setEditEntrada] = useState('');
  const [editSalida, setEditSalida] = useState('');
  const [editEstado, setEditEstado] = useState<AsistenciaRow['estado']>('presente');
  const [editNotas, setEditNotas] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const asistentesFetchSeqRef = useRef(0);
  const shouldPollAttendance =
    effectiveActiveSection === 'asistencia' ||
    effectiveActiveSection === 'dashboard_general' ||
    effectiveActiveSection === 'kpis' ||
    quickEntryOpen;

  const cargarAsistentes = useCallback(
    async (horaTurno = '', espacioIdOverride?: number | string | null) => {
      const seq = ++asistentesFetchSeqRef.current;
      try {
        const espId =
          espacioIdOverride !== undefined && espacioIdOverride !== null
            ? espacioIdOverride
            : selectedEspacioId;
        const params = new URLSearchParams();
        if (horaTurno) {
          params.set('turno', horaTurno);
        }
        if (espId !== '' && espId !== undefined && espId !== null) {
          params.set('espacioId', String(espId));
        }
        const query = params.toString();
        const url = query ? `/api/asistentes?${query}` : '/api/asistentes';
        const res = await fetch(url, {
          cache: 'no-store',
        });
        if (!res.ok || seq !== asistentesFetchSeqRef.current) return;
        const data = await res.json();
        if (seq !== asistentesFetchSeqRef.current) return;
        const sinTurnos = Boolean(data.sinTurnosDisponibles || !data.turno);
        setSinTurnosDisponibles(sinTurnos);
        if (data.turno) {
          setTurno(data.turno);
        } else if (sinTurnos) {
          setTurno((prev) => ({
            ...prev,
            presente: 0,
            estado: 'cerrado',
            ingresoCerrado: true,
            siguienteTurno: null,
            siguienteTurnoDisponible: false,
          }));
        }
        if (Array.isArray(data.asistencias)) setAsistencias(data.asistencias);
      } catch {
        // keep previous state on transient network error
      } finally {
        if (seq === asistentesFetchSeqRef.current) {
          setLoadingData(false);
        }
      }
    },
    [selectedEspacioId]
  );

  const cargarTurnoParaIngreso = useCallback(
    async (horaTurno: string, espacioIdOverride?: number | string | null) => {
      const params = new URLSearchParams({ turno: horaTurno });
      const espacioId = espacioIdOverride ?? selectedEspacioId;
      if (espacioId !== '') params.set('espacioId', String(espacioId));
      const res = await fetch(`/api/asistentes?${params.toString()}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.turno) {
        throw new Error(data.error || 'No se pudo cargar el siguiente turno.');
      }
      return data.turno as TurnoInfo;
    },
    [selectedEspacioId]
  );

  const abrirIngresoSiguienteTurno = useCallback(async () => {
    const siguiente = turno.siguienteTurno;
    if (!siguiente || !turno.siguienteTurnoDisponible) return;

    setLoadingSiguienteTurno(true);
    setFeedback(null);
    try {
      const turnoSiguiente = await cargarTurnoParaIngreso(siguiente.horaInicio);
      setQuickEntryTargetTurno(turnoSiguiente);
      setQuickEntryTurnoInicio(siguiente.horaInicio);
      setQuickEntryOpen(true);
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error instanceof Error ? error.message : 'No se pudo cargar el siguiente turno.',
      });
    } finally {
      setLoadingSiguienteTurno(false);
    }
  }, [cargarTurnoParaIngreso, turno.siguienteTurno, turno.siguienteTurnoDisponible]);

  useEffect(() => {
    if (!shouldPollAttendance) return;

    let active = true;
    const syncAsistentes = async () => {
      if (!active || document.hidden) return;
      await cargarAsistentes('', selectedEspacioId);
    };
    const onVisibilityChange = () => {
      if (!document.hidden && active) {
        void syncAsistentes();
      }
    };
    void syncAsistentes();
    const interval = setInterval(() => {
      void syncAsistentes();
    }, 5000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [cargarAsistentes, selectedEspacioId, shouldPollAttendance]);

  useEffect(() => {
    let active = true;
    const cargarDiaEspecialHoy = async () => {
      try {
        const res = await fetch(`/api/dias-especiales?fecha=${encodeURIComponent(getTodayYMD())}`, {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = await res.json();
        if (active) {
          setDiaEspecialHoy(data.hoy ?? null);
        }
      } catch {
        // ignore transient error
      }
    };
    cargarDiaEspecialHoy();
    return () => {
      active = false;
    };
  }, [effectiveActiveSection]);

  useEffect(() => {
    let active = true;
    const cargarEspacios = async () => {
      try {
        const res = await fetch('/api/espacios', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        const lista: EspacioSelectorInfo[] = Array.isArray(data?.espacios) ? data.espacios : [];
        if (!active) return;
        setEspacios(lista);
        if (lista.length > 0) {
          const preferred =
            lista.find((esp) => {
              const name = esp.nombre.toLowerCase();
              return (
                (name.includes('sala de máquinas') || name.includes('sala de maquinas')) &&
                normalizeEstadoOperativo(esp.estado_operativo) === 'operativo'
              );
            }) ??
            lista.find((esp) => {
              const name = esp.nombre.toLowerCase();
              return name.includes('sala de máquinas') || name.includes('sala de maquinas');
            }) ??
            lista.find((esp) => normalizeEstadoOperativo(esp.estado_operativo) === 'operativo') ??
            lista[0];
          setSelectedEspacioId((cur) => (cur === '' ? preferred.id : cur));
        }
      } catch {
        // ignore transient error
      } finally {
        if (active) setLoadingEspacios(false);
      }
    };
    void cargarEspacios();
    return () => {
      active = false;
    };
  }, [effectiveActiveSection]);

  const selectedEspacio = useMemo(
    () => espacios.find((esp) => esp.id === selectedEspacioId) ?? null,
    [espacios, selectedEspacioId]
  );

  const espaciosParaQuickEntry = useMemo(
    () =>
      espacios.map((esp) => ({
        id: esp.id,
        nombre: esp.nombre,
        activo: esp.activo,
        tipo: esp.tipo ?? null,
        nivel_piso: esp.nivel_piso != null ? String(esp.nivel_piso) : null,
        estado_operativo: esp.estado_operativo ?? null,
        motivo_estado: esp.motivo_estado ?? null,
        aplica_colacion: esp.aplica_colacion ?? null,
        colacion_inicio: esp.colacion_inicio ?? null,
        colacion_fin: esp.colacion_fin ?? null,
      })),
    [espacios]
  );

  const actividadesPermitidas = useMemo(() => {
    if (!selectedEspacio || selectedEspacio.es_multiproposito !== 1) return [];
    return parseActividadesPermitidas(selectedEspacio.actividades_permitidas);
  }, [selectedEspacio]);

  useEffect(() => {
    if (actividadesPermitidas.length === 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Keep the selected activity within the current allow-list.
      setSelectedActividad('');
      return;
    }
    setSelectedActividad((cur) =>
      cur && actividadesPermitidas.includes(cur) ? cur : actividadesPermitidas[0]
    );
  }, [actividadesPermitidas]);

  // Atajo de teclado global (F2 o Alt+N) para abrir Ingreso Rápido
  useEffect(() => {
    if (!canManageAttendance) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping || editing) return;

      if (e.key === 'F2' || (e.altKey && e.key.toLowerCase() === 'n')) {
        e.preventDefault();
        const turnoCerradoActual = Boolean(turno.ingresoCerrado || turno.estado === 'cerrado');
        const puedeAbrir = !turnoCerradoActual || Boolean(turno.siguienteTurnoDisponible);
        if (!puedeAbrir || loadingSiguienteTurno) return;
        if (turnoCerradoActual && turno.siguienteTurnoDisponible) {
          void abrirIngresoSiguienteTurno();
          return;
        }
        setQuickEntryTargetTurno(null);
        setQuickEntryTurnoInicio('');
        setQuickEntryOpen(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    abrirIngresoSiguienteTurno,
    canManageAttendance,
    editing,
    loadingSiguienteTurno,
    turno.estado,
    turno.ingresoCerrado,
    turno.siguienteTurnoDisponible,
  ]);

  const abrirModalEditar = (row: AsistenciaRow) => {
    if (!canManageAttendance) return;
    setEditing(row);
    setEditNombre(row.alumno.nombre);
    setEditEdad(String(row.alumno.edad));
    setEditEntrada(toDatetimeLocal(row.entrada, turno.fecha));
    setEditSalida(toDatetimeLocal(row.salida, turno.fecha));
    setEditEstado(row.estado);
    setEditNotas(row.notas ?? '');
    setEditError(null);
  };

  const handleGuardarEdicion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !canManageAttendance) return;

    const nombreTrimmed = editNombre.trim();
    if (!nombreTrimmed) {
      setEditError('El nombre completo no puede estar vacío');
      return;
    }

    const edadNum = Number(editEdad);
    if (!editEdad.trim() || !Number.isInteger(edadNum) || edadNum <= 15 || edadNum > 120) {
      setEditError('La edad debe ser un entero mayor a 15 años');
      return;
    }

    setSavingEdit(true);
    setEditError(null);
    setFeedback(null);

    try {
      const res = await fetch(`/api/asistentes/${editing.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombreTrimmed,
          edad: edadNum,
          entrada: editEntrada ? new Date(editEntrada).toISOString() : null,
          salida: editSalida ? new Date(editSalida).toISOString() : null,
          estado: editEstado,
          notas: editNotas,
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        const msg = data.error || 'Error al actualizar asistencia';
        setEditError(msg);
        setFeedback({ type: 'error', message: msg });
        setSavingEdit(false);
        return;
      }

      setEditing(null);
      setFeedback({ type: 'success', message: 'Asistencia actualizada correctamente' });
      await cargarAsistentes();
    } catch {
      const msg = 'Error de conexión al actualizar asistencia';
      setEditError(msg);
      setFeedback({ type: 'error', message: msg });
    } finally {
      setSavingEdit(false);
    }
  };

  const [deleteTarget, setDeleteTarget] = useState<AsistenciaRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleMarcarSalidaRapida = async (row: AsistenciaRow) => {
    if (!canManageAttendance || exitingId !== null) return;
    const horaSalida = obtenerFechaHoraChile().hora;
    setExitingId(row.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/asistentes/${row.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado: 'retirado',
          salida: horaSalida,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo registrar la salida' });
        return;
      }
      setFeedback({
        type: 'success',
        message: `Salida registrada para ${row.alumno.nombre} a las ${horaSalida}.`,
      });
      await cargarAsistentes();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al registrar la salida' });
    } finally {
      setExitingId(null);
    }
  };

  const handleEliminar = (row: AsistenciaRow) => {
    if (!canManageAttendance) return;
    setDeleteTarget(row);
  };

  const confirmarEliminar = async () => {
    if (!deleteTarget || !canManageAttendance) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/asistentes/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar' });
        return;
      }
      setDeleteTarget(null);
      setFeedback({ type: 'success', message: 'Alumno eliminado de la sala' });
      await cargarAsistentes();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar' });
    } finally {
      setDeleting(false);
    }
  };

  const toggleAttSort = (key: AttendanceSortKey) => {
    if (attSortKey === key) setAttSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setAttSortKey(key);
      setAttSortDir('asc');
    }
  };

  const sortedAsistencias = useMemo(() => {
    return [...asistencias].sort((a, b) => {
      let cmp = 0;
      switch (attSortKey) {
        case 'rut':
          cmp = a.alumno.rut.localeCompare(b.alumno.rut);
          break;
        case 'nombre':
          cmp = a.alumno.nombre.localeCompare(b.alumno.nombre);
          break;
        case 'edad':
          cmp = a.alumno.edad - b.alumno.edad;
          break;
        case 'entrada':
          cmp = (a.entrada ?? '').localeCompare(b.entrada ?? '');
          break;
        case 'salida':
          cmp = (a.salida ?? '').localeCompare(b.salida ?? '');
          break;
        case 'estado':
          cmp = a.estado.localeCompare(b.estado);
          break;
      }
      return attSortDir === 'asc' ? cmp : -cmp;
    });
  }, [asistencias, attSortKey, attSortDir]);

  const cuposUsados = turno.presente;
  const cuposMax =
    selectedEspacio?.capacidad_default && selectedEspacio.capacidad_default > 0
      ? selectedEspacio.capacidad_default
      : turno.maximo;
  const cuposDisponibles = Math.max(0, cuposMax - cuposUsados);
  const lleno = cuposUsados >= cuposMax;
  const ingresoTurnoCerrado = Boolean(turno.ingresoCerrado || turno.estado === 'cerrado');
  const espacioNoOperativo = Boolean(
    selectedEspacio &&
      (selectedEspacio.activo === 0 || normalizeEstadoOperativo(selectedEspacio.estado_operativo) !== 'operativo')
  );
  const ingresoBloqueado = ingresoTurnoCerrado || espacioNoOperativo;
  const motivoCierreSala = selectedEspacio?.activo === 0
    ? 'Inactiva'
    : selectedEspacio
      ? ESTADO_OPERATIVO_BADGE[normalizeEstadoOperativo(selectedEspacio.estado_operativo)].label
      : 'Fuera de servicio';
  const occupancyPct = Math.min(100, cuposMax > 0 ? Math.round((cuposUsados / cuposMax) * 100) : 0);
  const showManagementControls = effectiveActiveSection === 'asistencia' && canManageAttendance;
  const { fecha: hoyChile, hora: horaChile } = obtenerFechaHoraChile();
  const turnoActualFinalizado =
    Boolean(turno.fecha) &&
    (turno.fecha < hoyChile ||
      (turno.fecha === hoyChile && Boolean(turno.horaFin) && turno.horaFin <= horaChile));

  const CARLOS_TITLES: Record<CarlosView, string> = { endpoints: 'Inventario de endpoints', tipografia: 'Tipografía y Estilos' };
  const sectionTitle = carlosView ? CARLOS_TITLES[carlosView] : (SECTION_TITLES[effectiveActiveSection] ?? 'Cupos en Curso');

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <Sidebar
        user={user}
        activeSection={effectiveActiveSection}
        onSelectSection={(section) => {
          setCarlosView(null);
          setActiveSection(section);
        }}
        carlosView={carlosView}
        onSelectCarlos={(view) => setCarlosView(view)}
        onLogout={onLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        desktopHidden={sidebarHidden}
        onToggleDesktop={() => setSidebarHidden((v) => !v)}
        permisos={permisos}
      />

      {/* Content wrapper shifted right on desktop */}
      <div className={`${sidebarHidden ? 'lg:pl-16 ' : 'lg:pl-60 '}transition-[padding] duration-200 ease-out flex flex-col min-h-screen min-w-0`}>
        {/* Top Bar */}
        <header className="bg-white/90 dark:bg-zinc-900/90 border-b border-zinc-200 dark:border-zinc-800 backdrop-blur-xs sticky top-0 z-20">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Abrir menú"
                className="lg:hidden p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 transition"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => setSidebarHidden((v) => !v)}
                aria-label={sidebarHidden ? 'Mostrar menú lateral' : 'Ocultar menú lateral'}
                title={sidebarHidden ? 'Mostrar menú lateral' : 'Ocultar menú lateral'}
                className="hidden lg:inline-flex p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0 transition cursor-pointer"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="3" width="18" height="18" rx="2" />
                  <line x1="9" y1="3" x2="9" y2="21" />
                </svg>
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
                    {sectionTitle}
                  </h1>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-medium tabular-nums shrink-0">
                    <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                      <line x1="16" y1="2" x2="16" y2="6" />
                      <line x1="8" y1="2" x2="8" y2="6" />
                      <line x1="3" y1="10" x2="21" y2="10" />
                    </svg>
                    <span>{fechaActualTexto}</span>
                  </span>
                </div>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs flex items-center gap-1.5 flex-wrap tabular-nums mt-0.5">
                  <span>Turno {turno.horaInicio}–{turno.horaFin}</span>
                  <span className="text-zinc-300 dark:text-zinc-700">·</span>
                  <span>Cupos {cuposUsados}/{cuposMax}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setGlobalRefreshKey((prev) => prev + 1);
                  void cargarAsistentes();
                }}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-medium text-xs sm:text-sm transition shrink-0 cursor-pointer"
                title="Actualizar datos"
              >
                <svg className="w-4 h-4 shrink-0 text-zinc-600 dark:text-zinc-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
                <span>Actualizar</span>
              </button>

              {canManageAttendance && (() => {
                const puedeAbrirIngresoRapido =
                  !ingresoTurnoCerrado || Boolean(turno.siguienteTurnoDisponible);
                const tituloIngresoRapido = !puedeAbrirIngresoRapido
                  ? turno.siguienteTurno?.habilitadoDesde
                    ? `Se habilita a las ${turno.siguienteTurno.habilitadoDesde} (15 min antes del próximo turno)`
                    : 'Sin turnos disponibles para ingreso'
                  : ingresoTurnoCerrado && turno.siguienteTurnoDisponible
                    ? `Abrir Ingreso Rápido para próximo turno ${turno.siguienteTurno?.horaInicio ?? ''} (F2 o Alt+N)`
                    : 'Abrir Ingreso Rápido (F2 o Alt+N)';

                return (
                  <button
                    type="button"
                    disabled={!puedeAbrirIngresoRapido || loadingSiguienteTurno}
                    onClick={() => {
                      if (ingresoTurnoCerrado && turno.siguienteTurnoDisponible) {
                        void abrirIngresoSiguienteTurno();
                        return;
                      }
                      setQuickEntryTargetTurno(null);
                      setQuickEntryTurnoInicio('');
                      setQuickEntryOpen(true);
                    }}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-medium text-xs sm:text-sm transition shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500"
                    title={tituloIngresoRapido}
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                    </svg>
                    <span className="hidden xs:inline sm:inline">Ingreso Rápido</span>
                    <span className="sm:hidden">Ingreso</span>
                    <kbd className="hidden md:inline-block px-1.5 py-0.5 text-[10px] font-mono bg-white/15 rounded">
                      F2
                    </kbd>
                  </button>
                );
              })()}
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
          {diaEspecialHoy && (
            <div
              role="alert"
              className={`px-4 py-3.5 rounded-xl border flex items-start gap-3 ${
                (DIA_ESPECIAL_STYLES[diaEspecialHoy.tipo] ?? DIA_ESPECIAL_STYLES.actividad).containerClass
              }`}
            >
              <DiaEspecialIcon tipo={diaEspecialHoy.tipo} />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold tracking-tight flex flex-wrap items-center gap-2 tabular-nums">
                  <span>
                    Aviso de hoy ({diaEspecialHoy.fecha}):{' '}
                    {(DIA_ESPECIAL_STYLES[diaEspecialHoy.tipo] ?? DIA_ESPECIAL_STYLES.actividad).label}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/70 dark:bg-zinc-950/40 border border-current/20">
                    {JORNADA_LABELS[diaEspecialHoy.jornada ?? 'dia_completo'] ?? 'Día completo'}
                  </span>
                </div>
                <div className="text-xs opacity-90 mt-1">{diaEspecialHoy.motivo}</div>
              </div>
            </div>
          )}

          {carlosView ? (carlosView === 'endpoints' ? <InventarioEndpointsPanel /> : <TipografiaEstilosPanel />) : effectiveActiveSection === 'dashboard_general' && canViewSection('dashboard_general') ? (
            <DashboardGeneralPanel
              user={user}
              onNavigate={(sec) => setActiveSection(sec)}
              currentOccupancy={{
                presentes: cuposUsados,
                maximo: cuposMax,
                turnoInicio: turno.horaInicio,
                turnoFin: turno.horaFin,
              }}
              permisos={permisos}
            />
          ) : effectiveActiveSection === 'actividad_hoy' && canViewSection('actividad_hoy') ? (
            <ActividadHoyPanel />
          ) : effectiveActiveSection === 'kpis' && canViewSection('kpis') ? (
            <DashboardStatsPanel
              currentOccupancy={{ presentes: cuposUsados, maximo: cuposMax }}
              onNavigate={(sec) => setActiveSection(sec)}
            />
          ) : effectiveActiveSection === 'monitoreo' && canViewSection('monitoreo') ? (
            <MonitoreoPanel />
          ) : effectiveActiveSection === 'responsables' &&
            canViewSection('responsables') ? (
            <ResponsablesPanel canEdit={canEditSection('responsables')} />
          ) : effectiveActiveSection === 'turnos_laborales' &&
            canViewSection('turnos_laborales') ? (
            <TurnosLaboralesPanel user={user} />
          ) : effectiveActiveSection === 'mantenimiento' &&
            canViewSection('mantenimiento') ? (
            <MantenimientoPanel canEdit={canEditSection('mantenimiento')} />
          ) : (effectiveActiveSection === 'inventario' ||
              effectiveActiveSection === 'inventario_prestamos' ||
              effectiveActiveSection === 'inventario_trazabilidad') &&
            canViewSection(effectiveActiveSection) ? (
            <InventarioPanel
              user={user}
              canEdit={canEditSection('inventario')}
              initialTab={
                effectiveActiveSection === 'inventario_prestamos'
                  ? 'prestamos'
                  : effectiveActiveSection === 'inventario_trazabilidad'
                    ? 'movimientos'
                    : 'stock'
              }
            />
          ) : TICKET_AREA_BY_SECTION[effectiveActiveSection] &&
            canViewSection(effectiveActiveSection) ? (
            <TicketeraPanel
              key={effectiveActiveSection}
              areaInicial={TICKET_AREA_BY_SECTION[effectiveActiveSection]}
              canManage={canEditSection(effectiveActiveSection)}
            />
          ) : effectiveActiveSection === 'bitacora' &&
            canViewSection('bitacora') ? (
            <BitacoraPanel user={user} />
          ) : effectiveActiveSection === 'calendario' && canViewSection('calendario') ? (
            <CalendarioPanel
              canManage={canEditSection('calendario')}
            />
          ) : effectiveActiveSection === 'calendario_personal' &&
            canViewSection('calendario_personal') ? (
            <CalendarioModularPanel
              key="calendario_personal"
              modulo="personal"
              titulo="Calendario de Personal"
              subtitulo="Programación de turnos, guardias y actividades del equipo"
              etiquetaRecurso="Trabajador"
              canEdit={canEditSection('calendario_personal')}
            />
          ) : effectiveActiveSection === 'calendario_inventario' &&
            canViewSection('calendario_inventario') ? (
            <CalendarioModularPanel
              key="calendario_inventario"
              modulo="inventario"
              titulo="Calendario de Inventario"
              subtitulo="Conteos, entregas, reposiciones y revisiones de stock"
              etiquetaRecurso="Responsable"
              canEdit={canEditSection('calendario_inventario')}
            />
          ) : effectiveActiveSection === 'calendario_mantenimiento' &&
            canViewSection('calendario_mantenimiento') ? (
            <CalendarioModularPanel
              key="calendario_mantenimiento"
              modulo="mantenimiento"
              titulo="Calendario de Mantenimiento"
              subtitulo="Mantenciones preventivas, correctivas y revisiones técnicas"
              etiquetaRecurso="Técnico"
              canEdit={canEditSection('calendario_mantenimiento')}
            />
          ) : effectiveActiveSection === 'espacios' && canViewSection('espacios') ? (
            <EspaciosPanel canEdit={canEditSection('espacios')} mode="list" />
          ) : effectiveActiveSection === 'espacios_nuevo' && canViewSection('espacios_nuevo') ? (
            <EspaciosPanel canEdit={canEditSection('espacios_nuevo')} mode="create" />
          ) : effectiveActiveSection === 'reservas' && canViewSection('reservas') ? (
            <ReservasPanel user={user} canEdit={canEditSection('reservas')} />
          ) : effectiveActiveSection === 'reportes' &&
            canViewSection('reportes') ? (
            <ReportesPanel />
          ) : effectiveActiveSection === 'usuarios' && canViewSection('usuarios') ? (
            <UsuariosPanel />
          ) : effectiveActiveSection === 'roles_permisos' &&
            canViewSection('roles_permisos') ? (
            <RolesPermisosPanel
              onPermisosUpdated={(matriz: MatrizPermisos) => {
                setPermisos(matriz[user.rol]);
              }}
            />
          ) : effectiveActiveSection === 'parametros' &&
            canViewSection('parametros') ? (
            <ParametrosPanel />
          ) : effectiveActiveSection === 'correo' && canViewSection('correo') ? (
            <CorreoPanel
              canEdit={canEditSection('correo')}
            />
          ) : effectiveActiveSection === 'guia_uso' && canViewSection('guia_uso') ? (
            <GuiaUsoPanel />
          ) : effectiveActiveSection === 'salas_en_vivo' && canViewSection('salas_en_vivo') ? (
            <SalasAsistenciaDashboard mode="jornada_actual" refreshKey={globalRefreshKey} />
          ) : effectiveActiveSection === 'resumen_asistencia_hoy' && canViewSection('resumen_asistencia_hoy') ? (
            <SalasAsistenciaDashboard mode="total_hoy" refreshKey={globalRefreshKey} />
          ) : effectiveActiveSection === 'mantenedor_ingresos' && canViewSection('mantenedor_ingresos') ? (
            <MantenedorIngresosPanel
              canEdit={canEditSection('mantenedor_ingresos') || canManageAttendance}
              refreshKey={globalRefreshKey}
            />
          ) : effectiveActiveSection === 'mantenedor_registros' && canViewSection('mantenedor_registros') ? (
            <MantenedorRegistrosPanel
              canEdit={canEditSection('mantenedor_registros') || canManageAttendance}
              refreshKey={globalRefreshKey}
            />
          ) : effectiveActiveSection === 'asistencia' && canViewSection('asistencia') ? (
            <>
              {/* Alertas */}
              {feedback && (
                <div
                  role="alert"
                  className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
                    feedback.type === 'error'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  <span>{feedback.message}</span>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
                  >
                    Cerrar
                  </button>
                </div>
              )}

              {/* Selector de Espacio & Actividad */}
              <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700/80 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2.5 shadow-xs">
                <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                    Espacio
                  </span>

                  {/* Selector compacto en móvil */}
                  <div className="md:hidden flex-1 min-w-[180px]">
                    <select
                      id="selector-espacio-activo"
                      aria-label="Seleccionar espacio activo"
                      value={selectedEspacioId}
                      disabled={loadingEspacios || espacios.length === 0}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setSelectedEspacioId(Number.isNaN(val) ? '' : val);
                      }}
                      className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer disabled:opacity-60"
                    >
                      {loadingEspacios ? (
                        <option value="">Cargando espacios...</option>
                      ) : espacios.length === 0 ? (
                        <option value="">Sin espacios</option>
                      ) : (
                        espacios.map((esp) => {
                          const pisoRaw = esp.nivel_piso != null ? String(esp.nivel_piso).trim() : '';
                          const pisoLabel = pisoRaw
                            ? pisoRaw.toLowerCase().includes('piso')
                              ? pisoRaw
                              : `Piso ${pisoRaw}`
                            : '';
                          return (
                            <option key={esp.id} value={esp.id}>
                              {pisoLabel ? `${esp.nombre} · ${pisoLabel}` : esp.nombre}
                            </option>
                          );
                        })
                      )}
                    </select>
                  </div>

                  {/* Botones rápidos de espacio en tablet/escritorio */}
                  <div
                    role="tablist"
                    aria-label="Seleccionar espacio activo"
                    className="hidden md:flex items-center gap-1.5 overflow-x-auto max-w-full py-0.5"
                  >
                    {loadingEspacios ? (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">
                        Cargando espacios...
                      </span>
                    ) : espacios.length === 0 ? (
                      <span className="text-xs text-zinc-500 dark:text-zinc-400">Sin espacios</span>
                    ) : (
                      espacios.map((esp) => {
                        const isActive = String(esp.id) === String(selectedEspacioId);
                        return (
                          <button
                            key={esp.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => setSelectedEspacioId(esp.id)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer border ${
                              isActive
                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700/80 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {esp.nombre}
                          </button>
                        );
                      })
                    )}
                  </div>

                  {selectedEspacio?.es_multiproposito === 1 && actividadesPermitidas.length > 0 && (
                    <div className="flex items-center gap-2">
                      <label
                        htmlFor="selector-actividad-activa"
                        className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                      >
                        Actividad
                      </label>
                      <select
                        id="selector-actividad-activa"
                        aria-label="Seleccionar actividad activa"
                        value={selectedActividad}
                        onChange={(e) => setSelectedActividad(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                      >
                        {actividadesPermitidas.map((act) => (
                          <option key={act} value={act}>
                            {act}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {selectedEspacio && (
                  <div className="flex flex-wrap items-center gap-2">
                    {(() => {
                      const estadoMeta = selectedEspacio.activo === 0
                        ? { ...ESTADO_OPERATIVO_BADGE.fuera_servicio, label: 'Inactiva' }
                        : ESTADO_OPERATIVO_BADGE[normalizeEstadoOperativo(selectedEspacio.estado_operativo)];
                      return (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border ${estadoMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`} />
                          <span>{estadoMeta.label}</span>
                        </span>
                      );
                    })()}
                    {selectedEspacio.aplica_colacion === 1 && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                        <svg
                          className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400 shrink-0"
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
                        <span>
                          Colación {selectedEspacio.colacion_inicio || '13:00'}–
                          {selectedEspacio.colacion_fin || '14:00'}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* KPIs compactos */}
              <div className="grid grid-cols-2 xl:grid-cols-4 gap-2.5">
                {/* Presentes */}
                <div className={`rounded-xl px-3.5 py-2.5 border shadow-xs ${
                  lleno || espacioNoOperativo
                    ? 'bg-red-50/70 dark:bg-zinc-900 border-red-200 dark:border-red-500/50'
                    : ingresoTurnoCerrado
                      ? 'bg-amber-50/70 dark:bg-zinc-900 border-amber-200 dark:border-amber-500/50'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Presentes
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                      {occupancyPct}%
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-1.5">
                    <span className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
                      {cuposUsados}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      / {cuposMax} cupos
                    </span>
                  </div>
                  <div className="mt-2 w-full bg-zinc-100 dark:bg-zinc-800 rounded-full h-1 overflow-hidden">
                    <div
                      className={`h-1 rounded-full transition-all ${
                        lleno || espacioNoOperativo
                          ? 'bg-red-500'
                          : ingresoTurnoCerrado
                            ? 'bg-amber-500'
                            : 'bg-emerald-600 dark:bg-emerald-500'
                      }`}
                      style={{ width: `${occupancyPct}%` }}
                    />
                  </div>
                </div>

                {/* Cupos */}
                <div className={`rounded-xl px-3.5 py-2.5 border shadow-xs ${
                  lleno || espacioNoOperativo
                    ? 'bg-red-50/70 dark:bg-zinc-900 border-red-200 dark:border-red-500/50'
                    : ingresoBloqueado
                      ? 'bg-amber-50/70 dark:bg-zinc-900 border-amber-200 dark:border-amber-500/50'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 truncate">
                      {lleno ? 'Sala completa' : ingresoBloqueado ? 'Cupos restantes' : 'Cupos libres'}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded border shrink-0 ${
                        lleno || espacioNoOperativo
                          ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                        : ingresoBloqueado
                          ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60'
                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          lleno || espacioNoOperativo
                            ? 'bg-red-500'
                            : ingresoBloqueado
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                        }`}
                      />
                      {espacioNoOperativo
                        ? motivoCierreSala
                        : lleno
                          ? 'Lleno'
                          : ingresoTurnoCerrado
                            ? 'Cerrado'
                            : 'Disponible'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span
                      className={`text-lg sm:text-xl font-semibold tracking-tight tabular-nums ${
                        lleno || espacioNoOperativo
                          ? 'text-red-600 dark:text-red-400'
                          : ingresoBloqueado
                            ? 'text-amber-800 dark:text-amber-300'
                            : 'text-zinc-900 dark:text-zinc-50'
                      }`}
                    >
                      {cuposDisponibles}
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                      {espacioNoOperativo
                        ? 'Sala no operativa'
                        : lleno
                          ? 'Sin cupos'
                          : ingresoTurnoCerrado
                            ? 'Cerrado por horario'
                            : 'Disponibles'}
                    </span>
                  </div>
                </div>

                {/* Turno */}
                <div className={`rounded-xl px-3.5 py-2.5 border shadow-xs ${
                  espacioNoOperativo
                    ? 'bg-red-50/70 dark:bg-zinc-900 border-red-200 dark:border-red-500/50'
                    : ingresoTurnoCerrado
                      ? 'bg-amber-50/70 dark:bg-zinc-900 border-amber-200 dark:border-amber-500/50'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80'
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Turno Actual
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {duracionTurnoMin} min
                    </span>
                  </div>
                  <div className="mt-1 text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
                    {turno.horaInicio}–{turno.horaFin}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
                    {espacioNoOperativo
                      ? `Sala ${motivoCierreSala.toLowerCase()}`
                      : lleno
                        ? 'Cupos llenos'
                        : turno.ingresoCerrado
                          ? turno.horaLimiteIngreso
                            ? `Cerrado desde ${turno.horaLimiteIngreso}`
                            : 'Cerrado por horario'
                          : `Ingreso hasta ${turno.horaLimiteIngreso || '15 min tras inicio'}`}
                  </div>
                </div>

                {/* Próximo turno */}
                <div
                  className={`rounded-xl px-3.5 py-2.5 border shadow-xs flex flex-col justify-between ${
                    turno.siguienteTurnoDisponible
                      ? 'bg-emerald-50/70 dark:bg-zinc-900 border-emerald-200 dark:border-emerald-500/50'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Próximo turno
                    </span>
                    {turno.siguienteTurno && (
                      <span
                        className={`rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                          turno.siguienteTurnoDisponible && !espacioNoOperativo
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : espacioNoOperativo
                              ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-900/60'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        {espacioNoOperativo
                          ? 'Otra sala'
                          : turno.siguienteTurnoDisponible
                            ? 'Disponible'
                            : turno.siguienteTurno.habilitadoDesde}
                      </span>
                    )}
                  </div>
                  {turno.siguienteTurno ? (
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
                        {turno.siguienteTurno.horaInicio}–{turno.siguienteTurno.horaFin}
                      </span>
                      {canManageAttendance && (
                        <button
                          type="button"
                          onClick={() => void abrirIngresoSiguienteTurno()}
                          disabled={!turno.siguienteTurnoDisponible || espacioNoOperativo || loadingSiguienteTurno}
                          title={
                            espacioNoOperativo
                              ? 'Elige una sala operativa para registrar'
                              : turno.siguienteTurnoDisponible
                                ? `Registrar en el turno ${turno.siguienteTurno.horaInicio}–${turno.siguienteTurno.horaFin}`
                                : `Se habilita a las ${turno.siguienteTurno.habilitadoDesde} (15 min antes del inicio del turno)`
                          }
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-500 dark:disabled:bg-zinc-800 dark:disabled:text-zinc-500 shrink-0 cursor-pointer"
                        >
                          {loadingSiguienteTurno
                            ? '…'
                            : !turno.siguienteTurnoDisponible
                              ? `Abre ${turno.siguienteTurno.habilitadoDesde}`
                              : 'Registrar'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Sin más turnos hoy.
                    </p>
                  )}
                </div>
              </div>

              {/* Aviso de jornada sin turnos */}
              {sinTurnosDisponibles && (
                <div
                  role="status"
                  className="bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 rounded-xl px-4 py-3.5 flex items-start gap-3"
                >
                  <svg className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                  <div>
                    <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
                      Jornada sin turnos activos
                    </h3>
                    <p className="text-amber-800/90 dark:text-amber-300/90 text-xs mt-0.5">
                      No hay turnos disponibles en este horario para hoy. Los nuevos ingresos se habilitarán en el próximo bloque operativo.
                    </p>
                  </div>
                </div>
              )}

              {/* Aviso de sala completa */}
              {showManagementControls && lleno && (
                <div
                  role="alert"
                  className="bg-red-50/70 dark:bg-red-950/30 border border-red-200 dark:border-red-900/60 rounded-xl px-4 py-3.5 flex items-start gap-3"
                >
                  <svg className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
                  </svg>
                  <div>
                    <h3 className="text-sm font-semibold text-red-800 dark:text-red-300 tabular-nums">
                      Sala completa ({cuposUsados}/{cuposMax})
                    </h3>
                    <p className="text-red-700/90 dark:text-red-400/90 text-xs mt-0.5 tabular-nums">
                      Se alcanzó el máximo de {cuposMax} alumnos en este turno. Espera a que alguien se retire.
                    </p>
                  </div>
                </div>
              )}

              {/* Cuenta regresiva hasta el fin real del turno (solo si hay turno activo) */}
              {!sinTurnosDisponibles && (
                <div
                  role="status"
                  className={`rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    shiftCountdown.mins < 10
                      ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        shiftCountdown.mins < 10 ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
                      }`}
                    />
                    <span className="font-medium">
                      {shiftCountdown.mins < 10
                        ? `Quedan menos de 10 min para el próximo turno (${shiftCountdown.nextShift}).`
                        : `Turno de ${duracionTurnoMin} min activo · Próximo cambio a las ${shiftCountdown.nextShift}.`}
                    </span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums">
                    Restante: {shiftCountdown.label}
                  </span>
                </div>
              )}

              {/* Tabla de asistencias */}
              <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
                <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
                        Alumnos en Turno {turno.horaInicio}
                      </h2>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-medium tabular-nums">
                        <svg className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                          <line x1="16" y1="2" x2="16" y2="6" />
                          <line x1="8" y1="2" x2="8" y2="6" />
                          <line x1="3" y1="10" x2="21" y2="10" />
                        </svg>
                        <span>{fechaActualTexto}</span>
                      </span>
                    </div>
                    <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5 tabular-nums">
                      {asistencias.length} registros · {cuposUsados} presentes · Actualización automática cada 5s
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px]">
                    <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                      <tr>
                        {(
                          [
                            ['rut', 'RUT'],
                            ['nombre', 'Nombre'],
                            ['edad', 'Edad'],
                            ['entrada', 'Entrada'],
                            ['salida', 'Salida'],
                            ['estado', 'Estado'],
                          ] as [AttendanceSortKey, string][]
                        ).map(([key, label]) => (
                          <th
                            key={key}
                            className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider"
                          >
                            <button
                              type="button"
                              onClick={() => toggleAttSort(key)}
                              className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                            >
                              <span>{label}</span>
                              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                {attSortKey === key ? (attSortDir === 'asc' ? '↑' : '↓') : ''}
                              </span>
                            </button>
                          </th>
                        ))}
                        {showManagementControls && (
                          <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                            Acciones
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {loadingData ? (
                        <tr>
                          <td
                            colSpan={showManagementControls ? 7 : 6}
                            className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                          >
                            Cargando asistencias...
                          </td>
                        </tr>
                      ) : asistencias.length === 0 ? (
                        <tr>
                          <td
                            colSpan={showManagementControls ? 7 : 6}
                            className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                          >
                            No hay alumnos registrados en este turno.
                          </td>
                        </tr>
                      ) : (
                        sortedAsistencias.map((row) => {
                          const salidaHHMM = row.salida ? formatHora(row.salida) : '';
                          const salidaYaOcurrio =
                            Boolean(row.salida) &&
                            (turno.fecha < hoyChile ||
                              (turno.fecha === hoyChile && /^\d{2}:\d{2}$/.test(salidaHHMM) && salidaHHMM <= horaChile));
                          const isPresenteFinalizado =
                            row.estado === 'presente' &&
                            (salidaYaOcurrio || turnoActualFinalizado);
                          const isPresenteActivo =
                            row.estado === 'presente' && !isPresenteFinalizado;
                          const salidaDisplay = isPresenteFinalizado
                            ? formatHora(row.salida || turno.horaFin || null)
                            : row.salida
                              ? formatHora(row.salida)
                              : '—';
                          const estadoLabel = isPresenteFinalizado
                            ? 'Finalizado'
                            : isPresenteActivo
                            ? 'En curso'
                            : row.estado;

                          return (
                          <tr
                            key={row.id}
                            className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors"
                          >
                            <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                              {row.alumno.rut}
                            </td>
                            <td className="px-5 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              <div>{row.alumno.nombre}</div>
                              {row.notas && (
                                <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                                  {row.notas}
                                </div>
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-sm text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                              {row.alumno.edad} años
                            </td>
                            <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {formatHora(row.entrada)}
                            </td>
                            <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                              {isPresenteActivo ? (
                                <span
                                  title={`Finaliza automáticamente a las ${turno.horaFin || shiftCountdown.nextShift}`}
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums border ${
                                    shiftCountdown.mins < 15
                                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60'
                                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                      shiftCountdown.mins < 15 ? 'bg-amber-500' : 'bg-emerald-500'
                                    }`}
                                  />
                                  {shiftCountdown.label}
                                </span>
                              ) : (
                                salidaDisplay
                              )}
                            </td>
                            <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${
                                  isPresenteActivo
                                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isPresenteActivo ? 'bg-emerald-500' : 'bg-zinc-400 dark:bg-zinc-500'
                                  }`}
                                />
                                {estadoLabel}
                              </span>
                            </td>
                            {showManagementControls && (
                              <td className="px-5 py-3.5 text-sm text-right whitespace-nowrap space-x-1.5">
                                {isPresenteActivo && (
                                  <button
                                    type="button"
                                    disabled={exitingId !== null}
                                    onClick={() => void handleMarcarSalidaRapida(row)}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 font-medium text-xs transition cursor-pointer disabled:opacity-50"
                                  >
                                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                      <polyline points="16 17 21 12 16 7" />
                                      <line x1="21" y1="12" x2="9" y2="12" />
                                    </svg>
                                    <span>{exitingId === row.id ? 'Saliendo...' : 'Salida'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => abrirModalEditar(row)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium text-xs transition cursor-pointer"
                                >
                                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                  </svg>
                                  <span>Editar</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEliminar(row)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 font-medium text-xs transition cursor-pointer"
                                >
                                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                                    <polyline points="3 6 5 6 21 6" />
                                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                  </svg>
                                  <span>Eliminar</span>
                                </button>
                              </td>
                            )}
                          </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                Acceso restringido por perfil
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tu rol actual no tiene permiso para visualizar esta sección. Solicita acceso a un administrador en Roles y Permisos.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Modal de Ingreso Rápido */}
      {canManageAttendance && (
        <QuickEntryModal
          isOpen={quickEntryOpen}
          onClose={() => {
            setQuickEntryOpen(false);
            setQuickEntryTargetTurno(null);
            setQuickEntryTurnoInicio('');
          }}
          turno={{ ...(quickEntryTargetTurno ?? turno), maximo: quickEntryTargetTurno?.maximo ?? cuposMax }}
          turnoSeleccionado={quickEntryTurnoInicio}
          onRegistered={async (espacioId) => {
            await cargarAsistentes('', espacioId);
            if (quickEntryTurnoInicio) {
              try {
                setQuickEntryTargetTurno(
                  await cargarTurnoParaIngreso(quickEntryTurnoInicio, espacioId)
                );
              } catch {
                // El registro ya fue guardado; se conserva el contador actual si falla el refresco.
              }
            }
          }}
          espacioNombre={selectedEspacio?.nombre}
          actividadNombre={selectedActividad || undefined}
          espacios={espaciosParaQuickEntry}
          selectedEspacioId={selectedEspacioId === '' ? '' : String(selectedEspacioId)}
          onSelectEspacio={(id) => {
            const parsed = Number(id);
            const nextEspacioId = id === '' || Number.isNaN(parsed) ? '' : parsed;
            setSelectedEspacioId(nextEspacioId);
            if (quickEntryTurnoInicio) {
              void cargarTurnoParaIngreso(quickEntryTurnoInicio, nextEspacioId)
                .then(setQuickEntryTargetTurno)
                .catch(() => {});
            }
          }}
        />
      )}

      {/* Modal de Confirmación de Eliminación */}
      {deleteTarget && canManageAttendance && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-delete-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-sm p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3 id="modal-delete-title" className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  ¿Eliminar de la sala?
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  Se eliminará a <strong className="text-zinc-900 dark:text-zinc-100">{deleteTarget.alumno.nombre}</strong>{' '}
                  <span className="font-mono tabular-nums">({deleteTarget.alumno.rut})</span> del turno actual.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmarEliminar}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Edición */}
      {editing && canManageAttendance && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-edit-title"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 id="modal-edit-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Editar Asistencia — {editing.alumno.nombre}
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
              RUT: {editing.alumno.rut}
            </p>

            <form onSubmit={handleGuardarEdicion} className="mt-5 space-y-4">
              {editError && (
                <div
                  role="alert"
                  className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium"
                >
                  {editError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="edit-nombre-input"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Nombre completo
                  </label>
                  <input
                    id="edit-nombre-input"
                    type="text"
                    required
                    value={editNombre}
                    onChange={(e) => setEditNombre(e.target.value)}
                    placeholder="Nombre completo"
                    className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-edad-input"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Edad
                  </label>
                  <input
                    id="edit-edad-input"
                    type="number"
                    required
                    min={16}
                    max={120}
                    value={editEdad}
                    onChange={(e) => setEditEdad(e.target.value)}
                    placeholder="22"
                    className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Hora de Entrada
                </label>
                <input
                  type="datetime-local"
                  value={editEntrada}
                  onChange={(e) => setEditEntrada(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Hora de Salida
                  </label>
                  {editing.estado === 'presente' && !editing.salida && !turnoActualFinalizado && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditSalida(toDatetimeLocal(new Date().toISOString()));
                        setEditEstado('retirado');
                      }}
                      className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline font-medium cursor-pointer"
                    >
                      Marcar salida ahora
                    </button>
                  )}
                </div>
                <input
                  type="datetime-local"
                  value={editSalida}
                  onChange={(e) => setEditSalida(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Estado
                </label>
                <select
                  value={editEstado}
                  onChange={(e) => setEditEstado(e.target.value as AsistenciaRow['estado'])}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="presente">Presente</option>
                  <option value="retirado">Retirado</option>
                  <option value="ausente">Ausente</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Notas
                </label>
                <textarea
                  rows={3}
                  value={editNotas}
                  onChange={(e) => setEditNotas(e.target.value)}
                  placeholder="Observaciones opcionales..."
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition cursor-pointer"
                >
                  {savingEdit ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
