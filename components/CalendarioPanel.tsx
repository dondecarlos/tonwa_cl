'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

interface Espacio {
  id: number;
  nombre: string;
  tipo: string;
  capacidadMaxima: number;
  descripcion?: string | null;
  activo?: boolean;
}

interface BloqueCalendario {
  id: number;
  espacioId: number;
  espacioNombre?: string;
  diaSemana: number; // 1 = Lunes .. 7 = Domingo
  horaInicio: string;
  horaFin: string;
  profesor: string;
  actividad?: string | null;
  capacidad: number;
}

interface CalendarioPanelProps {
  canManage: boolean;
}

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
const HOUR_HEIGHT = 64; // px per hour
const TOTAL_HOURS = END_HOUR - START_HOUR;
const GRID_HEIGHT = TOTAL_HOURS * HOUR_HEIGHT;

const HOURS = Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => START_HOUR + i);

const TIME_SLOTS: string[] = Array.from({ length: TOTAL_HOURS * 2 + 1 }, (_, i) => {
  const totalMinutes = START_HOUR * 60 + i * 30;
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

interface SpacePalette {
  card: string;
  cardBg: string;
  dot: string;
  title: string;
  sub: string;
  deleteBtn: string;
}

const PALETTES: SpacePalette[] = [
  {
    card: 'bg-sky-50/95 dark:bg-sky-950/55 border-sky-200/90 dark:border-sky-800/70 hover:border-sky-300 dark:hover:border-sky-700',
    cardBg: 'bg-sky-50/95 dark:bg-sky-950/55',
    dot: 'bg-sky-500',
    title: 'text-sky-950 dark:text-sky-100',
    sub: 'text-sky-700/85 dark:text-sky-300/85',
    deleteBtn: 'text-sky-600/70 hover:text-rose-600 dark:text-sky-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-emerald-50/95 dark:bg-emerald-950/55 border-emerald-200/90 dark:border-emerald-800/70 hover:border-emerald-300 dark:hover:border-emerald-700',
    cardBg: 'bg-emerald-50/95 dark:bg-emerald-950/55',
    dot: 'bg-emerald-500',
    title: 'text-emerald-950 dark:text-emerald-100',
    sub: 'text-emerald-700/85 dark:text-emerald-300/85',
    deleteBtn: 'text-emerald-600/70 hover:text-rose-600 dark:text-emerald-300/70 dark:hover:text-rose-400',
  },
  {
    card: 'bg-rose-50/95 dark:bg-rose-950/55 border-rose-200/90 dark:border-rose-800/70 hover:border-rose-300 dark:hover:border-rose-700',
    cardBg: 'bg-rose-50/95 dark:bg-rose-950/55',
    dot: 'bg-rose-500',
    title: 'text-rose-950 dark:text-rose-100',
    sub: 'text-rose-700/85 dark:text-rose-300/85',
    deleteBtn: 'text-rose-600/70 hover:text-rose-700 dark:text-rose-300/70 dark:hover:text-rose-200',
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
];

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

type ViewMode = 'day' | 'week' | 'month';

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const jsDay = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

function getDiaSemanaNum(date: Date): number {
  const jsDay = date.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  return jsDay === 0 ? 7 : jsDay;
}

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

interface PositionedBloque {
  bloque: BloqueCalendario;
  top: number;
  height: number;
  col: number;
  totalCols: number;
}

function layoutDayBloques(dayBloques: BloqueCalendario[]): PositionedBloque[] {
  const minMinutes = START_HOUR * 60;
  const maxMinutes = END_HOUR * 60;

  const items = dayBloques
    .map((bloque) => {
      const rawStart = parseTimeToMinutes(bloque.horaInicio);
      const rawEnd = parseTimeToMinutes(bloque.horaFin);
      const start = Math.max(minMinutes, Math.min(maxMinutes - 15, rawStart));
      const end = Math.max(start + 30, Math.min(maxMinutes, rawEnd > rawStart ? rawEnd : rawStart + 60));
      return { bloque, start, end };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);

  // Group overlapping clusters
  const result: PositionedBloque[] = [];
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
        bloque: item.bloque,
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

const DIA_CODIGO_A_NUM: Record<string, number> = {
  L: 1,
  M: 2,
  X: 3,
  J: 4,
  V: 5,
  S: 6,
  D: 7,
};

const MENSAJE_BLOQUE_ESPACIO =
  'Este bloque viene de la programación del espacio; edítalo en Espacios.';

function expandirBloquesDesdeEspacios(rawEspacios: unknown[]): BloqueCalendario[] {
  const result: BloqueCalendario[] = [];

  for (const rawEspacio of rawEspacios) {
    if (!rawEspacio || typeof rawEspacio !== 'object') continue;
    const e = rawEspacio as Record<string, unknown>;
    if (e.activo === 0 || e.activo === false) continue;

    const espacioId = Number(e.id);
    if (!Number.isFinite(espacioId) || espacioId <= 0) continue;

    let actividades: unknown[] = [];
    if (typeof e.programacion_actividades === 'string') {
      const trimmed = e.programacion_actividades.trim();
      if (!trimmed || trimmed === '[]') continue;
      try {
        const parsed: unknown = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          actividades = parsed;
        }
      } catch {
        continue;
      }
    } else if (Array.isArray(e.programacion_actividades)) {
      actividades = e.programacion_actividades;
    } else {
      continue;
    }

    const espacioNombre = String(e.nombre ?? '');
    const capacidad = Number(e.capacidad_default ?? e.capacidadMaxima ?? 25);
    let counter = 0;

    for (const rawAct of actividades) {
      if (!rawAct || typeof rawAct !== 'object') continue;
      const act = rawAct as Record<string, unknown>;
      if (act.tipo_frecuencia === 'feriados') continue;

      const dias = Array.isArray(act.dias) ? act.dias : [];
      const horariosPorDia =
        act.horarios_por_dia && typeof act.horarios_por_dia === 'object'
          ? (act.horarios_por_dia as Record<string, unknown>)
          : null;
      const horariosGenerales = Array.isArray(act.horarios) ? act.horarios : [];

      const esClaseFija = act.es_clase_fija === true;
      const responsableNombre =
        typeof act.responsable_nombre === 'string' ? act.responsable_nombre.trim() : '';
      const profesor = esClaseFija ? responsableNombre || 'Clase fija' : 'Disponible';
      const actividadNombre =
        (typeof act.actividad === 'string' && act.actividad.trim()) ||
        (typeof act.nombre === 'string' && act.nombre.trim()) ||
        'Atención general';

      for (const rawDia of dias) {
        const diaCodigo = typeof rawDia === 'string' ? rawDia.trim().toUpperCase() : '';
        const diaSemana = DIA_CODIGO_A_NUM[diaCodigo];
        if (!diaSemana) continue;

        const rangosDiaRaw = horariosPorDia?.[diaCodigo];
        const rangos =
          Array.isArray(rangosDiaRaw) && rangosDiaRaw.length > 0
            ? rangosDiaRaw
            : horariosGenerales;

        for (const rawRango of rangos) {
          if (!rawRango || typeof rawRango !== 'object') continue;
          const rango = rawRango as Record<string, unknown>;
          const inicio = typeof rango.inicio === 'string' ? rango.inicio.trim() : '';
          const fin = typeof rango.fin === 'string' ? rango.fin.trim() : '';
          if (!inicio || !fin || inicio >= fin) continue;

          counter += 1;
          result.push({
            id: -(espacioId * 10000 + counter),
            espacioId,
            espacioNombre,
            diaSemana,
            horaInicio: inicio,
            horaFin: fin,
            profesor,
            actividad: actividadNombre,
            capacidad,
          });
        }
      }
    }
  }

  return result;
}

export default function CalendarioPanel({ canManage }: CalendarioPanelProps) {
  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [bloques, setBloques] = useState<BloqueCalendario[]>([]);
  const [selectedEspacioId, setSelectedEspacioId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [now, setNow] = useState<Date>(() => new Date());
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Modal espacio (crear / editar) y gestor de espacios
  const [espacioModalOpen, setEspacioModalOpen] = useState(false);
  const [manageEspaciosOpen, setManageEspaciosOpen] = useState(false);
  const [editingEspacioId, setEditingEspacioId] = useState<number | null>(null);
  const [espNombre, setEspNombre] = useState('');
  const [espTipo, setEspTipo] = useState('sala_maquinas');
  const [espCapacidad, setEspCapacidad] = useState('25');
  const [espDesc, setEspDesc] = useState('');
  const [savingEspacio, setSavingEspacio] = useState(false);
  const [deletingEspacioId, setDeletingEspacioId] = useState<number | null>(null);

  // Modal bloque (crear / editar)
  const [bloqueModalOpen, setBloqueModalOpen] = useState(false);
  const [editingBloqueId, setEditingBloqueId] = useState<number | null>(null);
  const [blkEspacioId, setBlkEspacioId] = useState('');
  const [blkDia, setBlkDia] = useState('1');
  const [blkInicio, setBlkInicio] = useState('08:00');
  const [blkFin, setBlkFin] = useState('09:00');
  const [blkProfesor, setBlkProfesor] = useState('');
  const [blkActividad, setBlkActividad] = useState('');
  const [blkCapacidad, setBlkCapacidad] = useState('20');
  const [savingBloque, setSavingBloque] = useState(false);
  const [deletingBloque, setDeletingBloque] = useState(false);
  const [conflictAlert, setConflictAlert] = useState<{
    message: string;
    espacio?: string;
    horaInicio?: string;
    horaFin?: string;
    profesor?: string;
  } | null>(null);
  const [highlightedConflictId, setHighlightedConflictId] = useState<number | null>(null);

  // Drag & Drop state (Día & Semana)
  const [draggedBloque, setDraggedBloque] = useState<BloqueCalendario | null>(null);
  const [dropTarget, setDropTarget] = useState<{ diaSemana: number; hora: string } | null>(null);
  const [movingBloqueId, setMovingBloqueId] = useState<number | null>(null);
  const [organizing, setOrganizing] = useState(false);

  // Update live clock every 30s
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const cargarDatos = useCallback(async () => {
    try {
      const [resEsp, resCal] = await Promise.all([
        fetch('/api/espacios', { cache: 'no-store' }),
        fetch('/api/calendario', { cache: 'no-store' }),
      ]);
      let bloquesEspacios: BloqueCalendario[] = [];
      let bloquesCalendario: BloqueCalendario[] = [];

      if (resEsp.ok) {
        const dEsp = await resEsp.json();
        const rawList = Array.isArray(dEsp) ? dEsp : dEsp.espacios ?? dEsp.items ?? [];
        const list: Espacio[] = rawList.map((e: Record<string, unknown>) => ({
          id: Number(e.id),
          nombre: String(e.nombre ?? ''),
          tipo: String(e.tipo ?? 'otro'),
          capacidadMaxima: Number(e.capacidad_default ?? e.capacidadMaxima ?? 25),
          descripcion: typeof e.descripcion === 'string' ? e.descripcion : null,
          activo: e.activo !== undefined ? Boolean(e.activo) : true,
        }));
        setEspacios(list);
        if (list.length > 0 && !blkEspacioId) {
          setBlkEspacioId(String(list[0].id));
        }
        bloquesEspacios = expandirBloquesDesdeEspacios(rawList);
      }
      if (resCal.ok) {
        const dCal = await resCal.json();
        const rawList = Array.isArray(dCal)
          ? dCal
          : dCal.horarios ?? dCal.bloques ?? dCal.calendario ?? dCal.items ?? [];
        bloquesCalendario = rawList.map((h: Record<string, unknown>) => ({
          id: Number(h.id),
          espacioId: Number(h.espacio_id ?? h.espacioId ?? 0),
          espacioNombre:
            typeof h.espacio_nombre === 'string'
              ? h.espacio_nombre
              : typeof h.espacioNombre === 'string'
              ? h.espacioNombre
              : undefined,
          diaSemana: Number(h.dia_semana ?? h.diaSemana ?? 1),
          horaInicio: String(h.hora_inicio ?? h.horaInicio ?? '08:00'),
          horaFin: String(h.hora_fin ?? h.horaFin ?? '09:00'),
          profesor: String(h.profesor_nombre ?? h.profesor ?? ''),
          actividad: typeof h.actividad === 'string' ? h.actividad : null,
          capacidad: Number(h.capacidad_clase ?? h.capacidad ?? 25),
        }));
      }
      if (resEsp.ok || resCal.ok) {
        const seenKeys = new Set<string>();
        const combinados: BloqueCalendario[] = [];
        for (const bloque of [...bloquesCalendario, ...bloquesEspacios]) {
          const key = `${bloque.espacioId}|${bloque.diaSemana}|${bloque.horaInicio}|${bloque.horaFin}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          combinados.push(bloque);
        }
        setBloques(combinados);
      }
    } catch {
      setFeedback({ type: 'error', message: 'Error al cargar calendario y espacios' });
    } finally {
      setLoading(false);
    }
  }, [blkEspacioId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Starts the calendar API load; state is updated after the response.
    cargarDatos();
  }, [cargarDatos]);

  const espacioMap = useMemo(() => {
    const map = new Map<number, Espacio>();
    espacios.forEach((e) => map.set(e.id, e));
    return map;
  }, [espacios]);

  const espacioPaletteMap = useMemo(() => {
    const map = new Map<number, SpacePalette>();
    espacios.forEach((e, idx) => {
      map.set(e.id, PALETTES[idx % PALETTES.length]);
    });
    return map;
  }, [espacios]);

  const getPalette = useCallback(
    (espacioId: number): SpacePalette => {
      return espacioPaletteMap.get(espacioId) ?? PALETTES[Math.abs(espacioId) % PALETTES.length];
    },
    [espacioPaletteMap]
  );

  const filteredBloques = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bloques
      .filter((b) => {
        if (selectedEspacioId !== 'all' && String(b.espacioId) !== selectedEspacioId) {
          return false;
        }
        if (!q) return true;
        const espName = (b.espacioNombre || espacioMap.get(b.espacioId)?.nombre || '').toLowerCase();
        const prof = (b.profesor || '').toLowerCase();
        const act = (b.actividad || '').toLowerCase();
        return prof.includes(q) || espName.includes(q) || act.includes(q);
      })
      .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
  }, [bloques, selectedEspacioId, searchQuery, espacioMap]);

  const bloquesByDia = useMemo(() => {
    const map = new Map<number, BloqueCalendario[]>();
    for (let d = 1; d <= 7; d++) map.set(d, []);
    for (const b of filteredBloques) {
      const key = Number(b.diaSemana);
      const arr = map.get(key);
      if (arr) arr.push(b);
    }
    return map;
  }, [filteredBloques]);

  const conflictIds = useMemo(() => {
    const ids = new Set<number>();
    for (let i = 0; i < bloques.length; i++) {
      const a = bloques[i];
      if (a.id < 0) continue;
      const startA = parseTimeToMinutes(a.horaInicio);
      const endA = parseTimeToMinutes(a.horaFin);
      for (let j = i + 1; j < bloques.length; j++) {
        const b = bloques[j];
        if (b.id < 0) continue;
        if (
          Number(a.espacioId) === Number(b.espacioId) &&
          Number(a.diaSemana) === Number(b.diaSemana)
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
    if (
      highlightedConflictId !== null &&
      bloques.some((b) => b.id === highlightedConflictId)
    ) {
      ids.add(highlightedConflictId);
    }
    return ids;
  }, [bloques, highlightedConflictId]);

  // Day view info
  const selectedDiaNum = useMemo(() => getDiaSemanaNum(anchorDate), [anchorDate]);
  const selectedDiaInfo = DIAS_SEMANA[selectedDiaNum - 1] ?? DIAS_SEMANA[0];
  const isSelectedToday = isSameDay(anchorDate, now);
  const selectedDayBloques = useMemo(
    () => bloquesByDia.get(selectedDiaNum) ?? [],
    [bloquesByDia, selectedDiaNum]
  );

  // Week dates calculation
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate);
    return DIAS_SEMANA.map((dia, idx) => {
      const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + idx);
      return {
        ...dia,
        date,
        dayNum: date.getDate(),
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
      diaNum: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      key: string;
    }[] = [];

    const cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    while (cursor <= gridEnd) {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate());
      cells.push({
        date: d,
        dayNum: d.getDate(),
        diaNum: getDiaSemanaNum(d),
        isCurrentMonth: d.getMonth() === month && d.getFullYear() === year,
        isToday: isSameDay(d, now),
        key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return cells;
  }, [anchorDate, now]);

  const calendarMeta = useMemo(() => {
    if (viewMode === 'day') {
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[anchorDate.getMonth()];
      const badgeDay = String(anchorDate.getDate()).padStart(2, '0');
      const rangeLabel = `${selectedDiaInfo.label} ${anchorDate.getDate()} de ${MESES_LARGO[anchorDate.getMonth()].toLowerCase()}, ${anchorDate.getFullYear()}`;
      const count = selectedDayBloques.length;
      return { monthTitle, badgeMonth, badgeDay, rangeLabel, count };
    }

    if (viewMode === 'month') {
      const isCurrentMonth =
        anchorDate.getMonth() === now.getMonth() && anchorDate.getFullYear() === now.getFullYear();
      const refDate = isCurrentMonth ? now : new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
      const monthTitle = `${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      const badgeMonth = MESES_CORTO[refDate.getMonth()];
      const badgeDay = String(refDate.getDate()).padStart(2, '0');
      const rangeLabel = `Vista mensual · ${MESES_LARGO[anchorDate.getMonth()]} ${anchorDate.getFullYear()}`;
      return { monthTitle, badgeMonth, badgeDay, rangeLabel, count: filteredBloques.length };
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

    return { monthTitle, badgeMonth, badgeDay, rangeLabel, count: filteredBloques.length };
  }, [viewMode, anchorDate, selectedDiaInfo, selectedDayBloques.length, weekDays, now, filteredBloques.length]);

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

  // Live current-time indicator position
  const currentTimeIndicator = useMemo(() => {
    const minutes = now.getHours() * 60 + now.getMinutes();
    const minMinutes = START_HOUR * 60;
    const maxMinutes = END_HOUR * 60;
    if (minutes < minMinutes || minutes > maxMinutes) return null;
    const top = ((minutes - minMinutes) / 60) * HOUR_HEIGHT;
    const label = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    return { top, label };
  }, [now]);

  const openNewBloqueModal = (diaNum?: number, hour?: number) => {
    if (!canManage) return;
    setEditingBloqueId(null);
    setBlkDia(String(diaNum ?? selectedDiaNum ?? 1));
    const startHour = hour ?? 8;
    setBlkInicio(formatHourLabel(startHour));
    setBlkFin(formatHourLabel(Math.min(END_HOUR, startHour + 1)));
    setBlkProfesor('');
    setBlkActividad('');
    const defaultEspId =
      selectedEspacioId !== 'all'
        ? selectedEspacioId
        : espacios[0]
        ? String(espacios[0].id)
        : blkEspacioId;
    setBlkEspacioId(defaultEspId);
    const matchedEsp = espacios.find((e) => String(e.id) === defaultEspId);
    setBlkCapacidad(String(matchedEsp?.capacidadMaxima ?? 20));
    setBloqueModalOpen(true);
  };

  const openEditBloqueModal = (bloque: BloqueCalendario) => {
    if (!canManage) return;
    if (bloque.id < 0) {
      setFeedback({ type: 'error', message: MENSAJE_BLOQUE_ESPACIO });
      return;
    }
    setEditingBloqueId(bloque.id);
    setBlkEspacioId(String(bloque.espacioId));
    setBlkDia(String(bloque.diaSemana));
    setBlkInicio(bloque.horaInicio);
    setBlkFin(bloque.horaFin);
    setBlkProfesor(bloque.profesor);
    setBlkActividad(bloque.actividad ?? '');
    setBlkCapacidad(String(bloque.capacidad));
    setBloqueModalOpen(true);
  };

  const openNewEspacioModal = () => {
    if (!canManage) return;
    setEditingEspacioId(null);
    setEspNombre('');
    setEspTipo('sala_maquinas');
    setEspCapacidad('25');
    setEspDesc('');
    setEspacioModalOpen(true);
  };

  const openEditEspacioModal = (esp: Espacio) => {
    if (!canManage) return;
    setEditingEspacioId(esp.id);
    setEspNombre(esp.nombre);
    setEspTipo(esp.tipo || 'otro');
    setEspCapacidad(String(esp.capacidadMaxima || 25));
    setEspDesc(esp.descripcion ?? '');
    setManageEspaciosOpen(false);
    setEspacioModalOpen(true);
  };

  const handleSlotClick = (diaNum: number, hour: number) => {
    openNewBloqueModal(diaNum, hour);
  };

  const handleGuardarEspacio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!espNombre.trim()) return;
    setSavingEspacio(true);
    setFeedback(null);
    try {
      const isEdit = editingEspacioId !== null;
      const url = isEdit ? `/api/espacios/${editingEspacioId}` : '/api/espacios';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: espNombre.trim(),
          tipo: espTipo,
          capacidad_default: Number(espCapacidad) || 25,
          activo: 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || (isEdit ? 'No se pudo actualizar el espacio' : 'No se pudo crear el espacio'),
        });
        return;
      }
      setEspacioModalOpen(false);
      setEditingEspacioId(null);
      setEspNombre('');
      setEspDesc('');
      setEspCapacidad('25');
      setFeedback({
        type: 'success',
        message: isEdit ? 'Espacio actualizado correctamente' : 'Espacio creado correctamente',
      });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar espacio' });
    } finally {
      setSavingEspacio(false);
    }
  };

  const handleEliminarEspacio = async (id: number) => {
    if (!canManage) return;
    setDeletingEspacioId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/espacios/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar el espacio' });
        return;
      }
      if (selectedEspacioId === String(id)) {
        setSelectedEspacioId('all');
      }
      if (editingEspacioId === id) {
        setEspacioModalOpen(false);
        setEditingEspacioId(null);
      }
      setFeedback({ type: 'success', message: 'Espacio eliminado correctamente' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar espacio' });
    } finally {
      setDeletingEspacioId(null);
    }
  };

  const openConflictFromResponse = useCallback((data: Record<string, unknown>) => {
    const conflicto = data?.conflicto as Record<string, unknown> | undefined;
    const rawConflictId = conflicto?.id;
    const parsedConflictId =
      typeof rawConflictId === 'number' || typeof rawConflictId === 'string'
        ? Number(rawConflictId)
        : NaN;
    setHighlightedConflictId(
      Number.isFinite(parsedConflictId) && parsedConflictId > 0 ? parsedConflictId : null
    );
    setConflictAlert({
      message:
        typeof data?.error === 'string' && data.error
          ? data.error
          : 'La sala ya se encuentra utilizada en ese horario. Selecciona otro horario disponible.',
      espacio: typeof conflicto?.espacio_nombre === 'string' ? conflicto.espacio_nombre : undefined,
      horaInicio: typeof conflicto?.hora_inicio === 'string' ? conflicto.hora_inicio : undefined,
      horaFin: typeof conflicto?.hora_fin === 'string' ? conflicto.hora_fin : undefined,
      profesor: typeof conflicto?.profesor_nombre === 'string' ? conflicto.profesor_nombre : undefined,
    });
  }, []);

  const handleGuardarBloque = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingBloqueId !== null && editingBloqueId < 0) {
      setFeedback({ type: 'error', message: MENSAJE_BLOQUE_ESPACIO });
      return;
    }
    if (!blkEspacioId || !blkProfesor.trim()) return;
    if (blkInicio >= blkFin) {
      setFeedback({ type: 'error', message: 'La hora de inicio debe ser menor a la hora de fin' });
      return;
    }
    setSavingBloque(true);
    setFeedback(null);
    try {
      const isEdit = editingBloqueId !== null;
      const url = isEdit ? `/api/calendario/${editingBloqueId}` : '/api/calendario';
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_id: Number(blkEspacioId),
          dia_semana: Number(blkDia),
          hora_inicio: blkInicio,
          hora_fin: blkFin,
          profesor_nombre: blkProfesor.trim(),
          capacidad_clase: Number(blkCapacidad) || 20,
          activo: 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          openConflictFromResponse(data as Record<string, unknown>);
          return;
        }
        setFeedback({
          type: 'error',
          message: data.error || (isEdit ? 'No se pudo actualizar el horario' : 'No se pudo agregar el bloque'),
        });
        return;
      }
      setBloqueModalOpen(false);
      setEditingBloqueId(null);
      setHighlightedConflictId(null);
      setBlkProfesor('');
      setBlkActividad('');
      setFeedback({
        type: 'success',
        message: isEdit ? 'Horario actualizado correctamente' : 'Horario agregado al calendario',
      });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar bloque' });
    } finally {
      setSavingBloque(false);
    }
  };

  const handleDropOnSlot = async (targetDiaSemana: number, targetHoraInicio: string) => {
    const item = draggedBloque;
    setDraggedBloque(null);
    setDropTarget(null);
    if (!canManage || !item) return;
    if (item.id < 0) {
      setFeedback({ type: 'error', message: MENSAJE_BLOQUE_ESPACIO });
      return;
    }

    if (item.diaSemana === targetDiaSemana && item.horaInicio === targetHoraInicio) {
      return;
    }

    const rawDuration = parseTimeToMinutes(item.horaFin) - parseTimeToMinutes(item.horaInicio);
    const durationMin = Math.max(30, Math.round(rawDuration / 30) * 30);
    const endMinutes = parseTimeToMinutes(targetHoraInicio) + durationMin;

    if (endMinutes > END_HOUR * 60) {
      setFeedback({
        type: 'error',
        message: `El bloque de ${durationMin} min no cabe en ${targetHoraInicio} (supera las ${formatHourLabel(END_HOUR)})`,
      });
      return;
    }

    const newHoraFin = minutesToHHMM(endMinutes);
    setMovingBloqueId(item.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/calendario/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_id: item.espacioId,
          profesor_nombre: item.profesor,
          dia_semana: targetDiaSemana,
          hora_inicio: targetHoraInicio,
          hora_fin: newHoraFin,
          capacidad_clase: item.capacidad,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409) {
          openConflictFromResponse(data as Record<string, unknown>);
          return;
        }
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo mover el horario',
        });
        return;
      }
      setHighlightedConflictId(null);
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al mover el horario' });
    } finally {
      setMovingBloqueId(null);
    }
  };

  const handleCardDragStart = (e: React.DragEvent<HTMLDivElement>, bloque: BloqueCalendario) => {
    if (!canManage) return;
    if (bloque.id < 0) {
      e.preventDefault();
      setFeedback({ type: 'error', message: MENSAJE_BLOQUE_ESPACIO });
      return;
    }
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(bloque.id));
    setDraggedBloque(bloque);
  };

  const handleCardDragEnd = () => {
    setDraggedBloque(null);
    setDropTarget(null);
  };

  const handleSlotDragOver = (
    e: React.DragEvent<HTMLDivElement>,
    diaSemana: number,
    hora: string
  ) => {
    if (!canManage || !draggedBloque) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dropTarget?.diaSemana !== diaSemana || dropTarget?.hora !== hora) {
      setDropTarget({ diaSemana, hora });
    }
  };

  const handleSlotDragLeave = (
    e: React.DragEvent<HTMLDivElement>,
    diaSemana: number,
    hora: string
  ) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setDropTarget((prev) =>
        prev?.diaSemana === diaSemana && prev?.hora === hora ? null : prev
      );
    }
  };

  const handleEliminarBloque = async (id: number) => {
    if (!canManage) return;
    if (id < 0) {
      setFeedback({ type: 'error', message: MENSAJE_BLOQUE_ESPACIO });
      return;
    }
    setDeletingBloque(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/calendario/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar el bloque' });
        return;
      }
      if (editingBloqueId === id) {
        setBloqueModalOpen(false);
        setEditingBloqueId(null);
      }
      setHighlightedConflictId(null);
      setFeedback({ type: 'success', message: 'Horario eliminado del calendario' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar bloque' });
    } finally {
      setDeletingBloque(false);
    }
  };

  const handleOrganizar = async () => {
    if (!canManage || organizing) return;
    setOrganizing(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/calendario/organizar', { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo organizar el calendario',
        });
        return;
      }
      setHighlightedConflictId(null);
      await cargarDatos();
      const reorganizados = Number(data.reorganizados ?? 0);
      setFeedback({
        type: 'success',
        message:
          typeof data.message === 'string' && data.message
            ? data.message
            : reorganizados > 0
            ? reorganizados === 1
              ? 'Se organizó 1 bloque sin solapamientos'
              : `Se organizaron ${reorganizados} bloques sin solapamientos`
            : 'El calendario ya estaba ordenado',
      });
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al organizar el calendario' });
    } finally {
      setOrganizing(false);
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
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Main Untitled UI Calendar Shell */}
      <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 shadow-xs overflow-hidden">
        {/* 1. Top Bar: Segmented Space Filter Tabs + Compact Search */}
        <div className="px-4 sm:px-5 py-3 border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 lg:pb-0 no-scrollbar">
            <div className="inline-flex items-center p-1 rounded-xl bg-zinc-100/90 dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedEspacioId('all')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  selectedEspacioId === 'all'
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                Todos
              </button>
              {espacios.map((esp) => {
                const active = selectedEspacioId === String(esp.id);
                const palette = getPalette(esp.id);
                return (
                  <button
                    key={esp.id}
                    type="button"
                    onClick={() => setSelectedEspacioId(String(esp.id))}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-50 shadow-xs'
                        : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${palette.dot}`} />
                    <span>{esp.nombre}</span>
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
              placeholder="Buscar profesor o espacio..."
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

        {/* 2. Calendar Toolbar */}
        <div className="px-4 sm:px-5 py-4 border-b border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {/* Left: Date Badge + Month/Year + Range */}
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
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
                  {calendarMeta.monthTitle}
                </h2>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {calendarMeta.count} {calendarMeta.count === 1 ? 'bloque' : 'bloques'}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                {calendarMeta.rangeLabel}
              </p>
            </div>
          </div>

          {/* Right: < Hoy > + View Switcher + Actions */}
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
                  viewMode === 'day'
                    ? 'Día siguiente'
                    : viewMode === 'month'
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
              aria-label="Vista del calendario"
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

            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setManageEspaciosOpen(true)}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition shadow-2xs cursor-pointer"
                >
                  Gestionar espacios
                </button>
                <button
                  type="button"
                  onClick={openNewEspacioModal}
                  className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition shadow-2xs cursor-pointer"
                >
                  + Nuevo espacio
                </button>
                <button
                  type="button"
                  onClick={handleOrganizar}
                  disabled={organizing || loading}
                  title="Reordenar bloques automáticamente sin solapamientos"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-medium transition shadow-2xs cursor-pointer"
                >
                  <svg className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 6h18M3 12h12M3 18h8" />
                  </svg>
                  <span>{organizing ? 'Organizando...' : 'Organizar'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => openNewBloqueModal()}
                  className="px-3.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-medium transition shadow-2xs cursor-pointer"
                >
                  + Agregar horario
                </button>
              </>
            )}
          </div>
        </div>

        {/* 3. Calendar Body: Día | Semana | Mes */}
        {!loading && conflictIds.size > 0 && (
          <div className="px-4 sm:px-5 py-2 border-b border-zinc-200/80 dark:border-zinc-800 bg-rose-50/40 dark:bg-rose-950/15 flex flex-wrap items-center justify-between gap-2">
            <div
              role="status"
              className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium bg-rose-100/80 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200/90 dark:border-rose-800/70"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0 animate-pulse" />
              <span>
                {conflictIds.size} {conflictIds.size === 1 ? 'bloque' : 'bloques'} con conflicto de sala — haz clic o arrastra para corregir
              </span>
            </div>
            {highlightedConflictId !== null && (
              <button
                type="button"
                onClick={() => setHighlightedConflictId(null)}
                aria-label="Cerrar aviso de conflicto"
                className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:text-rose-800 dark:hover:text-rose-200 px-2 py-0.5 rounded-md hover:bg-rose-100/70 dark:hover:bg-rose-900/40 transition cursor-pointer"
              >
                Cerrar aviso
              </button>
            )}
          </div>
        )}

        {loading ? (
          <div className="p-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Cargando calendario...
          </div>
        ) : viewMode === 'day' ? (
          <div>
            {/* Single-Day Header Row */}
            <div className="grid grid-cols-[64px_minmax(0,1fr)] border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 sticky top-0 z-20">
              <div className="py-3 px-2 border-r border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center">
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
                  {selectedDayBloques.length}{' '}
                  {selectedDayBloques.length === 1 ? 'clase programada' : 'clases programadas'}
                </span>
              </div>
            </div>

            {/* Single-Day Full-Width Time Grid Body */}
            <div className="relative grid grid-cols-[64px_minmax(0,1fr)]" style={{ height: GRID_HEIGHT }}>
              {/* Left Time Axis */}
              <div className="relative border-r border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 select-none">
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

                {currentTimeIndicator && (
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
                    canManage &&
                    draggedBloque !== null &&
                    dropTarget?.diaSemana === selectedDiaNum &&
                    dropTarget?.hora === horaLabel;

                  return (
                    <div
                      key={hour}
                      onClick={() => handleSlotClick(selectedDiaNum, hour)}
                      onDragOver={(e) => handleSlotDragOver(e, selectedDiaNum, horaLabel)}
                      onDragLeave={(e) => handleSlotDragLeave(e, selectedDiaNum, horaLabel)}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnSlot(selectedDiaNum, horaLabel);
                      }}
                      className={`border-b border-zinc-200/70 dark:border-zinc-800/80 ${
                        canManage ? 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30 cursor-pointer' : ''
                      } ${
                        isDropTarget
                          ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                          : ''
                      } transition-colors`}
                      style={{ height: HOUR_HEIGHT }}
                      title={
                        canManage
                          ? `Agregar horario ${selectedDiaInfo.label} ${horaLabel}`
                          : undefined
                      }
                    />
                  );
                })}

                {/* Rich Event Cards */}
                {layoutDayBloques(selectedDayBloques).map(({ bloque, top, height, col, totalCols }) => {
                  const esp = espacioMap.get(bloque.espacioId);
                  const espName = bloque.espacioNombre || esp?.nombre || `Espacio #${bloque.espacioId}`;
                  const palette = getPalette(bloque.espacioId);
                  const widthPct = 100 / totalCols;
                  const leftPct = col * widthPct;
                  const isCompact = height < 56;
                  const isDraggingThis = draggedBloque?.id === bloque.id;
                  const isMovingThis = movingBloqueId === bloque.id;
                  const hasConflict = conflictIds.has(bloque.id) || bloque.id === highlightedConflictId;

                  return (
                    <div
                      key={bloque.id}
                      draggable={canManage}
                      onDragStart={(e) => handleCardDragStart(e, bloque)}
                      onDragEnd={handleCardDragEnd}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canManage) openEditBloqueModal(bloque);
                      }}
                      title={
                        hasConflict
                          ? 'Conflicto de sala — clic o arrastra para corregir'
                          : canManage
                          ? 'Arrastra para mover o clic para editar'
                          : undefined
                      }
                      style={{
                        top: `${top + 1}px`,
                        height: `${height}px`,
                        left: `calc(${leftPct}% + 6px)`,
                        width: `calc(${widthPct}% - 12px)`,
                      }}
                      className={`absolute rounded-xl border px-3 py-2 overflow-hidden transition group ${
                        hasConflict
                          ? `${palette.cardBg} z-[15] ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.14)]`
                          : `${palette.card} z-10 shadow-2xs`
                      } ${
                        canManage ? 'cursor-grab active:cursor-grabbing' : ''
                      } ${isDraggingThis ? 'opacity-45 scale-[0.99]' : ''} ${
                        isMovingThis ? 'opacity-60' : ''
                      } ${draggedBloque ? 'pointer-events-none' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${hasConflict ? 'bg-rose-500' : palette.dot}`} />
                          <span className={`text-xs sm:text-sm font-semibold truncate leading-tight ${palette.title}`}>
                            {bloque.profesor}
                          </span>
                          {hasConflict && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold leading-none bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shrink-0">
                              Conflicto
                            </span>
                          )}
                          <span
                            className={`hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/70 dark:bg-zinc-900/50 border border-current/10 truncate ${palette.sub}`}
                          >
                            {espName}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className={`text-[11px] font-medium tabular-nums ${palette.sub}`}>
                            {bloque.horaInicio} – {bloque.horaFin}
                          </span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEliminarBloque(bloque.id);
                              }}
                              title="Eliminar horario"
                              aria-label={`Eliminar horario de ${bloque.profesor}`}
                              className={`opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity p-0.5 rounded cursor-pointer ${palette.deleteBtn}`}
                            >
                              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>

                      {!isCompact && (
                        <div className={`mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${palette.sub}`}>
                          <span className="sm:hidden font-medium">{espName}</span>
                          {bloque.actividad && (
                            <span className="truncate font-medium">{bloque.actividad}</span>
                          )}
                          <span className="tabular-nums">
                            Capacidad: <strong className="font-semibold">{bloque.capacidad}</strong> cupos
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Live Current-Time Dotted Rose Line */}
              {currentTimeIndicator && (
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

            {/* Monthly Calendar Grid (5-6 rows) */}
            <div className="grid grid-cols-7">
              {monthCells.map((cell) => {
                const dayBloques = bloquesByDia.get(cell.diaNum) ?? [];
                const visibleBloques = dayBloques.slice(0, 3);
                const extraCount = dayBloques.length - visibleBloques.length;

                return (
                  <div
                    key={cell.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      setAnchorDate(cell.date);
                      setViewMode('day');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setAnchorDate(cell.date);
                        setViewMode('day');
                      }
                    }}
                    className={`min-h-[108px] sm:min-h-[124px] p-2 border-r border-b border-zinc-200/80 dark:border-zinc-800 [&:nth-child(7n)]:border-r-0 text-left align-top flex flex-col gap-1 transition-colors cursor-pointer ${
                      cell.isCurrentMonth
                        ? 'bg-white dark:bg-zinc-900 hover:bg-zinc-50/80 dark:hover:bg-zinc-800/35'
                        : 'bg-zinc-50/60 dark:bg-zinc-950/45 hover:bg-zinc-100/60 dark:hover:bg-zinc-900/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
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
                      {dayBloques.length > 0 && (
                        <span className="text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500 hidden sm:inline">
                          {dayBloques.length}
                        </span>
                      )}
                    </div>

                    <div
                      className={`flex flex-col gap-1 mt-0.5 w-full ${
                        cell.isCurrentMonth ? '' : 'opacity-55'
                      }`}
                    >
                      {visibleBloques.map((bloque) => {
                        const palette = getPalette(bloque.espacioId);
                        const hasConflict = conflictIds.has(bloque.id) || bloque.id === highlightedConflictId;
                        return (
                          <div
                            key={bloque.id}
                            onClick={(e) => {
                              if (canManage) {
                                e.stopPropagation();
                                openEditBloqueModal(bloque);
                              }
                            }}
                            title={
                              hasConflict
                                ? 'Conflicto de sala — clic para editar o resolver'
                                : canManage
                                ? 'Clic para editar o eliminar este horario'
                                : undefined
                            }
                            className={`flex items-center gap-1 px-1.5 py-0.5 rounded-md border text-[10px] leading-tight ${
                              hasConflict
                                ? `${palette.cardBg} ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.14)]`
                                : palette.card
                            } ${canManage ? 'cursor-pointer' : ''}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${hasConflict ? 'bg-rose-500' : palette.dot}`} />
                            <span className={`font-medium tabular-nums shrink-0 ${palette.sub}`}>
                              {bloque.horaInicio}
                            </span>
                            <span className={`truncate font-medium min-w-0 flex-1 ${palette.title}`}>
                              {bloque.profesor}
                            </span>
                            {hasConflict && (
                              <span className="shrink-0 px-1 py-px rounded text-[8px] font-semibold bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80">
                                Conflicto
                              </span>
                            )}
                          </div>
                        );
                      })}

                      {extraCount > 0 && (() => {
                        const hiddenConflictCount = dayBloques
                          .slice(3)
                          .filter((b) => conflictIds.has(b.id) || b.id === highlightedConflictId).length;
                        return (
                          <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 pl-1">
                            +{extraCount} más
                            {hiddenConflictCount > 0 && (
                              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                                {' '}· {hiddenConflictCount} conflicto
                              </span>
                            )}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              {/* Day Header Row */}
              <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 sticky top-0 z-20">
                <div className="py-3 px-2 border-r border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
                    Hora
                  </span>
                </div>
                {weekDays.map((dia) => (
                  <div
                    key={dia.num}
                    className="py-2.5 px-2 border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800 flex items-center justify-center gap-1.5"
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
                      {dia.dayNum}
                    </span>
                  </div>
                ))}
              </div>

              {/* Time Grid Body */}
              <div className="relative grid grid-cols-[64px_repeat(7,minmax(0,1fr))]" style={{ height: GRID_HEIGHT }}>
                {/* Left Time Axis */}
                <div className="relative border-r border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 select-none">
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
                  {/* First hour label slightly inset so it doesn't clip */}
                  <div className="absolute left-0 right-0 pr-2.5 text-right top-1">
                    <span className="text-[11px] font-medium tabular-nums text-zinc-400 dark:text-zinc-500">
                      {formatHourLabel(START_HOUR)}
                    </span>
                  </div>

                  {/* Live Current Time Label on Axis */}
                  {currentTimeIndicator && (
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
                  const dayBloques = filteredBloques.filter((b) => Number(b.diaSemana) === dia.num);
                  const positioned = layoutDayBloques(dayBloques);

                  return (
                    <div
                      key={dia.num}
                      className={`relative border-r last:border-r-0 border-zinc-200/80 dark:border-zinc-800 ${
                        dia.isToday ? 'bg-zinc-50/40 dark:bg-zinc-800/15' : ''
                      }`}
                    >
                      {/* Hour Slots Background */}
                      {HOURS.slice(0, -1).map((hour) => {
                        const horaLabel = formatHourLabel(hour);
                        const isDropTarget =
                          canManage &&
                          draggedBloque !== null &&
                          dropTarget?.diaSemana === dia.num &&
                          dropTarget?.hora === horaLabel;

                        return (
                          <div
                            key={hour}
                            onClick={() => handleSlotClick(dia.num, hour)}
                            onDragOver={(e) => handleSlotDragOver(e, dia.num, horaLabel)}
                            onDragLeave={(e) => handleSlotDragLeave(e, dia.num, horaLabel)}
                            onDrop={(e) => {
                              e.preventDefault();
                              handleDropOnSlot(dia.num, horaLabel);
                            }}
                            className={`border-b border-zinc-200/70 dark:border-zinc-800/80 ${
                              canManage ? 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/30 cursor-pointer' : ''
                            } ${
                              isDropTarget
                                ? 'ring-2 ring-inset ring-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40'
                                : ''
                            } transition-colors`}
                            style={{ height: HOUR_HEIGHT }}
                            title={canManage ? `Agregar horario ${dia.label} ${horaLabel}` : undefined}
                          />
                        );
                      })}

                      {/* Event Blocks */}
                      {positioned.map(({ bloque, top, height, col, totalCols }) => {
                        const esp = espacioMap.get(bloque.espacioId);
                        const espName = bloque.espacioNombre || esp?.nombre || `Espacio #${bloque.espacioId}`;
                        const palette = getPalette(bloque.espacioId);
                        const widthPct = 100 / totalCols;
                        const leftPct = col * widthPct;
                        const isCompact = height < 54;
                        const isDraggingThis = draggedBloque?.id === bloque.id;
                        const isMovingThis = movingBloqueId === bloque.id;
                        const hasConflict = conflictIds.has(bloque.id) || bloque.id === highlightedConflictId;

                        return (
                          <div
                            key={bloque.id}
                            draggable={canManage}
                            onDragStart={(e) => handleCardDragStart(e, bloque)}
                            onDragEnd={handleCardDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (canManage) openEditBloqueModal(bloque);
                            }}
                            title={
                              hasConflict
                                ? 'Conflicto de sala — clic o arrastra para corregir'
                                : canManage
                                ? 'Arrastra para mover o clic para editar'
                                : undefined
                            }
                            style={{
                              top: `${top + 1}px`,
                              height: `${height}px`,
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                            }}
                            className={`absolute rounded-lg border p-1.5 sm:p-2 overflow-hidden transition group ${
                              hasConflict
                                ? `${palette.cardBg} z-[15] ring-2 ring-rose-400/80 dark:ring-rose-500/80 border-rose-400 dark:border-rose-500 shadow-[0_0_0_3px_rgba(244,63,94,0.14)]`
                                : `${palette.card} z-10 shadow-2xs`
                            } ${
                              canManage ? 'cursor-grab active:cursor-grabbing' : ''
                            } ${isDraggingThis ? 'opacity-45 scale-[0.99]' : ''} ${
                              isMovingThis ? 'opacity-60' : ''
                            } ${draggedBloque ? 'pointer-events-none' : ''}`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${hasConflict ? 'bg-rose-500' : palette.dot}`} />
                                <span className={`text-[11px] sm:text-xs font-semibold truncate leading-tight ${palette.title}`}>
                                  {bloque.profesor}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                {hasConflict && (
                                  <span className="inline-flex items-center px-1 py-0.5 rounded text-[9px] font-semibold leading-none bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border border-rose-300/80 dark:border-rose-700/80 shrink-0">
                                    Conflicto
                                  </span>
                                )}
                                {canManage && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleEliminarBloque(bloque.id);
                                    }}
                                    title="Eliminar horario"
                                    aria-label={`Eliminar horario de ${bloque.profesor}`}
                                    className={`opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity shrink-0 p-0.5 rounded cursor-pointer ${palette.deleteBtn}`}
                                  >
                                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                    </svg>
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className={`text-[10px] tabular-nums truncate mt-0.5 leading-tight ${palette.sub}`}>
                              {bloque.horaInicio} - {bloque.horaFin} · {bloque.capacidad} cupos
                            </div>

                            {!isCompact && (
                              <div className={`text-[10px] truncate mt-1 leading-tight opacity-85 ${palette.sub}`}>
                                {bloque.actividad ? `${bloque.actividad} · ${espName}` : espName}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}

                {/* Live Current-Time Dotted Line across the 7 columns */}
                {currentTimeIndicator && (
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

      {/* Modal: Gestionar Espacios / Salas */}
      {manageEspaciosOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && deletingEspacioId === null) setManageEspaciosOpen(false);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-lg p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Gestionar Espacios / Salas
              </h3>
              <button
                type="button"
                onClick={() => {
                  setManageEspaciosOpen(false);
                  openNewEspacioModal();
                }}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-medium cursor-pointer"
              >
                + Nuevo espacio
              </button>
            </div>
            <div className="mt-4 max-h-80 overflow-y-auto divide-y divide-zinc-200/80 dark:divide-zinc-800 border border-zinc-200/80 dark:border-zinc-800 rounded-lg">
              {espacios.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay espacios registrados.
                </div>
              ) : (
                espacios.map((esp) => {
                  const palette = getPalette(esp.id);
                  const isDeleting = deletingEspacioId === esp.id;
                  return (
                    <div
                      key={esp.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-white dark:bg-zinc-900"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full shrink-0 ${palette.dot}`} />
                          <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                            {esp.nombre}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          Tipo: {esp.tipo.replace(/_/g, ' ')} · Capacidad: {esp.capacidadMaxima} cupos
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditEspacioModal(esp)}
                          disabled={isDeleting}
                          className="px-2.5 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer disabled:opacity-50"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEliminarEspacio(esp.id)}
                          disabled={isDeleting}
                          className="px-2.5 py-1 rounded-md border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? 'Eliminando...' : 'Eliminar'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
            <div className="flex justify-end pt-4">
              <button
                type="button"
                onClick={() => setManageEspaciosOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Nuevo / Editar Espacio */}
      {espacioModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEspacio && deletingEspacioId === null) {
              setEspacioModalOpen(false);
              setEditingEspacioId(null);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {editingEspacioId !== null ? 'Editar Espacio / Sala' : 'Nuevo Espacio / Sala'}
            </h3>
            <form onSubmit={handleGuardarEspacio} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Nombre del espacio
                </label>
                <input
                  type="text"
                  required
                  value={espNombre}
                  onChange={(e) => setEspNombre(e.target.value)}
                  placeholder="Ej. Sala de Máquinas 2, Cancha de Vóleibol"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-zinc-900/15 dark:focus:ring-zinc-100/15 focus:border-zinc-400"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Tipo
                  </label>
                  <select
                    value={espTipo}
                    onChange={(e) => setEspTipo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    <option value="sala_maquinas">Sala de Máquinas</option>
                    <option value="gimnasio">Gimnasio</option>
                    <option value="cancha_voleibol">Cancha de Vóleibol</option>
                    <option value="otro">Otro / Multiuso</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Capacidad máxima
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={espCapacidad}
                    onChange={(e) => setEspCapacidad(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Descripción (opcional)
                </label>
                <input
                  type="text"
                  value={espDesc}
                  onChange={(e) => setEspDesc(e.target.value)}
                  placeholder="Equipamiento o notas"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2">
                {editingEspacioId !== null ? (
                  <button
                    type="button"
                    disabled={deletingEspacioId === editingEspacioId || savingEspacio}
                    onClick={() => handleEliminarEspacio(editingEspacioId)}
                    className="px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingEspacioId === editingEspacioId ? 'Eliminando...' : 'Eliminar'}
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEspacioModalOpen(false);
                      setEditingEspacioId(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingEspacio}
                    className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {savingEspacio
                      ? 'Guardando...'
                      : editingEspacioId !== null
                      ? 'Guardar Cambios'
                      : 'Crear Espacio'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Nuevo / Editar Bloque de Profesor */}
      {bloqueModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingBloque && !deletingBloque) {
              setBloqueModalOpen(false);
              setEditingBloqueId(null);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              {editingBloqueId !== null ? 'Editar Horario' : 'Agregar Horario'}
            </h3>
            <form onSubmit={handleGuardarBloque} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Espacio
                  </label>
                  <select
                    required
                    value={blkEspacioId}
                    onChange={(e) => setBlkEspacioId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    {espacios.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.nombre}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Día
                  </label>
                  <select
                    value={blkDia}
                    onChange={(e) => setBlkDia(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    {DIAS_SEMANA.map((d) => (
                      <option key={d.num} value={d.num}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Inicio
                  </label>
                  <select
                    required
                    value={blkInicio}
                    onChange={(e) => {
                      const nextInicio = e.target.value;
                      setBlkInicio(nextInicio);
                      if (nextInicio >= blkFin) {
                        const idx = TIME_SLOTS.indexOf(nextInicio);
                        if (idx !== -1 && idx + 1 < TIME_SLOTS.length) {
                          setBlkFin(TIME_SLOTS[Math.min(idx + 2, TIME_SLOTS.length - 1)]);
                        }
                      }
                    }}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    {TIME_SLOTS.map((slot) => (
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
                    value={blkFin}
                    onChange={(e) => setBlkFin(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  >
                    {TIME_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Capacidad
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    required
                    value={blkCapacidad}
                    onChange={(e) => setBlkCapacidad(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Profesor asignado
                </label>
                <input
                  type="text"
                  required
                  value={blkProfesor}
                  onChange={(e) => setBlkProfesor(e.target.value)}
                  placeholder="Ej. Prof. Camila Rojas"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Actividad / Clase (opcional)
                </label>
                <input
                  type="text"
                  value={blkActividad}
                  onChange={(e) => setBlkActividad(e.target.value)}
                  placeholder="Ej. Entrenamiento Funcional, Vóleibol Mixto"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-2">
                {editingBloqueId !== null ? (
                  <button
                    type="button"
                    disabled={deletingBloque || savingBloque}
                    onClick={() => handleEliminarBloque(editingBloqueId)}
                    className="px-3 py-2 rounded-lg border border-rose-200 dark:border-rose-900/60 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 disabled:opacity-50 cursor-pointer"
                  >
                    {deletingBloque ? 'Eliminando...' : 'Eliminar'}
                  </button>
                ) : (
                  <span />
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBloqueModalOpen(false);
                      setEditingBloqueId(null);
                    }}
                    className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingBloque}
                    className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-medium disabled:opacity-50 cursor-pointer"
                  >
                    {savingBloque
                      ? 'Guardando...'
                      : editingBloqueId !== null
                      ? 'Guardar Cambios'
                      : 'Guardar Horario'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Popup de alerta por solapamiento de sala (409) */}
      {conflictAlert && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/70 backdrop-blur-[2px] p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="conflict-alert-title"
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
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="flex items-start gap-3.5 pr-6">
              <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                  />
                </svg>
              </div>
              <div className="min-w-0">
                <h3
                  id="conflict-alert-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                >
                  Horario no disponible
                </h3>
                <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {conflictAlert.message}
                </p>

                {conflictAlert.horaInicio && conflictAlert.horaFin && (
                  <div className="mt-3 px-3 py-2 rounded-lg bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900/50 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                    <span className="font-medium truncate">
                      {conflictAlert.espacio ? `${conflictAlert.espacio}` : 'Bloque ocupado'}
                      {conflictAlert.profesor ? ` · ${conflictAlert.profesor}` : ''}
                    </span>
                    <span className="font-semibold tabular-nums shrink-0">
                      {conflictAlert.horaInicio} – {conflictAlert.horaFin}
                    </span>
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
