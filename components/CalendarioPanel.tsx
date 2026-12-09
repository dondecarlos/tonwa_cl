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
  diaSemana: number; // 1 = Lunes .. 6 = Sábado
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
];

export default function CalendarioPanel({ canManage }: CalendarioPanelProps) {
  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [bloques, setBloques] = useState<BloqueCalendario[]>([]);
  const [selectedEspacioId, setSelectedEspacioId] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Modal nuevo espacio
  const [espacioModalOpen, setEspacioModalOpen] = useState(false);
  const [espNombre, setEspNombre] = useState('');
  const [espTipo, setEspTipo] = useState('sala');
  const [espCapacidad, setEspCapacidad] = useState('25');
  const [espDesc, setEspDesc] = useState('');
  const [savingEspacio, setSavingEspacio] = useState(false);

  // Modal nuevo bloque
  const [bloqueModalOpen, setBloqueModalOpen] = useState(false);
  const [blkEspacioId, setBlkEspacioId] = useState('');
  const [blkDia, setBlkDia] = useState('1');
  const [blkInicio, setBlkInicio] = useState('08:00');
  const [blkFin, setBlkFin] = useState('09:00');
  const [blkProfesor, setBlkProfesor] = useState('');
  const [blkActividad, setBlkActividad] = useState('');
  const [blkCapacidad, setBlkCapacidad] = useState('20');
  const [savingBloque, setSavingBloque] = useState(false);

  const cargarDatos = useCallback(async () => {
    try {
      const [resEsp, resCal] = await Promise.all([
        fetch('/api/espacios', { cache: 'no-store' }),
        fetch('/api/calendario', { cache: 'no-store' }),
      ]);
      if (resEsp.ok) {
        const dEsp = await resEsp.json();
        const list: Espacio[] = Array.isArray(dEsp) ? dEsp : dEsp.espacios ?? dEsp.items ?? [];
        setEspacios(list);
        if (list.length > 0 && !blkEspacioId) {
          setBlkEspacioId(String(list[0].id));
        }
      }
      if (resCal.ok) {
        const dCal = await resCal.json();
        const list: BloqueCalendario[] = Array.isArray(dCal) ? dCal : dCal.bloques ?? dCal.calendario ?? dCal.items ?? [];
        setBloques(list);
      }
    } catch {
      setFeedback({ type: 'error', message: 'Error al cargar calendario y espacios' });
    } finally {
      setLoading(false);
    }
  }, [blkEspacioId]);

  useEffect(() => {
    cargarDatos();
  }, [cargarDatos]);

  const espacioMap = useMemo(() => {
    const map = new Map<number, Espacio>();
    espacios.forEach((e) => map.set(e.id, e));
    return map;
  }, [espacios]);

  const filteredBloques = useMemo(() => {
    const base =
      selectedEspacioId === 'all'
        ? bloques
        : bloques.filter((b) => String(b.espacioId) === selectedEspacioId);
    return [...base].sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
  }, [bloques, selectedEspacioId]);

  const handleCrearEspacio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!espNombre.trim()) return;
    setSavingEspacio(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/espacios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre: espNombre.trim(),
          tipo: espTipo,
          capacidadMaxima: Number(espCapacidad) || 20,
          descripcion: espDesc.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo crear el espacio' });
        return;
      }
      setEspacioModalOpen(false);
      setEspNombre('');
      setEspDesc('');
      setEspCapacidad('25');
      setFeedback({ type: 'success', message: 'Espacio creado correctamente' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al crear espacio' });
    } finally {
      setSavingEspacio(false);
    }
  };

  const handleCrearBloque = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blkEspacioId || !blkProfesor.trim()) return;
    setSavingBloque(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/calendario', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacioId: Number(blkEspacioId),
          diaSemana: Number(blkDia),
          horaInicio: blkInicio,
          horaFin: blkFin,
          profesor: blkProfesor.trim(),
          actividad: blkActividad.trim() || null,
          capacidad: Number(blkCapacidad) || 20,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo agregar el bloque' });
        return;
      }
      setBloqueModalOpen(false);
      setBlkProfesor('');
      setBlkActividad('');
      setFeedback({ type: 'success', message: 'Bloque de profesor agregado al calendario' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar bloque' });
    } finally {
      setSavingBloque(false);
    }
  };

  const handleEliminarBloque = async (id: number) => {
    if (!canManage) return;
    setFeedback(null);
    try {
      const res = await fetch(`/api/calendario?id=${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo eliminar el bloque' });
        return;
      }
      setFeedback({ type: 'success', message: 'Bloque eliminado del calendario' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar bloque' });
    }
  };

  return (
    <div className="space-y-5">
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

      {/* Filter & Actions Bar */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mr-1">
            Espacio:
          </span>
          <button
            type="button"
            onClick={() => setSelectedEspacioId('all')}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
              selectedEspacioId === 'all'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            Todos ({espacios.length})
          </button>
          {espacios.map((esp) => {
            const active = selectedEspacioId === String(esp.id);
            return (
              <button
                key={esp.id}
                type="button"
                onClick={() => setSelectedEspacioId(String(esp.id))}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  active
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {esp.nombre}{' '}
                <span className="opacity-70 font-mono tabular-nums">({esp.capacidadMaxima})</span>
              </button>
            );
          })}
        </div>

        {canManage && (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setEspacioModalOpen(true)}
              className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
            >
              + Nuevo Espacio
            </button>
            <button
              type="button"
              onClick={() => setBloqueModalOpen(true)}
              className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
            >
              + Bloque Profesor
            </button>
          </div>
        )}
      </div>

      {/* Weekly Calendar Grid (Lun–Sáb) */}
      {loading ? (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
          Cargando calendario semanal...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-3">
          {DIAS_SEMANA.map((dia) => {
            const dayBloques = filteredBloques.filter((b) => Number(b.diaSemana) === dia.num);
            return (
              <div
                key={dia.num}
                className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 shadow-xs flex flex-col overflow-hidden"
              >
                <div className="px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {dia.label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                    {dayBloques.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2 flex-1 min-h-[160px]">
                  {dayBloques.length === 0 ? (
                    <div className="h-full flex items-center justify-center text-[11px] text-zinc-400 dark:text-zinc-500 py-6">
                      Sin bloques
                    </div>
                  ) : (
                    dayBloques.map((blk) => {
                      const esp = espacioMap.get(blk.espacioId);
                      const espName = blk.espacioNombre || esp?.nombre || `Espacio #${blk.espacioId}`;
                      return (
                        <div
                          key={blk.id}
                          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-2.5 space-y-1.5 group"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11px] font-mono font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">
                              {blk.horaInicio}–{blk.horaFin}
                            </span>
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-900/60">
                              Cap. {blk.capacidad}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                            {blk.profesor}
                          </div>
                          {blk.actividad && (
                            <div className="text-[11px] text-zinc-600 dark:text-zinc-400 truncate">
                              {blk.actividad}
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-1 pt-1 border-t border-zinc-200/70 dark:border-zinc-800/80">
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 truncate">
                              {espName}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => handleEliminarBloque(blk.id)}
                                title="Eliminar bloque"
                                className="text-[10px] text-zinc-400 hover:text-red-600 dark:hover:text-red-400 font-medium cursor-pointer"
                              >
                                Eliminar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Nuevo Espacio */}
      {espacioModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingEspacio) setEspacioModalOpen(false);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Nuevo Espacio / Sala
            </h3>
            <form onSubmit={handleCrearEspacio} className="mt-4 space-y-3.5">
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
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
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
                    <option value="sala">Sala / Gimnasio</option>
                    <option value="cancha">Cancha</option>
                    <option value="multiuso">Multiuso</option>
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
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEspacioModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingEspacio}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  {savingEspacio ? 'Guardando...' : 'Crear Espacio'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Nuevo Bloque de Profesor */}
      {bloqueModalOpen && canManage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !savingBloque) setBloqueModalOpen(false);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-md p-5 sm:p-6">
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Agregar Bloque de Profesor
            </h3>
            <form onSubmit={handleCrearBloque} className="mt-4 space-y-3.5">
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
                  <input
                    type="time"
                    required
                    value={blkInicio}
                    onChange={(e) => setBlkInicio(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Fin
                  </label>
                  <input
                    type="time"
                    required
                    value={blkFin}
                    onChange={(e) => setBlkFin(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
                  />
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
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBloqueModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingBloque}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
                >
                  {savingBloque ? 'Guardando...' : 'Guardar Bloque'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
