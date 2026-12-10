'use client';

import { useCallback, useEffect, useState } from 'react';

interface ParametroItem {
  id: number;
  clave: string;
  valor: string;
  descripcion: string | null;
  updated_at: string | null;
}

type TipoDiaEspecial = 'mantenimiento' | 'cerrado' | 'feriado' | 'actividad';
type JornadaDiaEspecial = 'dia_completo' | 'manana' | 'tarde';

interface DiaEspecialItem {
  id: number;
  fecha: string;
  tipo: TipoDiaEspecial;
  jornada: JornadaDiaEspecial;
  motivo: string;
  created_at: string | null;
}

const JORNADA_META: Record<
  JornadaDiaEspecial,
  { label: string; badgeClass: string }
> = {
  dia_completo: {
    label: 'Día completo',
    badgeClass:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  manana: {
    label: 'Medio día · AM',
    badgeClass:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  tarde: {
    label: 'Medio día · PM',
    badgeClass:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

const TIPO_DIA_META: Record<
  TipoDiaEspecial,
  { label: string; badgeClass: string }
> = {
  mantenimiento: {
    label: 'Mantenimiento',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/60',
  },
  cerrado: {
    label: 'No se abre (Cerrado)',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-400 dark:border-red-900/60',
  },
  feriado: {
    label: 'Feriado',
    badgeClass:
      'bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  actividad: {
    label: 'Actividad',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400 dark:border-emerald-900/60',
  },
};

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatFechaCL(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const COLACION_KEYS = new Set([
  'colacion_activa',
  'colacion_inicio',
  'colacion_fin',
]);

const PARAM_LABELS: Record<string, { label: string; type: 'number' | 'time'; min?: number; max?: number; unit?: string }> = {
  capacidad_maxima: {
    label: 'Capacidad máxima por turno',
    type: 'number',
    min: 1,
    max: 500,
    unit: 'personas',
  },
  hora_apertura: {
    label: 'Horario de apertura',
    type: 'time',
  },
  hora_cierre: {
    label: 'Horario de cierre',
    type: 'time',
  },
  duracion_turno_min: {
    label: 'Duración de cada turno',
    type: 'number',
    min: 15,
    max: 240,
    unit: 'minutos',
  },
};

export default function ParametrosPanel() {
  const [parametros, setParametros] = useState<ParametroItem[]>([]);
  const [valores, setValores] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Días Especiales
  const [diasEspeciales, setDiasEspeciales] = useState<DiaEspecialItem[]>([]);
  const [loadingDias, setLoadingDias] = useState(true);
  const [nuevaFecha, setNuevaFecha] = useState(getTodayYMD);
  const [nuevoTipo, setNuevoTipo] = useState<TipoDiaEspecial>('mantenimiento');
  const [nuevaJornada, setNuevaJornada] = useState<JornadaDiaEspecial>('dia_completo');
  const [nuevoMotivo, setNuevoMotivo] = useState('');
  const [savingDia, setSavingDia] = useState(false);
  const [deletingDiaId, setDeletingDiaId] = useState<number | null>(null);

  // Modal de Edición de Día Especial
  const [editingDia, setEditingDia] = useState<DiaEspecialItem | null>(null);
  const [editDiaFecha, setEditDiaFecha] = useState('');
  const [editDiaTipo, setEditDiaTipo] = useState<TipoDiaEspecial>('mantenimiento');
  const [editDiaJornada, setEditDiaJornada] = useState<JornadaDiaEspecial>('dia_completo');
  const [editDiaMotivo, setEditDiaMotivo] = useState('');
  const [savingEditDia, setSavingEditDia] = useState(false);

  const fetchDiasEspeciales = useCallback(async (): Promise<DiaEspecialItem[] | null> => {
    try {
      const res = await fetch('/api/dias-especiales', { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && Array.isArray(data.diasEspeciales)) {
        return data.diasEspeciales as DiaEspecialItem[];
      }
    } catch {
      // ignore transient error
    }
    return null;
  }, []);

  const cargarDiasEspeciales = useCallback(async () => {
    const items = await fetchDiasEspeciales();
    if (items) setDiasEspeciales(items);
    setLoadingDias(false);
  }, [fetchDiasEspeciales]);

  const fetchParametros = useCallback(async (): Promise<{
    parametrosList: ParametroItem[] | null;
    valoresMap: Record<string, string> | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/parametros', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        return {
          parametrosList: null,
          valoresMap: null,
          error: data.error || 'No se pudieron cargar los parámetros',
        };
      }
      if (Array.isArray(data.parametros)) {
        const map: Record<string, string> = {};
        for (const p of data.parametros as ParametroItem[]) {
          map[p.clave] = p.valor;
        }
        if (map.colacion_activa === undefined) map.colacion_activa = '0';
        if (!map.colacion_inicio) map.colacion_inicio = '13:00';
        if (!map.colacion_fin) map.colacion_fin = '14:00';
        return {
          parametrosList: data.parametros as ParametroItem[],
          valoresMap: map,
          error: null,
        };
      }
      return { parametrosList: null, valoresMap: null, error: null };
    } catch {
      return {
        parametrosList: null,
        valoresMap: null,
        error: 'Error de conexión al cargar parámetros',
      };
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchParametros().then(({ parametrosList, valoresMap, error }) => {
      if (!active) return;
      if (parametrosList) setParametros(parametrosList);
      if (valoresMap) setValores(valoresMap);
      if (error) setFeedback({ type: 'error', message: error });
      setLoading(false);
    });
    void fetchDiasEspeciales().then((items) => {
      if (!active) return;
      if (items) setDiasEspeciales(items);
      setLoadingDias(false);
    });
    return () => {
      active = false;
    };
  }, [fetchParametros, fetchDiasEspeciales]);

  const handleCrearDiaEspecial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaFecha || !nuevoMotivo.trim()) return;
    setSavingDia(true);
    setFeedback(null);

    try {
      const res = await fetch('/api/dias-especiales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: nuevaFecha,
          tipo: nuevoTipo,
          jornada: nuevaJornada,
          motivo: nuevoMotivo.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo registrar el día especial' });
        return;
      }
      setNuevoMotivo('');
      setNuevaJornada('dia_completo');
      setFeedback({ type: 'success', message: 'Día especial registrado correctamente' });
      await cargarDiasEspeciales();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al registrar día especial' });
    } finally {
      setSavingDia(false);
    }
  };

  const abrirModalEditarDia = (item: DiaEspecialItem) => {
    setEditingDia(item);
    setEditDiaFecha(item.fecha);
    setEditDiaTipo(item.tipo);
    setEditDiaJornada(item.jornada ?? 'dia_completo');
    setEditDiaMotivo(item.motivo);
  };

  const handleGuardarEdicionDia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDia || !editDiaFecha || !editDiaMotivo.trim()) return;
    setSavingEditDia(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/dias-especiales/${editingDia.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: editDiaFecha,
          tipo: editDiaTipo,
          jornada: editDiaJornada,
          motivo: editDiaMotivo.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo actualizar el día especial' });
        return;
      }
      setEditingDia(null);
      setFeedback({ type: 'success', message: 'Día especial actualizado correctamente' });
      await cargarDiasEspeciales();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al actualizar día especial' });
    } finally {
      setSavingEditDia(false);
    }
  };

  const handleEliminarDiaEspecial = async (item: DiaEspecialItem) => {
    const confirmed = window.confirm(
      `¿Eliminar el día especial del ${formatFechaCL(item.fecha)} (${TIPO_DIA_META[item.tipo].label})?`
    );
    if (!confirmed) return;

    setDeletingDiaId(item.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/dias-especiales/${item.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar el día especial' });
        return;
      }
      setFeedback({ type: 'success', message: 'Día especial eliminado correctamente' });
      await cargarDiasEspeciales();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar día especial' });
    } finally {
      setDeletingDiaId(null);
    }
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    const colacionActiva =
      valores.colacion_activa === '1' || valores.colacion_activa === 'true';
    const colacionInicio = (valores.colacion_inicio || '13:00').trim();
    const colacionFin = (valores.colacion_fin || '14:00').trim();

    if (colacionActiva && colacionInicio >= colacionFin) {
      setFeedback({
        type: 'error',
        message: 'El inicio de colación debe ser anterior al término de colación.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const payloadParametros: Record<string, string> = {
      ...valores,
      colacion_activa: colacionActiva ? '1' : '0',
      colacion_inicio: colacionInicio,
      colacion_fin: colacionFin,
    };

    try {
      const res = await fetch('/api/parametros', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parametros: payloadParametros }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudieron guardar los parámetros' });
        setSaving(false);
        return;
      }

      if (Array.isArray(data.parametros)) {
        setParametros(data.parametros);
        const nextMap: Record<string, string> = { ...payloadParametros };
        for (const p of data.parametros as ParametroItem[]) {
          nextMap[p.clave] = p.valor;
        }
        setValores(nextMap);
      }
      setFeedback({ type: 'success', message: 'Parámetros actualizados correctamente' });
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar parámetros' });
    } finally {
      setSaving(false);
    }
  };

  const tablaParametros = parametros.filter((p) => !COLACION_KEYS.has(p.clave));
  const colacionActiva =
    valores.colacion_activa === '1' || valores.colacion_activa === 'true';
  const colacionInicio = valores.colacion_inicio || '13:00';
  const colacionFin = valores.colacion_fin || '14:00';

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

      <form onSubmit={handleGuardar} className="space-y-6">
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Parámetros de la Sala de Máquinas
            </h2>
            <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5">
              Configura horarios de operación y cantidad máxima de público permitida por turno.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px]">
              <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Parámetro
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Descripción
                  </th>
                  <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {loading ? (
                  <tr>
                    <td colSpan={3} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      Cargando parámetros...
                    </td>
                  </tr>
                ) : tablaParametros.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                      No hay parámetros configurados.
                    </td>
                  </tr>
                ) : (
                  tablaParametros.map((p) => {
                    const meta = PARAM_LABELS[p.clave] ?? {
                      label: p.clave,
                      type: 'number' as const,
                    };
                    return (
                      <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {meta.label}
                          </div>
                          <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                            {p.clave}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-sm text-zinc-600 dark:text-zinc-400">
                          {p.descripcion || '—'}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-2">
                            <input
                              type={meta.type}
                              min={meta.min}
                              max={meta.max}
                              required
                              value={valores[p.clave] ?? ''}
                              onChange={(e) =>
                                setValores((prev) => ({ ...prev, [p.clave]: e.target.value }))
                              }
                              aria-label={meta.label}
                              className="w-32 px-3 py-1.5 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                            />
                            {meta.unit && (
                              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                                {meta.unit}
                              </span>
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

          <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium rounded-lg transition text-sm cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar Parámetros'}
            </button>
          </div>
        </div>

        {/* Horario de Colación */}
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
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
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  Horario de Colación
                </h2>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5">
                  Define una pausa diaria en la operación de la sala y bloquea reservas durante ese bloque.
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-medium border shrink-0 ${
                colacionActiva
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  colacionActiva ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
              />
              {colacionActiva ? 'Habilitado' : 'Deshabilitado'}
            </span>
          </div>

          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
            <div className="sm:col-span-1 flex items-center">
              <label className="inline-flex items-center gap-2.5 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer py-2">
                <input
                  type="checkbox"
                  checked={colacionActiva}
                  onChange={(e) =>
                    setValores((prev) => ({
                      ...prev,
                      colacion_activa: e.target.checked ? '1' : '0',
                    }))
                  }
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Habilitar horario de colación</span>
              </label>
            </div>

            <div>
              <label
                htmlFor="param-colacion-inicio"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Inicio colación
              </label>
              <input
                id="param-colacion-inicio"
                type="time"
                required
                value={colacionInicio}
                onChange={(e) =>
                  setValores((prev) => ({ ...prev, colacion_inicio: e.target.value }))
                }
                className={`w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                  colacionActiva ? '' : 'opacity-65'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="param-colacion-fin"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Término colación
              </label>
              <input
                id="param-colacion-fin"
                type="time"
                required
                value={colacionFin}
                onChange={(e) =>
                  setValores((prev) => ({ ...prev, colacion_fin: e.target.value }))
                }
                className={`w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 ${
                  colacionActiva ? '' : 'opacity-65'
                }`}
              />
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
            <button
              type="submit"
              disabled={saving || loading}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium rounded-lg transition text-sm cursor-pointer"
            >
              {saving ? 'Guardando...' : 'Guardar Parámetros'}
            </button>
          </div>
        </div>
      </form>

      {/* Días Especiales */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
            Días Especiales
          </h2>
          <p className="text-zinc-500 dark:text-zinc-400 text-xs mt-0.5">
            Registra fechas de mantenimiento, cierres, feriados o actividades especiales.
          </p>
        </div>

        <form onSubmit={handleCrearDiaEspecial} className="p-5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 items-end">
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Fecha
              </label>
              <input
                type="date"
                required
                value={nuevaFecha}
                onChange={(e) => setNuevaFecha(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Tipo
              </label>
              <select
                value={nuevoTipo}
                onChange={(e) => setNuevoTipo(e.target.value as TipoDiaEspecial)}
                className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="mantenimiento">Mantenimiento</option>
                <option value="cerrado">No se abre (Cerrado)</option>
                <option value="feriado">Feriado</option>
                <option value="actividad">Actividad</option>
              </select>
            </div>

            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Jornada
              </label>
              <select
                value={nuevaJornada}
                onChange={(e) => setNuevaJornada(e.target.value as JornadaDiaEspecial)}
                aria-label="Jornada"
                className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="dia_completo">Día completo</option>
                <option value="manana">Medio día · AM</option>
                <option value="tarde">Medio día · PM</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-4">
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                Motivo / Descripción
              </label>
              <input
                type="text"
                required
                maxLength={250}
                placeholder="Ej: Mantención de trotadoras y limpieza general"
                value={nuevoMotivo}
                onChange={(e) => setNuevoMotivo(e.target.value)}
                className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <button
                type="submit"
                disabled={savingDia || !nuevaFecha || !nuevoMotivo.trim()}
                className="w-full px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium rounded-lg transition text-sm cursor-pointer"
              >
                {savingDia ? 'Agregando...' : 'Agregar'}
              </button>
            </div>
          </div>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Fecha
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Tipo
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Jornada
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Motivo
                </th>
                <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loadingDias ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Cargando días especiales...
                  </td>
                </tr>
              ) : diasEspeciales.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No hay días especiales registrados.
                  </td>
                </tr>
              ) : (
                diasEspeciales.map((item) => {
                  const meta = TIPO_DIA_META[item.tipo] ?? TIPO_DIA_META.actividad;
                  const jornadaMeta = JORNADA_META[item.jornada] ?? JORNADA_META.dia_completo;
                  return (
                    <tr key={item.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-900 dark:text-zinc-100 whitespace-nowrap">
                        {formatFechaCL(item.fecha)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${meta.badgeClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${jornadaMeta.badgeClass}`}
                        >
                          {jornadaMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-zinc-700 dark:text-zinc-300">
                        {item.motivo}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => abrirModalEditarDia(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                          </svg>
                          <span>Modificar</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingDiaId === item.id}
                          onClick={() => handleEliminarDiaEspecial(item)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium disabled:opacity-50 transition cursor-pointer"
                        >
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                            <polyline points="3 6 5 6 21 6" />
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                          </svg>
                          <span>{deletingDiaId === item.id ? 'Eliminando...' : 'Eliminar'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Edición de Día Especial */}
      {editingDia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-edit-dia-title"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 id="modal-edit-dia-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Modificar Día Especial
            </h3>

            <form onSubmit={handleGuardarEdicionDia} className="mt-5 space-y-4">
              <div>
                <label htmlFor="edit-dia-fecha" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Fecha *
                </label>
                <input
                  id="edit-dia-fecha"
                  type="date"
                  required
                  value={editDiaFecha}
                  onChange={(e) => setEditDiaFecha(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="edit-dia-tipo" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Tipo *
                </label>
                <select
                  id="edit-dia-tipo"
                  value={editDiaTipo}
                  onChange={(e) => setEditDiaTipo(e.target.value as TipoDiaEspecial)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="mantenimiento">Mantenimiento</option>
                  <option value="cerrado">No se abre (Cerrado)</option>
                  <option value="feriado">Feriado</option>
                  <option value="actividad">Actividad</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-dia-jornada" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Jornada *
                </label>
                <select
                  id="edit-dia-jornada"
                  value={editDiaJornada}
                  onChange={(e) => setEditDiaJornada(e.target.value as JornadaDiaEspecial)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="dia_completo">Día completo</option>
                  <option value="manana">Medio día · AM</option>
                  <option value="tarde">Medio día · PM</option>
                </select>
              </div>

              <div>
                <label htmlFor="edit-dia-motivo" className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                  Motivo / Descripción *
                </label>
                <input
                  id="edit-dia-motivo"
                  type="text"
                  required
                  maxLength={250}
                  value={editDiaMotivo}
                  onChange={(e) => setEditDiaMotivo(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingDia(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEditDia || !editDiaFecha || !editDiaMotivo.trim()}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition cursor-pointer"
                >
                  {savingEditDia ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
