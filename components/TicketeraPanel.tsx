'use client';

import { useCallback, useEffect, useState } from 'react';

export type AreaTicket = 'inventario' | 'mantenimiento' | 'espacios' | 'general';
export type EstadoTicket =
  | 'pendiente'
  | 'observada_parcial'
  | 'aprobada'
  | 'rechazada'
  | 'cancelada'
  | 'entregada'
  | 'devuelta';

export interface TicketItem {
  id: number;
  ticket_id: number;
  item_id: number | null;
  item_nombre: string;
  cantidad_solicitada: number;
  cantidad_aprobada: number | null;
  observacion_item: string;
}

export interface Ticket {
  id: number;
  folio: string;
  area_destino: AreaTicket;
  prioridad: 'normal' | 'alta' | 'urgente';
  titulo: string;
  reserva_espacio_id: number | null;
  espacio_id: number | null;
  espacio_nombre: string;
  solicitante_nombre: string;
  solicitante_rut: string;
  fecha_actividad: string;
  hora_inicio: string;
  hora_fin: string;
  estado: EstadoTicket;
  observacion_solicitante: string;
  observacion_respuesta: string;
  respondido_por: string;
  calendario_evento_id: number | null;
  created_at: string;
  updated_at: string;
  items: TicketItem[];
}

interface TicketeraPanelProps {
  areaInicial?: 'todas' | AreaTicket;
  canManage?: boolean;
  inventarioItems?: Array<{ id: number; nombre: string; stock_disponible: number }>;
  espacios?: Array<{ id: number; nombre: string }>;
  onTicketUpdated?: () => void;
}

