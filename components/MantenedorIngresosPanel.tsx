'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { obtenerFechaChileHoy, obtenerFechaHoraChile } from '@/lib/chile-time';

export interface MantenedorIngresosPanelProps {
  canEdit?: boolean;
  refreshKey?: number;
}

type EstadoIngreso = 'presente' | 'retirado' | 'ausente' | 'cancelado';
type EstadoFiltro = 'todos' | EstadoIngreso;
type SortKey = 'fecha' | 'espacio' | 'nombre' | 'edad' | 'entrada' | 'estado';
type SortDir = 'asc' | 'desc';

interface EspacioOption {
  id: number;
  nombre: string;
  activo: number;
}

interface IngresoRow {
  id: number;
  alumnoId: number;
  turnoId: number;
  rut: string;
  nombre: string;
  edad: number;
  espacioId: number | null;
  espacioNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  entrada: string | null;
  salida: string | null;
  estado: EstadoIngreso;
  notas: string | null;
}

interface FeedbackState {
  type: 'success' | 'error';
  message: string;
}

const ESTADO_META: Record<
  EstadoIngreso,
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
};

function normalizarEstado(raw: unknown): EstadoIngreso {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'retirado' || val === 'ausente' || val === 'cancelado') {
    return val;
  }
  return 'presente';
}

