'use client';

import { useCallback, useEffect, useState } from 'react';

export type AreaTicket =
  | 'inventario'
  | 'aseo'
  | 'seguridad'
  | 'mantenimiento'
  | 'profesores'
  | 'administrativo'
  | 'comunicados'
  | 'objetos_perdidos'
  | 'general';
export type PrioridadTicket = 'normal' | 'alta' | 'urgente';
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
  prioridad: PrioridadTicket;
  roles_destino?: string | null;
  difundir_calendarios?: boolean | number | null;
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
  pendiente: {
    label: 'Pendiente',
    cls: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  observada_parcial: {
    label: 'Observada (Parcial)',
    cls: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700',
  },
  aprobada: {
    label: 'Aprobada',
    cls: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  rechazada: {
    label: 'Rechazada',
    cls: 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  },
  cancelada: {
    label: 'Cancelada',
    cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
  entregada: {
    label: 'Entregada',
    cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700',
  },
  devuelta: {
    label: 'Devuelta',
    cls: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
};

const AREA_LABELS: Record<AreaTicket, string> = {
  inventario: 'Inventario',
  aseo: 'Aseo',
  seguridad: 'Seguridad',
  mantenimiento: 'Mantenimiento',
  profesores: 'Profesores',
  administrativo: 'Administrativo',
  comunicados: 'Comunicados',
  objetos_perdidos: 'Objetos Perdidos',
  general: 'General',
};

const AREA_OPTIONS = Object.keys(AREA_LABELS) as AreaTicket[];

const ROLES_DESTINO_OPTIONS = [
  { value: 'todos', label: 'Todos los equipos' },
  { value: 'administrador,digitador', label: 'Administración y Digitadores' },
  { value: 'usuario', label: 'Profesores y Usuarios' },
] as const;

const ROLES_DESTINO_LABELS: Record<string, string> = Object.fromEntries(
  ROLES_DESTINO_OPTIONS.map((opt) => [opt.value, opt.label])
);

const PRIORIDAD_STYLES: Record<PrioridadTicket, { label: string; cls: string }> = {
  normal: {
    label: 'Normal',
    cls: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
  alta: {
    label: 'Alta',
    cls: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  urgente: {
    label: 'Urgente',
    cls: 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800',
  },
};

const AREA_HELP_BULLETS: Record<'todas' | AreaTicket, [string, string, string]> = {
  todas: [
    'Filtra por área o estado para revisar las solicitudes dirigidas a cada equipo.',
    'Usa "+ Nueva Solicitud" para enviar requerimientos de insumos, soporte o comunicados con folio único.',
    'Las solicitudes aprobadas con fecha y bloque horario se sincronizan automáticamente con el calendario.',
  ],
  inventario: [
    'Solicita insumos del catálogo o ítems libres indicando cantidad, espacio y horario de uso.',
    'Si no alcanza el stock completo, Inventario puede negociar una cantidad parcial observada para tu confirmación.',
    'Al aprobarse se agenda en calendario; al marcar entrega y devolución se descuenta y restaura el stock.',
  ],
  aseo: [
    'Reporta limpieza de salas, reposición de artículos de higiene o desinfección programada.',
    'Indica el espacio, fecha y bloque horario para coordinar sin interrumpir actividades.',
    'Selecciona prioridad Alta o Urgente ante derrames o incidentes sanitarios inmediatos.',
  ],
  seguridad: [
    'Informa novedades de accesos, portería, cámaras o resguardo de las instalaciones.',
    'Detalla la ubicación exacta y hora de referencia en las observaciones para trazabilidad.',
    'Usa prioridad Urgente cuando se requiera atención inmediata en terreno.',
  ],
  mantenimiento: [
    'Reporta fallas eléctricas, de climatización, infraestructura o reparación de equipamiento.',
    'Señala la sala afectada y un horario disponible para facilitar la revisión técnica.',
    'Las mantenciones aprobadas con horario quedan reflejadas en el calendario para evitar topes.',
  ],
  profesores: [
    'Canaliza solicitudes docentes, apoyo de clases, coordinaciones académicas o reemplazos.',
    'Asocia el espacio y bloque horario cuando la gestión corresponda a una sesión específica.',
    'El equipo responsable responde directamente en el ticket dejando registro del acuerdo.',
  ],
  administrativo: [
    'Solicita gestiones administrativas, autorizaciones, compras o trámites internos.',
    'Incluye antecedentes y plazos esperados en las observaciones para agilizar la respuesta.',
    'Cada ticket mantiene trazabilidad de folio, responsable y estado hasta su resolución.',
  ],
  comunicados: [
    'Publica avisos oficiales o citaciones de reunión segmentadas por equipo o rol.',
    'Con la difusión activa, las reuniones y comunicados con fecha se sincronizan automáticamente en los calendarios.',
    'Destaca comunicados críticos con prioridad Alta o Urgente y verifica el público en su insignia.',
  ],
  objetos_perdidos: [
    'Registra artículos encontrados o reporta pertenencias extraviadas indicando lugar y fecha.',
    'Describe rasgos clave del objeto (color, marca, detalles) para validar su entrega.',
    'Actualiza el estado del ticket una vez que el artículo sea retirado por su propietario.',
  ],
  general: [
    'Utiliza esta bandeja para solicitudes transversales que no correspondan a un área específica.',
    'Especifica claramente el requerimiento, espacio de referencia y prioridad de atención.',
    'Haz seguimiento del estado y responde observaciones directamente desde la tarjeta del ticket.',
  ],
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
  const [showHelpBanner, setShowHelpBanner] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [respondingTicket, setRespondingTicket] = useState<Ticket | null>(null);
  const [respondMode, setRespondMode] = useState<'observar' | 'rechazar'>('observar');
  const [obsTexto, setObsTexto] = useState('');
  const [ajustesQty, setAjustesQty] = useState<Record<number, number>>({});

  // Edición y reenvío cuando un ticket fue observado
  const [editingTicket, setEditingTicket] = useState<Ticket | null>(null);
  const [editTitulo, setEditTitulo] = useState('');
  const [editObsSolicitante, setEditObsSolicitante] = useState('');

  const [showNewForm, setShowNewForm] = useState(false);
  const [newArea, setNewArea] = useState<AreaTicket>(
    areaInicial === 'todas' ? 'inventario' : areaInicial
  );
  const [newPrioridad, setNewPrioridad] = useState<PrioridadTicket>('normal');
  const [newRolesDestino, setNewRolesDestino] = useState<string>('todos');
  const [newDifundirCalendarios, setNewDifundirCalendarios] = useState<boolean>(true);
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
    setFiltroArea(areaInicial);
    setNewArea(areaInicial === 'todas' ? 'inventario' : areaInicial);
  }, [areaInicial]);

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
      setEditingTicket(null);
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
      const itemsToSend = newArea === 'inventario' ? newItems : [];
      const payload: Record<string, unknown> = {
        area_destino: newArea,
        prioridad: newPrioridad,
        titulo:
          newTitulo.trim() ||
          (itemsToSend.length > 0
            ? `Solicitud: ${itemsToSend.map((i) => `${i.cantidad_solicitada}× ${i.item_nombre}`).join(', ')}`
            : `${newArea === 'comunicados' ? 'Comunicado' : 'Solicitud'} de ${AREA_LABELS[newArea]}`),
        espacio_nombre: newEspacio,
        fecha_actividad: newFecha,
        hora_inicio: newHoraInicio,
        hora_fin: newHoraFin,
        observacion_solicitante: newObs,
        items: itemsToSend,
      };
      if (newArea === 'comunicados') {
        payload.roles_destino = newRolesDestino;
        payload.difundir_calendarios = newDifundirCalendarios;
      }

      const res = await fetch('/api/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error creando solicitud');
      setShowNewForm(false);
      setNewPrioridad('normal');
      setNewRolesDestino('todos');
      setNewDifundirCalendarios(true);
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50">
            Ticketera de Solicitudes
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Solicitudes de insumos, equipamiento, mantenimiento o soporte con aprobación y calendario automático.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((v) => !v)}
          className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 transition cursor-pointer"
        >
          {showNewForm ? 'Cerrar formulario' : '+ Nueva Solicitud'}
        </button>
      </div>

      {/* Guía colapsable por área */}
      <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/60">
        <button
          type="button"
          onClick={() => setShowHelpBanner((v) => !v)}
          aria-expanded={showHelpBanner}
          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
        >
          <span className="inline-flex flex-wrap items-center gap-2">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/70 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
              ?
            </span>
            <span>¿Cómo funciona esta bandeja?</span>
            <span className="rounded-full border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-2 py-0.5 text-[10px] font-medium text-zinc-600 dark:text-zinc-400">
              {filtroArea === 'todas' ? 'Todas las áreas' : AREA_LABELS[filtroArea]}
            </span>
          </span>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 shrink-0">
            {showHelpBanner ? 'Ocultar ▲' : 'Ver guía ▼'}
          </span>
        </button>
        {showHelpBanner && (
          <div className="border-t border-zinc-200 dark:border-zinc-800 px-3.5 py-2.5">
            <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-600 dark:text-zinc-400">
              {(AREA_HELP_BULLETS[filtroArea] ?? AREA_HELP_BULLETS.todas).map((tip, idx) => (
                <li key={idx}>{tip}</li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* KPIs en paleta oficial zinc + emerald + amber */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 p-3">
          <div className="text-xs text-amber-700 dark:text-amber-300">Pendientes</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {pendientesCount}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-white dark:bg-zinc-900 p-3">
          <div className="text-xs text-amber-700 dark:text-amber-400">Observadas (Parcial)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {observadasCount}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/30 p-3">
          <div className="text-xs text-emerald-700 dark:text-emerald-300">Aprobadas (Calendario)</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {aprobadasCount}
          </div>
        </div>
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
          <div className="text-xs text-zinc-500 dark:text-zinc-400">Entregadas</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
            {entregadasCount}
          </div>
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={crearTicketDirecto}
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 p-4 space-y-3"
        >
          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            Nueva Solicitud / Ticket
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Área destino
              </label>
              <select
                value={newArea}
                onChange={(e) => setNewArea(e.target.value as AreaTicket)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              >
                {AREA_OPTIONS.map((area) => (
                  <option key={area} value={area}>
                    {AREA_LABELS[area]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Prioridad
              </label>
              <select
                value={newPrioridad}
                onChange={(e) => setNewPrioridad(e.target.value as PrioridadTicket)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Espacio / Destino
              </label>
              <select
                value={newEspacio}
                onChange={(e) => setNewEspacio(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              >
                <option value="">Entrega directa / Sin sala específica</option>
                {espacios.map((esp) => (
                  <option key={esp.id} value={esp.nombre}>
                    {esp.nombre}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
              Título / Motivo
            </label>
            <input
              type="text"
              value={newTitulo}
              onChange={(e) => setNewTitulo(e.target.value)}
              placeholder={
                newArea === 'comunicados'
                  ? 'Ej: Reunión de coordinación mensual'
                  : 'Ej: Parlante y alargador para evento'
              }
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Fecha actividad
              </label>
              <input
                type="date"
                value={newFecha}
                onChange={(e) => setNewFecha(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Hora inicio
              </label>
              <input
                type="time"
                value={newHoraInicio}
                onChange={(e) => setNewHoraInicio(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                Hora fin
              </label>
              <input
                type="time"
                value={newHoraFin}
                onChange={(e) => setNewHoraFin(e.target.value)}
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
              />
            </div>
          </div>

          {newArea === 'comunicados' && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                  Destinatarios del comunicado (roles_destino)
                </label>
                <select
                  value={newRolesDestino}
                  onChange={(e) => setNewRolesDestino(e.target.value)}
                  className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
                >
                  {ROLES_DESTINO_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
              <label className="flex items-start gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDifundirCalendarios}
                  onChange={(e) => setNewDifundirCalendarios(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700 accent-emerald-600 cursor-pointer"
                />
                <span>
                  Publicar automáticamente en los calendarios de Personal, Inventario y Mantenimiento
                </span>
              </label>
            </div>
          )}

          {newArea === 'inventario' && (
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3 space-y-2">
              <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Insumos / Productos solicitados (catálogo o ítem libre como parlante/alargador)
              </div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={selectedItemId}
                  onChange={(e) => {
                    setSelectedItemId(e.target.value);
                    if (e.target.value) setCustomItemName('');
                  }}
                  className="flex-1 min-w-[180px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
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
                  className="flex-1 min-w-[160px] rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                />
                <input
                  type="number"
                  min={1}
                  value={selectedQty}
                  onChange={(e) => setSelectedQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-20 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 tabular-nums"
                />
                <button
                  type="button"
                  onClick={agregarInsumoALista}
                  className="rounded-lg bg-zinc-800 dark:bg-zinc-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 dark:hover:bg-zinc-600 cursor-pointer"
                >
                  Agregar
                </button>
              </div>
              {newItems.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {newItems.map((it, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 text-xs text-emerald-700 dark:text-emerald-300"
                    >
                      <strong className="tabular-nums">{it.cantidad_solicitada}×</strong>{' '}
                      {it.item_nombre}
                      <button
                        type="button"
                        onClick={() => setNewItems((prev) => prev.filter((_, i) => i !== idx))}
                        className="hover:text-red-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
              Observaciones adicionales
            </label>
            <input
              type="text"
              value={newObs}
              onChange={(e) => setNewObs(e.target.value)}
              placeholder="Detalles de entrega, ubicación o requerimientos"
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={creating}
              className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
            >
              {creating ? 'Enviando...' : 'Enviar Solicitud'}
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={filtroArea}
          onChange={(e) => setFiltroArea(e.target.value as 'todas' | AreaTicket)}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
        >
          <option value="todas">Todas las áreas</option>
          {AREA_OPTIONS.map((area) => (
            <option key={area} value={area}>
              {AREA_LABELS[area]}
            </option>
          ))}
        </select>
        <select
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value)}
          className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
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
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {respondingTicket && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-zinc-900 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {respondMode === 'observar'
                ? `Ajustar disponibilidad y observar — ${respondingTicket.folio}`
                : `Rechazar solicitud — ${respondingTicket.folio}`}
            </h4>
            <button
              type="button"
              onClick={() => setRespondingTicket(null)}
              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer"
            >
              Cerrar
            </button>
          </div>

          {respondMode === 'observar' && respondingTicket.items.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                Indica la cantidad disponible real para cada insumo:
              </div>
              {respondingTicket.items.map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 px-3 py-2 text-xs"
                >
                  <span className="text-zinc-800 dark:text-zinc-200">
                    {it.item_nombre}{' '}
                    <span className="text-zinc-500">(Pidió: {it.cantidad_solicitada})</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="text-zinc-500">Disponible:</span>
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
                      className="w-20 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2 py-1 text-right text-zinc-900 dark:text-zinc-100 tabular-nums"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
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
              className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRespondingTicket(null)}
              className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer"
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
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                respondMode === 'observar'
                  ? 'bg-amber-600 hover:bg-amber-500'
                  : 'bg-red-600 hover:bg-red-500'
              }`}
            >
              {respondMode === 'observar' ? 'Enviar observación' : 'Confirmar rechazo'}
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-xs text-zinc-500">Cargando solicitudes...</div>
      ) : tickets.length === 0 ? (
        <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40 py-10 text-center text-xs text-zinc-500">
          No hay solicitudes para los filtros seleccionados.
        </div>
      ) : (
        <div className="space-y-3">
          {tickets.map((t) => {
            const st = ESTADO_STYLES[t.estado] ?? ESTADO_STYLES.pendiente;
            return (
              <div
                key={t.id}
                className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                        {t.folio}
                      </span>
                      <span className="rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-300">
                        {AREA_LABELS[t.area_destino] ?? t.area_destino}
                      </span>
                      {(t.prioridad === 'urgente' || t.prioridad === 'alta') && (
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${PRIORIDAD_STYLES[t.prioridad].cls}`}
                        >
                          {PRIORIDAD_STYLES[t.prioridad].label}
                        </span>
                      )}
                      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${st.cls}`}>
                        {st.label}
                      </span>
                      {t.area_destino === 'comunicados' && (
                        <span className="rounded-full border border-zinc-200 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                          {ROLES_DESTINO_LABELS[t.roles_destino || 'todos'] ?? t.roles_destino}
                        </span>
                      )}
                      {t.calendario_evento_id && (
                        <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 text-[11px] text-emerald-700 dark:text-emerald-300">
                          En Calendario
                        </span>
                      )}
                    </div>
                    <h4 className="mt-1.5 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      {t.titulo}
                    </h4>
                  </div>
                </div>

                {/* Resumen estructurado para identificar de inmediato qué es cada ticket */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-2.5 text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Solicitado por
                    </div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 truncate">
                      {t.solicitante_nombre}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Departamento destino
                    </div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {AREA_LABELS[t.area_destino] ?? t.area_destino}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Origen / Tipo de uso
                    </div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100">
                      {t.reserva_espacio_id
                        ? 'Reserva de Sala'
                        : t.area_destino === 'comunicados'
                          ? 'Comunicado / Reunión'
                          : 'Uso interno / Turno'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Espacio y Horario
                    </div>
                    <div className="font-medium text-zinc-900 dark:text-zinc-100 tabular-nums truncate">
                      {t.espacio_nombre || 'Sin sala específica'}
                      {t.fecha_actividad
                        ? ` · ${t.fecha_actividad}${t.hora_inicio ? ` ${t.hora_inicio}` : ''}${t.hora_fin ? `–${t.hora_fin}` : ''}`
                        : ''}
                    </div>
                  </div>
                </div>

                {t.items.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {t.items.map((it) => (
                      <div
                        key={it.id}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 px-2.5 py-1 text-xs text-zinc-800 dark:text-zinc-200"
                      >
                        <span className="font-semibold tabular-nums">
                          {it.cantidad_aprobada !== null &&
                          it.cantidad_aprobada !== it.cantidad_solicitada ? (
                            <>
                              <span className="line-through text-zinc-400">
                                {it.cantidad_solicitada}
                              </span>{' '}
                              <span className="text-amber-600 dark:text-amber-400">
                                {it.cantidad_aprobada}×
                              </span>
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
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">
                      Nota solicitante:
                    </span>{' '}
                    {t.observacion_solicitante}
                  </p>
                )}

                {t.observacion_respuesta && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
                    <span className="font-semibold">
                      Respuesta ({t.respondido_por || 'Departamento'}):
                    </span>{' '}
                    {t.observacion_respuesta}
                  </div>
                )}

                {editingTicket?.id === t.id && (
                  <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/60 bg-zinc-50 dark:bg-zinc-950 p-3 space-y-2.5">
                    <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      Corregir y reenviar solicitud ({t.folio})
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                        Título / Asunto
                      </label>
                      <input
                        type="text"
                        value={editTitulo}
                        onChange={(e) => setEditTitulo(e.target.value)}
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                        Especificación / Detalle actualizado
                      </label>
                      <textarea
                        rows={2}
                        value={editObsSolicitante}
                        onChange={(e) => setEditObsSolicitante(e.target.value)}
                        placeholder="Detalla mejor el requerimiento según la observación recibida..."
                        className="w-full rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingTicket(null)}
                        className="rounded-lg border border-zinc-200 dark:border-zinc-700 px-3 py-1.5 text-xs text-zinc-600 dark:text-zinc-300 cursor-pointer"
                      >
                        Cancelar
                      </button>
                      <button
                        type="button"
                        disabled={!editTitulo.trim() || busyId === t.id}
                        onClick={() =>
                          ejecutarAccion(t.id, 'reenviar', {
                            titulo: editTitulo.trim(),
                            observacion_solicitante: editObsSolicitante.trim(),
                          })
                        }
                        className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                      >
                        Guardar y reenviar
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                  {t.estado === 'pendiente' && canManage && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'aprobar')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        Aprobar completo
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => abrirRespuesta(t, 'observar')}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-500 disabled:opacity-50 cursor-pointer"
                      >
                        Observar / Ajustar cantidad
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => abrirRespuesta(t, 'rechazar')}
                        className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-50 cursor-pointer"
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
                        onClick={() => {
                          setEditingTicket(t);
                          setEditTitulo(t.titulo);
                          setEditObsSolicitante(t.observacion_solicitante || '');
                        }}
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
                      >
                        Editar y reenviar
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'aceptar_observacion')}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
                      >
                        Aceptar disponibilidad (Crear en Calendario)
                      </button>
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => ejecutarAccion(t.id, 'cancelar')}
                        className="rounded-lg border border-zinc-300 dark:border-zinc-700 px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50 cursor-pointer"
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
                      className="rounded-lg bg-zinc-900 dark:bg-zinc-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-zinc-900 hover:bg-zinc-800 dark:hover:bg-zinc-200 disabled:opacity-50 cursor-pointer"
                    >
                      Marcar Entregado (Descontar stock)
                    </button>
                  )}

                  {t.estado === 'entregada' && canManage && t.area_destino === 'inventario' && (
                    <button
                      type="button"
                      disabled={busyId === t.id}
                      onClick={() => ejecutarAccion(t.id, 'devolver')}
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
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
