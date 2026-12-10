'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';

interface TurnosLaboralesPanelProps {
  user: AuthUser;
}

type EstadoTurnoLaboral = 'abierto' | 'entregado' | 'recibido' | 'cerrado';
type EstadoPendiente = 'pendiente' | 'en_proceso' | 'resuelto';
type Prioridad = 'baja' | 'media' | 'alta' | 'critica';
type ViewMode = 'calendario' | 'lista';
type JornadaTurno = 'Mañana' | 'Tarde' | 'Noche' | 'Completa';

interface PendienteOperativo {
  id: number;
  titulo?: string;
  descripcion: string;
  prioridad: Prioridad;
  estado: EstadoPendiente;
  responsable?: string;
  creado_por?: string;
  turno_id?: number | null;
  turno_laboral_id?: number | null;
  created_at?: string | null;
}

interface TurnoLaboral {
  id: number;
  fecha: string;
  jornada?: string;
  hora_apertura?: string;
  hora_entrega?: string | null;
  hora_recepcion?: string | null;
  trabajador_saliente: string;
  trabajador_entrante: string | null;
  observaciones: string | null;
  estado: EstadoTurnoLaboral;
  created_at?: string | null;
  pendientes?: PendienteOperativo[];
}

interface EncargadoArea {
  id: number;
  nombre: string;
  tipo: string;
  especialidades: string;
  telefono: string;
  activo: number;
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

const TURNOS_SEMANA_SLOTS: {
  jornada: Exclude<JornadaTurno, 'Completa'>;
  rango: string;
  horaApertura: string;
}[] = [
  { jornada: 'Mañana', rango: '07:00 – 13:00', horaApertura: '08:00' },
  { jornada: 'Tarde', rango: '13:00 – 19:00', horaApertura: '14:00' },
  { jornada: 'Noche', rango: '19:00 – 22:00', horaApertura: '19:00' },
];

const JORNADA_HORA_MAP: Record<JornadaTurno, string> = {
  Mañana: '08:00',
  Tarde: '14:00',
  Noche: '19:00',
  Completa: '08:00',
};

const DIAS_SEMANA_LABELS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getTodayYMD(): string {
  return formatYMD(new Date());
}

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const jsDay = d.getDay(); // 0=Dom..6=Sab
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

function inferJornadaFromTurno(t: TurnoLaboral): Exclude<JornadaTurno, 'Completa'> {
  const j = (t.jornada ?? '').trim().toLowerCase();
  if (j.includes('tarde')) return 'Tarde';
  if (j.includes('noche')) return 'Noche';
  if (j.includes('mañana') || j.includes('manana')) return 'Mañana';

  const hora = (t.hora_apertura ?? '08:00').slice(0, 5);
  if (hora >= '19:00') return 'Noche';
  if (hora >= '13:00') return 'Tarde';
  return 'Mañana';
}

function formatShortDayMonth(date: Date): string {
  return date.toLocaleDateString('es-CL', {
    day: '2-digit',
    month: 'short',
  });
}

export default function TurnosLaboralesPanel({ user }: TurnosLaboralesPanelProps) {
  const defaultWorker = user.nombre || user.usuario;

  const [viewMode, setViewMode] = useState<ViewMode>('calendario');
  const [weekOffset, setWeekOffset] = useState(0);

  const [turnos, setTurnos] = useState<TurnoLaboral[]>([]);
  const [pendientes, setPendientes] = useState<PendienteOperativo[]>([]);
  const [encargadosArea, setEncargadosArea] = useState<EncargadoArea[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // New Shift / Handover form
  const [fecha, setFecha] = useState(getTodayYMD);
  const [jornada, setJornada] = useState<JornadaTurno>('Mañana');
  const [trabajadorSaliente, setTrabajadorSaliente] = useState(defaultWorker);
  const [trabajadorEntrante, setTrabajadorEntrante] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [savingTurno, setSavingTurno] = useState(false);

  // Quick Shift Replacement Modal (from Calendar / List)
  const [relevoModalOpen, setRelevoModalOpen] = useState(false);
  const [relevoFecha, setRelevoFecha] = useState(getTodayYMD);
  const [relevoJornada, setRelevoJornada] = useState<JornadaTurno>('Mañana');
  const [relevoSaliente, setRelevoSaliente] = useState('');
  const [relevoEntrante, setRelevoEntrante] = useState('');
  const [relevoObs, setRelevoObs] = useState('');
  const [savingRelevo, setSavingRelevo] = useState(false);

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

  const fetchDatos = useCallback(async (): Promise<{
    turnos: TurnoLaboral[] | null;
    pendientes: PendienteOperativo[] | null;
    encargados: EncargadoArea[] | null;
    error: string | null;
  }> => {
    try {
      const [turnosRes, respRes] = await Promise.all([
        fetch('/api/turnos-laborales', { cache: 'no-store' }),
        fetch('/api/responsables', { cache: 'no-store' }).catch(() => null),
      ]);

      if (!turnosRes.ok) {
        const body = await turnosRes.json().catch(() => ({}));
        return {
          turnos: null,
          pendientes: null,
          encargados: null,
          error: body.error || `Error HTTP ${turnosRes.status}`,
        };
      }

      const data = await turnosRes.json();
      const rawTurnos: TurnoLaboral[] = Array.isArray(data.turnos)
        ? data.turnos
        : Array.isArray(data)
        ? data
        : [];

      const topPendientes: PendienteOperativo[] = Array.isArray(data.pendientes)
        ? data.pendientes
        : [];
      const nestedPendientes: PendienteOperativo[] = rawTurnos.flatMap((t) =>
        Array.isArray(t.pendientes) ? t.pendientes : []
      );
      const mergedPendientes =
        topPendientes.length > 0 ? topPendientes : nestedPendientes;

      let encargados: EncargadoArea[] | null = null;
      if (respRes && respRes.ok) {
        const respData = await respRes.json().catch(() => ({}));
        const rawResp: EncargadoArea[] = Array.isArray(respData.responsables)
          ? respData.responsables
          : [];
        encargados = rawResp.filter(
          (r) => r.tipo === 'encargado_area' && r.activo !== 0
        );
      }

      return {
        turnos: rawTurnos,
        pendientes: mergedPendientes,
        encargados,
        error: null,
      };
    } catch (err) {
      return {
        turnos: null,
        pendientes: null,
        encargados: null,
        error:
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los turnos laborales',
      };
    }
  }, []);

  const cargarDatos = useCallback(async () => {
    const res = await fetchDatos();
    if (res.turnos) setTurnos(res.turnos);
    if (res.pendientes) setPendientes(res.pendientes);
    if (res.encargados) setEncargadosArea(res.encargados);
    if (res.error) setFeedback({ type: 'error', message: res.error });
    setLoading(false);
  }, [fetchDatos]);

  useEffect(() => {
    let active = true;
    void fetchDatos().then((res) => {
      if (!active) return;
      if (res.turnos) setTurnos(res.turnos);
      if (res.pendientes) setPendientes(res.pendientes);
      if (res.encargados) setEncargadosArea(res.encargados);
      if (res.error) setFeedback({ type: 'error', message: res.error });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchDatos]);

  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(new Date());
    monday.setDate(monday.getDate() + weekOffset * 7);
    const todayYMD = getTodayYMD();
    return Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(monday);
      d.setDate(monday.getDate() + idx);
      const ymd = formatYMD(d);
      return {
        index: idx,
        label: DIAS_SEMANA_LABELS[idx],
        shortDate: formatShortDayMonth(d),
        ymd,
        isToday: ymd === todayYMD,
      };
    });
  }, [weekOffset]);