function formatHoraDisplay(raw: string | null): string {
  if (!raw) return '—';
  const trimmed = raw.trim();
  if (!trimmed) return '—';
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.slice(0, 5);
  }
  const date = new Date(trimmed);
  if (Number.isNaN(date.getTime())) return trimmed;
  return date.toLocaleTimeString('es-CL', {
    timeZone: 'America/Santiago',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

function formatFechaDisplay(fecha: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return fecha || '—';
  const [y, m, d] = fecha.split('-');
  return `${d}-${m}-${y}`;
}

function getEntradaSortValue(row: IngresoRow): string {
  if (!row.entrada) return '';
  const trimmed = row.entrada.trim();
  if (/^\d{2}:\d{2}/.test(trimmed)) {
    return `${row.fecha}T${trimmed.slice(0, 5)}`;
  }
  return trimmed;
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

export default function MantenedorIngresosPanel({
  canEdit = false,
  refreshKey = 0,
}: MantenedorIngresosPanelProps) {
  const [fechaFiltro, setFechaFiltro] = useState<string>(() => obtenerFechaChileHoy());
  const [espacioIdFiltro, setEspacioIdFiltro] = useState<string>('');
  const [estadoFiltro, setEstadoFiltro] = useState<EstadoFiltro>('todos');
  const [busqueda, setBusqueda] = useState<string>('');
  const [debouncedQuery, setDebouncedQuery] = useState<string>('');

  const [espacios, setEspacios] = useState<EspacioOption[]>([]);
  const [ingresos, setIngresos] = useState<IngresoRow[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorLoad, setErrorLoad] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);
  const [reloadTick, setReloadTick] = useState<number>(0);

  const [sortKey, setSortKey] = useState<SortKey>('fecha');
  const [sortDir, setSortDir] = useState<SortDir>('desc');

  const [editingRow, setEditingRow] = useState<IngresoRow | null>(null);
  const [editNombre, setEditNombre] = useState<string>('');
  const [editEdad, setEditEdad] = useState<string>('');
  const [editEstado, setEditEstado] = useState<EstadoIngreso>('presente');
  const [editNotas, setEditNotas] = useState<string>('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState<boolean>(false);
  const [exitingId, setExitingId] = useState<number | null>(null);
  const [clockTick, setClockTick] = useState<number>(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setClockTick(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);

  const { fecha: hoyChile, hora: horaChile } = obtenerFechaHoraChile(new Date(clockTick));

  const getCountdownParaTurno = (row: IngresoRow): { label: string; mins: number } | null => {
    if (!row.fecha || row.fecha !== hoyChile || !row.horaInicio || !row.horaFin) return null;
    if (row.horaInicio > horaChile || row.horaFin <= horaChile) return null;
    const [endH, endM] = row.horaFin.split(':').map(Number);
    if (!Number.isFinite(endH) || !Number.isFinite(endM)) return null;
    const now = new Date(clockTick);
    const chileParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'America/Santiago',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const curH = Number(chileParts.find((p) => p.type === 'hour')?.value ?? '0');
    const curM = Number(chileParts.find((p) => p.type === 'minute')?.value ?? '0');
    const curS = Number(chileParts.find((p) => p.type === 'second')?.value ?? '0');
    const remainingSecs = Math.max(0, endH * 3600 + endM * 60 - (curH * 3600 + curM * 60 + curS));
    const mins = Math.floor(remainingSecs / 60);
    const secs = remainingSecs % 60;
    return {
      mins,
      label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    };
  };

  const isTurnoFinalizado = (row: IngresoRow): boolean =>
    Boolean(row.fecha) &&
    (row.fecha < hoyChile ||
      (row.fecha === hoyChile && Boolean(row.horaFin) && row.horaFin <= horaChile));

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(busqueda.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [busqueda]);

  useEffect(() => {
    let active = true;
    async function cargarEspacios() {
      try {
        const res = await fetch('/api/espacios', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          espacios?: Array<{ id: number; nombre: string; activo?: number | boolean }>;
        };
        if (!active || !Array.isArray(data.espacios)) return;
        setEspacios(
          data.espacios.map((esp) => ({
            id: Number(esp.id),
            nombre: String(esp.nombre ?? '').trim(),
            activo: esp.activo === 0 || esp.activo === false ? 0 : 1,
          }))
        );
      } catch {
        // Silencioso si no hay espacios disponibles aún
      }
    }
    void cargarEspacios();
    return () => {
      active = false;
    };
  }, [refreshKey]);

  const espaciosActivos = useMemo(
    () => espacios.filter((e) => e.activo === 1 && e.nombre),
    [espacios]
  );

  const espaciosNombrePorId = useMemo(() => {
    const map = new Map<number, string>();
    for (const esp of espacios) {
      if (esp.nombre) map.set(esp.id, esp.nombre);
    }
    return map;
  }, [espacios]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function fetchIngresos() {
      await Promise.resolve();
      if (!active || controller.signal.aborted) return;
      setLoading(true);
      setErrorLoad(null);

      try {
        const params = new URLSearchParams();
        params.set('fecha', fechaFiltro || 'todas');
        if (espacioIdFiltro) params.set('espacioId', espacioIdFiltro);
        if (estadoFiltro !== 'todos') params.set('estado', estadoFiltro);
        if (debouncedQuery) params.set('q', debouncedQuery);

        const res = await fetch(`/api/ingresos?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = (await res.json()) as {
          ingresos?: Array<Record<string, unknown>>;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || 'No se pudieron cargar los ingresos');
        }

        const rawList = Array.isArray(data.ingresos) ? data.ingresos : [];
        const normalized: IngresoRow[] = rawList.map((raw) => ({
          id: Number(raw.id),
          alumnoId: Number(raw.alumnoId ?? 0),
          turnoId: Number(raw.turnoId ?? 0),
          rut: String(raw.rut ?? ''),
          nombre: String(raw.nombre ?? ''),
          edad: Number(raw.edad ?? 0),
          espacioId:
            raw.espacioId !== null && raw.espacioId !== undefined
              ? Number(raw.espacioId)
              : null,
          espacioNombre: String(raw.espacioNombre ?? raw.espacio_nombre ?? '').trim(),
          fecha: String(raw.fecha ?? ''),
          horaInicio: String(raw.horaInicio ?? ''),
          horaFin: String(raw.horaFin ?? ''),
          entrada: typeof raw.entrada === 'string' ? raw.entrada : null,
          salida: typeof raw.salida === 'string' ? raw.salida : null,
          estado: normalizarEstado(raw.estado),
          notas: typeof raw.notas === 'string' ? raw.notas : null,
        }));

        if (active && !controller.signal.aborted) {
          setIngresos(normalized);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        const msg = err instanceof Error ? err.message : 'Error al cargar los ingresos';
        if (active && !controller.signal.aborted) {
          setErrorLoad(msg);
        }
      } finally {
        if (active && !controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void fetchIngresos();
    return () => {
      active = false;
      controller.abort();
    };
  }, [fechaFiltro, espacioIdFiltro, estadoFiltro, debouncedQuery, refreshKey, reloadTick]);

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

  const getEspacioLabel = useCallback(
    (row: IngresoRow): string => {
      if (row.espacioNombre) return row.espacioNombre;
      if (row.espacioId !== null) {
        return espaciosNombrePorId.get(row.espacioId) || `Espacio #${row.espacioId}`;
      }
      return 'Sala de Máquinas';
    },
    [espaciosNombrePorId]
  );

  const sortedIngresos = useMemo(() => {
    const copy = [...ingresos];
    copy.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case 'fecha': {
          const left = `${a.fecha} ${a.horaInicio}`;
          const right = `${b.fecha} ${b.horaInicio}`;
          cmp = left.localeCompare(right, 'es-CL');
          if (cmp === 0) cmp = a.id - b.id;
          break;
        }
        case 'espacio':
          cmp = getEspacioLabel(a).localeCompare(getEspacioLabel(b), 'es-CL');
          break;
        case 'nombre':
          cmp = a.nombre.localeCompare(b.nombre, 'es-CL');
          break;
        case 'edad':
          cmp = a.edad - b.edad;
          break;
        case 'entrada':
          cmp = getEntradaSortValue(a).localeCompare(getEntradaSortValue(b), 'es-CL');
          break;
        case 'estado':
          cmp = a.estado.localeCompare(b.estado, 'es-CL');
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return copy;
  }, [ingresos, sortKey, sortDir, getEspacioLabel]);

  function handleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortKey(key);
    setSortDir(key === 'fecha' || key === 'entrada' ? 'desc' : 'asc');
  }

  function abrirModalEditar(row: IngresoRow) {
    setEditingRow(row);
    setEditNombre(row.nombre);
    setEditEdad(String(row.edad));
    setEditEstado(row.estado);
    setEditNotas(row.notas ?? '');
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
      const notasTrimmed = editNotas.trim();
      const res = await fetch(`/api/asistentes/${editingRow.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: nombreTrimmed,
          edad: edadParsed,
          estado: editEstado,
          notas: notasTrimmed || null,
        }),
      });
      const data = (await res.json()) as { error?: string; message?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el ingreso');
      }

      const updatedId = editingRow.id;
      const updatedNombre = nombreTrimmed;

      setIngresos((prev) =>
        prev.map((item) =>
          item.id === updatedId
            ? {
                ...item,
                nombre: updatedNombre,
                edad: edadParsed,
                estado: editEstado,
                notas: notasTrimmed || null,
              }
            : item
        )
      );
      setEditingRow(null);
      setFeedback({
        type: 'success',
        message: `Ingreso de ${updatedNombre} actualizado correctamente.`,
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

  async function handleMarcarSalida(row: IngresoRow) {
    if (row.estado !== 'presente' || exitingId !== null) return;

    const horaSalidaActual = obtenerFechaHoraChile().hora;
    setExitingId(row.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/asistentes/${row.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          estado: 'retirado',
          salida: horaSalidaActual,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar la salida');
      }

      setIngresos((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? { ...item, estado: 'retirado', salida: horaSalidaActual }
            : item
        )
      );
      setFeedback({
        type: 'success',
        message: `Salida registrada para ${row.nombre} a las ${horaSalidaActual}.`,
      });
      setReloadTick((prev) => prev + 1);
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Error al marcar la salida',
      });
    } finally {
      setExitingId(null);
    }
  }

  const isHoySelected = fechaFiltro === hoyChile;
  const isTodasSelected = fechaFiltro === 'todas' || fechaFiltro === '';

  return (
    <div className="space-y-4">
      {/* Barra de filtros compacta */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 shadow-xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {/* Fecha + accesos rápidos */}
          <div className="lg:col-span-4">
            <label
              htmlFor="ingresos-filtro-fecha"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Fecha
            </label>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1 min-w-0">
                <input
                  id="ingresos-filtro-fecha"
                  type="date"
                  value={isTodasSelected ? '' : fechaFiltro}
                  onChange={(e) => setFechaFiltro(e.target.value || 'todas')}
                  className="w-full px-3 py-1.5 rounded-lg text-xs sm:text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <button
                type="button"
                onClick={() => setFechaFiltro(obtenerFechaChileHoy())}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer shrink-0 ${
                  isHoySelected
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                Hoy
              </button>
              <button
                type="button"
                onClick={() => setFechaFiltro('todas')}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer shrink-0 ${
                  isTodasSelected
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                Todos
              </button>
            </div>
          </div>

          {/* Espacio */}
          <div className="lg:col-span-3">
            <label
              htmlFor="ingresos-filtro-espacio"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Espacio
            </label>
            <select
              id="ingresos-filtro-espacio"
              value={espacioIdFiltro}
              onChange={(e) => setEspacioIdFiltro(e.target.value)}
              className="w-full px-3 py-1.5 rounded-lg text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="">Todos los espacios</option>
              {espaciosActivos.map((esp) => (
                <option key={esp.id} value={String(esp.id)}>
                  {esp.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Estado */}
          <div className="lg:col-span-2">
            <label
              htmlFor="ingresos-filtro-estado"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Estado
            </label>
            <select
              id="ingresos-filtro-estado"
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value as EstadoFiltro)}
              className="w-full px-3 py-1.5 rounded-lg text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
            >
              <option value="todos">Todos</option>
              <option value="presente">Presente</option>
              <option value="retirado">Retirado</option>
              <option value="ausente">Ausente</option>
              <option value="cancelado">Cancelado</option>
            </select>
          </div>

          {/* Buscador */}
          <div className="lg:col-span-3">
            <label
              htmlFor="ingresos-filtro-busqueda"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Buscar
            </label>
            <div className="relative">
              <svg
                className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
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
                id="ingresos-filtro-busqueda"
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="RUT o Nombre..."
                className="w-full pl-9 pr-8 py-1.5 rounded-lg text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => setBusqueda('')}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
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
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-200/80 dark:border-zinc-800/80 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="font-medium tabular-nums">
            Mostrando {sortedIngresos.length} ingresos
          </span>
          {(espacioIdFiltro || estadoFiltro !== 'todos' || busqueda || !isHoySelected) && (
            <button
              type="button"
              onClick={() => {
                setFechaFiltro(obtenerFechaChileHoy());
                setEspacioIdFiltro('');
                setEstadoFiltro('todos');
                setBusqueda('');
              }}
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

      {/* Tabla responsiva */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left border-collapse">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th
                  aria-sort={
                    sortKey === 'fecha'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('fecha')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Fecha / Turno</span>
                    <SortIcon active={sortKey === 'fecha'} dir={sortDir} />
                  </button>
                </th>
                <th
                  aria-sort={
                    sortKey === 'espacio'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('espacio')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Espacio</span>
                    <SortIcon active={sortKey === 'espacio'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  RUT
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
                    sortKey === 'entrada'
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap"
                >
                  <button
                    type="button"
                    onClick={() => handleSort('entrada')}
                    className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                  >
                    <span>Entrada</span>
                    <SortIcon active={sortKey === 'entrada'} dir={sortDir} />
                  </button>
                </th>
                <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                  Salida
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
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td
                    colSpan={canEdit ? 9 : 8}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    Cargando ingresos...
                  </td>
                </tr>
              ) : sortedIngresos.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 9 : 8}
                    className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No se encontraron ingresos para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                sortedIngresos.map((row) => {
                  const turnoFinalizado = isTurnoFinalizado(row);
                  const salidaHHMM = row.salida ? formatHoraDisplay(row.salida) : '';
                  const salidaYaOcurrio =
                    Boolean(row.salida) &&
                    (row.fecha < hoyChile ||
                      (row.fecha === hoyChile && /^\d{2}:\d{2}$/.test(salidaHHMM) && salidaHHMM <= horaChile));
                  const isPresenteFinalizado =
                    row.estado === 'presente' && (salidaYaOcurrio || turnoFinalizado);
                  const estadoMeta = isPresenteFinalizado
                    ? {
                        label: 'Finalizado',
                        badgeClass:
                          'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
                        dotClass: 'bg-zinc-400 dark:bg-zinc-500',
                      }
                    : row.estado === 'presente'
                    ? {
                        label: 'En curso',
                        badgeClass:
                          'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
                        dotClass: 'bg-emerald-500',
                      }
                    : ESTADO_META[row.estado];
                  const salidaDisplay = isPresenteFinalizado
                    ? formatHoraDisplay(row.salida || row.horaFin || null)
                    : '—';
                  const countdownActivo =
                    row.estado === 'presente' && !isPresenteFinalizado
                      ? getCountdownParaTurno(row)
                      : null;
                  const puedeMarcarSalida =
                    row.estado === 'presente' && !salidaYaOcurrio && !turnoFinalizado;
                  const isExiting = exitingId === row.id;
                  const turnoTexto =
                    row.horaInicio && row.horaFin
                      ? `${row.horaInicio}–${row.horaFin}`
                      : row.horaInicio || '—';

                  return (
                    <tr
                      key={row.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                          {formatFechaDisplay(row.fecha)}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 tabular-nums mt-0.5">
                          {turnoTexto}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 whitespace-nowrap">
                        {getEspacioLabel(row)}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {row.rut}
                      </td>
                      <td className="px-4 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        <div>{row.nombre}</div>
                        {row.notas && (
                          <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-xs truncate">
                            {row.notas}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                        {row.edad > 0 ? `${row.edad} años` : '—'}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {formatHoraDisplay(row.entrada)}
                      </td>
                      <td className="px-4 py-3.5 text-xs sm:text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {countdownActivo ? (
                          <span
                            title={`Finaliza automáticamente a las ${row.horaFin}`}
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-semibold tabular-nums border ${
                              countdownActivo.mins < 15
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60'
                                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                                countdownActivo.mins < 15 ? 'bg-amber-500' : 'bg-emerald-500'
                              }`}
                            />
                            {countdownActivo.label}
                          </span>
                        ) : (
                          salidaDisplay
                        )}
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
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {puedeMarcarSalida && (
                              <button
                                type="button"
                                disabled={isExiting}
                                onClick={() => void handleMarcarSalida(row)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/80 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 font-medium text-xs transition cursor-pointer disabled:opacity-50"
                                title="Marcar salida ahora"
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
                                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                                  <polyline points="16 17 21 12 16 7" />
                                  <line x1="21" y1="12" x2="9" y2="12" />
                                </svg>
                                <span>{isExiting ? 'Marcando...' : 'Salida'}</span>
                              </button>
                            )}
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
                          </div>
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

      {/* Modal centrado de edición */}
      {editingRow && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mantenedor-ingresos-edit-title"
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
                  id="mantenedor-ingresos-edit-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight truncate"
                >
                  Editar Ingreso — {editingRow.nombre}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums mt-0.5">
                  RUT: {editingRow.rut} · {formatFechaDisplay(editingRow.fecha)}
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
                    htmlFor="ingreso-edit-nombre"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Nombre
                  </label>
                  <input
                    id="ingreso-edit-nombre"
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
                    htmlFor="ingreso-edit-edad"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                  >
                    Edad
                  </label>
                  <input
                    id="ingreso-edit-edad"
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
                  htmlFor="ingreso-edit-estado"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                >
                  Estado
                </label>
                <select
                  id="ingreso-edit-estado"
                  value={editEstado}
                  onChange={(e) => setEditEstado(e.target.value as EstadoIngreso)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="presente">Presente</option>
                  <option value="retirado">Retirado</option>
                  <option value="ausente">Ausente</option>
                  <option value="cancelado">Cancelado</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="ingreso-edit-notas"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                >
                  Notas
                </label>
                <textarea
                  id="ingreso-edit-notas"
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
