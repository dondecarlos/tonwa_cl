'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { obtenerFechaHoraChile } from '@/lib/chile-time';

export interface MantenedorRegistrosPanelProps {
  canEdit?: boolean;
  refreshKey?: number;
}

type EstadoRegistro = 'activo' | 'inactivo';
type NivelAlertaAcceso = 'verde' | 'amarillo' | 'rojo';
type EstadoFiltro = 'todos' | EstadoRegistro;
type SexoRegistro = 'H' | 'M' | null;
type EstadoAsistencia = 'presente' | 'retirado' | 'ausente' | 'cancelado' | 'error';
type SortKey = 'rut' | 'nombre' | 'edad' | 'visitas' | 'ultimoIngreso' | 'estado';
type SortDir = 'asc' | 'desc';
type PageSizeOption = 25 | 50 | 100;
type PaginationItem = number | 'ellipsis-left' | 'ellipsis-right';

const PAGE_SIZE_OPTIONS: readonly PageSizeOption[] = [25, 50, 100];
const DEFAULT_PAGE_SIZE: PageSizeOption = 50;
const KARDEX_PAGE_SIZE = 10;

interface RegistroRow {
  id: number | null;
  rut: string;
  nombre: string;
  edad: number;
  sexo: SexoRegistro;
  visitas: number;
  ultimoIngreso: string | null;
  ultimaSala: string | null;
  estado: EstadoRegistro;
  nivelAlerta: NivelAlertaAcceso;
  suspendidoHasta: string | null;
  observaciones: string | null;
}

interface KardexHistorialItem {
  id: string;
  fecha: string;
  turno: string | null;
  espacioNombre: string | null;
  clase: string | null;
  entrada: string | null;
  salida: string | null;
  estado: string;
  notas: string | null;
}

interface KardexKpis {
  totalVisitas: number;
  salasVisitadas: number;
  salaFrecuente: string | null;
  ultimaVisita: string | null;
}

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
}

const SEMAFORO_META: Record<
  NivelAlertaAcceso,
  { label: string; shortLabel: string; description: string; badgeClass: string; dotClass: string }
> = {
  verde: {
    label: 'Acceso normal',
    shortLabel: 'Normal',
    description: 'Acceso normal a las salas.',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  },
  amarillo: {
    label: 'Alerta',
    shortLabel: 'Alerta',
    description: 'Precaución: revisar observaciones.',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60',
    dotClass: 'bg-amber-500',
  },
  rojo: {
    label: 'Suspendido',
    shortLabel: 'Suspendido',
    description: 'No puede acceder a la sala temporalmente.',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
    dotClass: 'bg-red-500',
  },
};

function normalizarNivelAlertaClient(raw: unknown): NivelAlertaAcceso {
  if (raw === 'amarillo' || raw === 'rojo') return raw;
  return 'verde';
}

const ESTADO_META: Record<
  EstadoRegistro,
  { label: string; badgeClass: string; dotClass: string }
> = {
  activo: {
    label: 'Activo',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  },
  inactivo: {
    label: 'Inactivo',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
  },
};

const SEXO_META: Record<
  'H' | 'M',
  { label: string; badgeClass: string }
> = {
  H: {
    label: 'Hombre',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700',
  },
  M: {
    label: 'Mujer',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900/60',
  },
};

const ASISTENCIA_ESTADO_META: Record<
  EstadoAsistencia,
  { label: string; badgeClass: string; dotClass: string }
> = {
  presente: {
    label: 'Presente',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  },
  retirado: {
    label: 'Retirado',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
  },
  ausente: {
    label: 'Ausente',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
    dotClass: 'bg-amber-500',
  },
  cancelado: {
    label: 'Cancelado',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
    dotClass: 'bg-red-500',
  },
  error: {
    label: 'Error',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
    dotClass: 'bg-red-500',
  },
};

function normalizarEstado(raw: unknown): EstadoRegistro {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return val === 'inactivo' ? 'inactivo' : 'activo';
}

function normalizarSexo(raw: unknown): SexoRegistro {
  if (typeof raw !== 'string') return null;
  const val = raw.trim().toUpperCase();
  if (val === 'H' || val === 'HOMBRE' || val === 'MASCULINO') return 'H';
  if (val === 'M' || val === 'MUJER' || val === 'FEMENINO') return 'M';
  return null;
}

function getAsistenciaEstadoMeta(raw: string): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  const val = raw.trim().toLowerCase() as EstadoAsistencia;
  if (val in ASISTENCIA_ESTADO_META) {
    return ASISTENCIA_ESTADO_META[val];
  }
  return {
    label: raw.trim() || 'Registrado',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
    dotClass: 'bg-zinc-400 dark:bg-zinc-500',
  };
}

function formatHoraDisplay(raw: string | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  const localMatch = /^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})(?::\d{2})?$/.exec(trimmed);
  if (localMatch) {
    return localMatch[1];
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return obtenerFechaHoraChile(parsed).hora;
  }
  return trimmed;
}

function formatFechaDisplay(fecha: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha || '—';
  const [y, m, d] = fecha.split('-');
  return `${d}-${m}-${y}`;
}