  const weekRangeLabel = useMemo(() => {
    if (weekDays.length === 0) return '';
    const first = weekDays[0];
    const last = weekDays[weekDays.length - 1];
    const year = last.ymd.slice(0, 4);
    return `${first.shortDate} – ${last.shortDate} ${year}`;
  }, [weekDays]);

  const turnosByDayAndSlot = useMemo(() => {
    const map = new Map<string, TurnoLaboral[]>();
    for (const t of turnos) {
      const slot = inferJornadaFromTurno(t);
      const key = `${t.fecha}:${slot}`;
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    return map;
  }, [turnos]);

  const openRelevoModal = (opts: {
    fecha?: string;
    jornada?: JornadaTurno;
    saliente?: string;
    entrante?: string;
    observaciones?: string;
  }) => {
    const defaultEncargado = encargadosArea[0]?.nombre || defaultWorker;
    setRelevoFecha(opts.fecha || getTodayYMD());
    setRelevoJornada(opts.jornada || 'Mañana');
    setRelevoSaliente(opts.saliente || defaultEncargado);
    setRelevoEntrante(opts.entrante || '');
    setRelevoObs(
      opts.observaciones ||
        'Relevo / reemplazo de turno — Encargado de Área Deportiva'
    );
    setRelevoModalOpen(true);
    setFeedback(null);
  };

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
          hora_apertura: JORNADA_HORA_MAP[jornada] ?? '08:00',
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

  const handleSubmitRelevo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relevoSaliente.trim()) {
      setFeedback({ type: 'error', message: 'Indica el encargado saliente del turno' });
      return;
    }
    if (!relevoEntrante.trim()) {
      setFeedback({
        type: 'error',
        message: 'Indica el encargado entrante / reemplazo',
      });
      return;
    }

