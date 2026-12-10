'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

export type ModuloCalendario = 'personal' | 'inventario' | 'mantenimiento' | string;

export type EstadoEventoModular =
  | 'programado'
  | 'pendiente'
  | 'en_proceso'
  | 'completado'
  | 'cancelado';

export interface CalendarioModularPanelProps {
  modulo: ModuloCalendario;
  titulo: string;
  subtitulo: string;
  etiquetaRecurso: string;
  canEdit: boolean;
}

interface EventoModular {
  id: number;
  modulo: string;
  titulo: string;
  responsable: string;
  fecha: string; // YYYY-MM-DD
  horaInicio: string; // HH:mm
  horaFin: string; // HH:mm
  estado: EstadoEventoModular;
  notas: string;
}

interface ResponsableOption {
  id: number;
  nombre: string;
  tipo: string;
  especialidades: string;
  activo: number;
}

type ViewMode = 'day' | 'week' | 'month';

const DIAS_SEMANA = [
  { num: 1, label: 'Lunes', short: 'Lun' },
  { num: 2, label: 'Martes', short: 'Mar' },
  { num: 3, label: 'Miércoles', short: 'Mié' },
  { num: 4, label: 'Jueves', short: 'Jue' },
  { num: 5, label: 'Viernes', short: 'Vie' },
  { num: 6, label: 'Sábado', short: 'Sáb' },
  { num: 7, label: 'Domingo', short: 'Dom' },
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

const START_HOUR = 7;
const END_HOUR = 22;
const HOUR_HEIGHT = 64;
const TOTAL_HOURS = END_HOUR - START_HOUR;
const GRID_HEIGHT = TOTAL_HOURS * HOUR_HEIGHT;

const HOURS = Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => START_HOUR + i);