function formatUltimoIngresoDisplay(raw: string | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';

  const pad2 = (n: number | string) => String(n).padStart(2, '0');

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-');
    return `${d}/${m}/${y.slice(-2)} - 00:00:00`;
  }

  const localMatch = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (localMatch) {
    const [, y, m, d, hh, mm, ss] = localMatch;
    return `${d}/${m}/${y.slice(-2)} - ${hh}:${mm}:${ss ?? '00'}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santiago',
      year: '2-digit',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(parsed);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    return `${pad2(get('day'))}/${pad2(get('month'))}/${pad2(get('year'))} - ${pad2(get('hour'))}:${pad2(get('minute'))}:${pad2(get('second'))}`;
  }

  return trimmed;
}

function normalizeForMatch(value: string, ignoreDots: boolean): string {
  const withoutDiacritics = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return ignoreDots ? withoutDiacritics.replace(/\./g, '') : withoutDiacritics;
}

function renderHighlightedText(
  text: string,
  query: string,
  ignoreDots = false
): ReactNode {
  const trimmedQuery = query.trim();
  if (!text || !trimmedQuery) return text;

  const tokens = Array.from(
    new Set(
      trimmedQuery
        .split(/\s+/)
        .map((token) => normalizeForMatch(token, ignoreDots))
        .filter((token) => token.length > 0)
    )
  );

  if (tokens.length === 0) return text;

  const normalizedChars: Array<{ ch: string; origIndex: number }> = [];
  for (let i = 0; i < text.length; i += 1) {
    const norm = normalizeForMatch(text[i], ignoreDots);
    for (let j = 0; j < norm.length; j += 1) {
      normalizedChars.push({ ch: norm[j], origIndex: i });
    }
  }

  const normalizedStr = normalizedChars.map((item) => item.ch).join('');
  if (!normalizedStr) return text;

  const ranges: Array<{ start: number; end: number }> = [];

  for (const token of tokens) {
    let fromIndex = 0;
    while (fromIndex < normalizedStr.length) {
      const idx = normalizedStr.indexOf(token, fromIndex);
      if (idx === -1) break;
      const start = normalizedChars[idx].origIndex;
      const end = normalizedChars[idx + token.length - 1].origIndex + 1;
      ranges.push({ start, end });
      fromIndex = idx + token.length;
    }
  }

  if (ranges.length === 0) return text;

  ranges.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Array<{ start: number; end: number }> = [ranges[0]];
  for (let i = 1; i < ranges.length; i += 1) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push(curr);
    }
  }

  const parts: ReactNode[] = [];
  let cursor = 0;
  merged.forEach((range, idx) => {
    if (range.start > cursor) {
      parts.push(text.slice(cursor, range.start));
    }
    parts.push(
      <mark
        key={`match-${idx}-${range.start}`}
        className="bg-emerald-100 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200 rounded px-0.5"
      >
        {text.slice(range.start, range.end)}
      </mark>
    );
    cursor = range.end;
  });

  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }

  return parts;
}

function getPaginationItems(currentPage: number, totalPages: number): PaginationItem[] {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const items: PaginationItem[] = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 3) {
    items.push('ellipsis-left');
  } else if (windowStart === 3) {
    items.push(2);
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    items.push(p);
  }

  if (windowEnd < totalPages - 2) {
    items.push('ellipsis-right');
  } else if (windowEnd === totalPages - 2) {
    items.push(totalPages - 1);
  }

  items.push(totalPages);
  return items;
}

function extractUltimoIngreso(raw: Record<string, unknown>): string | null {
  const direct =
    raw.ultimoIngreso ??
    raw.ultimo_ingreso ??
    raw.ultimaEntrada ??
    raw.ultima_entrada ??
    null;

  if (typeof direct === 'string' && direct.trim()) {
    return direct.trim();
  }

  const fecha =
    typeof raw.ultimaFecha === 'string'
      ? raw.ultimaFecha.trim()
      : typeof raw.ultimoIngresoFecha === 'string'
        ? raw.ultimoIngresoFecha.trim()
        : '';
  const hora =
    typeof raw.ultimaHora === 'string'
      ? raw.ultimaHora.trim()
      : typeof raw.ultimoIngresoHora === 'string'
        ? raw.ultimoIngresoHora.trim()
        : '';

  if (hora && /^\d{4}-\d{2}-\d{2}[T ]/.test(hora)) {
    return hora;
  }
  if (fecha && hora) return `${fecha} ${hora}`;
  if (fecha) return fecha;
  if (hora) return hora;
  return null;
}

function normalizeRegistroRow(raw: Record<string, unknown>): RegistroRow {
  const rawVisitas = Number(raw.visitas ?? raw.totalVisitas ?? raw.total_visitas ?? 0);
  const rawEdad = Number(raw.edad ?? 0);
  const rawId = raw.id ?? raw.alumnoId;
  const salaCandidate =
    raw.ultimaSala ??
    raw.ultima_sala ??
    raw.ultimoEspacio ??
    raw.ultimo_espacio ??
    raw.espacioNombre ??
    raw.espacio_nombre ??
    '';

  const ultimaSala = typeof salaCandidate === 'string' ? salaCandidate.trim() : '';

  const rawObservaciones =
    typeof raw.observaciones === 'string' && raw.observaciones.trim()
      ? raw.observaciones.trim()
      : null;
  const rawSuspendidoHasta =
    typeof raw.suspendido_hasta === 'string' && raw.suspendido_hasta.trim()
      ? raw.suspendido_hasta.trim()
      : typeof raw.suspendidoHasta === 'string' && raw.suspendidoHasta.trim()
        ? raw.suspendidoHasta.trim()
        : null;

  return {
    id: rawId !== null && rawId !== undefined && !Number.isNaN(Number(rawId)) ? Number(rawId) : null,
    rut: String(raw.rut ?? '').trim(),
    nombre: String(raw.nombre ?? '').trim(),
    edad: Number.isFinite(rawEdad) ? rawEdad : 0,
    sexo: normalizarSexo(raw.sexo ?? raw.genero),
    visitas: Number.isFinite(rawVisitas) && rawVisitas >= 0 ? rawVisitas : 0,
    ultimoIngreso: extractUltimoIngreso(raw),
    ultimaSala: ultimaSala || null,
    estado: normalizarEstado(raw.estado),
    nivelAlerta: normalizarNivelAlertaClient(raw.nivel_alerta ?? raw.nivelAlerta),
    suspendidoHasta: rawSuspendidoHasta,
    observaciones: rawObservaciones,
  };
}

function pickFirstString(
  obj: Record<string, unknown>,
  keys: readonly string[]
): string | null {
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }
  return null;
}

function normalizeKardexItem(
  raw: Record<string, unknown>,
  index: number
): KardexHistorialItem {
  const entradaRaw = pickFirstString(raw, [
    'entrada',
    'horaEntrada',
    'hora_entrada',
    'checkin',
  ]);
  const salidaRaw = pickFirstString(raw, [
    'salida',
    'horaSalida',
    'hora_salida',
    'checkout',
  ]);

  let fecha =
    pickFirstString(raw, ['fecha', 'turnoFecha', 'turno_fecha', 'fechaVisita']) ?? '';
  if (!fecha && entradaRaw && /^\d{4}-\d{2}-\d{2}/.test(entradaRaw)) {
    fecha = entradaRaw.slice(0, 10);
  }

  const turnoDirect = pickFirstString(raw, ['turno', 'turnoNombre', 'horario', 'bloque']);
  const horaInicio = pickFirstString(raw, ['horaInicio', 'hora_inicio']);
  const horaFin = pickFirstString(raw, ['horaFin', 'hora_fin']);
  const turno =
    turnoDirect ??
    (horaInicio && horaFin ? `${horaInicio} – ${horaFin}` : horaInicio ?? null);

  const espacioNombre = pickFirstString(raw, [
    'espacioNombre',
    'espacio_nombre',
    'espacio',
    'sala',
    'salaNombre',
  ]);
  const clase = pickFirstString(raw, [
    'clase',
    'claseNombre',
    'actividad',
    'tipoClase',
    'profesorNombre',
    'profesor_nombre',
  ]);
  const estado = pickFirstString(raw, ['estado']) ?? 'presente';
  const notas = pickFirstString(raw, ['notas', 'observaciones', 'detalle']);

  const rawId = raw.id ?? raw.asistenciaId ?? index;
  return {
    id: `${String(rawId)}-${index}`,
    fecha,
    turno,
    espacioNombre,
    clase,
    entrada: entradaRaw,
    salida: salidaRaw,
    estado,
    notas,
  };
}

function SortIcon({ active, dir }: { active: boolean; dir: SortDir }) {
  if (!active) {
    return (
      <svg
        className="w-4 h-4 text-zinc-400 dark:text-zinc-500 shrink-0"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M8 9l4-4 4 4" />
        <path d="M16 15l-4 4-4-4" />
      </svg>
    );
  }

  return (
    <svg
      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {dir === 'asc' ? <path d="M18 15l-6-6-6 6" /> : <path d="M6 9l6 6 6-6" />}
    </svg>
  );
}

export default function MantenedorRegistrosPanel({
  canEdit = false,
  refreshKey = 0,
}: MantenedorRegistrosPanelProps) {
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('todos');
  const [busqueda, setBusqueda] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');
  const prevDebouncedQueryRef = useRef<string>('');

  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<PageSizeOption>(DEFAULT_PAGE_SIZE);
  const [totalRegistros, setTotalRegistros] = useState<number>(0);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalVisitas, setTotalVisitas] = useState<number>(0);

  const [registros, setRegistros] = useState<RegistroRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorLoad, setErrorLoad] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [sortKey, setSortKey] = useState<SortKey>('ultimoIngreso');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [editingRow, setEditingRow] = useState<RegistroRow | null>(null);
  const [editNombre, setEditNombre] = useState<string>('');
  const [editEdad, setEditEdad] = useState<string>('');
  const [editSexo, setEditSexo] = useState<SexoRegistro>(null);
  const [editEstado, setEditEstado] = useState<EstadoRegistro>('activo');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const [kardexRow, setKardexRow] = useState<RegistroRow | null>(null);
  const [kardexPage, setKardexPage] = useState<number>(1);
  const [kardexReloadTick, setKardexReloadTick] = useState<number>(0);
  const [kardexLoading, setKardexLoading] = useState<boolean>(false);
  const [kardexError, setKardexError] = useState<string | null>(null);
  const [kardexPersona, setKardexPersona] = useState<RegistroRow | null>(null);
  const [kardexKpis, setKardexKpis] = useState<KardexKpis | null>(null);
  const [kardexHistorial, setKardexHistorial] = useState<KardexHistorialItem[]>([]);
  const [kardexTotal, setKardexTotal] = useState<number>(0);
  const [kardexTotalPages, setKardexTotalPages] = useState<number>(1);
  const [kardexSoloHoy, setKardexSoloHoy] = useState<boolean>(true);

  const [fichaNombre, setFichaNombre] = useState<string>('');
  const [fichaEdad, setFichaEdad] = useState<string>('');
  const [fichaSexo, setFichaSexo] = useState<SexoRegistro>(null);
  const [fichaEstado, setFichaEstado] = useState<EstadoRegistro>('activo');
  const [fichaNivelAlerta, setFichaNivelAlerta] = useState<NivelAlertaAcceso>('verde');
  const [fichaSuspendidoHasta, setFichaSuspendidoHasta] = useState<string>('');
  const [fichaObservaciones, setFichaObservaciones] = useState<string>('');
  const [fichaSaving, setFichaSaving] = useState<boolean>(false);
  const [fichaError, setFichaError] = useState<string | null>(null);
  const [fichaSuccess, setFichaSuccess] = useState<string | null>(null);
  const [fichaExporting, setFichaExporting] = useState<'xls' | 'pdf' | null>(null);

  const [deletingRow, setDeletingRow] = useState<RegistroRow | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = busqueda.trim();
    const timer = setTimeout(() => {
      if (prevDebouncedQueryRef.current !== trimmed) {
        prevDebouncedQueryRef.current = trimmed;
        setDebouncedQuery(trimmed);
        setPage(1);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [busqueda]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchRegistros() {
      await Promise.resolve();
      if (!active || controller.signal.aborted) return;
      setLoading(true);
      setErrorLoad(null);

      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('pageSize', String(pageSize));
        params.set('estado', estadoFiltro);
        if (debouncedQuery) params.set('q', debouncedQuery);
        params.set('sortBy', sortKey);
        params.set('sortDir', sortDir);

        const res = await fetch(`/api/registros?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          registros?: Array<Record<string, unknown>>;
          alumnos?: Array<Record<string, unknown>>;
          total?: number;
          totalPersonas?: number;
          totalVisitasAcumuladas?: number;
          totalVisitas?: number;
          page?: number;
          pageSize?: number;
          totalPages?: number;
          pagination?: {
            total?: number;
            page?: number;
            pageSize?: number;
            totalPages?: number;
          };
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'No se pudieron cargar los registros');
        }

        const rawList = Array.isArray(data.registros)
          ? data.registros
          : Array.isArray(data.alumnos)
            ? data.alumnos
            : [];

        const normalized = rawList.map(normalizeRegistroRow);

        const hasServerPagination =
          typeof data.totalPages === 'number' ||
          typeof data.page === 'number' ||
          typeof data.pagination?.totalPages === 'number' ||
          typeof data.pagination?.page === 'number';

        const serverTotal =
          data.total ?? data.pagination?.total ?? data.totalPersonas ?? normalized.length;
        const effectivePageSize = data.pageSize ?? data.pagination?.pageSize ?? pageSize;
        const computedTotalPages = Math.max(
          1,
          data.totalPages ??
            data.pagination?.totalPages ??
            Math.ceil(serverTotal / Math.max(1, effectivePageSize))
        );

        const displayRows =
          !hasServerPagination && normalized.length > pageSize
            ? normalized.slice((page - 1) * pageSize, page * pageSize)
            : normalized;

        const visitasAcumuladas =
          data.totalVisitasAcumuladas ??
          data.totalVisitas ??
          normalized.reduce((acc, row) => acc + row.visitas, 0);

        if (active && !controller.signal.aborted) {
          setRegistros(displayRows);
          setTotalRegistros(serverTotal);
          setTotalPages(computedTotalPages);
          setTotalVisitas(visitasAcumuladas);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Error al cargar los registros';
        if (active && !controller.signal.aborted) {
          setErrorLoad(msg);
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchRegistros();
    return () => {
      active = false;
      controller.abort();
    };
  }, [estadoFiltro, debouncedQuery, page, pageSize, sortKey, sortDir, refreshKey, reloadTick]);

  useEffect(() => {
    if (!editingRow && !kardexRow) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (editingRow && !savingEdit) {
        setEditingRow(null);
      } else if (kardexRow) {
        setKardexRow(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingRow, savingEdit, kardexRow]);

  useEffect(() => {
    if (!kardexRow) return;

    const targetRow = kardexRow;
    const controller = new AbortController();
    let active = true;

    async function fetchKardexHistorial() {
      await Promise.resolve();
      if (!active || controller.signal.aborted) return;
      setKardexLoading(true);
      setKardexError(null);

      try {
        const res = await fetch(
          `/api/registros/${encodeURIComponent(targetRow.rut)}/historial?page=${kardexPage}&pageSize=${KARDEX_PAGE_SIZE}`,
          {
            cache: 'no-store',
            signal: controller.signal,
          }
        );
        const data = (await res.json()) as Record<string, unknown>;
        if (!res.ok) {
          const errMsg =
            typeof data.error === 'string' && data.error.trim()
              ? data.error
              : 'No se pudo cargar la ficha Kardex';
          throw new Error(errMsg);
        }

        const rawPersona =
          (data.alumno as Record<string, unknown> | undefined) ??
          (data.persona as Record<string, unknown> | undefined) ??
          null;
        const mergedPersona: RegistroRow = rawPersona
          ? {
              ...targetRow,
              nombre:
                typeof rawPersona.nombre === 'string' && rawPersona.nombre.trim()
                  ? rawPersona.nombre.trim()
                  : targetRow.nombre,
              rut:
                typeof rawPersona.rut === 'string' && rawPersona.rut.trim()
                  ? rawPersona.rut.trim()
                  : targetRow.rut,
              edad:
                typeof rawPersona.edad === 'number' && Number.isFinite(rawPersona.edad)
                  ? rawPersona.edad
                  : targetRow.edad,
              sexo:
                rawPersona.sexo !== undefined || rawPersona.genero !== undefined
                  ? normalizarSexo(rawPersona.sexo ?? rawPersona.genero)
                  : targetRow.sexo,
              estado:
                rawPersona.estado !== undefined
                  ? normalizarEstado(rawPersona.estado)
                  : targetRow.estado,
            }
          : targetRow;

        const rawList = Array.isArray(data.historial)
          ? (data.historial as Array<Record<string, unknown>>)
          : Array.isArray(data.visitas)
            ? (data.visitas as Array<Record<string, unknown>>)
            : Array.isArray(data.registros)
              ? (data.registros as Array<Record<string, unknown>>)
              : Array.isArray(data.ingresos)
                ? (data.ingresos as Array<Record<string, unknown>>)
                : Array.isArray(data.items)
                  ? (data.items as Array<Record<string, unknown>>)
                  : [];

        const normalizedItems = rawList.map((item, idx) => normalizeKardexItem(item, idx));

        const paginationObj =
          (data.pagination as Record<string, unknown> | undefined) ?? {};
        const totalRaw = Number(
          data.total ??
            paginationObj.total ??
            data.totalVisitas ??
            data.totalRegistros ??
            normalizedItems.length
        );
        const totalSafe = Number.isFinite(totalRaw) && totalRaw >= 0 ? totalRaw : 0;
        const totalPagesRaw = Number(
          data.totalPages ??
            paginationObj.totalPages ??
            Math.max(1, Math.ceil(totalSafe / KARDEX_PAGE_SIZE))
        );
        const totalPagesSafe =
          Number.isFinite(totalPagesRaw) && totalPagesRaw >= 1 ? totalPagesRaw : 1;

        const hasServerPagination =
          typeof data.totalPages === 'number' ||
          typeof data.page === 'number' ||
          typeof paginationObj.totalPages === 'number' ||
          typeof paginationObj.page === 'number';

        const displayItems =
          !hasServerPagination && normalizedItems.length > KARDEX_PAGE_SIZE
            ? normalizedItems.slice(
                (kardexPage - 1) * KARDEX_PAGE_SIZE,
                kardexPage * KARDEX_PAGE_SIZE
              )
            : normalizedItems;

        const kpiSource =
          (data.resumen as Record<string, unknown> | undefined) ??
          (data.kpis as Record<string, unknown> | undefined) ??
          (data.stats as Record<string, unknown> | undefined) ??
          (data.summary as Record<string, unknown> | undefined) ??
          data;

        const totalVisitasVal = Number(
          kpiSource.totalVisitas ??
            kpiSource.total_visitas ??
            data.totalVisitas ??
            totalSafe ??
            mergedPersona.visitas
        );

        const salasRaw =
          kpiSource.salasVisitadas ??
          kpiSource.salas_visitadas ??
          kpiSource.salasDistintas ??
          kpiSource.salas_distintas ??
          kpiSource.espaciosVisitados ??
          kpiSource.totalSalas;
        let salasVisitadasVal: number;
        if (Array.isArray(salasRaw)) {
          salasVisitadasVal = salasRaw.length;
        } else if (salasRaw !== undefined && salasRaw !== null && Number.isFinite(Number(salasRaw))) {
          salasVisitadasVal = Number(salasRaw);
        } else {
          const uniqueSalas = new Set(
            normalizedItems
              .map((item) => item.espacioNombre?.trim())
              .filter((s): s is string => Boolean(s))
          );
          salasVisitadasVal = uniqueSalas.size;
        }

        const salaFreqRaw =
          kpiSource.salaFrecuente ??
          kpiSource.sala_frecuente ??
          kpiSource.salaMasFrecuente ??
          kpiSource.espacioFrecuente ??
          kpiSource.espacioMasFrecuente;
        let salaFrecuenteVal: string | null = null;
        if (typeof salaFreqRaw === 'string' && salaFreqRaw.trim()) {
          salaFrecuenteVal = salaFreqRaw.trim();
        } else if (salaFreqRaw && typeof salaFreqRaw === 'object') {
          const freqObj = salaFreqRaw as Record<string, unknown>;
          salaFrecuenteVal = pickFirstString(freqObj, [
            'nombre',
            'espacioNombre',
            'espacio_nombre',
            'sala',
          ]);
        }

        const ultimaVisitaDirect =
          pickFirstString(kpiSource, [
            'ultimaVisita',
            'ultima_visita',
            'ultimoIngreso',
            'ultimo_ingreso',
          ]) ??
          extractUltimoIngreso(kpiSource) ??
          mergedPersona.ultimoIngreso;

        if (active && !controller.signal.aborted) {
          setKardexPersona(mergedPersona);
          setKardexHistorial(displayItems);
          setKardexTotal(totalSafe);
          setKardexTotalPages(totalPagesSafe);
          setKardexKpis({
            totalVisitas: Number.isFinite(totalVisitasVal) ? totalVisitasVal : 0,
            salasVisitadas: Number.isFinite(salasVisitadasVal) ? salasVisitadasVal : 0,
            salaFrecuente: salaFrecuenteVal,
            ultimaVisita: ultimaVisitaDirect,
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg =
          err instanceof Error ? err.message : 'Error al cargar la ficha Kardex';
        if (active && !controller.signal.aborted) {
          setKardexError(msg);
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setKardexLoading(false);
        }
      }
    }

    void fetchKardexHistorial();
    return () => {
      active = false;
      controller.abort();
    };
  }, [kardexRow, kardexPage, kardexReloadTick]);

  const safePage = Math.min(Math.max(1, page), totalPages);
  const startItem = totalRegistros === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endItem = totalRegistros === 0 ? 0 : Math.min(safePage * pageSize, totalRegistros);
  const paginationItems = useMemo(
    () => getPaginationItems(safePage, totalPages),
    [safePage, totalPages]
  );

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'ultimoIngreso' || key === 'visitas' ? 'desc' : 'asc');
    }
    setPage(1);
  }

  function handleClearBusqueda() {
    setBusqueda('');
    if (prevDebouncedQueryRef.current !== '') {
      prevDebouncedQueryRef.current = '';
      setDebouncedQuery('');
      setPage(1);
    }
  }

  function handleResetFilters() {
    setEstadoFiltro('todos');
    setBusqueda('');
    prevDebouncedQueryRef.current = '';
    setDebouncedQuery('');
    setPage(1);
  }

  const kardexSafePage = Math.min(Math.max(1, kardexPage), kardexTotalPages);
  const kardexStartItem =
    kardexTotal === 0 ? 0 : (kardexSafePage - 1) * KARDEX_PAGE_SIZE + 1;
  const kardexEndItem =
    kardexTotal === 0 ? 0 : Math.min(kardexSafePage * KARDEX_PAGE_SIZE, kardexTotal);

  function abrirModalEditar(row: RegistroRow) {
    setEditingRow(row);
    setEditNombre(row.nombre);
    setEditEdad(row.edad > 0 ? String(row.edad) : '');
    setEditSexo(row.sexo);
    setEditEstado(row.estado);
    setEditError(null);
  }

  function abrirModalKardex(row: RegistroRow) {
    setKardexRow(row);
    setKardexPersona(row);
    setKardexPage(1);
    setKardexHistorial([]);
    setKardexTotal(row.visitas);
    setKardexTotalPages(Math.max(1, Math.ceil(row.visitas / KARDEX_PAGE_SIZE)));
    setKardexKpis({
      totalVisitas: row.visitas,
      salasVisitadas: row.ultimaSala ? 1 : 0,
      salaFrecuente: row.ultimaSala,
      ultimaVisita: row.ultimoIngreso,
    });
    setKardexError(null);
    setKardexSoloHoy(true);
    setFichaNombre(row.nombre);
    setFichaEdad(row.edad > 0 ? String(row.edad) : '');
    setFichaSexo(row.sexo);
    setFichaEstado(row.estado);
    setFichaNivelAlerta(row.nivelAlerta);
    setFichaSuspendidoHasta(row.suspendidoHasta ?? '');
    setFichaObservaciones(row.observaciones ?? '');
    setFichaError(null);
    setFichaSuccess(null);
  }

  async function obtenerHistorialCompletoParaExportar(rut: string): Promise<KardexHistorialItem[]> {
    try {
      const res = await fetch(
        `/api/registros/${encodeURIComponent(rut)}/historial?page=1&pageSize=50`
      );
      if (!res.ok) return kardexHistorial;
      const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      const rawItems = Array.isArray(payload?.historial) ? payload.historial : [];
      if (rawItems.length === 0) return kardexHistorial;
      return rawItems.map((item, idx) =>
        normalizeKardexItem((item ?? {}) as Record<string, unknown>, idx)
      );
    } catch {
      return kardexHistorial;
    }
  }

  async function handleExportarFichaExcel() {
    if (!kardexRow || fichaExporting) return;
    setFichaExporting('xls');
    try {
      const persona = kardexPersona ?? kardexRow;
      const allItems = await obtenerHistorialCompletoParaExportar(persona.rut);
      const hoyChile = obtenerFechaHoraChile().fecha;
      const rows = kardexSoloHoy
        ? allItems.filter((item) => item.fecha === hoyChile)
        : allItems;

      const esc = (v: string | number | null | undefined) =>
        String(v ?? '—')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');

      const sexoLabel =
        fichaSexo === 'H' ? 'Hombre' : fichaSexo === 'M' ? 'Mujer' : 'Sin definir';
      const semaforoLabel = SEMAFORO_META[fichaNivelAlerta].label;

      const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8" /></head>
<body>
  <table border="1">
    <tr><th colspan="6" style="background:#059669;color:#ffffff;font-size:14px;">FICHA DE PERSONA — TONWA GYM</th></tr>
    <tr><td><b>ID</b></td><td>${esc(persona.id)}</td><td><b>RUT</b></td><td>${esc(persona.rut)}</td><td><b>ESTADO</b></td><td>${esc(fichaEstado)}</td></tr>
    <tr><td><b>NOMBRE</b></td><td colspan="3">${esc(fichaNombre || persona.nombre)}</td><td><b>EDAD / SEXO</b></td><td>${esc(fichaEdad || persona.edad)} / ${esc(sexoLabel)}</td></tr>
    <tr><td><b>ACCESO (SEMÁFORO)</b></td><td>${esc(semaforoLabel)}</td><td><b>SUSPENDIDO HASTA</b></td><td>${esc(fichaSuspendidoHasta || '—')}</td><td><b>TOTAL VISITAS</b></td><td>${esc(kardexKpis?.totalVisitas ?? persona.visitas)}</td></tr>
    <tr><td><b>OBSERVACIONES</b></td><td colspan="5">${esc(fichaObservaciones || '—')}</td></tr>
    <tr><td colspan="6"></td></tr>
    <tr style="background:#f4f4f5;font-weight:bold;">
      <th>FECHA</th>
      <th>TURNO</th>
      <th>ESPACIO / CLASE</th>
      <th>SALIDA</th>
      <th>ESTADO</th>
      <th>NOTAS</th>
    </tr>
    ${
      rows.length === 0
        ? '<tr><td colspan="6">Sin visitas registradas para el filtro seleccionado.</td></tr>'
        : rows
            .map(
              (item) =>
                `<tr><td>${esc(item.fecha ? formatFechaDisplay(item.fecha) : '—')}</td><td>${esc(item.turno || '—')}</td><td>${esc(item.espacioNombre || '—')}${item.clase ? ` · ${esc(item.clase)}` : ''}</td><td>${esc(formatHoraDisplay(item.salida))}</td><td>${esc(getAsistenciaEstadoMeta(item.estado).label)}</td><td>${esc(item.notas || '—')}</td></tr>`
            )
            .join('')
    }
  </table>
</body>
</html>`;

      const blob = new Blob([`\uFEFF${html}`], {
        type: 'application/vnd.ms-excel;charset=utf-8;',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const safeRut = persona.rut.replace(/[^0-9A-Za-z-]/g, '');
      a.href = url;
      a.download = `ficha-${safeRut || 'persona'}-${hoyChile}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setFichaExporting(null);
    }
  }

  async function handleExportarFichaPdf() {
    if (!kardexRow || fichaExporting) return;
    setFichaExporting('pdf');
    try {
      const persona = kardexPersona ?? kardexRow;
      const allItems = await obtenerHistorialCompletoParaExportar(persona.rut);
      const hoyChile = obtenerFechaHoraChile().fecha;
      const rows = kardexSoloHoy
        ? allItems.filter((item) => item.fecha === hoyChile)
        : allItems;

      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ]);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFontSize(14);
      doc.text('Ficha de Persona — Tonwa Gym', 14, 16);

      doc.setFontSize(9.5);
      const sexoLabel =
        fichaSexo === 'H' ? 'Hombre' : fichaSexo === 'M' ? 'Mujer' : 'Sin definir';
      doc.text(`ID: ${persona.id ?? '—'}   |   RUT: ${persona.rut}`, 14, 24);
      doc.text(`Nombre: ${fichaNombre || persona.nombre}`, 14, 30);
      doc.text(
        `Edad: ${fichaEdad || persona.edad}   |   Sexo: ${sexoLabel}   |   Estado: ${fichaEstado}`,
        14,
        36
      );
      doc.text(
        `Acceso: ${SEMAFORO_META[fichaNivelAlerta].label}${
          fichaSuspendidoHasta ? ` (hasta ${formatFechaDisplay(fichaSuspendidoHasta)})` : ''
        }`,
        14,
        42
      );
      doc.text(
        `Total Visitas: ${kardexKpis?.totalVisitas ?? persona.visitas}   |   Salas Visitadas: ${
          kardexKpis?.salasVisitadas ?? 0
        }   |   Sala Frecuente: ${kardexKpis?.salaFrecuente || '—'}`,
        14,
        48
      );
      if (fichaObservaciones.trim()) {
        doc.text(`Observaciones: ${fichaObservaciones.trim().slice(0, 120)}`, 14, 54);
      }

      autoTable(doc, {
        startY: fichaObservaciones.trim() ? 60 : 54,
        head: [['FECHA', 'TURNO', 'ESPACIO / CLASE', 'SALIDA', 'ESTADO', 'NOTAS']],
        body:
          rows.length === 0
            ? [['—', 'Sin visitas para el filtro seleccionado', '—', '—', '—', '—']]
            : rows.map((item) => [
                item.fecha ? formatFechaDisplay(item.fecha) : '—',
                item.turno || '—',
                `${item.espacioNombre || '—'}${item.clase ? ` · ${item.clase}` : ''}`,
                formatHoraDisplay(item.salida),
                getAsistenciaEstadoMeta(item.estado).label,
                item.notas || '—',
              ]),
        styles: { fontSize: 8.5, cellPadding: 2 },
        headStyles: { fillColor: [5, 150, 105], textColor: 255 },
      });

      const safeRut = persona.rut.replace(/[^0-9A-Za-z-]/g, '');
      doc.save(`ficha-${safeRut || 'persona'}-${hoyChile}.pdf`);
    } finally {
      setFichaExporting(null);
    }
  }

  async function handleGuardarFicha(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!kardexRow || !canEdit) return;

    const nombreTrimmed = fichaNombre.trim();
    const edadParsed = Number(fichaEdad);

    if (!nombreTrimmed) {
      setFichaError('El nombre es obligatorio.');
      return;
    }
    if (!Number.isInteger(edadParsed) || edadParsed < 16 || edadParsed > 120) {
      setFichaError('La edad debe ser un número entero entre 16 y 120.');
      return;
    }

    setFichaSaving(true);
    setFichaError(null);
    setFichaSuccess(null);

    try {
      const res = await fetch(`/api/alumnos/${encodeURIComponent(kardexRow.rut)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombreTrimmed,
          edad: edadParsed,
          sexo: fichaSexo,
          estado: fichaEstado,
          nivel_alerta: fichaNivelAlerta,
          suspendido_hasta: fichaSuspendidoHasta.trim() || null,
          observaciones: fichaObservaciones.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFichaError(data?.error || 'No se pudo guardar la ficha.');
        return;
      }

      const updated: RegistroRow = {
        ...(kardexPersona ?? kardexRow),
        nombre: nombreTrimmed,
        edad: edadParsed,
        sexo: fichaSexo,
        estado: fichaEstado,
        nivelAlerta: fichaNivelAlerta,
        suspendidoHasta: fichaSuspendidoHasta.trim() || null,
        observaciones: fichaObservaciones.trim() || null,
      };
      setKardexPersona(updated);
      setKardexRow(updated);
      setRegistros((prev) =>
        prev.map((item) => (item.rut === updated.rut ? { ...item, ...updated } : item))
      );
      setFichaSuccess('Ficha actualizada correctamente.');
      setFeedback({ type: 'success', message: `Ficha de ${nombreTrimmed} actualizada.` });
      setReloadTick((prev) => prev + 1);
    } catch {
      setFichaError('Error de conexión al guardar la ficha.');
    } finally {
      setFichaSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingRow || !canEdit) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/alumnos/${encodeURIComponent(deletingRow.rut)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteError(data?.error || 'No se pudo eliminar el registro.');
        return;
      }
      const deletedRut = deletingRow.rut;
      const deletedNombre = deletingRow.nombre;
      setDeletingRow(null);
      if (kardexRow?.rut === deletedRut) {
        setKardexRow(null);
      }
      setFeedback({
        type: 'success',
        message: `Registro eliminado: ${deletedNombre} (${deletedRut}).`,
      });
      setReloadTick((prev) => prev + 1);
    } catch {
      setDeleteError('Error de conexión al eliminar el registro.');
    } finally {
      setDeleting(false);
    }
  }

  async function handleGuardarEdicion(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingRow) return;

    const nombreTrimmed = editNombre.trim();
    if (!nombreTrimmed) {
      setEditError('El nombre no puede estar vacío.');
      return;
    }

    const edadParsed = Number(editEdad);
    if (!Number.isInteger(edadParsed) || edadParsed < 16 || edadParsed > 120) {
      setEditError('La edad debe ser un número entero entre 16 y 120.');
      return;
    }

    setSavingEdit(true);
    setEditError(null);

    try {
      const targetRut = editingRow.rut;
      const res = await fetch(`/api/alumnos/${encodeURIComponent(targetRut)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombreTrimmed,
          edad: edadParsed,
          sexo: editSexo,
          estado: editEstado,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el registro');
      }

      setRegistros((prev) => {
        const updated = prev.map((item) =>
          item.rut === targetRut
            ? {
                ...item,
                nombre: nombreTrimmed,
                edad: edadParsed,
                sexo: editSexo,
                estado: editEstado,
              }
            : item
        );
        if (estadoFiltro !== 'todos') {
          return updated.filter((item) => item.estado === estadoFiltro);
        }
        return updated;
      });

      setEditingRow(null);
      setFeedback({
        type: 'success',
        message: `Registro de ${nombreTrimmed} (${targetRut}) actualizado correctamente.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Error al guardar los cambios'
      );
    } finally {
      setSavingEdit(false);
    }
  }

  const hasActiveFilters = estadoFiltro !== 'todos' || busqueda.trim() !== '';

  return (
    <div className="space-y-4">
      {/* Barra de búsqueda estilo Google y filtros */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          {/* Buscador prominente */}
          <div className="flex-1 min-w-0">
            <label htmlFor="registros-filtro-busqueda" className="sr-only">
              Buscar por nombre, apellido o RUT
            </label>
            <div className="relative flex items-center">
              <svg
                className="w-5 h-5 text-zinc-400 dark:text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                id="registros-filtro-busqueda"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, apellido o RUT (ej: carlos diaz, 15125990)..."
                className="w-full h-11 pl-11 pr-10 rounded-full text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 shadow-xs focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 transition"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={handleClearBusqueda}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          {/* Estado */}
          <div className="md:w-44 shrink-0">
            <label htmlFor="registros-filtro-estado" className="sr-only">
              Estado
            </label>
            <select
              id="registros-filtro-estado"
              value={estadoFiltro}
              onChange={(e) => {
                setEstadoFiltro(e.target.value as EstadoFiltro);
                setPage(1);
              }}
              className="w-full h-11 px-3.5 rounded-full text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer transition"
            >
              <option value="todos">Estado: Todos</option>
              <option value="activo">Estado: Activos</option>
              <option value="inactivo">Estado: Inactivos</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2 font-medium tabular-nums">
            <span>
              {totalRegistros} {totalRegistros === 1 ? 'persona única' : 'personas únicas'} ·{' '}
              {totalVisitas} {totalVisitas === 1 ? 'visita acumulada' : 'visitas acumuladas'}
            </span>
            {loading && registros.length > 0 && (
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Actualizando...
              </span>
            )}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 6h18" />
                <path d="M7 12h10" />
                <path d="M10 18h4" />
              </svg>
              <span>Restablecer filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback de acciones */}
      {feedback && (
        <div
          role="alert"
          className={`px-4 py-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-700 dark:text-emerald-400'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {feedback.type === 'error' ? (
                <>
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </>
              ) : (
                <>
                  <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                  <polyline points="22 4 12 14.01 9 11.01" />
                </>
              )}
            </svg>
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Cerrar aviso"
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {errorLoad && (
        <div
          role="alert"
          className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center justify-between gap-3"
        >
          <span>{errorLoad}</span>
          <button
            type="button"
            onClick={() => setReloadTick((prev) => prev + 1)}
            className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-zinc-900 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-950/60 transition cursor-pointer shrink-0"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Tabla responsiva ordenable */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  ID
                </th>
                <th
                  aria-sort={
                    sortKey === 'rut'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('rut')}
                    className="inline-flex items-center gap-1 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>RUT</span>
                    <SortIcon active={sortKey === 'rut'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'nombre'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('nombre')}
                    className="inline-flex items-center gap-1 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>NOMBRE</span>
                    <SortIcon active={sortKey === 'nombre'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'visitas'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('visitas')}
                    className="inline-flex items-center gap-1 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>VISITAS</span>
                    <SortIcon active={sortKey === 'visitas'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'ultimoIngreso'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('ultimoIngreso')}
                    className="inline-flex items-center gap-1 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>ÚLTIMO INGRESO</span>
                    <SortIcon active={sortKey === 'ultimoIngreso'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'estado'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-3 sm:px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('estado')}
                    className="inline-flex items-center gap-1 uppercase hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>ESTADO</span>
                    <SortIcon active={sortKey === 'estado'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-3 sm:px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  ACCIONES
                </th>
              </tr>
            </thead>
            <tbody
              className={`divide-y divide-zinc-100 dark:divide-zinc-800/80 transition-opacity ${
                loading && registros.length > 0 ? 'opacity-60' : 'opacity-100'
              }`}
            >
              {loading && registros.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    Cargando registros...
                  </td>
                </tr>
              ) : registros.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No se encontraron registros para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                registros.map((row) => {
                  const semaforoMeta = SEMAFORO_META[row.nivelAlerta];
                  const estadoMeta = ESTADO_META[row.estado];

                  return (
                    <tr
                      key={row.rut || String(row.id)}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="px-3 sm:px-4 py-3 text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                        {row.id ?? '—'}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {renderHighlightedText(row.rut, debouncedQuery, true)}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {renderHighlightedText(row.nombre, debouncedQuery, false)}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums whitespace-nowrap">
                        {row.visitas}
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatUltimoIngresoDisplay(row.ultimoIngreso)}
                      </td>
                      <td className="px-3 sm:px-4 py-3 whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center gap-1.5">
                          <span
                            title={
                              row.nivelAlerta === 'rojo' && row.suspendidoHasta
                                ? `Suspendido hasta ${formatFechaDisplay(row.suspendidoHasta)}`
                                : semaforoMeta.description
                            }
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${semaforoMeta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${semaforoMeta.dotClass}`} />
                            {semaforoMeta.shortLabel}
                            {row.nivelAlerta === 'rojo' && row.suspendidoHasta && (
                              <span className="font-mono tabular-nums text-[10px] opacity-90">
                                · {formatFechaDisplay(row.suspendidoHasta)}
                              </span>
                            )}
                          </span>
                          {row.estado === 'inactivo' && (
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${estadoMeta.badgeClass}`}
                            >
                              {estadoMeta.label}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 sm:px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => abrirModalKardex(row)}
                            aria-label={`Ver ficha de ${row.nombre}`}
                            title="Ver ficha y observaciones"
                            className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                          >
                            <svg
                              className="w-4 h-4 shrink-0"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth={1.75}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                              <circle cx="12" cy="12" r="3" />
                            </svg>
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => abrirModalEditar(row)}
                              aria-label={`Editar registro de ${row.nombre}`}
                              title="Editar persona"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                            >
                              <svg
                                className="w-4 h-4 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.75}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                              </svg>
                            </button>
                          )}

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingRow(row);
                              }}
                              aria-label={`Eliminar registro de ${row.nombre}`}
                              title="Eliminar registro"
                              className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 transition cursor-pointer"
                            >
                              <svg
                                className="w-4 h-4 shrink-0"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={1.75}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                              >
                                <polyline points="3 6 5 6 21 6" />
                                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                                <path d="M10 11v6" />
                                <path d="M14 11v6" />
                                <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Barra de paginación */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 px-4 py-3 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40">
          <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="tabular-nums">
              Mostrando{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {startItem}–{endItem}
              </span>{' '}
              de{' '}
              <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                {totalRegistros}
              </span>{' '}
              registros
            </span>

            <label className="inline-flex items-center gap-1.5">
              <span>Por página:</span>
              <select
                aria-label="Registros por página"
                value={pageSize}
                onChange={(e) => {
                  const nextSize = Number(e.target.value) as PageSizeOption;
                  setPageSize(nextSize);
                  setPage(1);
                }}
                className="px-2 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {PAGE_SIZE_OPTIONS.map((sizeOption) => (
                  <option key={sizeOption} value={sizeOption}>
                    {sizeOption}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <nav
            aria-label="Paginación de registros"
            className="flex flex-wrap items-center gap-1"
          >
            <button
              type="button"
              disabled={safePage <= 1 || loading}
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Anterior
            </button>

            {paginationItems.map((item) =>
              typeof item === 'string' ? (
                <span
                  key={item}
                  className="px-2 py-1 text-xs text-zinc-400 dark:text-zinc-500 select-none"
                >
                  ...
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  disabled={loading}
                  aria-current={item === safePage ? 'page' : undefined}
                  onClick={() => setPage(item)}
                  className={`min-w-8 px-2.5 py-1.5 rounded-lg border text-xs font-medium tabular-nums transition cursor-pointer disabled:cursor-not-allowed ${
                    item === safePage
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              disabled={safePage >= totalPages || loading}
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
            >
              Siguiente
            </button>
          </nav>
        </div>
      </div>

      {/* Modal centrado de edición */}
      {editingRow && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mantenedor-registros-edit-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEdit) {
              setEditingRow(null);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3
                  id="mantenedor-registros-edit-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate"
                >
                  Editar Registro — {editingRow.nombre}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                  RUT: {editingRow.rut} · {editingRow.visitas}{' '}
                  {editingRow.visitas === 1 ? 'visita' : 'visitas'}
                </p>
              </div>
              <button
                type="button"
                disabled={savingEdit}
                onClick={() => setEditingRow(null)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0 disabled:opacity-50"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={(e) => void handleGuardarEdicion(e)} className="mt-5 space-y-4">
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
                    htmlFor="registro-edit-nombre"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Nombre
                  </label>
                  <input
                    id="registro-edit-nombre"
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
                    htmlFor="registro-edit-edad"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Edad
                  </label>
                  <input
                    id="registro-edit-edad"
                    type="number"
                    required
                    min={16}
                    max={120}
                    step={1}
                    value={editEdad}
                    onChange={(e) => setEditEdad(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div>
                <span
                  id="registro-edit-sexo-label"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                >
                  Sexo
                </span>
                <div
                  role="group"
                  aria-labelledby="registro-edit-sexo-label"
                  className="grid grid-cols-3 gap-1 p-1 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950"
                >
                  {(
                    [
                      { value: 'H', label: 'Hombre' },
                      { value: 'M', label: 'Mujer' },
                      { value: null, label: 'Sin definir' },
                    ] as const
                  ).map((option) => {
                    const selected = editSexo === option.value;
                    const activeClass =
                      option.value === null
                        ? 'bg-zinc-800 dark:bg-zinc-200 text-white dark:text-zinc-900 shadow-xs'
                        : 'bg-emerald-600 text-white shadow-xs';
                    return (
                      <button
                        key={option.label}
                        type="button"
                        disabled={savingEdit}
                        aria-pressed={selected}
                        onClick={() => setEditSexo(option.value)}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                          selected
                            ? activeClass
                            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="registro-edit-estado"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                >
                  Estado
                </label>
                <select
                  id="registro-edit-estado"
                  value={editEstado}
                  onChange={(e) => setEditEstado(e.target.value as EstadoRegistro)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="activo">Activo</option>
                  <option value="inactivo">Inactivo</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={savingEdit}
                  onClick={() => setEditingRow(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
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

      {/* Modal Ficha Editable de Persona + Historial paginado */}
      {kardexRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mantenedor-registros-kardex-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !fichaSaving) {
              setKardexRow(null);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-800 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
            {/* Cabecera de Ficha */}
            <div className="px-4 py-3.5 sm:px-6 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <svg
                    className="w-4 h-4 shrink-0"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <rect x="3" y="4" width="18" height="16" rx="2" />
                    <line x1="7" y1="9" x2="17" y2="9" />
                    <line x1="7" y1="13" x2="13" y2="13" />
                  </svg>
                  <span>Ficha de Persona</span>
                </div>

                <h3
                  id="mantenedor-registros-kardex-title"
                  className="text-base sm:text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate mt-0.5"
                >
                  {(kardexPersona ?? kardexRow).nombre}
                </h3>

                <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400">
                    ID {(kardexPersona ?? kardexRow).id ?? '—'}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300">
                    {(kardexPersona ?? kardexRow).rut}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${
                      SEMAFORO_META[fichaNivelAlerta].badgeClass
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        SEMAFORO_META[fichaNivelAlerta].dotClass
                      }`}
                    />
                    {SEMAFORO_META[fichaNivelAlerta].label}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={fichaExporting !== null}
                  onClick={() => void handleExportarFichaExcel()}
                  title="Exportar ficha a Excel (.xls)"
                  aria-label="Exportar ficha a Excel"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                >
                  <svg
                    className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="8" y1="13" x2="16" y2="13" />
                    <line x1="8" y1="17" x2="16" y2="17" />
                  </svg>
                  <span className="hidden sm:inline">
                    {fichaExporting === 'xls' ? 'Exportando…' : 'Excel (.xls)'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={fichaExporting !== null}
                  onClick={() => void handleExportarFichaPdf()}
                  title="Exportar ficha a PDF (.pdf)"
                  aria-label="Exportar ficha a PDF"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                >
                  <svg
                    className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <path d="M9 15h6" />
                  </svg>
                  <span className="hidden sm:inline">
                    {fichaExporting === 'pdf' ? 'Generando…' : 'PDF'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setKardexRow(null)}
                  aria-label="Cerrar ficha de persona"
                  className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                >
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.75}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Contenido scrolleable */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* 4 KPIs superiores */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span>Total Visitas</span>
                    <svg
                      className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
                    </svg>
                  </div>
                  <p className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                    {kardexKpis?.totalVisitas ?? kardexRow.visitas}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span>Salas Visitadas</span>
                    <svg
                      className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <rect x="3" y="3" width="7" height="7" />
                      <rect x="14" y="3" width="7" height="7" />
                      <rect x="14" y="14" width="7" height="7" />
                      <rect x="3" y="14" width="7" height="7" />
                    </svg>
                  </div>
                  <p className="mt-1 text-lg font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums">
                    {kardexKpis?.salasVisitadas ?? 0}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span>Sala Frecuente</span>
                    <svg
                      className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  </div>
                  <p
                    title={kardexKpis?.salaFrecuente || undefined}
                    className="mt-1 text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-50 truncate"
                  >
                    {kardexKpis?.salaFrecuente || '—'}
                  </p>
                </div>

                <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    <span>Última Visita</span>
                    <svg
                      className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="10" />
                      <polyline points="12 6 12 12 16 14" />
                    </svg>
                  </div>
                  <p className="mt-1 text-sm font-mono font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums truncate">
                    {kardexKpis?.ultimaVisita
                      ? formatFechaDisplay(kardexKpis.ultimaVisita)
                      : kardexRow.ultimoIngreso
                        ? formatUltimoIngresoDisplay(kardexRow.ultimoIngreso)
                        : '—'}
                  </p>
                </div>
              </div>

              {/* Formulario editable de datos, semáforo de acceso y observaciones */}
              <form
                onSubmit={handleGuardarFicha}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 p-4 space-y-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                    Datos de la persona y estado de acceso
                  </h4>
                  {!canEdit && (
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Solo lectura
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="ficha-nombre"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Nombre completo
                    </label>
                    <input
                      id="ficha-nombre"
                      type="text"
                      value={fichaNombre}
                      onChange={(e) => setFichaNombre(e.target.value)}
                      disabled={!canEdit || fichaSaving}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ficha-edad"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Edad
                    </label>
                    <input
                      id="ficha-edad"
                      type="number"
                      min={16}
                      max={120}
                      value={fichaEdad}
                      onChange={(e) => setFichaEdad(e.target.value)}
                      disabled={!canEdit || fichaSaving}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ficha-sexo"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1"
                    >
                      Sexo
                    </label>
                    <select
                      id="ficha-sexo"
                      value={fichaSexo ?? ''}
                      onChange={(e) =>
                        setFichaSexo(
                          e.target.value === 'H' || e.target.value === 'M'
                            ? e.target.value
                            : null
                        )
                      }
                      disabled={!canEdit || fichaSaving}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60"
                    >
                      <option value="">Sin definir</option>
                      <option value="H">Hombre</option>
                      <option value="M">Mujer</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                  <div className="lg:col-span-2">
                    <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5">
                      Semáforo de acceso
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {(['verde', 'amarillo', 'rojo'] as const).map((nivel) => {
                        const meta = SEMAFORO_META[nivel];
                        const active = fichaNivelAlerta === nivel;
                        return (
                          <button
                            key={nivel}
                            type="button"
                            disabled={!canEdit || fichaSaving}
                            onClick={() => setFichaNivelAlerta(nivel)}
                            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border text-xs font-medium transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
                              active
                                ? meta.badgeClass
                                : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
                            <span className="truncate">{meta.shortLabel}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="ficha-estado"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1.5"
                    >
                      Estado registro
                    </label>
                    <select
                      id="ficha-estado"
                      value={fichaEstado}
                      onChange={(e) => setFichaEstado(e.target.value as EstadoRegistro)}
                      disabled={!canEdit || fichaSaving}
                      className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60"
                    >
                      <option value="activo">Activo</option>
                      <option value="inactivo">Inactivo</option>
                    </select>
                  </div>
                </div>

                {fichaNivelAlerta === 'rojo' && (
                  <div>
                    <label
                      htmlFor="ficha-suspendido-hasta"
                      className="block text-[11px] font-medium uppercase tracking-wider text-red-700 dark:text-red-400 mb-1"
                    >
                      Suspendido hasta (opcional)
                    </label>
                    <input
                      id="ficha-suspendido-hasta"
                      type="date"
                      value={fichaSuspendidoHasta}
                      onChange={(e) => setFichaSuspendidoHasta(e.target.value)}
                      disabled={!canEdit || fichaSaving}
                      className="w-full sm:w-56 px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-white dark:bg-zinc-900 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-red-500/40 disabled:opacity-60"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="ficha-observaciones"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-600 dark:text-zinc-400 mb-1"
                  >
                    Observaciones (opcional)
                  </label>
                  <textarea
                    id="ficha-observaciones"
                    rows={2}
                    maxLength={1000}
                    placeholder="Ej.: cuidado con este comportamiento, motivo de suspensión o nota interna..."
                    value={fichaObservaciones}
                    onChange={(e) => setFichaObservaciones(e.target.value)}
                    disabled={!canEdit || fichaSaving}
                    className="w-full px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 disabled:opacity-60"
                  />
                </div>

                {(fichaError || fichaSuccess) && (
                  <div
                    role={fichaError ? 'alert' : 'status'}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium ${
                      fichaError
                        ? 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400'
                        : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400'
                    }`}
                  >
                    {fichaError || fichaSuccess}
                  </div>
                )}

                {canEdit && (
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={fichaSaving}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {fichaSaving ? 'Guardando...' : 'Guardar cambios'}
                    </button>
                  </div>
                )}
              </form>

              {kardexError && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs sm:text-sm font-medium flex items-center justify-between gap-3"
                >
                  <span>{kardexError}</span>
                  <button
                    type="button"
                    onClick={() => setKardexReloadTick((prev) => prev + 1)}
                    className="px-2.5 py-1 rounded-lg border border-red-200 dark:border-red-800 bg-white dark:bg-zinc-900 text-xs font-medium hover:bg-red-100 dark:hover:bg-red-950/60 transition cursor-pointer shrink-0"
                  >
                    Reintentar
                  </button>
                </div>
              )}

              {/* Historial de visitas: por defecto filtrado al día de hoy (Chile) */}
              {(() => {
                const hoyChile = obtenerFechaHoraChile().fecha;
                const historialVisible = kardexSoloHoy
                  ? kardexHistorial.filter((item) => item.fecha === hoyChile)
                  : kardexHistorial;

                return (
                  <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden bg-white dark:bg-zinc-900">
                    <div className="px-4 py-2.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                          HISTORIAL DE VISITAS
                        </h4>
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {kardexSoloHoy ? `Hoy (${formatFechaDisplay(hoyChile)})` : 'Todo'}
                        </span>
                      </div>
                      <div className="inline-flex items-center rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-0.5">
                        <button
                          type="button"
                          onClick={() => setKardexSoloHoy(true)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                            kardexSoloHoy
                              ? 'bg-emerald-600 text-white'
                              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          Hoy
                        </button>
                        <button
                          type="button"
                          onClick={() => setKardexSoloHoy(false)}
                          className={`px-2 py-1 rounded-md text-[11px] font-medium transition cursor-pointer ${
                            !kardexSoloHoy
                              ? 'bg-emerald-600 text-white'
                              : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                          }`}
                        >
                          Todo
                        </button>
                      </div>
                    </div>

                    {/* Vista móvil apilada */}
                    <div className="sm:hidden divide-y divide-zinc-100 dark:divide-zinc-800/80">
                      {kardexLoading && historialVisible.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                          Cargando historial de visitas...
                        </div>
                      ) : historialVisible.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                          {kardexSoloHoy
                            ? 'Sin visitas registradas para hoy.'
                            : 'No hay visitas registradas en el historial.'}
                        </div>
                      ) : (
                        historialVisible.map((item) => {
                          const itemEstadoMeta = getAsistenciaEstadoMeta(item.estado);
                          return (
                            <div key={`m-${item.id}`} className="p-3.5 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-mono font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                  {item.turno || '—'}
                                </span>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border whitespace-nowrap ${itemEstadoMeta.badgeClass}`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${itemEstadoMeta.dotClass}`}
                                  />
                                  {itemEstadoMeta.label}
                                </span>
                              </div>
                              <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                                {item.espacioNombre || '—'}
                                {item.clase ? ` · ${item.clase}` : ''}
                              </div>
                              <div className="flex items-center gap-3 text-[11px] font-mono tabular-nums text-zinc-600 dark:text-zinc-400">
                                <span>Salida: {formatHoraDisplay(item.salida)}</span>
                              </div>
                              {item.notas && (
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  Notas: {item.notas}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Vista tablet y escritorio */}
                    <div className="hidden sm:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                          <tr>
                            <th className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              TURNO
                            </th>
                            <th className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              ESPACIO / CLASE
                            </th>
                            <th className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              SALIDA
                            </th>
                            <th className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              ESTADO
                            </th>
                            <th className="px-3.5 py-2 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                              NOTAS
                            </th>
                          </tr>
                        </thead>
                        <tbody
                          className={`divide-y divide-zinc-100 dark:divide-zinc-800/80 transition-opacity ${
                            kardexLoading && historialVisible.length > 0
                              ? 'opacity-60'
                              : 'opacity-100'
                          }`}
                        >
                          {kardexLoading && historialVisible.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-5 py-8 text-center text-xs sm:text-sm text-zinc-500 dark:text-zinc-400"
                              >
                                Cargando historial de visitas...
                              </td>
                            </tr>
                          ) : historialVisible.length === 0 ? (
                            <tr>
                              <td
                                colSpan={5}
                                className="px-5 py-8 text-center text-xs sm:text-sm text-zinc-500 dark:text-zinc-400"
                              >
                                {kardexSoloHoy
                                  ? 'Sin visitas registradas para hoy.'
                                  : 'No hay visitas registradas en el historial.'}
                              </td>
                            </tr>
                          ) : (
                            historialVisible.map((item) => {
                              const itemEstadoMeta = getAsistenciaEstadoMeta(item.estado);

                              return (
                                <tr
                                  key={item.id}
                                  className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                                >
                                  <td className="px-3.5 py-2.5 text-xs font-mono font-medium text-zinc-900 dark:text-zinc-100 tabular-nums whitespace-nowrap">
                                    {item.turno || '—'}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                                    {item.espacioNombre || '—'}
                                    {item.clase ? ` · ${item.clase}` : ''}
                                  </td>
                                  <td className="px-3.5 py-2.5 text-xs font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                                    {formatHoraDisplay(item.salida)}
                                  </td>
                                  <td className="px-3.5 py-2.5 whitespace-nowrap">
                                    <span
                                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${itemEstadoMeta.badgeClass}`}
                                    >
                                      <span
                                        className={`w-1.5 h-1.5 rounded-full ${itemEstadoMeta.dotClass}`}
                                      />
                                      {itemEstadoMeta.label}
                                    </span>
                                  </td>
                                  <td className="px-3.5 py-2.5 text-xs text-zinc-600 dark:text-zinc-400 max-w-xs truncate whitespace-nowrap">
                                    {item.notas || '—'}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Paginación del Historial */}
            <div className="px-4 py-3 sm:px-6 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 shrink-0">
              <span className="text-xs text-zinc-600 dark:text-zinc-400 tabular-nums">
                Mostrando{' '}
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {kardexStartItem}–{kardexEndItem}
                </span>{' '}
                de{' '}
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {kardexTotal}
                </span>{' '}
                visitas
              </span>

              <nav
                aria-label="Paginación de historial de visitas"
                className="flex items-center gap-1.5"
              >
                <button
                  type="button"
                  disabled={kardexSafePage <= 1 || kardexLoading}
                  onClick={() => setKardexPage((prev) => Math.max(1, prev - 1))}
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Anterior
                </button>

                <span className="px-2.5 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 tabular-nums">
                  Página {kardexSafePage} de {kardexTotalPages}
                </span>

                <button
                  type="button"
                  disabled={kardexSafePage >= kardexTotalPages || kardexLoading}
                  onClick={() =>
                    setKardexPage((prev) => Math.min(kardexTotalPages, prev + 1))
                  }
                  className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  Siguiente
                </button>
              </nav>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación para eliminar registro */}
      {deletingRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mantenedor-registros-delete-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) {
              setDeletingRow(null);
            }
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 space-y-4">
            <div className="space-y-1.5">
              <h3
                id="mantenedor-registros-delete-title"
                className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
              >
                Confirmar eliminación
              </h3>
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
                ¿Estás seguro de eliminar a{' '}
                <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                  {deletingRow.nombre}
                </span>{' '}
                (<span className="font-mono tabular-nums">{deletingRow.rut}</span>)? Esta
                acción también eliminará su historial de asistencias y no se puede deshacer.
              </p>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="px-3 py-2 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 text-xs font-medium"
              >
                {deleteError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeletingRow(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-medium transition cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
