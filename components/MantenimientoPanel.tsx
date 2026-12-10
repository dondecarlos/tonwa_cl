'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

type CategoriaMantenimiento =
  | 'infraestructura'
  | 'servicios_basicos'
  | 'equipamiento'
  | 'seguridad'
  | 'limpieza'
  | 'otro';

type PrioridadMantenimiento = 'baja' | 'media' | 'alta' | 'critica';
type EstadoMantenimiento = 'pendiente' | 'en_proceso' | 'resuelto';

interface MantenimientoTicket {
  id: number;
  espacio_nombre: string;
  titulo: string;
  categoria: CategoriaMantenimiento;
  prioridad: PrioridadMantenimiento;
  estado: EstadoMantenimiento;
  reportado_por: string;
  asignado_a: string;
  descripcion: string;
  notas_resolucion: string;
  incidente_id: number | null;
  created_at: string | null;
  updated_at: string | null;
}

interface EspacioOption {
  id: number;
  nombre: string;
}

interface ResponsableOption {
  id: number;
  nombre: string;
  tipo: string;
  activo: number;
}

interface MantenimientoPanelProps {
  canEdit?: boolean;
}

const CATEGORIA_OPTIONS: { value: CategoriaMantenimiento; label: string }[] = [
  { value: 'infraestructura', label: 'Infraestructura' },
  { value: 'servicios_basicos', label: 'Servicios Básicos' },
  { value: 'equipamiento', label: 'Equipamiento' },
  { value: 'seguridad', label: 'Seguridad' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'otro', label: 'Otro' },
];

const CATEGORIA_LABELS: Record<CategoriaMantenimiento, string> = {
  infraestructura: 'Infraestructura',
  servicios_basicos: 'Servicios Básicos',
  equipamiento: 'Equipamiento',
  seguridad: 'Seguridad',
  limpieza: 'Limpieza',
  otro: 'Otro',
};

const PRIORIDAD_OPTIONS: { value: PrioridadMantenimiento; label: string }[] = [
  { value: 'baja', label: 'Baja' },
  { value: 'media', label: 'Media' },
  { value: 'alta', label: 'Alta' },
  { value: 'critica', label: 'Crítica' },
];