    setSavingRelevo(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/turnos-laborales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'turno',
          fecha: relevoFecha,
          jornada: relevoJornada,
          hora_apertura: JORNADA_HORA_MAP[relevoJornada] ?? '08:00',
          trabajador_saliente: relevoSaliente.trim(),
          trabajador_entrante: relevoEntrante.trim(),
          observaciones:
            relevoObs.trim() ||
            `Reemplazo ${relevoJornada}: ${relevoSaliente.trim()} → ${relevoEntrante.trim()}`,
          estado: 'abierto',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo registrar el cambio de turno / reemplazo');
      }
      setRelevoModalOpen(false);
      setFeedback({
        type: 'success',
        message: `Relevo registrado para ${relevoFecha} (${relevoJornada}): ${relevoSaliente.trim()} → ${relevoEntrante.trim()}`,
      });
      await cargarDatos();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al registrar reemplazo',
      });
    } finally {
      setSavingRelevo(false);
    }
  };

  const handleTransitionTurno = async (turno: TurnoLaboral, nextEstado: EstadoTurnoLaboral) => {
    setUpdatingTurnoId(turno.id);
    setFeedback(null);
    const accionMap: Record<Exclude<EstadoTurnoLaboral, 'abierto'>, 'entregar' | 'recibir' | 'cerrar'> = {
      entregado: 'entregar',
      recibido: 'recibir',
      cerrado: 'cerrar',
    };
    try {
      const payload: Record<string, unknown> = {
        tipo: 'turno',
        estado: nextEstado,
      };
      if (nextEstado !== 'abierto') {
        payload.accion = accionMap[nextEstado];
      }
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
    const targetTurnoId = turnos[0]?.id;
    if (!targetTurnoId) {
      setFeedback({
        type: 'error',
        message: 'Abre al menos un turno laboral antes de registrar pendientes operativos',
      });
      return;
    }
    setSavingPend(true);
    setFeedback(null);
    try {
      const descripcionFinal = pendDescripcion.trim()
        ? `${pendTitulo.trim()} — ${pendDescripcion.trim()}`
        : pendTitulo.trim();
      const res = await fetch('/api/turnos-laborales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
          turno_laboral_id: targetTurnoId,
          titulo: pendTitulo.trim(),
          descripcion: descripcionFinal,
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
    const parentTurnoId = pend.turno_laboral_id ?? pend.turno_id ?? turnos[0]?.id;
    try {
      const res = await fetch(`/api/turnos-laborales/${parentTurnoId ?? pend.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tipo: 'pendiente',
          accion: nextEstado === 'resuelto' ? 'resolver_pendiente' : undefined,
          pendiente_id: pend.id,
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

      {/* Panel Header with Vista Calendario | Vista Lista Toggle */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 px-5 py-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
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
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Turnos Laborales y Encargados de Áreas
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Planificación semanal de encargados de áreas deportivas, relevos y traspasos operativos.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() =>
              openRelevoModal({
                fecha: getTodayYMD(),
                jornada: 'Mañana',
                saliente: encargadosArea[0]?.nombre || defaultWorker,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer"
          >
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="17 1 21 5 17 9" />
              <path d="M3 11V9a4 4 0 0 1 4-4h14" />
              <polyline points="7 23 3 19 7 15" />
              <path d="M21 13v2a4 4 0 0 1-4 4H3" />
            </svg>
            <span>Cambio de Turno / Reemplazo</span>
          </button>

          <div
            className="inline-flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg border border-zinc-200 dark:border-zinc-700/80 text-xs"
            role="tablist"
            aria-label="Cambiar vista de turnos laborales"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'calendario'}
              onClick={() => setViewMode('calendario')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                viewMode === 'calendario'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
              <span>Vista Calendario</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'lista'}
              onClick={() => setViewMode('lista')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                viewMode === 'lista'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
              <span>Vista Lista</span>
            </button>
          </div>
        </div>
      </div>

      {/* Shared datalist for Encargados de Área */}
      <datalist id="encargados-area-list">
        {encargadosArea.map((enc) => (
          <option key={enc.id} value={enc.nombre} />
        ))}
      </datalist>

      {/* SECTION 1A: Vista Calendario (Weekly Grid Lunes a Domingo) */}
      {viewMode === 'calendario' ? (
        <div className="space-y-4">
          {/* Active Encargados de Áreas Deportivas + Week Nav */}
          <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Encargados de Áreas Deportivas
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
                  Operación de recinto (distinto a profesores)
                </span>
              </div>
              {encargadosArea.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  {encargadosArea.map((enc) => (
                    <span
                      key={enc.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-800 dark:text-zinc-200"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                      <span className="font-medium">{enc.nombre}</span>
                      {enc.especialidades && (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          · {enc.especialidades}
                        </span>
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  No hay encargados de área activos registrados en Responsables.
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w - 1)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset(0)}
                className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs font-medium tabular-nums transition cursor-pointer"
              >
                {weekRangeLabel}
              </button>
              <button
                type="button"
                onClick={() => setWeekOffset((w) => w + 1)}
                className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer"
              >
                Siguiente
              </button>
            </div>
          </div>

          {/* Weekly 7-Day Grid (Lunes a Domingo) */}
          {loading ? (
            <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-6 text-xs text-zinc-500 dark:text-zinc-400">
              Cargando grilla semanal de turnos...
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3">
              {weekDays.map((day) => {
                const defaultEncargado =
                  encargadosArea.length > 0
                    ? encargadosArea[day.index % encargadosArea.length]
                    : null;

                return (
                  <div
                    key={day.ymd}
                    className={`rounded-xl border flex flex-col overflow-hidden bg-white dark:bg-zinc-900 shadow-xs ${
                      day.isToday
                        ? 'border-emerald-500/70 dark:border-emerald-500/50 ring-1 ring-emerald-500/20'
                        : 'border-zinc-200 dark:border-zinc-800'
                    }`}
                  >
                    {/* Day Column Header */}
                    <div
                      className={`px-3 py-2.5 border-b flex items-center justify-between gap-2 ${
                        day.isToday
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60'
                          : 'bg-zinc-50 dark:bg-zinc-950/60 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {day.label}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                          {day.shortDate}
                        </div>
                      </div>
                      {day.isToday && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider bg-emerald-600 text-white shrink-0">
                          Hoy
                        </span>
                      )}
                    </div>

                    {/* Shifts inside the day */}
                    <div className="p-2.5 space-y-2.5 flex-1 flex flex-col justify-between">
                      <div className="space-y-2.5">
                        {TURNOS_SEMANA_SLOTS.map((slot) => {
                          const slotTurnos =
                            turnosByDayAndSlot.get(`${day.ymd}:${slot.jornada}`) ?? [];
                          const latestTurno = slotTurnos[0];
                          const turnoMeta = latestTurno
                            ? ESTADO_TURNO_STYLES[latestTurno.estado] ?? ESTADO_TURNO_STYLES.abierto
                            : null;

                          const encargadoNombre = latestTurno
                            ? latestTurno.trabajador_entrante || latestTurno.trabajador_saliente
                            : defaultEncargado?.nombre ?? 'Sin encargado asignado';

                          return (
                            <div
                              key={slot.jornada}
                              className={`rounded-lg border p-2.5 space-y-1.5 ${
                                latestTurno
                                  ? 'bg-emerald-50/40 dark:bg-emerald-950/20 border-emerald-200/80 dark:border-emerald-900/50'
                                  : 'bg-zinc-50/80 dark:bg-zinc-950/50 border-zinc-200/90 dark:border-zinc-800'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-semibold text-zinc-800 dark:text-zinc-200">
                                  {slot.jornada}
                                </span>
                                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                                  {latestTurno?.hora_apertura || slot.horaApertura}
                                </span>
                              </div>

                              <div className="text-xs font-medium text-zinc-900 dark:text-zinc-100 leading-snug">
                                {encargadoNombre}
                              </div>

                              {latestTurno ? (
                                <div className="space-y-1">
                                  {latestTurno.trabajador_entrante && (
                                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                                      Relevo: {latestTurno.trabajador_saliente} →{' '}
                                      {latestTurno.trabajador_entrante}
                                    </div>
                                  )}
                                  {turnoMeta && (
                                    <span
                                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border ${turnoMeta.badge}`}
                                    >
                                      {turnoMeta.label}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                defaultEncargado?.especialidades && (
                                  <div className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2">
                                    {defaultEncargado.especialidades}
                                  </div>
                                )
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  openRelevoModal({
                                    fecha: day.ymd,
                                    jornada: slot.jornada,
                                    saliente:
                                      latestTurno?.trabajador_entrante ||
                                      latestTurno?.trabajador_saliente ||
                                      defaultEncargado?.nombre ||
                                      defaultWorker,
                                  })
                                }
                                className="w-full mt-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 text-[11px] font-medium text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
                              >
                                <svg
                                  className="w-3.5 h-3.5 shrink-0"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  stroke="currentColor"
                                  strokeWidth={1.75}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                >
                                  <polyline points="17 1 21 5 17 9" />
                                  <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                                  <polyline points="7 23 3 19 7 15" />
                                  <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                                </svg>
                                <span>Cambio de Turno / Reemplazo</span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* SECTION 1B: Vista Lista (Original Form + Shifts Table) */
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
                  onChange={(e) => setJornada(e.target.value as JornadaTurno)}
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
                Encargado Saliente / Responsable
              </label>
              <input
                type="text"
                list="encargados-area-list"
                value={trabajadorSaliente}
                onChange={(e) => setTrabajadorSaliente(e.target.value)}
                placeholder="Nombre del funcionario o encargado de área"
                required
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Encargado Entrante / Reemplazo (opcional)
              </label>
              <input
                type="text"
                list="encargados-area-list"
                value={trabajadorEntrante}
                onChange={(e) => setTrabajadorEntrante(e.target.value)}
                placeholder="Quien recibe o reemplaza el turno"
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
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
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
                <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">
                  Cargando turnos...
                </div>
              ) : turnos.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  No hay turnos laborales registrados aún.
                </div>
              ) : (
                <table className="w-full min-w-[600px]">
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
                      const inferredJornada = inferJornadaFromTurno(t);
                      return (
                        <tr key={t.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30">
                          <td className="px-4 py-3 tabular-nums">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {t.fecha}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {t.jornada || inferredJornada}
                              {t.hora_apertura ? ` · ${t.hora_apertura}` : ''}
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
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  openRelevoModal({
                                    fecha: t.fecha,
                                    jornada: inferredJornada,
                                    saliente: t.trabajador_entrante || t.trabajador_saliente,
                                  })
                                }
                                className="px-2 py-1 rounded-md border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 font-medium transition cursor-pointer"
                              >
                                Relevo
                              </button>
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
                            </div>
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
      )}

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
              const titleText = p.titulo || p.descripcion;
              const workerName = p.responsable || p.creado_por || 'Sin asignar';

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
                        {titleText}
                      </span>
                    </div>
                    {p.titulo && p.descripcion && p.descripcion !== p.titulo && (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                        {p.descripcion}
                      </p>
                    )}
                    <div className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                      Responsable: {workerName} · Estado:{' '}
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

      {/* Modal: Cambio de Turno / Reemplazo */}
      {relevoModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  Cambio de Turno / Reemplazo
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Registra un relevo o reemplazo de Encargado de Área Deportiva.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRelevoModalOpen(false)}
                aria-label="Cerrar formulario de reemplazo"
                className="p-1.5 rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            <form onSubmit={handleSubmitRelevo} className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Fecha del relevo
                  </label>
                  <input
                    type="date"
                    value={relevoFecha}
                    onChange={(e) => setRelevoFecha(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg text-xs tabular-nums bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                    Jornada / Turno
                  </label>
                  <select
                    value={relevoJornada}
                    onChange={(e) => setRelevoJornada(e.target.value as JornadaTurno)}
                    className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                  >
                    <option value="Mañana">Mañana (08:00)</option>
                    <option value="Tarde">Tarde (14:00)</option>
                    <option value="Noche">Noche (19:00)</option>
                    <option value="Completa">Completa</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Encargado saliente
                </label>
                <input
                  type="text"
                  list="encargados-area-list"
                  value={relevoSaliente}
                  onChange={(e) => setRelevoSaliente(e.target.value)}
                  required
                  placeholder="Encargado que entrega el turno"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Encargado entrante / Reemplazo
                </label>
                <input
                  type="text"
                  list="encargados-area-list"
                  value={relevoEntrante}
                  onChange={(e) => setRelevoEntrante(e.target.value)}
                  required
                  autoFocus
                  placeholder="Nombre del encargado que asume el reemplazo"
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
                {encargadosArea.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {encargadosArea.map((enc) => (
                      <button
                        key={enc.id}
                        type="button"
                        onClick={() => setRelevoEntrante(enc.nombre)}
                        className="px-2 py-0.5 rounded-md text-[11px] border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 hover:border-emerald-500 text-zinc-700 dark:text-zinc-300 transition cursor-pointer"
                      >
                        {enc.nombre}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Motivo / Observaciones del relevo
                </label>
                <textarea
                  rows={2}
                  value={relevoObs}
                  onChange={(e) => setRelevoObs(e.target.value)}
                  placeholder="Motivo del reemplazo, entrega de llaves y novedades..."
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRelevoModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRelevo}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                >
                  {savingRelevo ? 'Registrando...' : 'Registrar Reemplazo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
