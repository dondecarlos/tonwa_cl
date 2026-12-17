'use client';

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { obtenerFechaHoraChile } from '@/lib/chile-time';

export interface MantenedorRegistrosPanelProps {
  canEdit?: boolean;
  refreshKey?: number;
}

type EstadoRegistro = 'activo' | 'inactivo';
type EstadoFiltro = 'todos' | EstadoRegistro;
type SortKey = 'rut' | 'nombre' | 'edad' | 'visitas' | 'ultimoIngreso' | 'estado';
type SortDir = 'asc' | 'desc';
type PageSizeOption = 25 | 50 | 100;
type PaginationItem = number | 'ellipsis-left' | 'ellipsis-right';

const PAGE_SIZE_OPTIONS: readonly PageSizeOption[] = [25, 50, 100];
const DEFAULT_PAGE_SIZE: PageSizeOption = 50;

interface RegistroRow {
  id: number | null;
  rut: string;
  nombre: string;
  edad: number;
  visitas: number;
  ultimoIngreso: string | null;
  ultimaSala: string | null;
  estado: EstadoRegistro;
}

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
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

function normalizarEstado(raw: unknown): EstadoRegistro {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return val === 'inactivo' ? 'inactivo' : 'activo';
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

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return formatFechaDisplay(trimmed);
  }

  const localMatch = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})(?::\d{2})?$/.exec(trimmed);
  if (localMatch) {
    return `${formatFechaDisplay(localMatch[1])} · ${localMatch[2]}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    const chile = obtenerFechaHoraChile(parsed);
    return `${formatFechaDisplay(chile.fecha)} · ${chile.hora}`;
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

  if (fecha && hora) return `${fecha} ${hora}`;
  if (fecha) return fecha;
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

  return {
    id: rawId !== null && rawId !== undefined && !Number.isNaN(Number(rawId)) ? Number(rawId) : null,
    rut: String(raw.rut ?? '').trim(),
    nombre: String(raw.nombre ?? '').trim(),
    edad: Number.isFinite(rawEdad) ? rawEdad : 0,
    visitas: Number.isFinite(rawVisitas) && rawVisitas >= 0 ? rawVisitas : 0,
    ultimoIngreso: extractUltimoIngreso(raw),
    ultimaSala: ultimaSala || null,
    estado: normalizarEstado(raw.estado),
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
  const [editEstado, setEditEstado] = useState<EstadoRegistro>('activo');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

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
    if (!editingRow) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingEdit) {
        setEditingRow(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingRow, savingEdit]);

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

  function abrirModalEditar(row: RegistroRow) {
    setEditingRow(row);
    setEditNombre(row.nombre);
    setEditEdad(row.edad > 0 ? String(row.edad) : '');
    setEditEstado(row.estado);
    setEditError(null);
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
          <table className="w-full min-w-[780px] text-left border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th
                  aria-sort={
                    sortKey === 'rut'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('rut')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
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
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('nombre')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Nombre</span>
                    <SortIcon active={sortKey === 'nombre'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'edad'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('edad')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Edad</span>
                    <SortIcon active={sortKey === 'edad'} dir={sortDir} />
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
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('visitas')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Visitas</span>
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
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('ultimoIngreso')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Último Ingreso</span>
                    <SortIcon active={sortKey === 'ultimoIngreso'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  Última Sala
                </th>
                <th
                  aria-sort={
                    sortKey === 'estado'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('estado')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Estado</span>
                    <SortIcon active={sortKey === 'estado'} dir={sortDir} />
                  </button>
                </th>
                {canEdit && (
                  <th className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                    Acciones
                  </th>
                )}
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
                    colSpan={canEdit ? 8 : 7}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    Cargando registros...
                  </td>
                </tr>
              ) : registros.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 8 : 7}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No se encontraron registros para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                registros.map((row) => {
                  const estadoMeta = ESTADO_META[row.estado];

                  return (
                    <tr
                      key={row.rut || String(row.id)}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {renderHighlightedText(row.rut, debouncedQuery, true)}
                      </td>
                      <td className="px-4 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {renderHighlightedText(row.nombre, debouncedQuery, false)}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {row.edad > 0 ? `${row.edad} años` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums whitespace-nowrap">
                        {row.visitas}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatUltimoIngresoDisplay(row.ultimoIngreso)}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {row.ultimaSala || '—'}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${estadoMeta.badgeClass}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${estadoMeta.dotClass}`} />
                          {estadoMeta.label}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => abrirModalEditar(row)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 font-medium text-xs transition cursor-pointer"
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
                            <span>Editar</span>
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
    </div>
  );
}