const PRIORIDAD_META: Record<PrioridadMantenimiento, { label: string; badgeClass: string }> = {
  baja: {
    label: 'Baja',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
  media: {
    label: 'Media',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  alta: {
    label: 'Alta',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  critica: {
    label: 'Crítica',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
};

const ESTADO_META: Record<EstadoMantenimiento, { label: string; badgeClass: string }> = {
  pendiente: {
    label: 'Pendiente',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  en_proceso: {
    label: 'En Proceso',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  resuelto: {
    label: 'Resuelto',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
};

const BASE_AREAS = [
  'Sala de Máquinas',
  'Cancha Multiuso / Básquetbol',
  'Sanitarios / Camarines',
  'General / Recinto completo',
];

function formatFechaCorta(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function MantenimientoPanel({ canEdit = true }: MantenimientoPanelProps) {
  const [tickets, setTickets] = useState<MantenimientoTicket[]>([]);
  const [espacios, setEspacios] = useState<EspacioOption[]>([]);
  const [responsables, setResponsables] = useState<ResponsableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Create ticket form
  const [espacioNombre, setEspacioNombre] = useState('Sala de Máquinas');
  const [customEspacio, setCustomEspacio] = useState('');
  const [titulo, setTitulo] = useState('');
  const [categoria, setCategoria] = useState<CategoriaMantenimiento>('infraestructura');
  const [prioridad, setPrioridad] = useState<PrioridadMantenimiento>('media');
  const [asignadoA, setAsignadoA] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [saving, setSaving] = useState(false);

  // Filters & row actions
  const [estadoFilter, setEstadoFilter] = useState<'todos' | EstadoMantenimiento>('todos');
  const [search, setSearch] = useState('');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchTickets = useCallback(async (): Promise<{
    items: MantenimientoTicket[] | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/mantenimiento', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          items: null,
          error: data.error || 'No se pudieron cargar los tickets de mantenimiento',
        };
      }
      return {
        items: Array.isArray(data.tickets) ? data.tickets : [],
        error: null,
      };
    } catch {
      return {
        items: null,
        error: 'Error de conexión al cargar tickets de mantenimiento',
      };
    }
  }, []);

  const cargarTickets = useCallback(async () => {
    const { items, error } = await fetchTickets();
    if (items) setTickets(items);
    if (error) setFeedback({ type: 'error', message: error });
    setLoading(false);
  }, [fetchTickets]);

  useEffect(() => {
    let active = true;
    void fetchTickets().then(({ items, error }) => {
      if (!active) return;
      if (items) setTickets(items);
      if (error) setFeedback({ type: 'error', message: error });
      setLoading(false);
    });

    fetch('/api/espacios?activos=true', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.espacios)) {
          setEspacios(data.espacios);
        }
      })
      .catch(() => {
        // fallback to BASE_AREAS
      });

    fetch('/api/responsables', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.responsables)) {
          setResponsables(data.responsables);
        }
      })
      .catch(() => {
        // optional suggestions
      });

    return () => {
      active = false;
    };
  }, [fetchTickets]);

  const areaOptions = useMemo(() => {
    const names = new Set<string>();
    for (const e of espacios) {
      if (e.nombre?.trim()) names.add(e.nombre.trim());
    }
    for (const base of BASE_AREAS) {
      names.add(base);
    }
    return Array.from(names);
  }, [espacios]);

  const asignadoSuggestions = useMemo(() => {
    const set = new Set<string>([
      'Encargado de Mantención',
      'Personal de Aseo',
      'Técnico de Equipamiento',
    ]);
    for (const r of responsables) {
      if (r.activo !== 0 && r.nombre?.trim()) {
        set.add(r.nombre.trim());
      }
    }
    return Array.from(set);
  }, [responsables]);

  const kpis = useMemo(() => {
    let pendientes = 0;
    let enProceso = 0;
    let altaCritica = 0;
    let resueltos = 0;

    for (const t of tickets) {
      if (t.estado === 'pendiente') pendientes += 1;
      else if (t.estado === 'en_proceso') enProceso += 1;
      else if (t.estado === 'resuelto') resueltos += 1;

      if (t.estado !== 'resuelto' && (t.prioridad === 'alta' || t.prioridad === 'critica')) {
        altaCritica += 1;
      }
    }

    return { pendientes, enProceso, altaCritica, resueltos };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (estadoFilter !== 'todos' && t.estado !== estadoFilter) return false;
      if (q) {
        const hay =
          `${t.espacio_nombre} ${t.titulo} ${t.descripcion} ${t.asignado_a} ${t.reportado_por}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tickets, estadoFilter, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const espacioFinal =
      espacioNombre === '__otro__' ? customEspacio.trim() : espacioNombre.trim();
    if (!espacioFinal) {
      setFeedback({ type: 'error', message: 'Selecciona o ingresa un espacio / área' });
      return;
    }
    if (!titulo.trim()) {
      setFeedback({ type: 'error', message: 'El título del problema es obligatorio' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/mantenimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_nombre: espacioFinal,
          titulo: titulo.trim(),
          categoria,
          prioridad,
          asignado_a: asignadoA.trim(),
          descripcion: descripcion.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo crear el ticket de mantenimiento');
      }

      setTitulo('');
      setCustomEspacio('');
      setAsignadoA('');
      setDescripcion('');
      setPrioridad('media');
      setFeedback({ type: 'success', message: 'Ticket de mantenimiento registrado' });
      await cargarTickets();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al registrar ticket',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEstadoChange = async (ticket: MantenimientoTicket, nextEstado: EstadoMantenimiento) => {
    if (!canEdit) return;
    setUpdatingId(ticket.id);
    setFeedback(null);
    try {
      const res = await fetch('/api/mantenimiento', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: ticket.id,
          estado: nextEstado,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el estado del ticket');
      }
      setTickets((prev) =>
        prev.map((item) =>
          item.id === ticket.id
            ? (data.ticket as MantenimientoTicket) ?? { ...item, estado: nextEstado }
            : item
        )
      );
      setFeedback({
        type: 'success',
        message: `Ticket #${ticket.id} actualizado a ${ESTADO_META[nextEstado].label}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al actualizar estado',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDelete = async (ticket: MantenimientoTicket) => {
    if (!canEdit) return;
    setDeletingId(ticket.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/mantenimiento?id=${ticket.id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo eliminar el ticket');
      }
      setConfirmDeleteId(null);
      setTickets((prev) => prev.filter((item) => item.id !== ticket.id));
      setFeedback({
        type: 'success',
        message: `Ticket #${ticket.id} eliminado correctamente`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al eliminar ticket',
      });
    } finally {
      setDeletingId(null);
    }
  };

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

      {/* 4 KPIs Superiores */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Pendientes
            </span>
            <svg className="w-4 h-4 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {kpis.pendientes}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
            Por iniciar atención
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              En Proceso
            </span>
            <svg className="w-4 h-4 text-sky-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {kpis.enProceso}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
            En ejecución técnica
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Alta / Crítica
            </span>
            <svg className="w-4 h-4 text-red-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
              <line x1="12" y1="9" x2="12" y2="13" />
              <line x1="12" y1="17" x2="12.01" y2="17" />
            </svg>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {kpis.altaCritica}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
            Tickets activos prioritarios
          </div>
        </div>

        <div className="bg-white dark:bg-zinc-900 rounded-xl p-4 sm:p-5 border border-zinc-200 dark:border-zinc-800 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Resueltos
            </span>
            <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
              <polyline points="22 4 12 14.01 9 11.01" />
            </svg>
          </div>
          <div className="text-2xl sm:text-3xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight tabular-nums">
            {kpis.resueltos}
          </div>
          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
            Atenciones cerradas
          </div>
        </div>
      </div>

      {/* Create Ticket Form */}
      {canEdit && (
        <form
          onSubmit={handleCreate}
          className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Nuevo Ticket de Mantenimiento
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Registra fallas de infraestructura, servicios básicos, equipamiento o limpieza.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Espacio / Área
              </label>
              <select
                value={espacioNombre}
                onChange={(e) => setEspacioNombre(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {areaOptions.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
                <option value="__otro__">Otro espacio / área...</option>
              </select>
              {espacioNombre === '__otro__' && (
                <input
                  type="text"
                  value={customEspacio}
                  onChange={(e) => setCustomEspacio(e.target.value)}
                  placeholder="Especifica el espacio o área"
                  required
                  className="mt-2 w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Título del problema
              </label>
              <input
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej: Fuga de agua en ducha camarin norte"
                maxLength={200}
                required
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Categoría
              </label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as CategoriaMantenimiento)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {CATEGORIA_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Prioridad
              </label>
              <select
                value={prioridad}
                onChange={(e) => setPrioridad(e.target.value as PrioridadMantenimiento)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {PRIORIDAD_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Asignado a
              </label>
              <input
                type="text"
                list="mantenimiento-asignados"
                value={asignadoA}
                onChange={(e) => setAsignadoA(e.target.value)}
                placeholder="Encargado de Mantención, Aseo..."
                maxLength={150}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
              <datalist id="mantenimiento-asignados">
                {asignadoSuggestions.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Descripción
            </label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Detalle de la falla, ubicación exacta y requerimientos técnicos..."
              maxLength={1000}
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              <span>{saving ? 'Creando ticket...' : 'Crear Ticket'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Tickets List & Filters */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Tickets de Mantenimiento
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {filteredTickets.length} de {tickets.length} ticket(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar ticket..."
              className="px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-40 sm:w-52"
            />

            <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg text-xs">
              {(
                [
                  ['todos', 'Todos'],
                  ['pendiente', 'Pendiente'],
                  ['en_proceso', 'En Proceso'],
                  ['resuelto', 'Resuelto'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setEstadoFilter(val)}
                  className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                    estadoFilter === val
                      ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                      : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
              Cargando tickets de mantenimiento...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No hay tickets de mantenimiento para el filtro seleccionado.
            </div>
          ) : (
            <table className="w-full min-w-[820px]">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Ticket / Fecha
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Espacio / Categoría
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Problema
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Prioridad
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Asignado / Estado
                  </th>
                  {canEdit && (
                    <th className="px-4 py-2.5 text-right text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Acciones
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                {filteredTickets.map((t) => {
                  const prio = PRIORIDAD_META[t.prioridad] ?? PRIORIDAD_META.media;
                  const est = ESTADO_META[t.estado] ?? ESTADO_META.pendiente;
                  const busy = updatingId === t.id || deletingId === t.id;
                  const confirmingDelete = confirmDeleteId === t.id;

                  return (
                    <tr key={t.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 align-top">
                      <td className="px-4 py-3 whitespace-nowrap tabular-nums">
                        <div className="font-mono font-medium text-zinc-900 dark:text-zinc-100">
                          #{t.id}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {formatFechaCorta(t.created_at)}
                        </div>
                        {t.incidente_id && (
                          <span className="mt-1 inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                            Bitácora #{t.incidente_id}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {t.espacio_nombre}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                          {CATEGORIA_LABELS[t.categoria] ?? t.categoria}
                        </div>
                      </td>

                      <td className="px-4 py-3 max-w-md">
                        <div
                          className={`font-medium ${
                            t.estado === 'resuelto'
                              ? 'line-through text-zinc-400 dark:text-zinc-500'
                              : 'text-zinc-900 dark:text-zinc-100'
                          }`}
                        >
                          {t.titulo}
                        </div>
                        {t.descripcion && (
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 line-clamp-2">
                            {t.descripcion}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${prio.badgeClass}`}
                        >
                          {prio.label}
                        </span>
                      </td>

                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${est.badgeClass}`}
                        >
                          {est.label}
                        </span>
                        <div className="text-[11px] text-zinc-600 dark:text-zinc-300 mt-1">
                          {t.asignado_a || 'Sin asignar'}
                        </div>
                        {t.reportado_por && (
                          <div className="text-[10px] text-zinc-400 dark:text-zinc-500">
                            Por: {t.reportado_por}
                          </div>
                        )}
                      </td>

                      {canEdit && (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                            {t.estado === 'pendiente' && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleEstadoChange(t, 'en_proceso')}
                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-sky-200 dark:border-sky-900/60 bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50 transition cursor-pointer disabled:opacity-50"
                              >
                                Iniciar
                              </button>
                            )}

                            {t.estado !== 'resuelto' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleEstadoChange(t, 'resuelto')}
                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer disabled:opacity-50"
                              >
                                Resolver
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleEstadoChange(t, 'pendiente')}
                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition cursor-pointer disabled:opacity-50"
                              >
                                Reabrir
                              </button>
                            )}

                            {confirmingDelete ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDelete(t)}
                                  className="px-2 py-1 rounded-md text-xs font-medium bg-red-600 hover:bg-red-500 text-white transition cursor-pointer disabled:opacity-50"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                >
                                  Cancelar
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmDeleteId(t.id)}
                                className="px-2.5 py-1 rounded-md text-xs font-medium border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer disabled:opacity-50"
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
