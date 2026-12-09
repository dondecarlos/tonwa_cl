'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';

interface Espacio {
  id: number;
  nombre: string;
  tipo: string;
  capacidadMaxima: number;
}

interface ReservaEspacio {
  id: number;
  espacioId: number;
  espacioNombre?: string;
  capacidadMaxima?: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  solicitante: string;
  motivo?: string | null;
  asistentesEstimados?: number;
  estado: string;
}

type SortKey = 'espacio' | 'fecha' | 'horario' | 'solicitante' | 'capacidad' | 'estado';

interface ReservasPanelProps {
  user: AuthUser;
}

function getTodayYMD(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function ReservasPanel({ user }: ReservasPanelProps) {
  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [reservas, setReservas] = useState<ReservaEspacio[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Form state
  const [espacioId, setEspacioId] = useState('');
  const [fecha, setFecha] = useState(getTodayYMD);
  const [horaInicio, setHoraInicio] = useState('18:00');
  const [horaFin, setHoraFin] = useState('19:00');
  const [solicitante, setSolicitante] = useState(user.nombre || user.usuario);
  const [motivo, setMotivo] = useState('');
  const [asistentesEstimados, setAsistentesEstimados] = useState('12');
  const [submitting, setSubmitting] = useState(false);

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey>('fecha');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const cargarDatos = useCallback(async () => {
    try {
      const [resEsp, resRes] = await Promise.all([
        fetch('/api/espacios', { cache: 'no-store' }),
        fetch('/api/reservas-espacios', { cache: 'no-store' }),
      ]);
      if (resEsp.ok) {
        const dEsp = await resEsp.json();
        const list: Espacio[] = Array.isArray(dEsp) ? dEsp : dEsp.espacios ?? dEsp.items ?? [];
        setEspacios(list);
        if (list.length > 0 && !espacioId) {
          const voleibol = list.find((e) => e.nombre.toLowerCase().includes('vól') || e.nombre.toLowerCase().includes('vol'));
          setEspacioId(String((voleibol ?? list[0]).id));
        }
      }
      if (resRes.ok) {
        const dRes = await resRes.json();
        const list: ReservaEspacio[] = Array.isArray(dRes) ? dRes : dRes.reservas ?? dRes.items ?? [];
        setReservas(list);
      }
    } catch {
      setFeedback({ type: 'error', message: 'Error al cargar reservas de espacios' });
    } finally {
      setLoading(false);
    }
  }, [espacioId]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const espacioMap = useMemo(() => {
    const map = new Map<number, Espacio>();
    espacios.forEach((e) => map.set(e.id, e));
    return map;
  }, [espacios]);

  const selectedEspacio = espacioId ? espacioMap.get(Number(espacioId)) : undefined;

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const sortedReservas = useMemo(() => {
    return [...reservas].sort((a, b) => {
      const espA = a.espacioNombre || espacioMap.get(a.espacioId)?.nombre || '';
      const espB = b.espacioNombre || espacioMap.get(b.espacioId)?.nombre || '';
      const capA = a.capacidadMaxima ?? espacioMap.get(a.espacioId)?.capacidadMaxima ?? 0;
      const capB = b.capacidadMaxima ?? espacioMap.get(b.espacioId)?.capacidadMaxima ?? 0;

      let cmp = 0;
      switch (sortKey) {
        case 'espacio':
          cmp = espA.localeCompare(espB);
          break;
        case 'fecha':
          cmp = a.fecha.localeCompare(b.fecha) || a.horaInicio.localeCompare(b.horaInicio);
          break;
        case 'horario':
          cmp = a.horaInicio.localeCompare(b.horaInicio);
          break;
        case 'solicitante':
          cmp = a.solicitante.localeCompare(b.solicitante);
          break;
        case 'capacidad':
          cmp = capA - capB;
          break;
        case 'estado':
          cmp = a.estado.localeCompare(b.estado);
          break;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [reservas, sortKey, sortDir, espacioMap]);

  const handleReservar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!espacioId || !solicitante.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/reservas-espacios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacioId: Number(espacioId),
          fecha,
          horaInicio,
          horaFin,
          solicitante: solicitante.trim(),
          motivo: motivo.trim() || null,
          asistentesEstimados: Number(asistentesEstimados) || 1,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            res.status === 409
              ? data.error || 'Conflicto de horario: el espacio ya está reservado en ese bloque.'
              : data.error || 'No se pudo registrar la reserva',
        });
        return;
      }
      setMotivo('');
      setFeedback({ type: 'success', message: 'Reserva confirmada sin conflictos de horario' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al crear la reserva' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEliminar = async (id: number) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/reservas-espacios?id=${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo cancelar la reserva' });
        return;
      }
      setFeedback({ type: 'success', message: 'Reserva eliminada' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar reserva' });
    }
  };

  const sortArrow = (key: SortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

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
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Booking Form */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Nueva Reserva de Espacio (Vóleibol / Salas)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Verificación automática de disponibilidad y capacidad máxima del recinto.
            </p>
          </div>
          {selectedEspacio && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
              Capacidad máx.: {selectedEspacio.capacidadMaxima} personas
            </span>
          )}
        </div>

        <form onSubmit={handleReservar} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Espacio
            </label>
            <select
              required
              value={espacioId}
              onChange={(e) => setEspacioId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              {espacios.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre} (Máx. {e.capacidadMaxima})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Fecha
            </label>
            <input
              type="date"
              required
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Inicio
            </label>
            <input
              type="time"
              required
              value={horaInicio}
              onChange={(e) => setHoraInicio(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Fin
            </label>
            <input
              type="time"
              required
              value={horaFin}
              onChange={(e) => setHoraFin(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Asistentes
            </label>
            <input
              type="number"
              min={1}
              max={selectedEspacio?.capacidadMaxima ?? 500}
              required
              value={asistentesEstimados}
              onChange={(e) => setAsistentesEstimados(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Solicitante / Responsable
            </label>
            <input
              type="text"
              required
              value={solicitante}
              onChange={(e) => setSolicitante(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Motivo / Actividad
            </label>
            <input
              type="text"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ej. Partido amistoso vóleibol, entrenamiento equipo"
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Reservando...' : 'Reservar'}
            </button>
          </div>
        </form>
      </div>

      {/* Sortable Bookings Table */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Reservas Programadas
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {reservas.length} reservas · Haz clic en los encabezados para ordenar
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                {(
                  [
                    ['espacio', 'Espacio'],
                    ['fecha', 'Fecha'],
                    ['horario', 'Horario'],
                    ['solicitante', 'Solicitante'],
                    ['capacidad', 'Capacidad Máx.'],
                    ['estado', 'Estado'],
                  ] as [SortKey, string][]
                ).map(([key, label]) => (
                  <th key={key} className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    <button
                      type="button"
                      onClick={() => toggleSort(key)}
                      className="inline-flex items-center gap-1 hover:text-zinc-900 dark:hover:text-zinc-100 transition cursor-pointer"
                    >
                      <span>{label}</span>
                      <span className="font-mono text-emerald-600 dark:text-emerald-400">{sortArrow(key)}</span>
                    </button>
                  </th>
                ))}
                <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Acciones
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Cargando reservas...
                  </td>
                </tr>
              ) : sortedReservas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No hay reservas registradas.
                  </td>
                </tr>
              ) : (
                sortedReservas.map((r) => {
                  const esp = espacioMap.get(r.espacioId);
                  const capMax = r.capacidadMaxima ?? esp?.capacidadMaxima ?? 20;
                  return (
                    <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-5 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        <div>{r.espacioNombre || esp?.nombre || `Espacio #${r.espacioId}`}</div>
                        {r.motivo && (
                          <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {r.motivo}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.fecha}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.horaInicio} – {r.horaFin}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-zinc-800 dark:text-zinc-200">
                        {r.solicitante}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.asistentesEstimados ? `${r.asistentesEstimados} / ${capMax}` : `Máx. ${capMax}`}
                      </td>
                      <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          {r.estado || 'confirmada'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleEliminar(r.id)}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
                        >
                          Cancelar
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
    </div>
  );
}
