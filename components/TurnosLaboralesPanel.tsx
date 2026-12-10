'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';

interface TurnosLaboralesPanelProps {
  user: AuthUser;
}

type EstadoTurnoLaboral = 'abierto' | 'entregado' | 'recibido' | 'cerrado';
type EstadoPendiente = 'pendiente' | 'en_proceso' | 'resuelto';
type ViewMode = 'calendario' | 'lista';
type CalendarViewMode = 'day' | 'week' | 'month';
type Prioridad = 'baja' | 'media' | 'alta' | 'critica';
type JornadaTurno = 'Mañana' | 'Tarde' | 'Noche' | 'Completa';
type TurnoModalMode = 'crear' | 'editar' | 'relevo';

interface PendienteOperativo {
  id: number;
  titulo?: string;
  descripcion: string;
  prioridad: Prioridad;
  estado: EstadoPendiente;
  responsable?: string;
  creado_por?: string;
  turno_id?: number | null;
  turno_laboral_id?: number | null;
  created_at?: string | null;
}

interface TurnoLaboral {
  id: number;
  fecha: string;
  jornada?: string;
  hora_apertura?: string;
  hora_entrega?: string | null;
  hora_recepcion?: string | null;
  trabajador_saliente: string;
  trabajador_entrante: string | null;
  observaciones: string | null;
  estado: EstadoTurnoLaboral;
  created_at?: string | null;
  pendientes?: PendienteOperativo[];
}

interface EncargadoArea {
  id: number;
  nombre: string;
  tipo: string;
  especialidades: string;
  telefono: string;
  activo: number;
}

