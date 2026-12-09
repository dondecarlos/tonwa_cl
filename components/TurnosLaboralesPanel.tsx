'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';

interface TurnosLaboralesPanelProps {
  user: AuthUser;
}

type EstadoTurnoLaboral = 'abierto' | 'entregado' | 'recibido' | 'cerrado';
type EstadoPendiente = 'pendiente' | 'en_proceso' | 'resuelto';
type Prioridad = 'baja' | 'media' | 'alta' | 'critica';

interface TurnoLaboral {
  id: number;
  fecha: string;
  jornada: string;
  trabajador_saliente: string;
  trabajador_entrante: string;
  observaciones: string;
  estado: EstadoTurnoLaboral;
  created_at?: string;
}

interface PendienteOperativo {
  id: number;
  titulo: string;
  descripcion: string;
  prioridad: Prioridad;
  estado: EstadoPendiente;
  responsable: string;
  turno_id?: number | null;
  created_at?: string;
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

function getTodayYMD(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function TurnosLaboralesPanel({ user }: TurnosLaboralesPanelProps) {
  const defaultWorker = user.nombre || user.usuario;

  const [turnos, setTurnos] = useState<TurnoLaboral[]>([]);
  const [pendientes, setPendientes] = useState<PendienteOperativo[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // New Shift form
  const [fecha, setFecha] = useState(getTodayYMD);
  const [jornada, setJornada] = useState('Mañana');
  const [trabajadorSaliente, setTrabajadorSaliente] = useState(defaultWorker);
  const [trabajadorEntrante, setTrabajadorEntrante] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [savingTurno, setSavingTurno] = useState(false);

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

  const cargarDatos = useCallback(async () => {
    try {
      const res = await fetch('/api/turnos-laborales', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || `Error HTTP ${res.status}`);
      }
      const data = await res.json();
      const rawTurnos = Array.isArray(data.turnos)
        ? data.turnos
        : Array.isArray(data)
        ? data
        : [];
      const rawPendientes = Array.isArray(data.pendientes) ? data.pendientes : [];
      setTurnos(rawTurnos);
      setPendientes(rawPendientes);
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudieron cargar los turnos laborales',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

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
    try {
      const payload: Record<string, unknown> = {
        tipo: 'turno',
        estado: nextEstado,
      };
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
    setSavingPend(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/turnos-laborales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
          titulo: pendTitulo.trim(),
          descripcion: pendDescripcion.trim() || pendTitulo.trim(),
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
    try {
      const res = await fetch(`/api/turnos-laborales/${pend.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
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

      {/* SECTION 1: Shift Handover & Reception */}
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
                onChange={(e) => setJornada(e.target.value)}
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
              Trabajador Saliente / Responsable
            </label>
            <input
              type="text"
              value={trabajadorSaliente}
              onChange={(e) => setTrabajadorSaliente(e.target.value)}
              placeholder="Nombre del funcionario"
              required
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Trabajador Entrante (opcional)
            </label>
            <input
              type="text"
              value={trabajadorEntrante}
              onChange={(e) => setTrabajadorEntrante(e.target.value)}
              placeholder="Quien recibe el turno"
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
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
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
              <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">Cargando turnos...</div>
            ) : turnos.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No hay turnos laborales registrados aún.
              </div>
            ) : (
              <table className="w-full min-w-[580px]">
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
                    return (
                      <tr key={t.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                        <td className="px-4 py-3 tabular-nums">
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">{t.fecha}</div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {t.jornada || 'General'}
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
                        <td className="px-4 py-3 text-right">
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
                        {p.titulo}
                      </span>
                    </div>
                    {p.descripcion && p.descripcion !== p.titulo && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {p.descripcion}
                      </p>
                    )}
                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                      Responsable: {p.responsable || 'Sin asignar'} · Estado:{' '}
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
    </div>
  );
}