const ESTADO_STYLES: Record<EstadoTicket, { label: string; cls: string }> = {
  pendiente: { label: 'Pendiente', cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  observada_parcial: {
    label: 'Observada (Parcial)',
    cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  aprobada: { label: 'Aprobada', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
  rechazada: { label: 'Rechazada', cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' },
  cancelada: { label: 'Cancelada', cls: 'bg-slate-500/15 text-slate-400 border-slate-500/30' },
  entregada: { label: 'Entregada', cls: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30' },
  devuelta: { label: 'Devuelta', cls: 'bg-teal-500/15 text-teal-300 border-teal-500/30' },
};

const AREA_LABELS: Record<AreaTicket, string> = {
  inventario: 'Inventario',
  mantenimiento: 'Mantenimiento',
  espacios: 'Espacios',
  general: 'General',
};

export default function TicketeraPanel({
  areaInicial = 'todas',
  canManage = false,
  inventarioItems = [],
  espacios = [],
  onTicketUpdated,
}: TicketeraPanelProps) {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filtroArea, setFiltroArea] = useState<'todas' | AreaTicket>(areaInicial);
  const [filtroEstado, setFiltroEstado] = useState<string>('todos');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Modal / panel para responder con observación parcial o rechazo
  const [respondingTicket, setRespondingTicket] = useState<Ticket | null>(null);
  const [respondMode, setRespondMode] = useState<'observar' | 'rechazar'>('observar');
  const [obsTexto, setObsTexto] = useState('');
  const [ajustesQty, setAjustesQty] = useState<Record<number, number>>({});

  // Formulario de nueva solicitud directa
  const [showNewForm, setShowNewForm] = useState(false);
  const [newArea, setNewArea] = useState<AreaTicket>(
    areaInicial === 'todas' ? 'inventario' : areaInicial
  );
  const [newTitulo, setNewTitulo] = useState('');
  const [newEspacio, setNewEspacio] = useState('');
  const [newFecha, setNewFecha] = useState(() => new Date().toISOString().slice(0, 10));
  const [newHoraInicio, setNewHoraInicio] = useState('09:00');
  const [newHoraFin, setNewHoraFin] = useState('10:00');
  const [newObs, setNewObs] = useState('');
  const [newItems, setNewItems] = useState<
    Array<{ item_id: number | null; item_nombre: string; cantidad_solicitada: number }>
  >([]);
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [customItemName, setCustomItemName] = useState('');
  const [selectedQty, setSelectedQty] = useState<number>(1);
  const [creating, setCreating] = useState(false);

  const cargarTickets = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (filtroArea !== 'todas') qs.set('area', filtroArea);
      if (filtroEstado !== 'todos') qs.set('estado', filtroEstado);
      const res = await fetch(`/api/tickets?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error cargando tickets');
      setTickets(data.tickets ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando tickets');
    } finally {
      setLoading(false);
    }
  }, [filtroArea, filtroEstado]);

  useEffect(() => {
    cargarTickets();
  }, [cargarTickets]);

  const ejecutarAccion = async (
    ticketId: number,
    accion: string,
    extra: Record<string, unknown> = {}
  ) => {
    setBusyId(ticketId);
    setError('');
    try {
      const res = await fetch(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error actualizando ticket');
      setRespondingTicket(null);
      setObsTexto('');
      await cargarTickets();
      onTicketUpdated?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error actualizando ticket');
    } finally {
      setBusyId(null);
    }
  };

  const abrirRespuesta = (ticket: Ticket, mode: 'observar' | 'rechazar') => {
    setRespondingTicket(ticket);
    setRespondMode(mode);
    setObsTexto('');
    const map: Record<number, number> = {};
    for (const it of ticket.items) {
      map[it.id] = it.cantidad_aprobada ?? it.cantidad_solicitada;
    }
    setAjustesQty(map);
  };

  const agregarInsumoALista = () => {
    if (selectedItemId) {
      const found = inventarioItems.find((i) => i.id === Number(selectedItemId));
      if (!found) return;
      setNewItems((prev) => [
        ...prev,
        {
          item_id: found.id,
          item_nombre: found.nombre,
          cantidad_solicitada: Math.max(1, selectedQty),
        },
      ]);
      setSelectedItemId('');
      setSelectedQty(1);
    } else if (customItemName.trim()) {
      setNewItems((prev) => [
        ...prev,
        {
          item_id: null,
          item_nombre: customItemName.trim(),
          cantidad_solicitada: Math.max(1, selectedQty),
        },
      ]);
      setCustomItemName('');
      setSelectedQty(1);
    }
  };

  const crearTicketDirecto = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          area_destino: newArea,
          titulo:
            newTitulo.trim() ||
            (newItems.length > 0
              ? `Solicitud: ${newItems.map((i) => `${i.cantidad_solicitada}× ${i.item_nombre}`).join(', ')}`
              : `Solicitud de ${AREA_LABELS[newArea]}`),
          espacio_nombre: newEspacio,
          fecha_actividad: newFecha,
          hora_inicio: newHoraInicio,
          hora_fin: newHoraFin,
          observacion_solicitante: newObs,
          items: newItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error creando solicitud');
      setShowNewForm(false);
      setNewTitulo('');
      setNewObs('');
      setNewItems([]);
      await cargarTickets();
      onTicketUpdated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error creando solicitud');
    } finally {
      setCreating(false);
    }
  };

  const pendientesCount = tickets.filter((t) => t.estado === 'pendiente').length;
  const observadasCount = tickets.filter((t) => t.estado === 'observada_parcial').length;
  const aprobadasCount = tickets.filter((t) => t.estado === 'aprobada').length;
  const entregadasCount = tickets.filter((t) => t.estado === 'entregada').length;

  return (
    <div className="space-y-4">
      {/* Cabecera y KPIs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-white">
            Ticketera de Solicitudes
          </h3>
          <p className="text-xs text-slate-400">
            Solicitudes de insumos, equipamiento, mantenimiento o soporte con aprobación y calendario automático.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition"
        >
          {showNewForm ? 'Cerrar formulario' : '+ Nueva Solicitud'}
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
          <div className="text-xs text-amber-300">Pendientes</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-white">{pendientesCount}</div>
        </div>
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/10 p-3">
          <div className="text-xs text-sky-300">Observadas (Parcial)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-white">{observadasCount}</div>
        </div>
        <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3">
          <div className="text-xs text-emerald-300">Aprobadas (En Calendario)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-white">{aprobadasCount}</div>
        </div>
        <div className="rounded-xl border border-indigo-500/25 bg-indigo-500/10 p-3">
          <div className="text-xs text-indigo-300">Entregadas</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-white">{entregadasCount}</div>
        </div>
      </div>

      {/* Formulario nueva solicitud */}
      {showNewForm && (
        <form
          onSubmit={crearTicketDirecto}
          className="rounded-xl border border-slate-700 bg-slate-900/80 p-4 space-y-3"
        >
          <div className="text-sm font-semibold text-white">Nueva Solicitud / Ticket</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Área destino</label>
              <select
                value={newArea}
                onChange={(e) => setNewArea(e.target.value as AreaTicket)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="inventario">Inventario / Insumos</option>
                <option value="mantenimiento">Mantenimiento</option>
                <option value="espacios">Espacios / Salas</option>
                <option value="general">General / Soporte</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Espacio / Destino</label>
              <select
                value={newEspacio}
                onChange={(e) => setNewEspacio(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              >
                <option value="">Entrega directa / Sin sala específica</option>
                {espacios.map((esp) => (
                  <option key={esp.id} value={esp.nombre}>
                    {esp.nombre}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Título / Motivo</label>
              <input
                type="text"
                value={newTitulo}
                onChange={(e) => setNewTitulo(e.target.value)}
                placeholder="Ej: Parlante y alargador para evento"
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Fecha actividad</label>
              <input
                type="date"
                value={newFecha}
                onChange={(e) => setNewFecha(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Hora inicio</label>
              <input
                type="time"
                value={newHoraInicio}
                onChange={(e) => setNewHoraInicio(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Hora fin</label>
              <input
                type="time"
                value={newHoraFin}
                onChange={(e) => setNewHoraFin(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          {/* Selector de insumos */}
          <div className="rounded-lg border border-slate-700/80 bg-slate-800/50 p-3 space-y-2">
            <div className="text-xs font-medium text-slate-300">
              Insumos / Productos solicitados (catálogo o ítem libre como parlante/alargador)
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={selectedItemId}
                onChange={(e) => {
                  setSelectedItemId(e.target.value);
                  if (e.target.value) setCustomItemName('');
                }}
                className="flex-1 min-w-[180px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">-- Elegir del inventario --</option>
                {inventarioItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.nombre} (Disp: {it.stock_disponible})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customItemName}
                onChange={(e) => {
                  setCustomItemName(e.target.value);
                  if (e.target.value) setSelectedItemId('');
                }}
                placeholder="O escribir ej: Parlante / Alargador"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
              />
              <input
                type="number"
                min={1}
                value={selectedQty}
                onChange={(e) => setSelectedQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white tabular-nums"
              />
              <button
                type="button"
                onClick={agregarInsumoALista}
                className="rounded-lg bg-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-600"
              >
                Agregar
              </button>
            </div>
            {newItems.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {newItems.map((it, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs text-emerald-200"
                  >
                    <strong className="tabular-nums">{it.cantidad_solicitada}×</strong>{' '}
                    {it.item_nombre}
                    <button
                      type="button"
                      onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-emerald-400 hover:text-white"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Observaciones adicionales</label>
            <input
              type="text"
              value={newObs}
              onChange={(e) => setNewObs(e.target.value)}
              placeholder="Detalles de entrega, ubicación o requerimientos"
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {creating ? 'Enviando...' : 'Enviar Solicitud'}
            </button>
          </div>
        </form>
      )}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filtroArea}
          onChange={(e) => setFiltroArea(e.target.value as 'todas' | AreaTicket)}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-white"
        >
          <option value="todas">Todas las áreas</option>
          <option value="inventario">Inventario</option>
          <option value="mantenimiento">Mantenimiento</option>
          <option value="espacios">Espacios</option>
          <option value="general">General</option>
        </select>
        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs text-white"
        >
          <option value="todos">Todos los estados</option>
          <option value="pendiente">Pendientes</option>
          <option value="observada_parcial">Observadas (Parcial)</option>
          <option value="aprobada">Aprobadas</option>
          <option value="entregada">Entregadas</option>
          <option value="devuelta">Devueltas</option>
          <option value="rechazada">Rechazadas</option>
        </select>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Panel de respuesta con observación / cantidades parciales */}
      {respondingTicket && (
        <div className="rounded-xl border border-sky-500/40 bg-slate-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-white">
              {respondMode === 'observar'
                ? `Ajustar disponibilidad y observar — ${respondingTicket.folio}`
                : `Rechazar solicitud — ${respondingTicket.folio}`}
            </h4>
            <button
              type="button"
              onClick={() => setRespondingTicket(null)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cerrar
            </button>
          </div>

          {respondMode === 'observar' && respondingTicket.items.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs text-slate-400">
                Indica la cantidad disponible real para cada insumo:
              </div>
              {respondingTicket.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-800/80 px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">
                    {it.item_nombre}{' '}
                    <span className="text-slate-400">(Pidió: {it.cantidad_solicitada})</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Disponible:</span>
                    <input
                      type="number"
                      min={0}
                      max={it.cantidad_solicitada}
                      value={ajustesQty[it.id] ?? it.cantidad_solicitada}
                      onChange={(e) =>
                        setAjustesQty((prev) => ({
                          ...prev,
                          [it.id]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-20 rounded border border-slate-600 bg-slate-900 px-2 py-1 text-right text-white tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              {respondMode === 'observar'
                ? 'Observación para el solicitante (obligatoria)'
                : 'Motivo del rechazo (obligatorio)'}
            </label>
            <textarea
              rows={2}
              value={obsTexto}
              onChange={(e) => setObsTexto(e.target.value)}
              placeholder={
                respondMode === 'observar'
                  ? 'Ej: Solo disponemos de 4 balones para esa hora. ¿Confirmas la reserva con 4?'
                  : 'Ej: Sin stock disponible para la fecha solicitada'
              }
              className="w-full rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs text-white"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRespondingTicket(null)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!obsTexto.trim() || busyId === respondingTicket.id}
              onClick={() =>
                ejecutarAccion(respondingTicket.id, respondMode, {
                  observacion_respuesta: obsTexto.trim(),
                  items: respondingTicket.items.map((it) => ({
                    id: it.id,
                    cantidad_aprobada: ajustesQty[it.id] ?? it.cantidad_solicitada,
                  })),
                })
              }
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 ${
                respondMode === 'observar'
                  ? 'bg-sky-600 hover:bg-sky-500'
                  : 'bg-rose-600 hover:bg-rose-500'
              }`}
            >
              {respondMode === 'observar' ? 'Enviar observación' : 'Confirmar rechazo'}
            </button>
          </div>
        </div>
      )}

      {/* Lista de tickets */}
      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400">Cargando solicitudes...</div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 py-10 text-center text-xs text-slate-400">
          No hay solicitudes para los filtros seleccionados.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const st = ESTADO_STYLES[t.estado] ?? ESTADO_STYLES.pendiente;
            return (
              <div
                key={t.id}
                className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-400">
                        {t.folio}
                      </span>
                      <span className="rounded-full border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                        {AREA_LABELS[t.area_destino]}
                      </span>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                      {t.calendario_evento_id && (
                        <span className="rounded-full bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[11px] text-emerald-300">
                          En Calendario
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-white">{t.titulo}</h4>
                    <div className="mt-0.5 text-xs text-slate-400">
                      Solicita: <span className="text-slate-200">{t.solicitante_nombre}</span>
                      {t.espacio_nombre ? ` · Espacio: ${t.espacio_nombre}` : ''}
                      {t.fecha_actividad
                        ? ` · ${t.fecha_actividad} ${t.hora_inicio || ''}${t.hora_fin ? `–${t.hora_fin}` : ''}`
                        : ''}
                    </div>
                  </div>
                </div>

                {/* Items solicitados */}
                {t.items.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {t.items.map((it) => (
                      <div
                        key={it.id}
                        className="rounded-lg border border-slate-700/80 bg-slate-800/70 px-2.5 py-1 text-xs text-slate-200"
                      >
                        <span className="font-semibold tabular-nums">
                          {it.cantidad_aprobada !== null &&
                          it.cantidad_aprobada !== it.cantidad_solicitada ? (
                            <>
                              <span className="line-through text-slate-500">
                                {it.cantidad_solicitada}
                              </span>{' '}
                              <span className="text-sky-300">{it.cantidad_aprobada}×</span>
                            </>
                          ) : (
                            `${it.cantidad_aprobada ?? it.cantidad_solicitada}×`
                          )}
                        </span>{' '}
                        {it.item_nombre}
                      </div>
                    ))}
                  </div>
                )}

                {t.observacion_solicitante && (
                  <p className="text-xs text-slate-400">
                    <span className="font-medium text-slate-300">Nota solicitante:</span>{' '}
                    {t.observacion_solicitante}
                  </p>
                )}

                {t.observacion_respuesta && (
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                    <span className="font-semibold">
                      Respuesta ({t.respondido_por || 'Departamento'}):
                    </span>{' '}
                    {t.observacion_respuesta}
                  </div>
                )}

                {/* Acciones según estado */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {t.estado === 'pendiente' && canManage && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'aprobar')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Aprobar completo
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => abrirRespuesta(t, 'observar')}
                        className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                      >
                        Observar / Ajustar cantidad
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => abrirRespuesta(t, 'rechazar')}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        Rechazar
                      </button>
                    </>
                  )}

                  {t.estado === 'observada_parcial' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'aceptar_observacion')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        Aceptar disponibilidad (Crear en Calendario)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'cancelar')}
                        className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-50"
                      >
                        Cancelar solicitud
                      </button>
                    </>
                  )}

                  {t.estado === 'aprobada' && canManage && t.area_destino === 'inventario' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => ejecutarAccion(t.id, 'entregar')}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                    >
                      Marcar Entregado (Descontar stock)
                    </button>
                  )}

                  {t.estado === 'entregada' && canManage && t.area_destino === 'inventario' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => ejecutarAccion(t.id, 'devolver')}
                      className="rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
                    >
                      Registrar Devolución (Restaurar stock)
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