const TIME_SLOTS: string[] = Array.from({ length: TOTAL_HOURS * 2 + 1 }, (_, i) => {
  const totalMinutes = START_HOUR * 60 + i * 30;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

const START_TIME_SLOTS = TIME_SLOTS.slice(0, -1);
const END_TIME_SLOTS = TIME_SLOTS.slice(1);

interface WorkerPalette {
  card: string;
  cardBg: string;
  dot: string;
  title: string;
  sub: string;
  deleteBtn: string;
}

const PALETTES: WorkerPalette[] = [
  {
    card: 'bg-emerald-50/95 dark:bg-emerald-950/55 border-emerald-200/90 dark:border-emerald-800/70 hover:border-emerald-300 dark:hover:border-emerald-700',
    cardBg: 'bg-emerald-50/95 dark:bg-emerald-950/55',
    dot: 'bg-emerald-500',
    title: 'text-emerald-950 dark:text-emerald-100',
    sub: 'text-emerald-700/85 dark:text-emerald-300/85',
    deleteBtn: 'text-emerald-600/70 hover:text-rose-600 dark:text-emerald-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-sky-50/95 dark:bg-sky-950/55 border-sky-200/90 dark:border-sky-800/70 hover:border-sky-300 dark:hover:border-sky-700',
    cardBg: 'bg-sky-50/95 dark:bg-sky-950/55',
    dot: 'bg-sky-500',
    title: 'text-sky-950 dark:text-sky-100',
    sub: 'text-sky-700/85 dark:text-sky-300/85',
    deleteBtn: 'text-sky-600/70 hover:text-rose-600 dark:text-sky-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-amber-50/95 dark:bg-amber-950/55 border-amber-200/90 dark:border-amber-800/70 hover:border-amber-300 dark:hover:border-amber-700',
    cardBg: 'bg-amber-50/95 dark:bg-amber-950/55',
    dot: 'bg-amber-500',
    title: 'text-amber-950 dark:text-amber-100',
    sub: 'text-amber-800/85 dark:text-amber-300/85',
    deleteBtn: 'text-amber-700/70 hover:text-rose-600 dark:text-amber-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-violet-50/95 dark:bg-violet-950/55 border-violet-200/90 dark:border-violet-800/70 hover:border-violet-300 dark:hover:border-violet-700',
    cardBg: 'bg-violet-50/95 dark:bg-violet-950/55',
    dot: 'bg-violet-500',
    title: 'text-violet-950 dark:text-violet-100',
    sub: 'text-violet-700/85 dark:text-violet-300/85',
    deleteBtn: 'text-violet-600/70 hover:text-rose-600 dark:text-violet-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-indigo-50/95 dark:bg-indigo-950/55 border-indigo-200/90 dark:border-indigo-800/70 hover:border-indigo-300 dark:hover:border-indigo-700',
    cardBg: 'bg-indigo-50/95 dark:bg-indigo-950/55',
    dot: 'bg-indigo-500',
    title: 'text-indigo-950 dark:text-indigo-100',
    sub: 'text-indigo-700/85 dark:text-indigo-300/85',
    deleteBtn: 'text-indigo-600/70 hover:text-rose-600 dark:text-indigo-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-rose-50/95 dark:bg-rose-950/55 border-rose-200/90 dark:border-rose-800/70 hover:border-rose-300 dark:hover:border-rose-700',
    cardBg: 'bg-rose-50/95 dark:bg-rose-950/55',
    dot: 'bg-rose-500',
    title: 'text-rose-950 dark:text-rose-100',
    sub: 'text-rose-700/85 dark:text-rose-300/85',
    deleteBtn: 'text-rose-600/70 hover:text-rose-700 dark:text-rose-300/70 dark:hover:text-rose-200',
  },
];

const ESTADO_OPTIONS: { value: EstadoEventoModular; label: string }[] = [
  { value: 'programado', label: 'Programado' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'completado', label: 'Completado' },
  { value: 'cancelado', label: 'Cancelado' },
];

const ESTADO_META: Record<EstadoEventoModular, { label: string; badgeClass: string }> = {
  programado: {
    label: 'Programado',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
  pendiente: {
    label: 'Pendiente',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/70',
  },
  en_proceso: {
    label: 'En proceso',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/70',
  },
  completado: {
    label: 'Completado',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70',
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass:
      'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/70',
  },
};

const TIPO_RESPONSABLE_LABELS: Record<string, string> = {
  profesor: 'Profesor',
  encargado_area: 'Encargado de Área',
  club: 'Club',
  particular: 'Particular',
};

function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseTimeToMinutes(timeStr: string): number {
  const [hStr, mStr] = (timeStr || '08:00').split(':');
  const h = Number.parseInt(hStr || '8', 10);
  const m = Number.parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return START_HOUR * 60;
  return h * 60 + m;
}

function minutesToHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const jsDay = d.getDay();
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

function normalizeEstado(raw: unknown): EstadoEventoModular {
  const clean = String(raw ?? 'programado')
    .trim()
    .toLowerCase();
  if (clean === 'pendiente') return 'pendiente';
  if (clean === 'en_proceso' || clean === 'en_curso') return 'en_proceso';
  if (clean === 'completado' || clean === 'resuelto' || clean === 'finalizado') return 'completado';
  if (clean === 'cancelado') return 'cancelado';
  return 'programado';
}

function normalizeEvento(raw: Record<string, unknown>, fallbackModulo: string): EventoModular {
  return {
    id: Number(raw.id),
    modulo: String(raw.modulo ?? fallbackModulo),
    titulo: String(raw.titulo ?? raw.actividad ?? raw.nombre ?? '').trim() || 'Actividad sin título',
    responsable: String(
      raw.responsable ??
        raw.responsable_nombre ??
        raw.trabajador ??
        raw.profesor_nombre ??
        raw.asignado_a ??
        ''
    ).trim(),
    fecha: String(raw.fecha ?? raw.fecha_inicio ?? '').slice(0, 10),
    horaInicio: String(raw.hora_inicio ?? raw.horaInicio ?? '09:00').slice(0, 5),
    horaFin: String(raw.hora_fin ?? raw.horaFin ?? '10:00').slice(0, 5),
    estado: normalizeEstado(raw.estado),
    notas: String(raw.notas ?? raw.descripcion ?? raw.observaciones ?? ''),
  };
}

function hashWorkerIndex(name: string): number {
  const clean = name.trim().toLowerCase();
  if (!clean) return 0;
  let hash = 0;
  for (let i = 0; i < clean.length; i++) {
    hash = (hash * 31 + clean.charCodeAt(i)) >>> 0;
  }
  return hash % PALETTES.length;
}

interface PositionedEvento {
  evento: EventoModular;
  top: number;
  height: number;
  col: number;
  totalCols: number;
}

function layoutDayEventos(dayEventos: EventoModular[]): PositionedEvento[] {
  const minMinutes = START_HOUR * 60;
  const maxMinutes = END_HOUR * 60;

  const items = dayEventos
    .map((evento) => {
      const rawStart = parseTimeToMinutes(evento.horaInicio);
      const rawEnd = parseTimeToMinutes(evento.horaFin);
      const start = Math.max(minMinutes, Math.min(maxMinutes - 30, rawStart));
      const end = Math.max(
        start + 30,
        Math.min(maxMinutes, rawEnd > rawStart ? rawEnd : rawStart + 60)
      );
      return { evento, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  const result: PositionedEvento[] = [];
  let cluster: typeof items = [];
  let clusterEnd = -1;

  const flushCluster = () => {
    if (cluster.length === 0) return;
    const colEnds: number[] = [];
    const assigned = cluster.map((item) => {
      let col = colEnds.findIndex((endTime) => endTime <= item.start);
      if (col === -1) {
        col = colEnds.length;
        colEnds.push(item.end);
      } else {
        colEnds[col] = item.end;
      }
      return { ...item, col };
    });
    const totalCols = Math.max(1, colEnds.length);
    for (const item of assigned) {
      const top = ((item.start - minMinutes) / 60) * HOUR_HEIGHT;
      const height = Math.max(36, ((item.end - item.start) / 60) * HOUR_HEIGHT - 2);
      result.push({
        evento: item.evento,
        top,
        height,
        col: item.col,
        totalCols,
      });
    }
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of items) {
    if (cluster.length === 0 || item.start < clusterEnd) {
      cluster.push(item);
      clusterEnd = Math.max(clusterEnd, item.end);
    } else {
      flushCluster();
      cluster.push(item);
      clusterEnd = item.end;
    }
  }
  flushCluster();

  return result;
}

interface ConflictAlertState {
  message: string;
  responsable?: string;
  titulo?: string;
  fecha?: string;
  horaInicio?: string;
  horaFin?: string;
  moduloConflicto?: string;
}

export default function CalendarioModularPanel({
  modulo,
  titulo,
  subtitulo,
  etiquetaRecurso,
  canEdit,
}: CalendarioModularPanelProps) {
  const [eventos, setEventos] = useState<EventoModular[]>([]);
  const [responsablesCatalog, setResponsablesCatalog] = useState<ResponsableOption[]>([]);
  const [selectedResponsable, setSelectedResponsable] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [now, setNow] = useState<Date>(() => new Date());
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Modal state (Crear / Editar / Cambiar estado / Eliminar)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingEvento, setEditingEvento] = useState<EventoModular | null>(null);
  const [formTitulo, setFormTitulo] = useState('');
  const [formResponsable, setFormResponsable] = useState('');
  const [formFecha, setFormFecha] = useState(() => toYMD(new Date()));
  const [formHoraInicio, setFormHoraInicio] = useState('09:00');
  const [formHoraFin, setFormHoraFin] = useState('10:00');
  const [formEstado, setFormEstado] = useState<EstadoEventoModular>('programado');
  const [formNotas, setFormNotas] = useState('');
  const [responsableDropdownOpen, setResponsableDropdownOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Conflict state (409 worker schedule clash)
  const [conflictAlert, setConflictAlert] = useState<ConflictAlertState | null>(null);
  const [highlightedConflictId, setHighlightedConflictId] = useState<number | null>(null);

  // Drag & Drop state
  const [draggedEvento, setDraggedEvento] = useState<EventoModular | null>(null);
  const [dropTarget, setDropTarget] = useState<{ fecha: string; hora?: string } | null>(null);
  const [movingEventoId, setMovingEventoId] = useState<number | null>(null);

  const modularApiUrl = useMemo(
    () => `/api/calendario-modular?modulo=${encodeURIComponent(modulo)}`,
    [modulo]
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const fetchEventosData = useCallback(async (): Promise<{
    eventos?: EventoModular[];
    error?: string;
  }> => {
    try {
      const res = await fetch(modularApiUrl, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          error:
            typeof data?.error === 'string' && data.error
              ? data.error
              : `No se pudo cargar ${titulo.toLowerCase()}`,
        };
      }
      const rawList = Array.isArray(data)
        ? data
        : data.eventos ?? data.items ?? data.bloques ?? data.horarios ?? data.calendario ?? [];
      const list: EventoModular[] = Array.isArray(rawList)
        ? rawList.map((item: Record<string, unknown>) => normalizeEvento(item, modulo))
        : [];
      return { eventos: list };
    } catch {
      return { error: `Error de conexión al cargar ${titulo.toLowerCase()}` };
    }
  }, [modularApiUrl, modulo, titulo]);

  const cargarEventos = useCallback(async () => {
    const result = await fetchEventosData();
    if (result.error) {
      setFeedback({ type: 'error', message: result.error });
    } else if (result.eventos) {
      setEventos(result.eventos);
    }
    setLoading(false);
  }, [fetchEventosData]);

  const fetchResponsablesData = useCallback(async (): Promise<ResponsableOption[] | null> => {
    try {
      const res = await fetch('/api/responsables', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json().catch(() => ({}));
      const rawList = Array.isArray(data) ? data : data.responsables ?? data.items ?? [];
      if (!Array.isArray(rawList)) return null;
      return rawList
        .map((r: Record<string, unknown>) => ({
          id: Number(r.id),
          nombre: String(r.nombre ?? '').trim(),
          tipo: String(r.tipo ?? 'profesor'),
          especialidades: String(r.especialidades ?? ''),
          activo:
            r.activo === undefined
              ? 1
              : r.activo === true || r.activo === 1 || r.activo === '1'
              ? 1
              : 0,
        }))
        .filter((r) => r.nombre.length > 0 && r.activo === 1)
        .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchEventosData().then((result) => {
      if (!active) return;
      if (result.error) {
        setFeedback({ type: 'error', message: result.error });
      } else if (result.eventos) {
        setEventos(result.eventos);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchEventosData]);

  useEffect(() => {
    let active = true;
    void fetchResponsablesData().then((list) => {
      if (!active || !list) return;
      setResponsablesCatalog(list);
    });
    return () => {
      active = false;
    };
  }, [fetchResponsablesData]);

  // Trabajadores con contador para pills superiores
  const trabajadoresConConteo = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of eventos) {
      const name = ev.responsable.trim() || 'Sin asignar';
      map.set(name, (map.get(name) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .map(([nombre, count]) => ({
        nombre,
        count,
        palette: PALETTES[hashWorkerIndex(nombre)],
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }, [eventos]);

  const effectiveSelectedResponsable = useMemo(() => {
    if (selectedResponsable === 'all') return 'all';
    const exists = trabajadoresConConteo.some((w) => w.nombre === selectedResponsable);
    return exists ? selectedResponsable : 'all';
  }, [selectedResponsable, trabajadoresConConteo]);

  const filteredEventos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eventos
      .filter((ev) => {
        const respName = ev.responsable.trim() || 'Sin asignar';
        if (effectiveSelectedResponsable !== 'all' && respName !== effectiveSelectedResponsable) {
          return false;
        }
        if (!q) return true;
        return (
          ev.titulo.toLowerCase().includes(q) ||
          respName.toLowerCase().includes(q) ||
          ev.notas.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio));
  }, [eventos, effectiveSelectedResponsable, searchQuery]);

  const eventosByFecha = useMemo(() => {
    const map = new Map<string, EventoModular[]>();
    for (const ev of filteredEventos) {
      const list = map.get(ev.fecha) ?? [];
      list.push(ev);
      map.set(ev.fecha, list);
    }
    return map;
  }, [filteredEventos]);

  const conflictIds = useMemo(() => {
    const ids = new Set<number>();
    for (let i = 0; i < eventos.length; i++) {
      const a = eventos[i];
      if (!a.responsable.trim() || a.estado === 'cancelado') continue;
      const startA = parseTimeToMinutes(a.horaInicio);
      const endA = parseTimeToMinutes(a.horaFin);
      for (let j = i + 1; j < eventos.length; j++) {
        const b = eventos[j];
        if (!b.responsable.trim() || b.estado === 'cancelado') continue;
        if (
          a.fecha === b.fecha &&
          a.responsable.trim().toLowerCase() === b.responsable.trim().toLowerCase()
        ) {
          const startB = parseTimeToMinutes(b.horaInicio);
          const endB = parseTimeToMinutes(b.horaFin);
          if (startA < endB && endA > startB) {
            ids.add(a.id);
            ids.add(b.id);
          }
        }
      }
    }
    if (highlightedConflictId !== null && eventos.some((e) => e.id === highlightedConflictId)) {
      ids.add(highlightedConflictId);
    }
    return ids;
  }, [eventos, highlightedConflictId]);

  // Day view info
  const selectedYMD = useMemo(() => toYMD(anchorDate), [anchorDate]);
  const selectedDiaNum = useMemo(() => getDiaSemanaNum(anchorDate), [anchorDate]);
  const selectedDiaInfo = DIAS_SEMANA[selectedDiaNum - 1] ?? DIAS_SEMANA[0];
  const isSelectedToday = isSameDay(anchorDate, now);
  const selectedDayEventos = useMemo(
    () => eventosByFecha.get(selectedYMD) ?? [],
    [eventosByFecha, selectedYMD]
  );

  // Week view days
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate);
    return DIAS_SEMANA.map((dia, idx) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      return {
        ...dia,
        date,
        ymd: toYMD(date),
        dayNum: date.getDate(),
        isToday: isSameDay(date, now),
      };
    });
  }, [anchorDate, now]);

  // Month grid cells
  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstOfMonth = new Date(year, month, 1);
    const lastOfMonth = new Date(year, month + 1, 0);
    const gridStart = getMondayOfWeek(firstOfMonth);
    const lastMonday = getMondayOfWeek(lastOfMonth);
    const gridEnd = new Date(
      lastMonday.getFullYear(),
      lastMonday.getMonth(),
      lastMonday.getDate() + 6
    );

    const cells: {
      date: Date;
      ymd: string;
      dayNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      key: string;
    }[] = [];

    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    while (cursor <= gridEnd) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      const ymd = toYMD(d);
      cells.push({
        date: d,
        ymd,
        dayNum: d.getDate(),
        isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
        isToday: isSameDay(d, now),
        key: ymd,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return cells;
  }, [anchorDate, now]);

  // Visible count + header meta
  const calendarMeta = useMemo(() => {
    if (viewMode === 'day') {
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[anchorDate.getMonth()];
      const badgeDay = String(anchorDate.getDate()).padStart(2, '0');
      const rangeLabel = `${selectedDiaInfo.label} ${anchorDate.getDate()} de ${MESES_LARGO[anchorDate.getMonth()].toLowerCase()}, ${anchorDate.getFullYear()}`;
      return {
        monthTitle,
        badgeMonth,
        badgeDay,
        rangeLabel,
        count: selectedDayEventos.length,
      };
    }

    if (viewMode === 'month') {
      const monthKey = `${anchorDate.getFullYear()}-${String(anchorDate.getMonth() + 1).padStart(2, '0')}`;
      const monthCount = filteredEventos.filter((ev) => ev.fecha.startsWith(monthKey)).length;
      const isCurrentMonth =
        anchorDate.getMonth() === now.getMonth() && anchorDate.getFullYear() === now.getFullYear();
      const refDate = isCurrentMonth
        ? now
        : new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[refDate.getMonth()];
      const badgeDay = String(refDate.getDate()).padStart(2, '0');
      const rangeLabel = `Vista mensual · ${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      return {
        monthTitle,
        badgeMonth,
        badgeDay,
        rangeLabel,
        count: monthCount,
      };
    }

    const first = weekDays[0].date;
    const last = weekDays[6].date;
    const weekSet = new Set(weekDays.map((d) => d.ymd));
    const weekCount = filteredEventos.filter((ev) => weekSet.has(ev.fecha)).length;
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

    return {
      monthTitle,
      badgeMonth,
      badgeDay,
      rangeLabel,
      count: weekCount,
    };
  }, [
    viewMode,
    anchorDate,
    selectedDiaInfo.label,
    selectedDayEventos.length,
    filteredEventos,
    now,
    weekDays,
  ]);

  const currentTimeIndicator = useMemo(() => {
    const minutes = now.getHours() * 60 + now.getMinutes();
    const minMinutes = START_HOUR * 60;
    const maxMinutes = END_HOUR * 60;
    if (minutes < minMinutes || minutes > maxMinutes) return null;
    const top = ((minutes - minMinutes) / 60) * HOUR_HEIGHT;
    const label = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return { top, label };
  }, [now]);

  const responsablesSugeridos = useMemo(() => {
    const seen = new Set<string>();
    const combined: { nombre: string; tipo: string; especialidades: string }[] = [];

    for (const r of responsablesCatalog) {
      const key = r.nombre.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        combined.push({
          nombre: r.nombre,
          tipo: TIPO_RESPONSABLE_LABELS[r.tipo] ?? r.tipo,
          especialidades: r.especialidades,
        });
      }
    }

    for (const ev of eventos) {
      const clean = ev.responsable.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        combined.push({ nombre: clean, tipo: etiquetaRecurso, especialidades: '' });
      }
    }

    const q = formResponsable.trim().toLowerCase();
    if (!q) return combined.slice(0, 10);
    return combined
      .filter((item) => item.nombre.toLowerCase().includes(q))
      .slice(0, 10);
  }, [responsablesCatalog, eventos, etiquetaRecurso, formResponsable]);

  const handleNavigate = (direction: -1 | 1) => {
    setAnchorDate((prev) => {
      if (viewMode === 'day') {
        return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction);
      }
      if (viewMode === 'month') {
        return new Date(prev.getFullYear(), prev.getMonth() + direction, 1);
      }
      return new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + direction * 7);
    });
  };

  const handleToday = () => {
    setAnchorDate(new Date());
  };

  const openCreateModal = (prefillFecha?: string, prefillHour?: number) => {
    if (!canEdit) return;
    setEditingEvento(null);
    setConfirmDelete(false);
    setFormTitulo('');
    setFormResponsable(
      effectiveSelectedResponsable !== 'all' && effectiveSelectedResponsable !== 'Sin asignar'
        ? effectiveSelectedResponsable
        : ''
    );
    setFormFecha(prefillFecha ?? selectedYMD);
    const startHour = prefillHour ?? 9;
    const clampedStart = Math.max(START_HOUR, Math.min(END_HOUR - 1, startHour));
    setFormHoraInicio(formatHourLabel(clampedStart));
    setFormHoraFin(formatHourLabel(Math.min(END_HOUR, clampedStart + 1)));
    setFormEstado('programado');
    setFormNotas('');
    setResponsableDropdownOpen(false);
    setModalOpen(true);
  };

  const openEventoModal = (evento: EventoModular) => {
    setEditingEvento(evento);
    setConfirmDelete(false);
    setFormTitulo(evento.titulo);
    setFormResponsable(evento.responsable);
    setFormFecha(evento.fecha);
    setFormHoraInicio(evento.horaInicio);
    setFormHoraFin(evento.horaFin);
    setFormEstado(evento.estado);
    setFormNotas(evento.notas);
    setResponsableDropdownOpen(false);
    setModalOpen(true);
  };

  const openConflictFromResponse = useCallback(
    (data: Record<string, unknown>) => {
      const conflicto = (data?.conflicto ?? data?.conflict ?? {}) as Record<string, unknown>;
      const rawConflictId = conflicto?.id;
      const parsedConflictId =
        typeof rawConflictId === 'number' || typeof rawConflictId === 'string'
          ? Number(rawConflictId)
          : NaN;
      setHighlightedConflictId(
        Number.isFinite(parsedConflictId) && parsedConflictId > 0 ? parsedConflictId : null
      );

      const respName =
        typeof conflicto?.responsable === 'string'
          ? conflicto.responsable
          : typeof conflicto?.responsable_nombre === 'string'
          ? conflicto.responsable_nombre
          : typeof conflicto?.trabajador === 'string'
          ? conflicto.trabajador
          : undefined;

      const conflictTitle =
        typeof conflicto?.titulo === 'string'
          ? conflicto.titulo
          : typeof conflicto?.actividad === 'string'
          ? conflicto.actividad
          : undefined;

      const conflictInicio =
        typeof conflicto?.hora_inicio === 'string'
          ? conflicto.hora_inicio
          : typeof conflicto?.horaInicio === 'string'
          ? conflicto.horaInicio
          : undefined;

      const conflictFin =
        typeof conflicto?.hora_fin === 'string'
          ? conflicto.hora_fin
          : typeof conflicto?.horaFin === 'string'
          ? conflicto.horaFin
          : undefined;

      const conflictModulo =
        typeof conflicto?.modulo === 'string' ? conflicto.modulo : undefined;

      const conflictFecha =
        typeof conflicto?.fecha === 'string' ? conflicto.fecha : undefined;

      setConflictAlert({
        message:
          typeof data?.error === 'string' && data.error
            ? data.error
            : typeof data?.message === 'string' && data.message
            ? data.message
            : `El ${etiquetaRecurso.toLowerCase()} ya tiene otra actividad programada en ese horario. Selecciona otra hora o responsable.`,
        responsable: respName,
        titulo: conflictTitle,
        fecha: conflictFecha,
        horaInicio: conflictInicio,
        horaFin: conflictFin,
        moduloConflicto: conflictModulo,
      });
    },
    [etiquetaRecurso]
  );

  const handleGuardarEvento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;
    const tituloTrimmed = formTitulo.trim();
    const responsableTrimmed = formResponsable.trim();
    if (!tituloTrimmed) {
      setFeedback({ type: 'error', message: 'La actividad o título es obligatorio' });
      return;
    }
    if (!responsableTrimmed) {
      setFeedback({
        type: 'error',
        message: `El campo ${etiquetaRecurso.toLowerCase()} es obligatorio`,
      });
      return;
    }
    if (!formFecha) {
      setFeedback({ type: 'error', message: 'La fecha es obligatoria' });
      return;
    }
    if (formHoraInicio >= formHoraFin) {
      setFeedback({
        type: 'error',
        message: 'La hora de inicio debe ser menor a la hora de término',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const isEdit = editingEvento !== null;
      const payload = {
        ...(isEdit ? { id: editingEvento.id } : {}),
        modulo,
        titulo: tituloTrimmed,
        responsable: responsableTrimmed,
        fecha: formFecha,
        hora_inicio: formHoraInicio,
        hora_fin: formHoraFin,
        estado: formEstado,
        notas: formNotas.trim(),
      };

      const res = await fetch(modularApiUrl, {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

      if (!res.ok) {
        if (res.status === 409) {
          openConflictFromResponse(data);
          return;
        }
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string' && data.error
              ? data.error
              : isEdit
              ? 'No se pudo actualizar el evento'
              : 'No se pudo crear el evento',
        });
        return;
      }

      setModalOpen(false);
      setEditingEvento(null);
      setHighlightedConflictId(null);
      setFeedback({
        type: 'success',
        message: isEdit
          ? 'Actividad actualizada correctamente'
          : 'Actividad agregada al calendario',
      });
      await cargarEventos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar la actividad' });
    } finally {
      setSaving(false);
    }
  };

  const handleEliminarEvento = async (id: number) => {
    if (!canEdit) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(`${modularApiUrl}&id=${encodeURIComponent(String(id))}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, modulo }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string' && data.error
              ? data.error
              : 'No se pudo eliminar la actividad',
        });
        return;
      }

      setModalOpen(false);
      setEditingEvento(null);
      setConfirmDelete(false);
      setHighlightedConflictId(null);
      setFeedback({ type: 'success', message: 'Actividad eliminada del calendario' });
      await cargarEventos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar la actividad' });
    } finally {
      setDeleting(false);
    }
  };

  const handleDropOnTarget = async (targetFecha: string, targetHoraInicio?: string) => {
    const item = draggedEvento;
    setDraggedEvento(null);
    setDropTarget(null);
    if (!canEdit || !item) return;

    const nextHoraInicio = targetHoraInicio ?? item.horaInicio;
    if (item.fecha === targetFecha && item.horaInicio === nextHoraInicio) {
      return;
    }

    const rawDuration = parseTimeToMinutes(item.horaFin) - parseTimeToMinutes(item.horaInicio);
    const durationMin = Math.max(30, Math.round(rawDuration / 30) * 30);
    const endMinutes = parseTimeToMinutes(nextHoraInicio) + durationMin;

    if (endMinutes > END_HOUR * 60) {
      setFeedback({
        type: 'error',
        message: `La actividad de ${durationMin} min no cabe a las ${nextHoraInicio} (supera las ${formatHourLabel(END_HOUR)})`,
      });
      return;
    }

    const nextHoraFin = minutesToHHMM(endMinutes);
    setMovingEventoId(item.id);
    setFeedback(null);

    try {
      const res = await fetch(modularApiUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: item.id,
          modulo,
          titulo: item.titulo,
          responsable: item.responsable,
          fecha: targetFecha,
          hora_inicio: nextHoraInicio,
          hora_fin: nextHoraFin,
          estado: item.estado,
          notas: item.notas,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 409) {
          openConflictFromResponse(data);
          return;
        }
        setFeedback({
          type: 'error',
          message:
            typeof data?.error === 'string' && data.error
              ? data.error
              : 'No se pudo reprogramar la actividad',
        });
        return;
      }

      setHighlightedConflictId(null);
      setFeedback({ type: 'success', message: 'Actividad reprogramada correctamente' });
      await cargarEventos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al mover la actividad' });
    } finally {
      setMovingEventoId(null);
    }
  };

  const handleCardDragStart = (e: React.DragEvent<HTMLDivElement>, evento: EventoModular) => {
    if (!canEdit) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(evento.id));
    setDraggedEvento(evento);
  };

  const handleCardDragEnd = () => {
    setDraggedEvento(null);
    setDropTarget(null);
  };

  const handleSlotDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    fecha: string,
    hora?: string
  ) => {
    if (!canEdit || !draggedEvento) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget?.fecha !== fecha || dropTarget?.hora !== hora) {
      setDropTarget({ fecha, hora });
    }
  };

  const handleSlotDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    fecha: string,
    hora?: string
  ) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropTarget((prev) =>
        prev?.fecha === fecha && prev?.hora === hora ? null : prev
      );
    }
  };

  return (
    <div className="space-y-4">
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
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer shrink-0"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Main Untitled UI Modular Calendar Shell */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xs overflow-hidden">
        {/* 0. Module Context Strip */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <svg
                className="w-4 h-4"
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
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate">
                {titulo}
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                {subtitulo}
              </p>
            </div>
          </div>
          <span className="inline-flex items-center self-start sm:self-auto gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 tabular-nums shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Módulo aislado: {modulo}</span>
          </span>
        </div>

        {/* 1. Top Filter Bar: Segmented Worker Pills + Compact Search */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0">
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedResponsable('all')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  effectiveSelectedResponsable === 'all'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <span>Todos</span>
                <span className="px-1.5 py-0.5 rounded-md text-[10px] tabular-nums bg-zinc-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-300">
                  {eventos.length}
                </span>
              </button>

              {trabajadoresConConteo.map((trab) => {
                const active = effectiveSelectedResponsable === trab.nombre;
                return (
                  <button
                    key={trab.nombre}
                    type="button"
                    onClick={() => setSelectedResponsable(trab.nombre)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${trab.palette.dot}`} />
                    <span>{trab.nombre}</span>
                    <span className="px-1.5 py-0.5 rounded-md text-[10px] tabular-nums bg-zinc-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-300">
                      {trab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="relative w-full lg:w-72 shrink-0">
            <svg
              className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.75}
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" strokeLinejoin="round" d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar actividad o trabajador..."
              className="w-full pl-8 pr-8 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 cursor-pointer"
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>
        </div>

        {/* 2. Calendar Toolbar */}
        <div className="px-4 sm:px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Date Badge + Month/Year + Pill Count + Range */}
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 overflow-hidden flex flex-col shrink-0 shadow-2xs">
              <div className="bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 py-0.5 text-center text-[10px] font-semibold tracking-wider text-zinc-500 dark:text-zinc-400">
                {calendarMeta.badgeMonth}
              </div>
              <div className="flex-1 flex items-center justify-center text-base font-bold tabular-nums text-zinc-900 dark:text-zinc-50 leading-none">
                {calendarMeta.badgeDay}
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {calendarMeta.monthTitle}
                </h3>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-300">
                  {calendarMeta.count} {calendarMeta.count === 1 ? 'evento' : 'eventos'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {calendarMeta.rangeLabel}
              </p>
            </div>
          </div>

          {/* Right: <- Hoy -> + Día | Semana | Mes + (+ Agregar) */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-2xs overflow-hidden">
              <button
                type="button"
                onClick={() => handleNavigate(-1)}
                aria-label={
                  viewMode === 'day'
                    ? 'Día anterior'
                    : viewMode === 'month'
                    ? 'Mes anterior'
                    : 'Semana anterior'
                }
                className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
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
                  viewMode === 'day'
                    ? 'Día siguiente'
                    : viewMode === 'month'
                    ? 'Mes siguiente'
                    : 'Semana siguiente'
                }
                className="px-2.5 py-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Vista del calendario"
              className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100/90 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shadow-2xs"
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
                  aria-selected={viewMode === mode.id}
                  onClick={() => setViewMode(mode.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition cursor-pointer ${
                    viewMode === mode.id
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-2xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {canEdit && (
              <button
                type="button"
                onClick={() => openCreateModal()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-medium transition shadow-2xs cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14M5 12h14" />
                </svg>
                <span>Agregar</span>
              </button>
            )}
          </div>
        </div>

        {/* Conflict Indicator Banner */}
        {!loading && conflictIds.size > 0 && (
          <div className="px-4 sm:px-5 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-rose-50/40 dark:bg-rose-950/15 flex flex-wrap items-center justify-between gap-2">
            <div
              role="status"
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-100/80 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 animate-pulse" />
              <span className="tabular-nums">
                {conflictIds.size} {conflictIds.size === 1 ? 'evento' : 'eventos'} con choque de
                horario del trabajador — haz clic o arrastra para corregir
              </span>
            </div>
            {highlightedConflictId !== null && (
              <button
                type="button"
                onClick={() => setHighlightedConflictId(null)}
                className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 px-2 py-0.5 rounded-md hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition cursor-pointer"
              >
                Cerrar aviso
              </button>
            )}
          </div>
        )}

        {/* 3. Calendar Body: Día | Semana | Mes */}
        {loading ? (
          <div className="p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Cargando calendario...
          </div>
        ) : viewMode === 'day' ? (
          <div>
            {/* Single-Day Header Row */}
            <div className="grid grid-cols-[64px_minmax(0,1fr)] border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 sticky top-0 z-20">
              <div className="py-3 px-2 border-r border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                  Hora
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
                        ? 'bg-emerald-600 text-white'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {anchorDate.getDate()}
                  </span>
                  {isSelectedToday && (
                    <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                      Hoy
                    </span>
                  )}
                </div>
                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  {selectedDayEventos.length}{' '}
                  {selectedDayEventos.length === 1 ? 'actividad' : 'actividades'}
                </span>
              </div>
            </div>

            {/* Single-Day Time Grid */}
            <div
              className="relative grid grid-cols-[64px_minmax(0,1fr)]"
              style={{ height: GRID_HEIGHT }}
            >
              {/* Left Time Axis */}
              <div className="relative border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 select-none">
                {HOURS.slice(0, -1).map((hour, idx) => (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 pr-2.5 text-right"
                    style={{ top: idx * HOUR_HEIGHT - 7 }}
                  >
                    {idx > 0 && (
                      <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                        {formatHourLabel(hour)}
                      </span>
                    )}
                  </div>
                ))}
                <div className="absolute left-0 right-0 pr-2.5 text-right top-1">
                  <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                    {formatHourLabel(START_HOUR)}
                  </span>
                </div>

                {isSelectedToday && currentTimeIndicator && (
                  <div
                    className="absolute right-1.5 z-30 -translate-y-1/2 pointer-events-none"
                    style={{ top: currentTimeIndicator.top }}
                  >
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums bg-rose-500 text-white shadow-xs">
                      {currentTimeIndicator.label}
                    </span>
                  </div>
                )}
              </div>

              {/* Single Day Column */}
              <div
                className={`relative ${
                  isSelectedToday ? 'bg-zinc-50/35 dark:bg-zinc-800/15' : ''
                }`}
              >
                {HOURS.slice(0, -1).map((hour) => {
                  const horaLabel = formatHourLabel(hour);
                  const isDropTarget =
                    canEdit &&
                    draggedEvento !== null &&
                    dropTarget?.fecha === selectedYMD &&
                    dropTarget?.hora === horaLabel;

                  return (
                    <div
                      key={hour}
                      onClick={() => openCreateModal(selectedYMD, hour)}
                      onDragOver={(e) => handleSlotDragOver(e, selectedYMD, horaLabel)}
                      onDragLeave={(e) => handleSlotDragLeave(e, selectedYMD, horaLabel)}
                      onDrop={(e) => {
                        e.preventDefault();
                        void handleDropOnTarget(selectedYMD, horaLabel);
                      }}
                      className={`border-b border-zinc-200/70 dark:border-zinc-800/80 ${
                        canEdit ? 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30 cursor-pointer' : ''
                      } ${
                        isDropTarget
                          ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : ''
                      } transition-colors`}
                      style={{ height: HOUR_HEIGHT }}
                      title={
                        canEdit ? `Crear actividad ${selectedYMD} ${horaLabel}` : undefined
                      }
                    />
                  );
                })}

                {layoutDayEventos(selectedDayEventos).map(
                  ({ evento, top, height, col, totalCols }) => {
                    const workerName = evento.responsable || 'Sin asignar';
                    const palette = PALETTES[hashWorkerIndex(workerName)];
                    const estadoMeta = ESTADO_META[evento.estado];
                    const widthPct = 100 / totalCols;
                    const leftPct = col * widthPct;
                    const isCompact = height < 56;
                    const isDraggingThis = draggedEvento?.id === evento.id;
                    const isMovingThis = movingEventoId === evento.id;
                    const hasConflict =
                      conflictIds.has(evento.id) || evento.id === highlightedConflictId;
                    const isCancelled = evento.estado === 'cancelado';

                    return (
                      <div
                        key={evento.id}
                        draggable={canEdit}
                        onDragStart={(e) => handleCardDragStart(e, evento)}
                        onDragEnd={handleCardDragEnd}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEventoModal(evento);
                        }}
                        title={
                          hasConflict
                            ? 'Choque de horario del trabajador — clic o arrastra para corregir'
                            : canEdit
                            ? 'Arrastra para reprogramar o clic para editar'
                            : 'Clic para ver detalle'
                        }
                        style={{
                          top: `${top + 1}px`,
                          height: `${height}px`,
                          left: `calc(${leftPct}% + 6px)`,
                          width: `calc(${widthPct}% - 12px)`,
                        }}
                        className={`absolute rounded-xl border px-3 py-2 overflow-hidden transition group cursor-pointer ${
                          hasConflict
                            ? `${palette.cardBg} z-[15] ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500`
                            : `${palette.card} z-10 shadow-2xs`
                        } ${canEdit ? 'active:cursor-grabbing' : ''} ${
                          isDraggingThis ? 'opacity-45 scale-[0.99]' : ''
                        } ${isMovingThis ? 'opacity-60' : ''} ${
                          isCancelled ? 'opacity-60' : ''
                        } ${draggedEvento ? 'pointer-events-none' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${
                                hasConflict ? 'bg-rose-500' : palette.dot
                              }`}
                            />
                            <span
                              className={`text-xs sm:text-sm font-semibold truncate leading-tight ${
                                isCancelled ? 'line-through' : ''
                              } ${palette.title}`}
                            >
                              {evento.titulo}
                            </span>
                            {hasConflict && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shrink-0">
                                Choque
                              </span>
                            )}
                            <span
                              className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium border shrink-0 ${estadoMeta.badgeClass}`}
                            >
                              {estadoMeta.label}
                            </span>
                          </div>

                          <span
                            className={`text-[11px] font-medium tabular-nums shrink-0 ${palette.sub}`}
                          >
                            {evento.horaInicio} – {evento.horaFin}
                          </span>
                        </div>

                        {!isCompact && (
                          <div
                            className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${palette.sub}`}
                          >
                            <span className="font-medium truncate">
                              {etiquetaRecurso}: {workerName}
                            </span>
                            {evento.notas && (
                              <span className="truncate opacity-85">{evento.notas}</span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  }
                )}
              </div>

              {isSelectedToday && currentTimeIndicator && (
                <div
                  className="absolute left-[64px] right-0 z-20 pointer-events-none flex items-center"
                  style={{ top: currentTimeIndicator.top }}
                >
                  <div className="w-2 h-2 rounded-full bg-rose-500 -ml-1 shrink-0 ring-2 ring-white dark:ring-zinc-900" />
                  <div className="w-full border-t border-dashed border-rose-500/90" />
                </div>
              )}
            </div>
          </div>
        ) : viewMode === 'month' ? (
          <div>
            {/* Monthly Day-of-Week Header */}
            <div className="grid grid-cols-7 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30">
              {DIAS_SEMANA.map((dia) => (
                <div
                  key={dia.num}
                  className="py-2.5 px-2 text-center border-r last:border-r-0 border-zinc-200 dark:border-zinc-800"
                >
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    {dia.short}
                  </span>
                </div>
              ))}
            </div>

            {/* Monthly Grid */}
            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayEventos = eventosByFecha.get(cell.ymd) ?? [];
                const visibleEventos = dayEventos.slice(0, 3);
                const extraCount = dayEventos.length - visibleEventos.length;
                const isDropTarget =
                  canEdit &&
                  draggedEvento !== null &&
                  dropTarget?.fecha === cell.ymd &&
                  dropTarget?.hora === undefined;

                return (
                  <div
                    key={cell.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (canEdit) {
                        openCreateModal(cell.ymd, 9);
                      } else {
                        setAnchorDate(cell.date);
                        setViewMode('day');
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        if (canEdit) {
                          openCreateModal(cell.ymd, 9);
                        } else {
                          setAnchorDate(cell.date);
                          setViewMode('day');
                        }
                      }
                    }}
                    onDragOver={(e) => handleSlotDragOver(e, cell.ymd)}
                    onDragLeave={(e) => handleSlotDragLeave(e, cell.ymd)}
                    onDrop={(e) => {
                      e.preventDefault();
                      void handleDropOnTarget(cell.ymd);
                    }}
                    className={`min-h-[96px] sm:min-h-[124px] p-1.5 sm:p-2 border-r border-b border-zinc-200 dark:border-zinc-800 [&:nth-child(7n)]:border-r-0 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                      isDropTarget
                        ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                        : cell.isCurrentMonth
                        ? 'bg-white dark:bg-zinc-900 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35'
                        : 'bg-zinc-50/60 dark:bg-zinc-950/45 hover:bg-zinc-100/60 dark:hover:bg-zinc-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setAnchorDate(cell.date);
                          setViewMode('day');
                        }}
                        title={`Ver día ${cell.ymd}`}
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center text-xs font-semibold tabular-nums transition cursor-pointer ${
                          cell.isToday
                            ? 'bg-emerald-600 text-white'
                            : cell.isCurrentMonth
                            ? 'text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            : 'text-zinc-400 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {cell.dayNum}
                      </button>
                      {dayEventos.length > 0 && (
                        <span className="text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                          {dayEventos.length}
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex flex-col gap-1 mt-0.5 w-full ${
                        cell.isCurrentMonth ? '' : 'opacity-60'
                      }`}
                    >
                      {visibleEventos.map((ev) => {
                        const workerName = ev.responsable || 'Sin asignar';
                        const palette = PALETTES[hashWorkerIndex(workerName)];
                        const hasConflict =
                          conflictIds.has(ev.id) || ev.id === highlightedConflictId;
                        const isCancelled = ev.estado === 'cancelado';

                        return (
                          <div
                            key={ev.id}
                            draggable={canEdit}
                            onDragStart={(e) => {
                              e.stopPropagation();
                              handleCardDragStart(e, ev);
                            }}
                            onDragEnd={handleCardDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEventoModal(ev);
                            }}
                            title={`${ev.titulo} · ${workerName} (${ev.horaInicio}–${ev.horaFin})`}
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] leading-tight cursor-pointer ${
                              hasConflict
                                ? `${palette.cardBg} ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500`
                                : palette.card
                            } ${isCancelled ? 'opacity-60 line-through' : ''}`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                hasConflict ? 'bg-rose-500' : palette.dot
                              }`}
                            />
                            <span className={`font-medium tabular-nums shrink-0 ${palette.sub}`}>
                              {ev.horaInicio}
                            </span>
                            <span className={`truncate font-medium min-w-0 flex-1 ${palette.title}`}>
                              {ev.titulo}
                            </span>
                            {hasConflict && (
                              <span className="shrink-0 px-1 py-px rounded text-[8px] font-semibold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80">
                                Choque
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {extraCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setAnchorDate(cell.date);
                            setViewMode('day');
                          }}
                          className="text-left text-[10px] font-medium text-zinc-500 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 pl-1 cursor-pointer tabular-nums"
                        >
                          +{extraCount} más
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Week View (Responsive horizontal scroll on mobile/tablet, 7 cols on desktop) */
          <div className="overflow-x-auto">
            <div className="min-w-[780px]">
              {/* Day Header Row */}
              <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 sticky top-0 z-20">
                <div className="py-3 px-2 border-r border-zinc-200 dark:border-zinc-800 flex items-center justify-center">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Hora
                  </span>
                </div>
                {weekDays.map((dia) => (
                  <button
                    key={dia.ymd}
                    type="button"
                    onClick={() => {
                      setAnchorDate(dia.date);
                      setViewMode('day');
                    }}
                    title={`Ver día ${dia.label} ${dia.dayNum}`}
                    className="py-2.5 px-2 border-r last:border-r-0 border-zinc-200 dark:border-zinc-800 flex items-center justify-center gap-1.5 hover:bg-zinc-100/60 dark:hover:bg-zinc-800/40 transition cursor-pointer"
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
                          ? 'bg-emerald-600 text-white'
                          : 'text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {dia.dayNum}
                    </span>
                  </button>
                ))}
              </div>

              {/* Time Grid Body */}
              <div
                className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]"
                style={{ height: GRID_HEIGHT }}
              >
                {/* Left Time Axis */}
                <div className="relative border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 select-none">
                  {HOURS.slice(0, -1).map((hour, idx) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 pr-2.5 text-right"
                      style={{ top: idx * HOUR_HEIGHT - 7 }}
                    >
                      {idx > 0 && (
                        <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                          {formatHourLabel(hour)}
                        </span>
                      )}
                    </div>
                  ))}
                  <div className="absolute left-0 right-0 pr-2.5 text-right top-1">
                    <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                      {formatHourLabel(START_HOUR)}
                    </span>
                  </div>

                  {weekDays.some((d) => d.isToday) && currentTimeIndicator && (
                    <div
                      className="absolute right-1.5 z-30 -translate-y-1/2 pointer-events-none"
                      style={{ top: currentTimeIndicator.top }}
                    >
                      <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums bg-rose-500 text-white shadow-xs">
                        {currentTimeIndicator.label}
                      </span>
                    </div>
                  )}
                </div>

                {/* 7 Day Columns */}
                {weekDays.map((dia) => {
                  const dayEventos = eventosByFecha.get(dia.ymd) ?? [];
                  const positioned = layoutDayEventos(dayEventos);

                  return (
                    <div
                      key={dia.ymd}
                      className={`relative border-r last:border-r-0 border-zinc-200 dark:border-zinc-800 ${
                        dia.isToday ? 'bg-zinc-50/40 dark:bg-zinc-800/15' : ''
                      }`}
                    >
                      {HOURS.slice(0, -1).map((hour) => {
                        const horaLabel = formatHourLabel(hour);
                        const isDropTarget =
                          canEdit &&
                          draggedEvento !== null &&
                          dropTarget?.fecha === dia.ymd &&
                          dropTarget?.hora === horaLabel;

                        return (
                          <div
                            key={hour}
                            onClick={() => openCreateModal(dia.ymd, hour)}
                            onDragOver={(e) => handleSlotDragOver(e, dia.ymd, horaLabel)}
                            onDragLeave={(e) => handleSlotDragLeave(e, dia.ymd, horaLabel)}
                            onDrop={(e) => {
                              e.preventDefault();
                              void handleDropOnTarget(dia.ymd, horaLabel);
                            }}
                            className={`border-b border-zinc-200/70 dark:border-zinc-800/80 ${
                              canEdit
                                ? 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30 cursor-pointer'
                                : ''
                            } ${
                              isDropTarget
                                ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                : ''
                            } transition-colors`}
                            style={{ height: HOUR_HEIGHT }}
                            title={
                              canEdit
                                ? `Agregar actividad ${dia.label} ${dia.dayNum} ${horaLabel}`
                                : undefined
                            }
                          />
                        );
                      })}

                      {positioned.map(({ evento, top, height, col, totalCols }) => {
                        const workerName = evento.responsable || 'Sin asignar';
                        const palette = PALETTES[hashWorkerIndex(workerName)];
                        const estadoMeta = ESTADO_META[evento.estado];
                        const widthPct = 100 / totalCols;
                        const leftPct = col * widthPct;
                        const isCompact = height < 54;
                        const isDraggingThis = draggedEvento?.id === evento.id;
                        const isMovingThis = movingEventoId === evento.id;
                        const hasConflict =
                          conflictIds.has(evento.id) || evento.id === highlightedConflictId;
                        const isCancelled = evento.estado === 'cancelado';

                        return (
                          <div
                            key={evento.id}
                            draggable={canEdit}
                            onDragStart={(e) => handleCardDragStart(e, evento)}
                            onDragEnd={handleCardDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              openEventoModal(evento);
                            }}
                            title={
                              hasConflict
                                ? 'Choque de horario del trabajador — clic o arrastra para corregir'
                                : canEdit
                                ? 'Arrastra para reprogramar o clic para editar'
                                : 'Clic para ver detalle'
                            }
                            style={{
                              top: `${top + 1}px`,
                              height: `${height}px`,
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                            }}
                            className={`absolute rounded-lg border p-1.5 sm:p-2 overflow-hidden transition group cursor-pointer ${
                              hasConflict
                                ? `${palette.cardBg} z-[15] ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500`
                                : `${palette.card} z-10 shadow-2xs`
                            } ${canEdit ? 'active:cursor-grabbing' : ''} ${
                              isDraggingThis ? 'opacity-45 scale-[0.99]' : ''
                            } ${isMovingThis ? 'opacity-60' : ''} ${
                              isCancelled ? 'opacity-60' : ''
                            } ${draggedEvento ? 'pointer-events-none' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                                    hasConflict ? 'bg-rose-500' : palette.dot
                                  }`}
                                />
                                <span
                                  className={`text-[11px] sm:text-xs font-semibold truncate leading-tight ${
                                    isCancelled ? 'line-through' : ''
                                  } ${palette.title}`}
                                >
                                  {evento.titulo}
                                </span>
                              </div>
                              {hasConflict && (
                                <span className="inline-flex items-center px-1 py-0.5 rounded text-[9px] font-semibold leading-none bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shrink-0">
                                  Choque
                                </span>
                              )}
                            </div>

                            <div
                              className={`text-[10px] tabular-nums truncate mt-0.5 leading-tight ${palette.sub}`}
                            >
                              {evento.horaInicio} - {evento.horaFin} · {workerName}
                            </div>

                            {!isCompact && (
                              <div className="mt-1 flex items-center gap-1">
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium border leading-none ${estadoMeta.badgeClass}`}
                                >
                                  {estadoMeta.label}
                                </span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {weekDays.some((d) => d.isToday) && currentTimeIndicator && (
                  <div
                    className="absolute left-[64px] right-0 z-20 pointer-events-none flex items-center"
                    style={{ top: currentTimeIndicator.top }}
                  >
                    <div className="w-2 h-2 rounded-full bg-rose-500 -ml-1 shrink-0 ring-2 ring-white dark:ring-zinc-900" />
                    <div className="w-full border-t border-dashed border-rose-500/90" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal: Crear / Editar / Cambiar estado / Eliminar Evento */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modular-calendar-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving && !deleting) {
              setModalOpen(false);
              setEditingEvento(null);
              setConfirmDelete(false);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3
                  id="modular-calendar-modal-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                >
                  {!canEdit
                    ? 'Detalle de Actividad'
                    : editingEvento
                    ? 'Editar Actividad'
                    : 'Nueva Actividad'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{titulo}</p>
              </div>
              <button
                type="button"
                disabled={saving || deleting}
                onClick={() => {
                  setModalOpen(false);
                  setEditingEvento(null);
                  setConfirmDelete(false);
                }}
                aria-label="Cerrar modal"
                className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleGuardarEvento} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Actividad / Título
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  placeholder="Ej. Control de inventario, Turno apertura, Revisión máquina..."
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-70"
                />
              </div>

              <div className="relative">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  {etiquetaRecurso}
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={formResponsable}
                  onFocus={() => canEdit && setResponsableDropdownOpen(true)}
                  onBlur={() => {
                    setTimeout(() => setResponsableDropdownOpen(false), 120);
                  }}
                  onChange={(e) => {
                    setFormResponsable(e.target.value);
                    setResponsableDropdownOpen(true);
                  }}
                  placeholder={`Nombre del ${etiquetaRecurso.toLowerCase()}...`}
                  autoComplete="off"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-70"
                />
                {canEdit && responsableDropdownOpen && responsablesSugeridos.length > 0 && (
                  <div className="absolute left-0 right-0 mt-1 z-30 max-h-44 overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 shadow-lg divide-y divide-zinc-100 dark:divide-zinc-800">
                    {responsablesSugeridos.map((item) => (
                      <button
                        key={item.nombre}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setFormResponsable(item.nombre);
                          setResponsableDropdownOpen(false);
                        }}
                        className="w-full px-3 py-2 text-left hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 flex items-center justify-between gap-2 transition cursor-pointer"
                      >
                        <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {item.nombre}
                        </span>
                        <span className="text-[10px] text-zinc-500 dark:text-zinc-400 shrink-0">
                          {item.tipo}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    required
                    disabled={!canEdit}
                    value={formFecha}
                    onChange={(e) => setFormFecha(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-70"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Inicio
                  </label>
                  <select
                    required
                    disabled={!canEdit}
                    value={formHoraInicio}
                    onChange={(e) => {
                      const nextInicio = e.target.value;
                      setFormHoraInicio(nextInicio);
                      if (nextInicio >= formHoraFin) {
                        const idx = TIME_SLOTS.indexOf(nextInicio);
                        if (idx !== -1 && idx + 1 < TIME_SLOTS.length) {
                          setFormHoraFin(TIME_SLOTS[Math.min(idx + 2, TIME_SLOTS.length - 1)]);
                        }
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                  >
                    {START_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Fin
                  </label>
                  <select
                    required
                    disabled={!canEdit}
                    value={formHoraFin}
                    onChange={(e) => setFormHoraFin(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                  >
                    {END_TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Estado
                </label>
                <select
                  disabled={!canEdit}
                  value={formEstado}
                  onChange={(e) => setFormEstado(e.target.value as EstadoEventoModular)}
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                >
                  {ESTADO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Notas (opcional)
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={formNotas}
                  onChange={(e) => setFormNotas(e.target.value)}
                  placeholder="Observaciones o instrucciones..."
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-70"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                {canEdit && editingEvento !== null ? (
                  confirmDelete ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={deleting || saving}
                        onClick={() => void handleEliminarEvento(editingEvento.id)}
                        className="px-3 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                      >
                        {deleting ? 'Eliminando...' : 'Confirmar'}
                      </button>
                      <button
                        type="button"
                        disabled={deleting || saving}
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={deleting || saving}
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                    >
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={1.75}
                      >
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                      <span>Eliminar</span>
                    </button>
                  )
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => {
                      setModalOpen(false);
                      setEditingEvento(null);
                      setConfirmDelete(false);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    {canEdit ? 'Cancelar' : 'Cerrar'}
                  </button>
                  {canEdit && (
                    <button
                      type="submit"
                      disabled={saving || deleting}
                      className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                    >
                      {saving
                        ? 'Guardando...'
                        : editingEvento !== null
                        ? 'Guardar Cambios'
                        : 'Crear Actividad'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup de alerta por choque de horario del trabajador (409) */}
      {conflictAlert && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/70 backdrop-blur-[2px] p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="modular-conflict-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConflictAlert(null);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-amber-200 dark:border-amber-900/70 w-full max-w-md p-5 sm:p-6 relative">
            <button
              type="button"
              onClick={() => setConflictAlert(null)}
              aria-label="Cerrar alerta"
              className="absolute right-4 top-4 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="flex items-start gap-3.5 pr-6">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <svg
                  className="w-5 h-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <h3
                  id="modular-conflict-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                >
                  Choque de horario del trabajador
                </h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {conflictAlert.message}
                </p>

                {(conflictAlert.responsable ||
                  conflictAlert.titulo ||
                  (conflictAlert.horaInicio && conflictAlert.horaFin)) && (
                  <div className="mt-3 px-3 py-2 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {conflictAlert.responsable ?? etiquetaRecurso}
                        {conflictAlert.moduloConflicto
                          ? ` (${conflictAlert.moduloConflicto})`
                          : ''}
                      </span>
                      {conflictAlert.horaInicio && conflictAlert.horaFin && (
                        <span className="font-semibold tabular-nums shrink-0">
                          {conflictAlert.horaInicio} – {conflictAlert.horaFin}
                        </span>
                      )}
                    </div>
                    {(conflictAlert.titulo || conflictAlert.fecha) && (
                      <div className="text-[11px] opacity-90 tabular-nums truncate">
                        {conflictAlert.fecha ? `${conflictAlert.fecha}` : ''}
                        {conflictAlert.fecha && conflictAlert.titulo ? ' · ' : ''}
                        {conflictAlert.titulo ?? ''}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setConflictAlert(null)}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-semibold transition cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
