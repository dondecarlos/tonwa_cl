'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import { generarPdfInstitucional } from '@/lib/pdf-report';

interface BitacoraPanelProps {
  user: AuthUser;
}

type Prioridad = 'baja' | 'media' | 'alta' | 'critica';
type EstadoBitacora = 'registrado' | 'pendiente' | 'en_revision' | 'en_proceso' | 'resuelto';
type TipoRegistro = 'incidente' | 'observacion' | 'cierre_sin_novedades';

interface BitacoraItem {
  id: number;
  fecha: string;
  tipo_registro: TipoRegistro;
  espacio: string;
  categoria: string;
  prioridad: Prioridad;
  responsable: string;
  descripcion: string;
  acciones?: string | null;
  estado: EstadoBitacora;
  created_at?: string;
}

interface EspacioOption {
  id: number;
  nombre: string;
}

const ESTADOS_BITACORA: { value: EstadoBitacora; label: string }[] = [
  { value: 'registrado', label: 'Registrado' },
  { value: 'pendiente', label: 'Pendiente' },
  { value: 'en_revision', label: 'En revisión' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'resuelto', label: 'Resuelto' },
];

const PRIORIDAD_BADGE: Record<Prioridad, { label: string; className: string }> = {
  baja: {
    label: 'Baja',
    className:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
  media: {
    label: 'Media',
    className:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  alta: {
    label: 'Alta',
    className:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  critica: {
    label: 'Crítica',
    className:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
  },
};

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function BitacoraPanel({ user }: BitacoraPanelProps) {
  const defaultResponsable = user.nombre || user.usuario;

  const [registros, setRegistros] = useState<BitacoraItem[]>([]);
  const [espacios, setEspacios] = useState<EspacioOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Form mode: incident/observation vs closing without incidents
  const [modo, setModo] = useState<'incidente' | 'cierre_sin_novedades'>('incidente');
  const [espacio, setEspacio] = useState('Sala de Máquinas');
  const [categoria, setCategoria] = useState('Infraestructura');
  const [prioridad, setPrioridad] = useState<Prioridad>('media');
  const [responsable, setResponsable] = useState(defaultResponsable);
  const [descripcion, setDescripcion] = useState('');
  const [acciones, setAcciones] = useState('');

  // Table filters
  const [estadoFilter, setEstadoFilter] = useState<string>('todos');
  const [prioridadFilter, setPrioridadFilter] = useState<string>('todas');
  const [search, setSearch] = useState('');

  const cargarBitacora = useCallback(async () => {
    try {
      const res = await fetch('/api/bitacora', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error HTTP ${res.status}`);
      }
      const data = await res.json();
      const list = Array.isArray(data.registros)
        ? data.registros
        : Array.isArray(data.items)
        ? data.items
        : Array.isArray(data)
        ? data
        : [];
      setRegistros(list);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo cargar la bitácora',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarBitacora();
    fetch('/api/espacios?activos=true', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.espacios) && data.espacios.length > 0) {
          setEspacios(data.espacios);
          setEspacio(data.espacios[0].nombre);
        }
      })
      .catch(() => {
        // keep default space options
      });
  }, [cargarBitacora]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCierre = modo === 'cierre_sin_novedades';
    const descFinal = isCierre
      ? descripcion.trim() || 'Cierre operativo de jornada sin novedades.'
      : descripcion.trim();

    if (!descFinal) {
      setFeedback({ type: 'error', message: 'La descripción es obligatoria' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/bitacora', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: getTodayYMD(),
          tipo_registro: isCierre ? 'cierre_sin_novedades' : 'incidente',
          espacio: espacio.trim() || 'General',
          categoria: isCierre ? 'Cierre operativo' : categoria,
          prioridad: isCierre ? 'baja' : prioridad,
          responsable: responsable.trim() || defaultResponsable,
          descripcion: descFinal,
          acciones: isCierre ? 'Jornada cerrada sin incidentes' : acciones.trim() || null,
          estado: isCierre ? 'resuelto' : 'registrado',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar el registro');
      }
      setDescripcion('');
      setAcciones('');
      setFeedback({
        type: 'success',
        message: isCierre
          ? 'Cierre operativo sin novedades registrado'
          : 'Incidente / observación registrado en bitácora',
      });
      await cargarBitacora();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al guardar en bitácora',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEstadoChange = async (id: number, nuevoEstado: EstadoBitacora) => {
    setUpdatingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/bitacora/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el estado');
      }
      setRegistros((prev) =>
        prev.map((item) => (item.id === id ? { ...item, estado: nuevoEstado } : item))
      );
      setFeedback({ type: 'success', message: `Registro #${id} actualizado` });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al actualizar estado',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredRegistros = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registros.filter((r) => {
      if (estadoFilter !== 'todos' && r.estado !== estadoFilter) return false;
      if (prioridadFilter !== 'todas' && r.prioridad !== prioridadFilter) return false;
      if (q) {
        const hay = `${r.espacio} ${r.categoria} ${r.descripcion} ${r.responsable} ${r.acciones ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [registros, estadoFilter, prioridadFilter, search]);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const resueltos = filteredRegistros.filter((r) => r.estado === 'resuelto').length;
      const pendientes = filteredRegistros.length - resueltos;
      await generarPdfInstitucional({
        titulo: 'Bitácora Operativa e Incidentes',
        subtitulo: 'Registro institucional de novedades, incidentes y cierres operativos',
        periodo: getTodayYMD(),
        filtros: `Estado: ${estadoFilter} · Prioridad: ${prioridadFilter}`,
        responsable: defaultResponsable,
        resumen: [
          { label: 'Total Registros', value: filteredRegistros.length },
          { label: 'Pendientes / Activos', value: pendientes },
          { label: 'Resueltos / Cerrados', value: resueltos },
        ],
        columnas: [
          'Fecha',
          'Tipo',
          'Espacio',
          'Categoría',
          'Prioridad',
          'Descripción',
          'Responsable',
          'Estado',
        ],
        filas: filteredRegistros.map((r) => [
          r.fecha || r.created_at?.slice(0, 10) || '—',
          r.tipo_registro === 'cierre_sin_novedades' ? 'Cierre sin novedades' : 'Incidente / Obs.',
          r.espacio,
          r.categoria,
          r.prioridad.toUpperCase(),
          r.descripcion,
          r.responsable,
          ESTADOS_BITACORA.find((e) => e.value === r.estado)?.label ?? r.estado,
        ]),
        nombreArchivo: `bitacora-operativa-${getTodayYMD()}.pdf`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'No se pudo generar el PDF de bitácora' });
    } finally {
      setExportingPdf(false);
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

      {/* Registration Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Nuevo Registro de Bitácora
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Documenta incidentes, observaciones o registra el cierre operativo sin novedades.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setModo('incidente')}
              className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                modo === 'incidente'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Incidente / Observación
            </button>
            <button
              type="button"
              onClick={() => setModo('cierre_sin_novedades')}
              className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                modo === 'cierre_sin_novedades'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Cierre sin novedades
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Espacio
            </label>
            {espacios.length > 0 ? (
              <select
                value={espacio}
                onChange={(e) => setEspacio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {espacios.map((e) => (
                  <option key={e.id} value={e.nombre}>
                    {e.nombre}
                  </option>
                ))}
                <option value="General">General / Recinto completo</option>
              </select>
            ) : (
              <input
                type="text"
                value={espacio}
                onChange={(e) => setEspacio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            )}
          </div>

          {modo === 'incidente' && (
            <>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Categoría
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="Infraestructura">Infraestructura</option>
                  <option value="Equipamiento">Equipamiento</option>
                  <option value="Seguridad">Seguridad</option>
                  <option value="Aseo / Higiene">Aseo / Higiene</option>
                  <option value="Conducta / Usuarios">Conducta / Usuarios</option>
                  <option value="Operación">Operación</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Prioridad
                </label>
                <select
                  value={prioridad}
                  onChange={(e) => setPrioridad(e.target.value as Prioridad)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                  <option value="critica">Crítica</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Responsable
            </label>
            <input
              type="text"
              value={responsable}
              onChange={(e) => setResponsable(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              {modo === 'cierre_sin_novedades' ? 'Nota de cierre (opcional)' : 'Descripción'}
            </label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              required={modo === 'incidente'}
              placeholder={
                modo === 'cierre_sin_novedades'
                  ? 'Cierre operativo de jornada sin novedades.'
                  : 'Describe lo ocurrido con detalle...'
              }
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
            />
          </div>

          {modo === 'incidente' && (
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Acciones tomadas (opcional)
              </label>
              <textarea
                rows={2}
                value={acciones}
                onChange={(e) => setAcciones(e.target.value)}
                placeholder="Medidas inmediatas aplicadas o derivación..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
          >
            {saving
              ? 'Guardando...'
              : modo === 'cierre_sin_novedades'
              ? 'Registrar Cierre sin Novedades'
              : 'Registrar en Bitácora'}
          </button>
        </div>
      </form>

      {/* Table & Export */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Registros de Bitácora
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {filteredRegistros.length} de {registros.length} registro(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar..."
              className="px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-36 sm:w-44"
            />
            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
            >
              <option value="todos">Todos los estados</option>
              {ESTADOS_BITACORA.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
            <select
              value={prioridadFilter}
              onChange={(e) => setPrioridadFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
            >
              <option value="todas">Todas prioridades</option>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
              <option value="critica">Crítica</option>
            </select>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <polyline points="9 15 12 18 15 15" />
              </svg>
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {loading ? (
            <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">Cargando bitácora...</div>
          ) : filteredRegistros.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No se encontraron registros en la bitácora.
            </div>
          ) : (
            <table className="w-full min-w-[780px]">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Fecha
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Espacio / Categoría
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Prioridad
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Detalle
                  </th>
                  <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Responsable
                  </th>
                  <th className="px-4 py-2.5 text-right text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Estado
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                {filteredRegistros.map((r) => {
                  const prio = PRIORIDAD_BADGE[r.prioridad] ?? PRIORIDAD_BADGE.media;
                  const isCierre = r.tipo_registro === 'cierre_sin_novedades';
                  return (
                    <tr key={r.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                      <td className="px-4 py-3 tabular-nums whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                        {r.fecha || r.created_at?.slice(0, 10) || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {r.espacio}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {isCierre ? 'Cierre sin novedades' : r.categoria}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${prio.className}`}
                        >
                          {prio.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 max-w-md">
                        <div className="text-zinc-900 dark:text-zinc-100">{r.descripcion}</div>
                        {r.acciones && (
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Acción: {r.acciones}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.responsable}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <select
                          aria-label={`Cambiar estado del registro ${r.id}`}
                          value={r.estado}
                          disabled={updatingId === r.id}
                          onChange={(e) =>
                            handleEstadoChange(r.id, e.target.value as EstadoBitacora)
                          }
                          className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer disabled:opacity-50"
                        >
                          {ESTADOS_BITACORA.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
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
  );
}