const ESTADO_TURNO_STYLES: Record<EstadoTurnoLaboral, { label: string; badge: string }> = {
  abierto: {
    label: 'Abierto',
    badge:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  entregado: {
    label: 'Entregado',
    badge:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  recibido: {
    label: 'Recibido',
    badge:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  cerrado: {
    label: 'Cerrado',
    badge:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
};

const PRIORIDAD_STYLES: Record<Prioridad, { label: string; badge: string }> = {
  baja: {
    label: 'Baja',
    badge:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
  media: {
    label: 'Media',
    badge:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  alta: {
    label: 'Alta',
    badge:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  critica: {
    label: 'Crítica',
    badge:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
};

const TURNOS_SEMANA_SLOTS: {
  jornada: Exclude<JornadaTurno, 'Completa'>;
  rango: string;
  horaApertura: string;
  horaFinDefault: string;
}[] = [
  { jornada: 'Mañana', rango: '07:00 – 13:00', horaApertura: '08:00', horaFinDefault: '13:00' },
  { jornada: 'Tarde', rango: '13:00 – 19:00', horaApertura: '14:00', horaFinDefault: '19:00' },
  { jornada: 'Noche', rango: '19:00 – 22:00', horaApertura: '19:00', horaFinDefault: '22:00' },
];

const JORNADA_RANGES: Record<JornadaTurno, { inicio: string; fin: string }> = {
  Mañana: { inicio: '08:00', fin: '13:00' },
  Tarde: { inicio: '14:00', fin: '19:00' },
  Noche: { inicio: '19:00', fin: '22:00' },
  Completa: { inicio: '08:00', fin: '22:00' },
};

const JORNADA_CARD_STYLES: Record<
  Exclude<JornadaTurno, 'Completa'>,
  {
    card: string;
    pill: string;
    dot: string;
    title: string;
    sub: string;
  }
> = {
  Mañana: {
    card: 'bg-emerald-50/85 dark:bg-emerald-950/40 border-emerald-200/90 dark:border-emerald-800/70 hover:border-emerald-300 dark:hover:border-emerald-700',
    pill: 'bg-emerald-50/90 dark:bg-emerald-950/55 border-emerald-200/90 dark:border-emerald-800/70',
    dot: 'bg-emerald-500',
    title: 'text-emerald-950 dark:text-emerald-100',
    sub: 'text-emerald-700/85 dark:text-emerald-300/85',
  },
  Tarde: {
    card: 'bg-sky-50/85 dark:bg-sky-950/40 border-sky-200/90 dark:border-sky-800/70 hover:border-sky-300 dark:hover:border-sky-700',
    pill: 'bg-sky-50/90 dark:bg-sky-950/55 border-sky-200/90 dark:border-sky-800/70',
    dot: 'bg-sky-500',
    title: 'text-sky-950 dark:text-sky-100',
    sub: 'text-sky-700/85 dark:text-sky-300/85',
  },
  Noche: {
    card: 'bg-violet-50/85 dark:bg-violet-950/40 border-violet-200/90 dark:border-violet-800/70 hover:border-violet-300 dark:hover:border-violet-700',
    pill: 'bg-violet-50/90 dark:bg-violet-950/55 border-violet-200/90 dark:border-violet-800/70',
    dot: 'bg-violet-500',
    title: 'text-violet-950 dark:text-violet-100',
    sub: 'text-violet-700/85 dark:text-violet-300/85',
  },
};

const RELEVO_CARD_STYLE =
  'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200/90 dark:border-amber-800/70 hover:border-amber-300 dark:hover:border-amber-700';

const ENCARGADO_DOTS = [
  'bg-emerald-500',
  'bg-sky-500',
  'bg-violet-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-indigo-500',
];

const AVATAR_TONES = [
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
  'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
  'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300',
];

const MESES_LARGO = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const MESES_CORTO = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
];

const DIAS_SEMANA = [
  { num: 1, label: 'Lunes', short: 'Lun' },
  { num: 2, label: 'Martes', short: 'Mar' },
  { num: 3, label: 'Miércoles', short: 'Mié' },
  { num: 4, label: 'Jueves', short: 'Jue' },
  { num: 5, label: 'Viernes', short: 'Vie' },
  { num: 6, label: 'Sábado', short: 'Sáb' },
  { num: 7, label: 'Domingo', short: 'Dom' },
];

const JORNADA_HORA_MAP: Record<JornadaTurno, string> = {
  Mañana: '08:00',
  Tarde: '14:00',
  Noche: '19:00',
  Completa: '08:00',
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function getAvatarTone(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getTurnoAssignee(t: TurnoLaboral): string {
  return t.trabajador_entrante?.trim() || t.trabajador_saliente?.trim() || '';
}

function isTurnoRelevo(t: TurnoLaboral): boolean {
  const entrante = t.trabajador_entrante?.trim() || '';
  const saliente = t.trabajador_saliente?.trim() || '';
  if (!entrante) return false;
  if (saliente && entrante.toLowerCase() !== saliente.toLowerCase()) return true;
  const obs = (t.observaciones ?? '').toLowerCase();
  return obs.includes('relevo') || obs.includes('reemplazo');
}

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayYMD(): string {
  return formatYMD(new Date());
}

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const jsDay = d.getDay(); // 0=Dom..6=Sab
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

function getDiaSemanaNum(date: Date): number {
  const jsDay = date.getDay();
  return jsDay === 0 ? 7 : jsDay;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function inferJornadaFromTurno(t: TurnoLaboral): Exclude<JornadaTurno, 'Completa'> {
  const j = (t.jornada ?? '').trim().toLowerCase();
  if (j.includes('tarde')) return 'Tarde';
  if (j.includes('noche')) return 'Noche';
  if (j.includes('mañana') || j.includes('manana')) return 'Mañana';

  const hora = (t.hora_apertura ?? '08:00').slice(0, 5);
  if (hora >= '19:00') return 'Noche';
  if (hora >= '13:00') return 'Tarde';
  return 'Mañana';
}

function getTurnoTimeRange(
  t: TurnoLaboral,
  slot?: Exclude<JornadaTurno, 'Completa'>
): { inicio: string; fin: string } {
  const j = slot ?? inferJornadaFromTurno(t);
  const inicio = (t.hora_apertura ?? JORNADA_RANGES[j].inicio).slice(0, 5);
  const fin = t.hora_entrega
    ? t.hora_entrega.slice(0, 5)
    : JORNADA_RANGES[j].fin;
  return { inicio, fin };
}

export default function TurnosLaboralesPanel({ user }: TurnosLaboralesPanelProps) {
  const defaultWorker = user.nombre || user.usuario;

  const [viewMode, setViewMode] = useState<ViewMode>('calendario');
  const [calendarViewMode, setCalendarViewMode] = useState<CalendarViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedEncargado, setSelectedEncargado] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [turnos, setTurnos] = useState<TurnoLaboral[]>([]);
  const [pendientes, setPendientes] = useState<PendienteOperativo[]>([]);
  const [encargadosArea, setEncargadosArea] = useState<EncargadoArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Drag & Drop state
  const [draggedTurno, setDraggedTurno] = useState<TurnoLaboral | null>(null);
  const [dropTarget, setDropTarget] = useState<{
    ymd: string;
    jornada?: Exclude<JornadaTurno, 'Completa'>;
  } | null>(null);
  const [movingTurnoId, setMovingTurnoId] = useState<number | null>(null);

  // New Shift / Handover form (Vista Lista)
  const [fecha, setFecha] = useState(getTodayYMD);
  const [jornada, setJornada] = useState<JornadaTurno>('Mañana');
  const [trabajadorSaliente, setTrabajadorSaliente] = useState(defaultWorker);
  const [trabajadorEntrante, setTrabajadorEntrante] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [savingTurno, setSavingTurno] = useState(false);

  // Unified Calendar Modal: Crear / Editar / Relevo / Eliminar Turno
  const [turnoModalOpen, setTurnoModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<TurnoModalMode>('crear');
  const [editingTurnoId, setEditingTurnoId] = useState<number | null>(null);
  const [modalFecha, setModalFecha] = useState(getTodayYMD);
  const [modalJornada, setModalJornada] = useState<JornadaTurno>('Mañana');
  const [modalHoraInicio, setModalHoraInicio] = useState('08:00');
  const [modalHoraFin, setModalHoraFin] = useState('13:00');
  const [modalSaliente, setModalSaliente] = useState('');
  const [modalEntrante, setModalEntrante] = useState('');
  const [modalEstado, setModalEstado] = useState<EstadoTurnoLaboral>('abierto');
  const [modalObs, setModalObs] = useState('');
  const [savingModalTurno, setSavingModalTurno] = useState(false);
  const [deletingModalTurno, setDeletingModalTurno] = useState(false);

  // Handover inline state
  const [updatingTurnoId, setUpdatingTurnoId] = useState<number | null>(null);

  // New Pending item form
  const [pendTitulo, setPendTitulo] = useState('');
  const [pendDescripcion, setPendDescripcion] = useState('');
  const [pendPrioridad, setPendPrioridad] = useState<Prioridad>('media');
  const [pendResponsable, setPendResponsable] = useState(defaultWorker);
  const [savingPend, setSavingPend] = useState(false);
  const [pendFilter, setPendFilter] = useState<'activos' | 'todos' | 'resuelto'>('activos');
  const [updatingPendId, setUpdatingPendId] = useState<number | null>(null);

  // Update clock every 30s so "Hoy" stays current
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const fetchDatos = useCallback(async (): Promise<{
    turnos: TurnoLaboral[] | null;
    pendientes: PendienteOperativo[] | null;
    encargados: EncargadoArea[] | null;
    error: string | null;
  }> => {
    try {
      const [turnosRes, respRes] = await Promise.all([
        fetch('/api/turnos-laborales', { cache: 'no-store' }),
        fetch('/api/responsables', { cache: 'no-store' }).catch(() => null),
      ]);

      if (!turnosRes.ok) {
        const body = await turnosRes.json().catch(() => ({}));
        return {
          turnos: null,
          pendientes: null,
          encargados: null,
          error: body.error || `Error HTTP ${turnosRes.status}`,
        };
      }

      const data = await turnosRes.json();
      const rawTurnos: TurnoLaboral[] = Array.isArray(data.turnos)
        ? data.turnos
        : Array.isArray(data)
        ? data
        : [];

      const topPendientes: PendienteOperativo[] = Array.isArray(data.pendientes)
        ? data.pendientes
        : [];
      const nestedPendientes: PendienteOperativo[] = rawTurnos.flatMap((t) =>
        Array.isArray(t.pendientes) ? t.pendientes : []
      );
      const mergedPendientes =
        topPendientes.length > 0 ? topPendientes : nestedPendientes;

      let encargados: EncargadoArea[] | null = null;
      if (respRes && respRes.ok) {
        const respData = await respRes.json().catch(() => ({}));
        const rawResp: EncargadoArea[] = Array.isArray(respData.responsables)
          ? respData.responsables
          : [];
        encargados = rawResp.filter(
          (r) => r.tipo === 'encargado_area' && r.activo !== 0
        );
      }

      return {
        turnos: rawTurnos,
        pendientes: mergedPendientes,
        encargados,
        error: null,
      };
    } catch (err) {
      return {
        turnos: null,
        pendientes: null,
        encargados: null,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los turnos laborales',
      };
    }
  }, []);

  const cargarDatos = useCallback(async () => {
    const res = await fetchDatos();
    if (res.turnos) setTurnos(res.turnos);
    if (res.pendientes) setPendientes(res.pendientes);
    if (res.encargados) setEncargadosArea(res.encargados);
    if (res.error) setFeedback({ type: 'error', message: res.error });
    setLoading(false);
  }, [fetchDatos]);

  useEffect(() => {
    let active = true;
    void fetchDatos().then((res) => {
      if (!active) return;
      if (res.turnos) setTurnos(res.turnos);
      if (res.pendientes) setPendientes(res.pendientes);
      if (res.encargados) setEncargadosArea(res.encargados);
      if (res.error) setFeedback({ type: 'error', message: res.error });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchDatos]);

  // Day view info
  const selectedDiaNum = useMemo(() => getDiaSemanaNum(anchorDate), [anchorDate]);
  const selectedDiaInfo = DIAS_SEMANA[selectedDiaNum - 1] ?? DIAS_SEMANA[0];
  const selectedDayYmd = useMemo(() => formatYMD(anchorDate), [anchorDate]);
  const isSelectedToday = isSameDay(anchorDate, now);

  // Week dates calculation
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate);
    return DIAS_SEMANA.map((dia, idx) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      return {
        ...dia,
        index: idx,
        date,
        dayNumber: date.getDate(),
        monthLabel: MESES_CORTO[date.getMonth()].toLowerCase(),
        ymd: formatYMD(date),
        isToday: isSameDay(date, now),
      };
    });
  }, [anchorDate, now]);

  // Month grid calculation (Lun-Dom, 5-6 rows)
  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const gridStart = getMondayOfWeek(firstOfMonth);
    const lastMonday = getMondayOfWeek(lastOfMonth);
    const gridEnd = new Date(lastMonday.getFullYear(), lastMonday.getMonth(), lastMonday.getDate() + 6);

    const cells: {
      date: Date;
      dayNum: number;
      ymd: string;
      isCurrentMonth: boolean;
      isToday: boolean;
      key: string;
    }[] = [];

    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    while (cursor <= gridEnd) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      const ymd = formatYMD(d);
      cells.push({
        date: d,
        dayNum: d.getDate(),
        ymd,
        isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
        isToday: isSameDay(d, now),
        key: ymd,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return cells;
  }, [anchorDate, now]);

  // Turnos filtered by search query (before encargado pill filter, for pill counts)
  const searchFilteredTurnos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return turnos;
    return turnos.filter((t) => {
      const saliente = (t.trabajador_saliente || '').toLowerCase();
      const entrante = (t.trabajador_entrante || '').toLowerCase();
      const j = inferJornadaFromTurno(t).toLowerCase();
      const jRaw = (t.jornada || '').toLowerCase();
      const obs = (t.observaciones || '').toLowerCase();
      const est = (t.estado || '').toLowerCase();
      return (
        saliente.includes(q) ||
        entrante.includes(q) ||
        j.includes(q) ||
        jRaw.includes(q) ||
        obs.includes(q) ||
        est.includes(q)
      );
    });
  }, [turnos, searchQuery]);

  // Turnos in current active range (day / week / month) matching search query
  const periodTurnosForCounts = useMemo(() => {
    if (calendarViewMode === 'day') {
      return searchFilteredTurnos.filter((t) => t.fecha === selectedDayYmd);
    }
    if (calendarViewMode === 'month') {
      const ym = `${anchorDate.getFullYear()}-${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
      return searchFilteredTurnos.filter((t) => t.fecha.startsWith(ym));
    }
    const weekSet = new Set(weekDays.map((d) => d.ymd));
    return searchFilteredTurnos.filter((t) => weekSet.has(t.fecha));
  }, [calendarViewMode, searchFilteredTurnos, selectedDayYmd, anchorDate, weekDays]);

  const countByEncargado = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of periodTurnosForCounts) {
      const assignee = getTurnoAssignee(t).toLowerCase();
      if (assignee) {
        map.set(assignee, (map.get(assignee) ?? 0) + 1);
      }
      const saliente = (t.trabajador_saliente || '').trim().toLowerCase();
      if (saliente && saliente !== assignee) {
        map.set(saliente, (map.get(saliente) ?? 0) + 1);
      }
    }
    return map;
  }, [periodTurnosForCounts]);

  // Turnos filtered by both searchQuery and selectedEncargado
  const filteredTurnos = useMemo(() => {
    if (!selectedEncargado) return searchFilteredTurnos;
    const norm = selectedEncargado.trim().toLowerCase();
    return searchFilteredTurnos.filter((t) => {
      const assignee = getTurnoAssignee(t).toLowerCase();
      const saliente = (t.trabajador_saliente || '').trim().toLowerCase();
      return assignee === norm || saliente === norm;
    });
  }, [searchFilteredTurnos, selectedEncargado]);

  const filteredPeriodTurnos = useMemo(() => {
    if (calendarViewMode === 'day') {
      return filteredTurnos.filter((t) => t.fecha === selectedDayYmd);
    }
    if (calendarViewMode === 'month') {
      const ym = `${anchorDate.getFullYear()}-${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
      return filteredTurnos.filter((t) => t.fecha.startsWith(ym));
    }
    const weekSet = new Set(weekDays.map((d) => d.ymd));
    return filteredTurnos.filter((t) => weekSet.has(t.fecha));
  }, [calendarViewMode, filteredTurnos, selectedDayYmd, anchorDate, weekDays]);

  const turnosByDayAndSlot = useMemo(() => {
    const map = new Map<string, TurnoLaboral[]>();
    for (const t of filteredTurnos) {
      const slot = inferJornadaFromTurno(t);
      const key = `${t.fecha}:${slot}`;
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [filteredTurnos]);

  const turnosByDay = useMemo(() => {
    const map = new Map<string, TurnoLaboral[]>();
    for (const t of filteredTurnos) {
      const list = map.get(t.fecha) ?? [];
      list.push(t);
      map.set(t.fecha, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.hora_apertura ?? '00:00').localeCompare(b.hora_apertura ?? '00:00'));
    }
    return map;
  }, [filteredTurnos]);

  // Calendar Metadata matching CalendarioPanel.tsx (Untitled UI Header)
  const calendarMeta = useMemo(() => {
    const count = filteredPeriodTurnos.length;

    if (calendarViewMode === 'day') {
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[anchorDate.getMonth()];
      const badgeDay = String(anchorDate.getDate()).padStart(2, '0');
      const rangeLabel = `${selectedDiaInfo.label} ${anchorDate.getDate()} de ${MESES_LARGO[
        anchorDate.getMonth()
      ].toLowerCase()}, ${anchorDate.getFullYear()}`;
      return { monthTitle, badgeMonth, badgeDay, rangeLabel, count };
    }

    if (calendarViewMode === 'month') {
      const isCurrentMonth =
        anchorDate.getMonth() === now.getMonth() && anchorDate.getFullYear() === now.getFullYear();
      const refDate = isCurrentMonth
        ? now
        : new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[refDate.getMonth()];
      const badgeDay = String(refDate.getDate()).padStart(2, '0');
      const rangeLabel = `Vista mensual · ${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      return { monthTitle, badgeMonth, badgeDay, rangeLabel, count };
    }

    const first = weekDays[0].date;
    const last = weekDays[6].date;
    const isCurrentWeek = weekDays.some((d) => d.isToday);
    const refDate = isCurrentWeek ? now : first;
    const monthTitle = `${MESES_LARGO[refDate.getMonth()]} ${refDate.getFullYear()}`;
    const badgeMonth = MESES_CORTO[refDate.getMonth()];
    const badgeDay = String(refDate.getDate()).padStart(2, '0');

    const firstMonthShort = MESES_CORTO[first.getMonth()].toLowerCase();
    const lastMonthShort = MESES_CORTO[last.getMonth()].toLowerCase();
    const rangeLabel =
      first.getMonth() === last.getMonth()
        ? `${first.getDate()} – ${last.getDate()} ${lastMonthShort}, ${last.getFullYear()}`
        : `${first.getDate()} ${firstMonthShort} – ${last.getDate()} ${lastMonthShort}, ${last.getFullYear()}`;

    return { monthTitle, badgeMonth, badgeDay, rangeLabel, count };
  }, [calendarViewMode, anchorDate, selectedDiaInfo, weekDays, now, filteredPeriodTurnos.length]);

  const handleNavigate = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      if (calendarViewMode === 'day') {
        return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction);
      }
      if (calendarViewMode === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
      }
      return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
    });
  };

  const handleToday = () => {
    setAnchorDate(new Date());
  };

  const openCreateTurnoModal = (opts?: {
    fecha?: string;
    jornada?: JornadaTurno;
    saliente?: string;
    entrante?: string;
    observaciones?: string;
  }) => {
    const j = opts?.jornada ?? 'Mañana';
    const range = JORNADA_RANGES[j];
    const defaultEncargado =
      opts?.saliente ?? selectedEncargado ?? encargadosArea[0]?.nombre ?? defaultWorker;

    setModalMode('crear');
    setEditingTurnoId(null);
    setModalFecha(opts?.fecha ?? (calendarViewMode === 'day' ? selectedDayYmd : getTodayYMD()));
    setModalJornada(j);
    setModalHoraInicio(range.inicio);
    setModalHoraFin(range.fin);
    setModalSaliente(defaultEncargado);
    setModalEntrante(opts?.entrante ?? '');
    setModalEstado('abierto');
    setModalObs(opts?.observaciones ?? '');
    setTurnoModalOpen(true);
    setFeedback(null);
  };

  const openRelevoModal = (opts: {
    fecha?: string;
    jornada?: JornadaTurno;
    saliente?: string;
    entrante?: string;
    observaciones?: string;
  }) => {
    const j = opts.jornada ?? 'Mañana';
    const range = JORNADA_RANGES[j];
    const defaultEncargado = encargadosArea[0]?.nombre || defaultWorker;

    setModalMode('relevo');
    setEditingTurnoId(null);
    setModalFecha(opts.fecha || getTodayYMD());
    setModalJornada(j);
    setModalHoraInicio(range.inicio);
    setModalHoraFin(range.fin);
    setModalSaliente(opts.saliente || defaultEncargado);
    setModalEntrante(opts.entrante || '');
    setModalEstado('abierto');
    setModalObs(
      opts.observaciones || 'Relevo / reemplazo de turno — Encargado de Área Deportiva'
    );
    setTurnoModalOpen(true);
    setFeedback(null);
  };

  const openEditTurnoModal = (turno: TurnoLaboral) => {
    const inferred = inferJornadaFromTurno(turno);
    const range = getTurnoTimeRange(turno, inferred);

    setModalMode('editar');
    setEditingTurnoId(turno.id);
    setModalFecha(turno.fecha);
    setModalJornada(inferred);
    setModalHoraInicio(range.inicio);
    setModalHoraFin(range.fin);
    setModalSaliente(turno.trabajador_saliente || '');
    setModalEntrante(turno.trabajador_entrante || '');
    setModalEstado(turno.estado);
    setModalObs(turno.observaciones || '');
    setTurnoModalOpen(true);
    setFeedback(null);
  };

  const handleModalJornadaChange = (nextJornada: JornadaTurno) => {
    setModalJornada(nextJornada);
    const range = JORNADA_RANGES[nextJornada];
    setModalHoraInicio(range.inicio);
    setModalHoraFin(range.fin);
  };

  const handleSubmitModalTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalSaliente.trim()) {
      setFeedback({ type: 'error', message: 'Indica el encargado titular / saliente del turno' });
      return;
    }
    if (modalMode === 'relevo' && !modalEntrante.trim()) {
      setFeedback({ type: 'error', message: 'Indica el encargado entrante / reemplazo' });
      return;
    }

    setSavingModalTurno(true);
    setFeedback(null);
    try {
      if (modalMode === 'editar' && editingTurnoId !== null) {
        const res = await fetch(`/api/turnos-laborales/${editingTurnoId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: 'turno',
            fecha: modalFecha,
            hora_apertura: modalHoraInicio,
            hora_entrega: modalHoraFin || null,
            trabajador_saliente: modalSaliente.trim(),
            trabajador_entrante: modalEntrante.trim() || null,
            estado: modalEstado,
            observaciones: modalObs.trim() || null,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'No se pudo actualizar el turno');
        }
        setTurnoModalOpen(false);
        setEditingTurnoId(null);
        setFeedback({
          type: 'success',
          message: `Turno #${editingTurnoId} actualizado (${modalFecha} · ${modalJornada})`,
        });
        await cargarDatos();
      } else {
        const res = await fetch('/api/turnos-laborales', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tipo: 'turno',
            fecha: modalFecha,
            jornada: modalJornada,
            hora_apertura: modalHoraInicio || JORNADA_HORA_MAP[modalJornada] || '08:00',
            hora_entrega: modalHoraFin || null,
            trabajador_saliente: modalSaliente.trim(),
            trabajador_entrante: modalEntrante.trim() || null,
            observaciones:
              modalObs.trim() ||
              (modalMode === 'relevo' && modalEntrante.trim()
                ? `Reemplazo ${modalJornada}: ${modalSaliente.trim()} → ${modalEntrante.trim()}`
                : null),
            estado: 'abierto',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.error ||
              (modalMode === 'relevo'
                ? 'No se pudo registrar el cambio de turno / reemplazo'
                : 'No se pudo agregar el turno')
          );
        }
        setTurnoModalOpen(false);
        setFeedback({
          type: 'success',
          message:
            modalMode === 'relevo'
              ? `Relevo registrado para ${modalFecha} (${modalJornada}): ${modalSaliente.trim()} → ${modalEntrante.trim()}`
              : `Turno agregado para ${modalFecha} (${modalJornada})`,
        });
        await cargarDatos();
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al guardar turno',
      });
    } finally {
      setSavingModalTurno(false);
    }
  };

  const handleDeleteModalTurno = async () => {
    if (editingTurnoId === null) return;
    setDeletingModalTurno(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/turnos-laborales/${editingTurnoId}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar el turno');
      }
      setTurnoModalOpen(false);
      setEditingTurnoId(null);
      setFeedback({
        type: 'success',
        message: 'Turno eliminado correctamente',
      });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al eliminar turno',
      });
    } finally {
      setDeletingModalTurno(false);
    }
  };

  // Drag & Drop handlers
  const handleCardDragStart = (e: React.DragEvent<HTMLDivElement>, turno: TurnoLaboral) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(turno.id));
    setDraggedTurno(turno);
  };

  const handleCardDragEnd = () => {
    setDraggedTurno(null);
    setDropTarget(null);
  };

  const handleCellDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    ymd: string,
    targetJornada?: Exclude<JornadaTurno, 'Completa'>
  ) => {
    if (!draggedTurno) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget?.ymd !== ymd || dropTarget?.jornada !== targetJornada) {
      setDropTarget({ ymd, jornada: targetJornada });
    }
  };

  const handleCellDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    ymd: string,
    targetJornada?: Exclude<JornadaTurno, 'Completa'>
  ) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropTarget((prev) =>
        prev?.ymd === ymd && prev?.jornada === targetJornada ? null : prev
      );
    }
  };

  const handleDropTurno = async (
    targetYmd: string,
    targetJornada?: Exclude<JornadaTurno, 'Completa'>
  ) => {
    const item = draggedTurno;
    setDraggedTurno(null);
    setDropTarget(null);
    if (!item) return;

    const currentJornada = inferJornadaFromTurno(item);
    const sameDate = item.fecha === targetYmd;
    const sameJornada = !targetJornada || currentJornada === targetJornada;
    if (sameDate && sameJornada) return;

    const nextRange = targetJornada
      ? JORNADA_RANGES[targetJornada]
      : getTurnoTimeRange(item, currentJornada);

    setMovingTurnoId(item.id);
    setFeedback(null);

    try {
      const payload: Record<string, unknown> = {
        tipo: 'turno',
        fecha: targetYmd,
      };
      if (targetJornada && currentJornada !== targetJornada) {
        payload.hora_apertura = nextRange.inicio;
        payload.hora_entrega = nextRange.fin;
      }

      const res = await fetch(`/api/turnos-laborales/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo mover el turno');
      }

      setFeedback({
        type: 'success',
        message: targetJornada
          ? `Turno movido a ${targetYmd} (${targetJornada})`
          : `Turno movido al ${targetYmd}`,
      });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error de conexión al mover el turno',
      });
    } finally {
      setMovingTurnoId(null);
    }
  };

  const handleCrearTurno = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trabajadorSaliente.trim()) {
      setFeedback({ type: 'error', message: 'Ingresa el trabajador responsable / saliente' });
      return;
    }
    setSavingTurno(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/turnos-laborales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'turno',
          fecha,
          jornada,
          hora_apertura: JORNADA_HORA_MAP[jornada] ?? '08:00',
          trabajador_saliente: trabajadorSaliente.trim(),
          trabajador_entrante: trabajadorEntrante.trim() || null,
          observaciones: observaciones.trim() || null,
          estado: 'abierto',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo abrir el turno laboral');
      }
      setTrabajadorEntrante('');
      setObservaciones('');
      setFeedback({ type: 'success', message: 'Turno laboral abierto correctamente' });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al abrir turno',
      });
    } finally {
      setSavingTurno(false);
    }
  };

  const handleTransitionTurno = async (turno: TurnoLaboral, nextEstado: EstadoTurnoLaboral) => {
    setUpdatingTurnoId(turno.id);
    setFeedback(null);
    const accionMap: Record<Exclude<EstadoTurnoLaboral, 'abierto'>, 'entregar' | 'recibir' | 'cerrar'> = {
      entregado: 'entregar',
      recibido: 'recibir',
      cerrado: 'cerrar',
    };
    try {
      const payload: Record<string, unknown> = {
        tipo: 'turno',
        estado: nextEstado,
      };
      if (nextEstado !== 'abierto') {
        payload.accion = accionMap[nextEstado];
      }
      if (nextEstado === 'recibido' && !turno.trabajador_entrante) {
        payload.trabajador_entrante = defaultWorker;
      }
      const res = await fetch(`/api/turnos-laborales/${turno.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el estado del turno');
      }
      setFeedback({
        type: 'success',
        message: `Turno #${turno.id} actualizado a ${ESTADO_TURNO_STYLES[nextEstado].label}`,
      });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al actualizar turno',
      });
    } finally {
      setUpdatingTurnoId(null);
    }
  };

  const handleCrearPendiente = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendTitulo.trim()) {
      setFeedback({ type: 'error', message: 'El título del pendiente operativo es obligatorio' });
      return;
    }
    const targetTurnoId = turnos[0]?.id;
    if (!targetTurnoId) {
      setFeedback({
        type: 'error',
        message: 'Abre al menos un turno laboral antes de registrar pendientes operativos',
      });
      return;
    }
    setSavingPend(true);
    setFeedback(null);
    try {
      const descripcionFinal = pendDescripcion.trim()
        ? `${pendTitulo.trim()} — ${pendDescripcion.trim()}`
        : pendTitulo.trim();
      const res = await fetch('/api/turnos-laborales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
          turno_laboral_id: targetTurnoId,
          titulo: pendTitulo.trim(),
          descripcion: descripcionFinal,
          prioridad: pendPrioridad,
          responsable: pendResponsable.trim() || defaultWorker,
          estado: 'pendiente',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo crear el pendiente operativo');
      }
      setPendTitulo('');
      setPendDescripcion('');
      setPendPrioridad('media');
      setFeedback({ type: 'success', message: 'Pendiente operativo registrado' });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al crear pendiente',
      });
    } finally {
      setSavingPend(false);
    }
  };

  const handleEstadoPendiente = async (pend: PendienteOperativo, nextEstado: EstadoPendiente) => {
    setUpdatingPendId(pend.id);
    setFeedback(null);
    const parentTurnoId = pend.turno_laboral_id ?? pend.turno_id ?? turnos[0]?.id;
    try {
      const res = await fetch(`/api/turnos-laborales/${parentTurnoId ?? pend.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
          accion: nextEstado === 'resuelto' ? 'resolver_pendiente' : undefined,
          pendiente_id: pend.id,
          estado: nextEstado,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el pendiente');
      }
      setFeedback({ type: 'success', message: 'Estado del pendiente actualizado' });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al actualizar pendiente',
      });
    } finally {
      setUpdatingPendId(null);
    }
  };

  const visiblePendientes = useMemo(() => {
    return pendientes.filter((p) => {
      if (pendFilter === 'activos') return p.estado !== 'resuelto';
      if (pendFilter === 'resuelto') return p.estado === 'resuelto';
      return true;
    });
  }, [pendientes, pendFilter]);

  const activosCount = useMemo(
    () => pendientes.filter((p) => p.estado !== 'resuelto').length,
    [pendientes]
  );

  return (
    <div className="space-y-6">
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

      {/* Panel Header with Vista Calendario | Vista Lista Toggle */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 px-5 py-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
            <svg
              className="w-4 h-4"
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
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Turnos Laborales y Encargados de Áreas
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Planificación semanal de encargados de áreas deportivas, relevos y traspasos operativos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              openRelevoModal({
                fecha: getTodayYMD(),
                jornada: 'Mañana',
                saliente: encargadosArea[0]?.nombre || defaultWorker,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
            <span>Cambio de Turno / Reemplazo</span>
          </button>

          <div
            className="inline-flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg border border-zinc-200 dark:border-zinc-700/80 text-xs"
            role="tablist"
            aria-label="Cambiar vista de turnos laborales"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendario'}
              onClick={() => setViewMode('calendario')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                viewMode === 'calendario'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <svg
                className="w-4 h-4 shrink-0"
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
              <span>Vista Calendario</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'lista'}
              onClick={() => setViewMode('lista')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                viewMode === 'lista'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
              <span>Vista Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Shared datalist for Encargados de Área */}
      <datalist id="encargados-area-list">
        {encargadosArea.map((enc) => (
          <option key={enc.id} value={enc.nombre} />
        ))}
      </datalist>

      {/* SECTION 1A: Vista Calendario (Untitled UI Calendar Shell) */}
      {viewMode === 'calendario' ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 shadow-xs overflow-hidden">
          {/* 1. Top Bar: Segmented Encargado Filter Pills + Compact Search */}
          <div className="px-4 sm:px-5 py-3 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0 no-scrollbar">
              <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 gap-0.5">
                <button
                  type="button"
                  onClick={() => setSelectedEncargado(null)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                    selectedEncargado === null
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>Todos</span>
                  <span className="tabular-nums text-[11px] px-1.5 py-0.2 rounded-md bg-zinc-100 dark:bg-zinc-950 text-zinc-600 dark:text-zinc-400">
                    {periodTurnosForCounts.length}
                  </span>
                </button>
                {encargadosArea.map((enc, idx) => {
                  const active =
                    selectedEncargado?.trim().toLowerCase() === enc.nombre.trim().toLowerCase();
                  const dotColor = ENCARGADO_DOTS[idx % ENCARGADO_DOTS.length];
                  const shiftCount =
                    countByEncargado.get(enc.nombre.trim().toLowerCase()) ?? 0;

                  return (
                    <button
                      key={enc.id}
                      type="button"
                      onClick={() => setSelectedEncargado(active ? null : enc.nombre)}
                      aria-pressed={active}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                        active
                          ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                          : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                      <span>{enc.nombre}</span>
                      {shiftCount > 0 && (
                        <span className="tabular-nums text-[11px] text-zinc-400 dark:text-zinc-500">
                          {shiftCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="relative w-full lg:w-64 shrink-0">
              <svg
                className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35m0 0A7.5 7.5 0 1010.5 18a7.5 7.5 0 006.15-3.35z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar encargado o jornada..."
                className="w-full pl-8 pr-7 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-zinc-900/10 dark:focus:ring-zinc-100/10 focus:border-zinc-400 dark:focus:border-zinc-600 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 text-xs cursor-pointer"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          {/* 2. Calendar Toolbar (Untitled UI Style) */}
          <div className="px-4 sm:px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Left: Date Badge + Month/Year + Total Pill + Range */}
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden flex flex-col shrink-0 shadow-2xs">
                <div className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200/80 dark:border-zinc-800 py-0.5 text-center text-[10px] font-semibold tracking-wider text-zinc-500 dark:text-zinc-400">
                  {calendarMeta.badgeMonth}
                </div>
                <div className="flex-1 flex items-center justify-center text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-50 leading-none">
                  {calendarMeta.badgeDay}
                </div>
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                    {calendarMeta.monthTitle}
                  </h3>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                    {calendarMeta.count} {calendarMeta.count === 1 ? 'turno' : 'turnos'}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {calendarMeta.rangeLabel}
                </p>
              </div>
            </div>

            {/* Right: < Hoy > + Día | Semana | Mes + + Agregar turno */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-2xs overflow-hidden">
                <button
                  type="button"
                  onClick={() => handleNavigate(-1)}
                  aria-label={
                    calendarViewMode === 'day'
                      ? 'Día anterior'
                      : calendarViewMode === 'month'
                      ? 'Mes anterior'
                      : 'Semana anterior'
                  }
                  className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                  </svg>
                </button>
                <button
                  type="button"
                  onClick={handleToday}
                  className="px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 border-x border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Hoy
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate(1)}
                  aria-label={
                    calendarViewMode === 'day'
                      ? 'Día siguiente'
                      : calendarViewMode === 'month'
                      ? 'Mes siguiente'
                      : 'Semana siguiente'
                  }
                  className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>

              {/* Segmented View Switcher: Día | Semana | Mes */}
              <div
                role="tablist"
                aria-label="Vista del calendario de turnos"
                className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100/90 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800 shadow-2xs"
              >
                {(
                  [
                    { id: 'day', label: 'Día' },
                    { id: 'week', label: 'Semana' },
                    { id: 'month', label: 'Mes' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={calendarViewMode === mode.id}
                    onClick={() => setCalendarViewMode(mode.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                      calendarViewMode === mode.id
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => openCreateTurnoModal()}
                className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-medium transition shadow-2xs cursor-pointer"
              >
                + Agregar turno
              </button>
            </div>
          </div>

          {/* 3. Calendar Body: Día | Semana | Mes */}
          {loading ? (
            <div className="p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Cargando calendario de turnos...
            </div>
          ) : calendarViewMode === 'day' ? (
            <div>
              {/* Single-Day Header Row */}
              <div className="grid grid-cols-[140px_minmax(0,1fr)] sm:grid-cols-[168px_minmax(0,1fr)] border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30">
                <div className="py-3 px-4 border-r border-zinc-200/80 dark:border-zinc-800 flex items-center">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Jornada
                  </span>
                </div>
                <div className="py-2.5 px-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-semibold ${
                        isSelectedToday
                          ? 'text-zinc-900 dark:text-zinc-50'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {selectedDiaInfo.label}
                    </span>
                    <span
                      className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-xs font-semibold tabular-nums ${
                        isSelectedToday
                          ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {anchorDate.getDate()}
                    </span>
                    {isSelectedToday && (
                      <span className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        Hoy
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                    {filteredPeriodTurnos.length}{' '}
                    {filteredPeriodTurnos.length === 1 ? 'turno programado' : 'turnos programados'}
                  </span>
                </div>
              </div>

              {/* Single-Day Jornada Bands */}
              <div className="divide-y divide-zinc-200/80 dark:divide-zinc-800">
                {TURNOS_SEMANA_SLOTS.map((slot) => {
                  const slotStyle = JORNADA_CARD_STYLES[slot.jornada];
                  const slotTurnos =
                    turnosByDayAndSlot.get(`${selectedDayYmd}:${slot.jornada}`) ?? [];
                  const isDropTarget =
                    draggedTurno !== null &&
                    dropTarget?.ymd === selectedDayYmd &&
                    dropTarget?.jornada === slot.jornada;

                  return (
                    <div
                      key={slot.jornada}
                      className="grid grid-cols-[140px_minmax(0,1fr)] sm:grid-cols-[168px_minmax(0,1fr)]"
                    >
                      <div className="px-4 py-4 border-r border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 flex flex-col justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full shrink-0 ${slotStyle.dot}`} />
                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                              {slot.jornada}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums pl-4 mt-0.5">
                            {slot.rango}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            openCreateTurnoModal({
                              fecha: selectedDayYmd,
                              jornada: slot.jornada,
                            })
                          }
                          className="self-start inline-flex items-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                        >
                          + Agregar
                        </button>
                      </div>

                      <div
                        onDragOver={(e) => handleCellDragOver(e, selectedDayYmd, slot.jornada)}
                        onDragLeave={(e) => handleCellDragLeave(e, selectedDayYmd, slot.jornada)}
                        onDrop={(e) => {
                          e.preventDefault();
                          void handleDropTurno(selectedDayYmd, slot.jornada);
                        }}
                        className={`p-4 min-h-[124px] flex flex-col gap-2.5 transition-colors ${
                          isSelectedToday ? 'bg-zinc-50/30 dark:bg-zinc-800/10' : ''
                        } ${
                          isDropTarget
                            ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                            : ''
                        }`}
                      >
                        {slotTurnos.length === 0 ? (
                          <div className="flex-1 flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() =>
                                openCreateTurnoModal({
                                  fecha: selectedDayYmd,
                                  jornada: slot.jornada,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-950/40 hover:border-zinc-400 dark:hover:border-zinc-500 text-xs font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition cursor-pointer"
                            >
                              + Asignar turno en {slot.jornada}
                            </button>
                          </div>
                        ) : (
                          slotTurnos.map((turno) => {
                            const isRelevo = isTurnoRelevo(turno);
                            const assigneeName = getTurnoAssignee(turno) || 'Sin asignar';
                            const turnoMeta =
                              ESTADO_TURNO_STYLES[turno.estado] ?? ESTADO_TURNO_STYLES.abierto;
                            const { inicio, fin } = getTurnoTimeRange(turno, slot.jornada);
                            const isDraggingThis = draggedTurno?.id === turno.id;
                            const isMovingThis = movingTurnoId === turno.id;
                            const activePendCount = (turno.pendientes ?? []).filter(
                              (p) => p.estado !== 'resuelto'
                            ).length;
                            const busy = updatingTurnoId === turno.id;

                            return (
                              <div
                                key={turno.id}
                                draggable
                                onDragStart={(e) => handleCardDragStart(e, turno)}
                                onDragEnd={handleCardDragEnd}
                                onClick={() => openEditTurnoModal(turno)}
                                title="Arrastra para mover de jornada o clic para editar / relevo / eliminar"
                                className={`group rounded-xl border p-3.5 transition shadow-2xs cursor-grab active:cursor-grabbing ${
                                  isRelevo ? RELEVO_CARD_STYLE : slotStyle.card
                                } ${isDraggingThis ? 'opacity-45 scale-[0.99]' : ''} ${
                                  isMovingThis ? 'opacity-60' : ''
                                } ${draggedTurno ? 'pointer-events-none' : ''}`}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                  <div className="flex items-center gap-3 min-w-0">
                                    <span
                                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 ${getAvatarTone(
                                        assigneeName
                                      )}`}
                                    >
                                      {getInitials(assigneeName)}
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                          {assigneeName}
                                        </span>
                                        <span
                                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border ${turnoMeta.badge}`}
                                        >
                                          {turnoMeta.label}
                                        </span>
                                        {isRelevo && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-amber-100/90 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                                            Relevo
                                          </span>
                                        )}
                                        {activePendCount > 0 && (
                                          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 tabular-nums">
                                            {activePendCount} pendiente(s)
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums mt-0.5">
                                        {inicio} – {fin}
                                        {isRelevo && turno.trabajador_saliente
                                          ? ` · Releva a ${turno.trabajador_saliente}`
                                          : ''}
                                      </div>
                                    </div>
                                  </div>

                                  <div
                                    className="flex items-center gap-1.5 shrink-0"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {turno.estado === 'abierto' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleTransitionTurno(turno, 'entregado')}
                                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/60 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                                      >
                                        Entregar
                                      </button>
                                    )}
                                    {turno.estado === 'entregado' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleTransitionTurno(turno, 'recibido')}
                                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                                      >
                                        Confirmar recepción
                                      </button>
                                    )}
                                    {turno.estado === 'recibido' && (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => handleTransitionTurno(turno, 'cerrado')}
                                        className="px-2.5 py-1 rounded-lg bg-white/80 dark:bg-zinc-900/80 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] font-medium transition cursor-pointer disabled:opacity-50"
                                      >
                                        Cerrar
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openEditTurnoModal(turno)}
                                      className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/90 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                                    >
                                      Editar
                                    </button>
                                  </div>
                                </div>

                                {turno.observaciones && (
                                  <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pl-11">
                                    {turno.observaciones}
                                  </p>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : calendarViewMode === 'month' ? (
            <div>
              {/* Monthly Day-of-Week Header */}
              <div className="grid grid-cols-7 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30">
                {DIAS_SEMANA.map((dia) => (
                  <div
                    key={dia.num}
                    className="py-2.5 px-2 text-center border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800"
                  >
                    <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {dia.short}
                    </span>
                  </div>
                ))}
              </div>

              {/* Monthly Calendar Grid */}
              <div className="grid grid-cols-7">
                {monthCells.map((cell) => {
                  const dayTurnos = turnosByDay.get(cell.ymd) ?? [];
                  const visibleTurnos = dayTurnos.slice(0, 3);
                  const extraCount = dayTurnos.length - visibleTurnos.length;
                  const isDropTarget =
                    draggedTurno !== null &&
                    dropTarget?.ymd === cell.ymd &&
                    dropTarget?.jornada === undefined;

                  return (
                    <div
                      key={cell.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setAnchorDate(cell.date);
                        setCalendarViewMode('day');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setAnchorDate(cell.date);
                          setCalendarViewMode('day');
                        }
                      }}
                      onDragOver={(e) => handleCellDragOver(e, cell.ymd)}
                      onDragLeave={(e) => handleCellDragLeave(e, cell.ymd)}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleDropTurno(cell.ymd);
                      }}
                      className={`group/mcell min-h-[112px] sm:min-h-[126px] p-2 border-r border-b border-zinc-200/80 dark:border-zinc-800 [&:nth-child(7n)]:border-r-0 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                        isDropTarget
                          ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : cell.isCurrentMonth
                          ? 'bg-white dark:bg-zinc-900 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35'
                          : 'bg-zinc-50/60 dark:bg-zinc-950/45 hover:bg-zinc-100/60 dark:hover:bg-zinc-900/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-semibold tabular-nums ${
                            cell.isToday
                              ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                              : cell.isCurrentMonth
                              ? 'text-zinc-800 dark:text-zinc-200'
                              : 'text-zinc-400 dark:text-zinc-600'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        <div className="flex items-center gap-1">
                          {dayTurnos.length > 0 && (
                            <span className="text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                              {dayTurnos.length}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateTurnoModal({ fecha: cell.ymd, jornada: 'Mañana' });
                            }}
                            title={`Agregar turno el ${cell.ymd}`}
                            aria-label={`Agregar turno el ${cell.ymd}`}
                            className="opacity-0 group-hover/mcell:opacity-100 focus:opacity-100 transition-opacity w-5 h-5 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>

                      <div
                        className={`flex flex-col gap-1 mt-0.5 w-full ${
                          cell.isCurrentMonth ? '' : 'opacity-55'
                        }`}
                      >
                        {visibleTurnos.map((turno) => {
                          const inferred = inferJornadaFromTurno(turno);
                          const palette = JORNADA_CARD_STYLES[inferred];
                          const isRelevo = isTurnoRelevo(turno);
                          const assigneeName = getTurnoAssignee(turno) || 'Sin asignar';
                          const { inicio } = getTurnoTimeRange(turno, inferred);
                          const isDraggingThis = draggedTurno?.id === turno.id;

                          return (
                            <div
                              key={turno.id}
                              draggable
                              onDragStart={(e) => handleCardDragStart(e, turno)}
                              onDragEnd={handleCardDragEnd}
                              onClick={(e) => {
                                e.stopPropagation();
                                openEditTurnoModal(turno);
                              }}
                              title="Arrastra para mover de día o clic para editar / relevo / eliminar"
                              className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] leading-tight cursor-grab active:cursor-grabbing ${
                                isRelevo ? RELEVO_CARD_STYLE : palette.pill
                              } ${isDraggingThis ? 'opacity-45' : ''} ${
                                draggedTurno ? 'pointer-events-none' : ''
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                  isRelevo ? 'bg-amber-500' : palette.dot
                                }`}
                              />
                              <span className={`font-medium tabular-nums shrink-0 ${palette.sub}`}>
                                {inicio}
                              </span>
                              <span className={`truncate font-medium min-w-0 flex-1 ${palette.title}`}>
                                {assigneeName}
                              </span>
                            </div>
                          );
                        })}

                        {extraCount > 0 && (
                          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 pl-1">
                            +{extraCount} más
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Weekly Grid (Lunes–Domingo × Mañana / Tarde / Noche) */
            <div className="overflow-x-auto">
              <div className="min-w-[920px]">
                {/* Day Header Row */}
                <div className="grid grid-cols-[136px_repeat(7,minmax(112px,1fr))] border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 sticky top-0 z-20">
                  <div className="py-3 px-4 border-r border-zinc-200/80 dark:border-zinc-800 flex items-center">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                      Jornada
                    </span>
                  </div>
                  {weekDays.map((dia) => (
                    <div
                      key={dia.ymd}
                      className={`py-2.5 px-2 border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center gap-1.5 ${
                        dia.isToday ? 'bg-zinc-100/50 dark:bg-zinc-800/30' : ''
                      }`}
                    >
                      <span
                        className={`text-xs font-medium ${
                          dia.isToday
                            ? 'text-zinc-900 dark:text-zinc-50 font-semibold'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {dia.short}
                      </span>
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-semibold tabular-nums ${
                          dia.isToday
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                            : 'text-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {dia.dayNumber}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Jornada Rows */}
                {TURNOS_SEMANA_SLOTS.map((slot, slotIdx) => {
                  const slotStyle = JORNADA_CARD_STYLES[slot.jornada];

                  return (
                    <div
                      key={slot.jornada}
                      className={`grid grid-cols-[136px_repeat(7,minmax(112px,1fr))] ${
                        slotIdx < TURNOS_SEMANA_SLOTS.length - 1
                          ? 'border-b border-zinc-200/80 dark:border-zinc-800/80'
                          : ''
                      }`}
                    >
                      {/* Row Label Cell */}
                      <div className="px-4 py-3 border-r border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 flex flex-col justify-start gap-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${slotStyle.dot}`} />
                          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                            {slot.jornada}
                          </span>
                        </div>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums pl-4">
                          {slot.rango}
                        </span>
                      </div>

                      {/* 7 Day Cells */}
                      {weekDays.map((day, dayIdx) => {
                        const defaultEncargado =
                          encargadosArea.length > 0
                            ? encargadosArea[day.index % encargadosArea.length]
                            : null;
                        const slotTurnos =
                          turnosByDayAndSlot.get(`${day.ymd}:${slot.jornada}`) ?? [];
                        const isDropTarget =
                          draggedTurno !== null &&
                          dropTarget?.ymd === day.ymd &&
                          dropTarget?.jornada === slot.jornada;

                        return (
                          <div
                            key={`${day.ymd}:${slot.jornada}`}
                            onDragOver={(e) => handleCellDragOver(e, day.ymd, slot.jornada)}
                            onDragLeave={(e) => handleCellDragLeave(e, day.ymd, slot.jornada)}
                            onDrop={(e) => {
                              e.preventDefault();
                              void handleDropTurno(day.ymd, slot.jornada);
                            }}
                            className={`group/cell p-2 min-h-[114px] flex flex-col gap-1.5 transition-colors ${
                              dayIdx < 6
                                ? 'border-r border-zinc-200/80 dark:border-zinc-800/80'
                                : ''
                            } ${
                              isDropTarget
                                ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                : day.isToday
                                ? 'bg-zinc-50/50 dark:bg-zinc-800/15'
                                : 'bg-white dark:bg-zinc-900'
                            }`}
                          >
                            {slotTurnos.length === 0 ? (
                              <div className="flex-1 flex items-center justify-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    openCreateTurnoModal({
                                      fecha: day.ymd,
                                      jornada: slot.jornada,
                                      saliente:
                                        selectedEncargado ||
                                        defaultEncargado?.nombre ||
                                        defaultWorker,
                                    })
                                  }
                                  className="opacity-70 sm:opacity-0 sm:group-hover/cell:opacity-100 focus-visible:opacity-100 transition-opacity inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-800/50 hover:border-emerald-500/70 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/30 text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-emerald-300 cursor-pointer"
                                >
                                  <svg
                                    className="w-3.5 h-3.5 shrink-0"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                  >
                                    <line x1="12" y1="5" x2="12" y2="19" />
                                    <line x1="5" y1="12" x2="19" y2="12" />
                                  </svg>
                                  <span>Asignar</span>
                                </button>
                              </div>
                            ) : (
                              <>
                                {slotTurnos.map((turno) => {
                                  const isRelevo = isTurnoRelevo(turno);
                                  const assigneeName = getTurnoAssignee(turno) || 'Sin asignar';
                                  const turnoMeta =
                                    ESTADO_TURNO_STYLES[turno.estado] ??
                                    ESTADO_TURNO_STYLES.abierto;
                                  const { inicio, fin } = getTurnoTimeRange(turno, slot.jornada);
                                  const isDraggingThis = draggedTurno?.id === turno.id;
                                  const isMovingThis = movingTurnoId === turno.id;

                                  return (
                                    <div
                                      key={turno.id}
                                      draggable
                                      onDragStart={(e) => handleCardDragStart(e, turno)}
                                      onDragEnd={handleCardDragEnd}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditTurnoModal(turno);
                                      }}
                                      title="Arrastra para mover o clic para editar / relevo / eliminar"
                                      className={`group relative rounded-xl border p-2.5 transition shadow-2xs cursor-grab active:cursor-grabbing ${
                                        isRelevo ? RELEVO_CARD_STYLE : slotStyle.card
                                      } ${isDraggingThis ? 'opacity-45 scale-[0.99]' : ''} ${
                                        isMovingThis ? 'opacity-60' : ''
                                      } ${draggedTurno ? 'pointer-events-none' : ''}`}
                                    >
                                      <div className="flex items-start justify-between gap-1.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                          <span
                                            className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-semibold shrink-0 ${getAvatarTone(
                                              assigneeName
                                            )}`}
                                          >
                                            {getInitials(assigneeName)}
                                          </span>
                                          <div className="min-w-0">
                                            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                              {assigneeName}
                                            </div>
                                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                              {inicio} – {fin}
                                            </div>
                                          </div>
                                        </div>
                                      </div>

                                      {isRelevo && turno.trabajador_saliente && (
                                        <div className="mt-1.5 text-[10px] text-amber-800/85 dark:text-amber-300/85 truncate">
                                          {turno.trabajador_saliente} → {assigneeName}
                                        </div>
                                      )}

                                      {(isRelevo || turno.estado !== 'abierto') && (
                                        <div className="mt-1.5 flex items-center gap-1 flex-wrap">
                                          {isRelevo && (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-100/90 dark:bg-amber-900/50 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                                              Relevo
                                            </span>
                                          )}
                                          {turno.estado !== 'abierto' && (
                                            <span
                                              className={`inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-medium border ${turnoMeta.badge}`}
                                            >
                                              {turnoMeta.label}
                                            </span>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}

                                <button
                                  type="button"
                                  onClick={() =>
                                    openCreateTurnoModal({
                                      fecha: day.ymd,
                                      jornada: slot.jornada,
                                      saliente:
                                        selectedEncargado ||
                                        defaultEncargado?.nombre ||
                                        defaultWorker,
                                    })
                                  }
                                  className="opacity-0 group-hover/cell:opacity-100 focus-visible:opacity-100 transition-opacity mt-auto py-1 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-700 text-[10px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800/50 cursor-pointer"
                                >
                                  + Agregar otro
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        /* SECTION 1B: Vista Lista (Original Form + Shifts Table) */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleCrearTurno}
            className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4"
          >
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Abrir Turno Laboral
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Registra apertura, entrega y recepción de turno operativo.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Jornada
                </label>
                <select
                  value={jornada}
                  onChange={(e) => setJornada(e.target.value as JornadaTurno)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="Mañana">Mañana</option>
                  <option value="Tarde">Tarde</option>
                  <option value="Noche">Noche</option>
                  <option value="Completa">Completa</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Encargado Saliente / Responsable
              </label>
              <input
                type="text"
                list="encargados-area-list"
                value={trabajadorSaliente}
                onChange={(e) => setTrabajadorSaliente(e.target.value)}
                placeholder="Nombre del funcionario o encargado de área"
                required
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Encargado Entrante / Reemplazo (opcional)
              </label>
              <input
                type="text"
                list="encargados-area-list"
                value={trabajadorEntrante}
                onChange={(e) => setTrabajadorEntrante(e.target.value)}
                placeholder="Quien recibe o reemplaza el turno"
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Observaciones de entrega
              </label>
              <textarea
                rows={3}
                value={observaciones}
                onChange={(e) => setObservaciones(e.target.value)}
                placeholder="Estado de salas, llaves, novedades relevantes..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingTurno}
              className="w-full py-2 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
            >
              {savingTurno ? 'Guardando...' : 'Abrir Turno Laboral'}
            </button>
          </form>

          {/* Shifts Table */}
          <div className="lg:col-span-2 bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs flex flex-col">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  Historial y Traspaso de Turnos
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {turnos.length} turno(s) registrado(s)
                </p>
              </div>
            </div>

            <div className="overflow-x-auto flex-1">
              {loading ? (
                <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
                  Cargando turnos...
                </div>
              ) : turnos.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay turnos laborales registrados aún.
                </div>
              ) : (
                <table className="w-full min-w-[600px]">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Fecha / Jornada
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Saliente → Entrante
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Estado
                      </th>
                      <th className="px-4 py-2.5 text-right text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Acción
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {turnos.map((t) => {
                      const meta = ESTADO_TURNO_STYLES[t.estado] ?? ESTADO_TURNO_STYLES.abierto;
                      const busy = updatingTurnoId === t.id;
                      const inferredJornada = inferJornadaFromTurno(t);
                      return (
                        <tr key={t.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                          <td className="px-4 py-3 tabular-nums">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {t.fecha}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {t.jornada || inferredJornada}
                              {t.hora_apertura ? ` · ${t.hora_apertura}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-zinc-900 dark:text-zinc-100 font-medium">
                              {t.trabajador_saliente || '—'}{' '}
                              <span className="text-zinc-400">→</span>{' '}
                              {t.trabajador_entrante || 'Por asignar'}
                            </div>
                            {t.observaciones && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                                {t.observaciones}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openRelevoModal({
                                    fecha: t.fecha,
                                    jornada: inferredJornada,
                                    saliente: t.trabajador_entrante || t.trabajador_saliente,
                                  })
                                }
                                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium transition cursor-pointer"
                              >
                                Relevo
                              </button>
                              {t.estado === 'abierto' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleTransitionTurno(t, 'entregado')}
                                  className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 font-medium transition cursor-pointer disabled:opacity-50"
                                >
                                  Entregar
                                </button>
                              )}
                              {t.estado === 'entregado' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleTransitionTurno(t, 'recibido')}
                                  className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 font-medium transition cursor-pointer disabled:opacity-50"
                                >
                                  Confirmar recepción
                                </button>
                              )}
                              {t.estado === 'recibido' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleTransitionTurno(t, 'cerrado')}
                                  className="px-2.5 py-1 rounded-md bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 font-medium transition cursor-pointer disabled:opacity-50"
                                >
                                  Cerrar turno
                                </button>
                              )}
                              {t.estado === 'cerrado' && (
                                <span className="text-[11px] text-zinc-400">Finalizado</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: Persistent Operational Pendings across shifts */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Pendientes Operativos Persistentes
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900/60">
                {activosCount} activo(s)
              </span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Los pendientes no resueltos se mantienen visibles entre cambios de turno hasta su cierre.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg text-xs">
            {(
              [
                ['activos', 'Activos'],
                ['todos', 'Todos'],
                ['resuelto', 'Resueltos'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setPendFilter(val)}
                className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                  pendFilter === val
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Create Pending Form */}
        <form
          onSubmit={handleCrearPendiente}
          className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800"
        >
          <div className="md:col-span-4">
            <input
              type="text"
              value={pendTitulo}
              onChange={(e) => setPendTitulo(e.target.value)}
              placeholder="Nuevo pendiente operativo..."
              required
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <div className="md:col-span-3">
            <input
              type="text"
              value={pendDescripcion}
              onChange={(e) => setPendDescripcion(e.target.value)}
              placeholder="Detalle / ubicación (opcional)"
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <div className="md:col-span-2">
            <select
              value={pendPrioridad}
              onChange={(e) => setPendPrioridad(e.target.value as Prioridad)}
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="baja">Prioridad Baja</option>
              <option value="media">Prioridad Media</option>
              <option value="alta">Prioridad Alta</option>
              <option value="critica">Prioridad Crítica</option>
            </select>
          </div>
          <div className="md:col-span-2">
            <input
              type="text"
              value={pendResponsable}
              onChange={(e) => setPendResponsable(e.target.value)}
              placeholder="Responsable"
              className="w-full px-3 py-2 rounded-lg text-xs bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
          <div className="md:col-span-1">
            <button
              type="submit"
              disabled={savingPend}
              className="w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
            >
              {savingPend ? '...' : 'Agregar'}
            </button>
          </div>
        </form>

        {/* Pendings List */}
        {visiblePendientes.length === 0 ? (
          <div className="py-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
            No hay pendientes operativos en esta vista.
          </div>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
            {visiblePendientes.map((p) => {
              const prio = PRIORIDAD_STYLES[p.prioridad] ?? PRIORIDAD_STYLES.media;
              const busy = updatingPendId === p.id;
              const titleText = p.titulo || p.descripcion;
              const workerName = p.responsable || p.creado_por || 'Sin asignar';

              return (
                <div
                  key={p.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-zinc-900 hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${prio.badge}`}
                      >
                        {prio.label}
                      </span>
                      <span
                        className={`text-sm font-medium ${
                          p.estado === 'resuelto'
                            ? 'line-through text-zinc-400 dark:text-zinc-500'
                            : 'text-zinc-900 dark:text-zinc-100'
                        }`}
                      >
                        {titleText}
                      </span>
                    </div>
                    {p.titulo && p.descripcion && p.descripcion !== p.titulo && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {p.descripcion}
                      </p>
                    )}
                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                      Responsable: {workerName} · Estado:{' '}
                      <span className="font-medium text-zinc-600 dark:text-zinc-300">
                        {p.estado === 'en_proceso'
                          ? 'En proceso'
                          : p.estado === 'resuelto'
                          ? 'Resuelto'
                          : 'Pendiente'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {p.estado === 'pendiente' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleEstadoPendiente(p, 'en_proceso')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-sky-200 dark:border-sky-900/60 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition cursor-pointer disabled:opacity-50"
                      >
                        En proceso
                      </button>
                    )}
                    {p.estado !== 'resuelto' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleEstadoPendiente(p, 'resuelto')}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer disabled:opacity-50"
                      >
                        Marcar resuelto
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal: Agregar / Editar / Relevo / Eliminar Turno */}
      {turnoModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingModalTurno && !deletingModalTurno) {
              setTurnoModalOpen(false);
              setEditingTurnoId(null);
            }
          }}
        >
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {modalMode === 'editar'
                    ? 'Editar Turno / Relevo'
                    : modalMode === 'relevo'
                    ? 'Cambio de Turno / Reemplazo'
                    : 'Agregar Turno'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  {modalMode === 'editar'
                    ? 'Modifica encargado, fecha, jornada, horario, relevo u observaciones.'
                    : modalMode === 'relevo'
                    ? 'Registra un relevo o reemplazo de Encargado de Área Deportiva.'
                    : 'Programa un nuevo turno de encargado de área deportiva.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTurnoModalOpen(false);
                  setEditingTurnoId(null);
                }}
                aria-label="Cerrar modal de turno"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmitModalTurno} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={modalFecha}
                    onChange={(e) => setModalFecha(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-zinc-100/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Jornada
                  </label>
                  <select
                    value={modalJornada}
                    onChange={(e) => handleModalJornadaChange(e.target.value as JornadaTurno)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                  >
                    <option value="Mañana">Mañana (07:00 – 13:00)</option>
                    <option value="Tarde">Tarde (13:00 – 19:00)</option>
                    <option value="Noche">Noche (19:00 – 22:00)</option>
                    <option value="Completa">Completa (08:00 – 22:00)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Hora inicio
                  </label>
                  <input
                    type="time"
                    value={modalHoraInicio}
                    onChange={(e) => setModalHoraInicio(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Hora fin
                  </label>
                  <input
                    type="time"
                    value={modalHoraFin}
                    onChange={(e) => setModalHoraFin(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800"
                  />
                </div>
                {modalMode === 'editar' && (
                  <div className="col-span-2 sm:col-span-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Estado
                    </label>
                    <select
                      value={modalEstado}
                      onChange={(e) => setModalEstado(e.target.value as EstadoTurnoLaboral)}
                      className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
                    >
                      <option value="abierto">Abierto</option>
                      <option value="entregado">Entregado</option>
                      <option value="recibido">Recibido</option>
                      <option value="cerrado">Cerrado</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {modalMode === 'relevo' ? 'Encargado saliente' : 'Encargado titular / Saliente'}
                </label>
                <input
                  type="text"
                  list="encargados-area-list"
                  value={modalSaliente}
                  onChange={(e) => setModalSaliente(e.target.value)}
                  required
                  placeholder="Nombre del encargado responsable"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800"
                />
                {encargadosArea.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {encargadosArea.map((enc) => (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() => setModalSaliente(enc.nombre)}
                        className={`px-2 py-0.5 rounded-md text-[11px] border transition cursor-pointer ${
                          modalSaliente.trim().toLowerCase() === enc.nombre.trim().toLowerCase()
                            ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-zinc-400'
                        }`}
                      >
                        {enc.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {modalMode === 'relevo'
                    ? 'Encargado entrante / Reemplazo'
                    : 'Encargado entrante / Relevo (opcional)'}
                </label>
                <input
                  type="text"
                  list="encargados-area-list"
                  value={modalEntrante}
                  onChange={(e) => setModalEntrante(e.target.value)}
                  required={modalMode === 'relevo'}
                  autoFocus={modalMode === 'relevo'}
                  placeholder="Nombre del encargado que recibe o reemplaza"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800"
                />
                {encargadosArea.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    {encargadosArea.map((enc) => (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() => setModalEntrante(enc.nombre)}
                        className={`px-2 py-0.5 rounded-md text-[11px] border transition cursor-pointer ${
                          modalEntrante.trim().toLowerCase() === enc.nombre.trim().toLowerCase()
                            ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500'
                        }`}
                      >
                        {enc.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Observaciones
                </label>
                <textarea
                  rows={2}
                  value={modalObs}
                  onChange={(e) => setModalObs(e.target.value)}
                  placeholder="Motivo del relevo, entrega de llaves y novedades..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 resize-none"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {modalMode === 'editar' && editingTurnoId !== null ? (
                  <button
                    type="button"
                    disabled={deletingModalTurno || savingModalTurno}
                    onClick={() => void handleDeleteModalTurno()}
                    className="px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingModalTurno ? 'Eliminando...' : 'Eliminar'}
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTurnoModalOpen(false);
                      setEditingTurnoId(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingModalTurno || deletingModalTurno}
                    className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 disabled:opacity-50 text-white dark:text-zinc-900 text-xs font-medium transition cursor-pointer"
                  >
                    {savingModalTurno
                      ? 'Guardando...'
                      : modalMode === 'editar'
                      ? 'Guardar Cambios'
                      : modalMode === 'relevo'
                      ? 'Registrar Reemplazo'
                      : 'Guardar Turno'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
