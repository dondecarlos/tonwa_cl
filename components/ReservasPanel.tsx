'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';

interface Espacio {
  id: number;
  nombre: string;
  tipo: string;
  capacidad_default: number;
  activo?: number;
}

interface ResponsableOption {
  id: number;
  nombre: string;
  tipo: string;
  rut: string | null;
  activo: number;
}

interface ReservaEspacio {
  id: number;
  espacio_id: number;
  espacio_nombre?: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  solicitante: string;
  rut?: string | null;
  tipo_uso: string;
  estado: 'confirmada' | 'pendiente' | 'cancelada' | string;
  notas?: string | null;
  llaves_entregadas?: boolean;
  hora_entrega_llaves?: string | null;
  obs_inicio?: string | null;
  llaves_devueltas?: boolean;
  hora_devolucion_llaves?: string | null;
  obs_termino?: string | null;
  created_at?: string;
}

type SortKey = 'espacio' | 'fecha' | 'horario' | 'solicitante' | 'tipo_uso' | 'estado';

interface ReservasPanelProps {
  user: AuthUser;
}

function getTodayYMD(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function getCurrentHHMM(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

function formatTipoResponsableLabel(raw: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (clean === 'profesor') return 'Profesor';
  if (clean === 'encargado_area' || clean === 'encargado de area' || clean === 'encargado') {
    return 'Encargado de Área';
  }
  if (clean === 'club') return 'Club';
  if (clean === 'particular') return 'Particular';
  return raw || 'Responsable';
}

const TIPO_USO_OPTIONS = [
  { value: 'entrenamiento', label: 'Entrenamiento' },
  { value: 'partido', label: 'Partido / Vóleibol' },
  { value: 'clase_dirigida', label: 'Clase Dirigida' },
  { value: 'evento', label: 'Evento / Torneo' },
  { value: 'mantenimiento', label: 'Mantenimiento' },
];

export default function ReservasPanel({ user }: ReservasPanelProps) {
  const canManage = user.rol === 'administrador' || user.rol === 'digitador';

  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [reservas, setReservas] = useState<ReservaEspacio[]>([]);
  const [responsables, setResponsables] = useState<ResponsableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(null);

  // Form state
  const [espacioId, setEspacioId] = useState('');
  const [fecha, setFecha] = useState(getTodayYMD);
  const [horaInicio, setHoraInicio] = useState('18:00');
  const [horaFin, setHoraFin] = useState('19:00');
  const [selectedResponsableId, setSelectedResponsableId] = useState('');
  const [solicitante, setSolicitante] = useState(user.nombre || user.usuario);
  const [rut, setRut] = useState('');
  const [tipoUso, setTipoUso] = useState('entrenamiento');
  const [notas, setNotas] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Llaves / Observaciones modal state
  const [llavesModalReserva, setLlavesModalReserva] = useState<ReservaEspacio | null>(null);
  const [llavesEntregadas, setLlavesEntregadas] = useState(false);
  const [horaEntrega, setHoraEntrega] = useState('');
  const [obsInicio, setObsInicio] = useState('');
  const [llavesDevueltas, setLlavesDevueltas] = useState(false);
  const [horaDevolucion, setHoraDevolucion] = useState('');
  const [obsTermino, setObsTermino] = useState('');
  const [savingLlaves, setSavingLlaves] = useState(false);

  // Sorting state
  const [sortKey, setSortKey] = useState<SortKey>('fecha');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const fetchDatos = useCallback(async (): Promise<{
    espaciosList: Espacio[] | null;
    reservasList: ReservaEspacio[] | null;
    responsablesList: ResponsableOption[] | null;
    error: string | null;
  }> => {
    try {
      const [resEsp, resRes, resResp] = await Promise.all([
        fetch('/api/espacios', { cache: 'no-store' }),
        fetch('/api/reservas-espacios', { cache: 'no-store' }),
        fetch('/api/responsables', { cache: 'no-store' }).catch(() => null),
      ]);
      let espaciosList: Espacio[] | null = null;
      let reservasList: ReservaEspacio[] | null = null;
      let responsablesList: ResponsableOption[] | null = null;

      if (resEsp.ok) {
        const dEsp = await resEsp.json();
        const rawList = Array.isArray(dEsp) ? dEsp : dEsp.espacios ?? dEsp.items ?? [];
        espaciosList = rawList.map((e: Record<string, unknown>) => ({
          id: Number(e.id),
          nombre: String(e.nombre ?? ''),
          tipo: String(e.tipo ?? ''),
          capacidad_default: Number(e.capacidad_default ?? e.capacidadMaxima ?? 20),
          activo: e.activo !== undefined ? Number(e.activo) : 1,
        }));
      }
      if (resRes.ok) {
        const dRes = await resRes.json();
        const rawList = Array.isArray(dRes) ? dRes : dRes.reservas ?? dRes.items ?? [];
        reservasList = rawList.map((r: Record<string, unknown>) => ({
          id: Number(r.id),
          espacio_id: Number(r.espacio_id ?? r.espacioId ?? 0),
          espacio_nombre:
            typeof r.espacio_nombre === 'string'
              ? r.espacio_nombre
              : typeof r.espacioNombre === 'string'
              ? r.espacioNombre
              : undefined,
          fecha: String(r.fecha ?? ''),
          hora_inicio: String(r.hora_inicio ?? r.horaInicio ?? ''),
          hora_fin: String(r.hora_fin ?? r.horaFin ?? ''),
          solicitante: String(r.solicitante ?? ''),
          rut: typeof r.rut === 'string' ? r.rut : null,
          tipo_uso: String(r.tipo_uso ?? r.tipoUso ?? 'entrenamiento'),
          estado: String(r.estado ?? 'confirmada'),
          notas: typeof r.notas === 'string' ? r.notas : typeof r.motivo === 'string' ? r.motivo : null,
          llaves_entregadas: Boolean(r.llaves_entregadas ?? r.llavesEntregadas),
          hora_entrega_llaves:
            typeof r.hora_entrega_llaves === 'string'
              ? r.hora_entrega_llaves
              : typeof r.horaEntregaLlaves === 'string'
              ? r.horaEntregaLlaves
              : typeof r.hora_entrega === 'string'
              ? r.hora_entrega
              : null,
          obs_inicio:
            typeof r.obs_inicio === 'string'
              ? r.obs_inicio
              : typeof r.observaciones_inicio === 'string'
              ? r.observaciones_inicio
              : typeof r.obsInicio === 'string'
              ? r.obsInicio
              : null,
          llaves_devueltas: Boolean(r.llaves_devueltas ?? r.llavesDevueltas),
          hora_devolucion_llaves:
            typeof r.hora_devolucion_llaves === 'string'
              ? r.hora_devolucion_llaves
              : typeof r.horaDevolucionLlaves === 'string'
              ? r.horaDevolucionLlaves
              : typeof r.hora_devolucion === 'string'
              ? r.hora_devolucion
              : null,
          obs_termino:
            typeof r.obs_termino === 'string'
              ? r.obs_termino
              : typeof r.observaciones_termino === 'string'
              ? r.observaciones_termino
              : typeof r.obsTermino === 'string'
              ? r.obsTermino
              : null,
          created_at: typeof r.created_at === 'string' ? r.created_at : undefined,
        }));
      }
      if (resResp && resResp.ok) {
        const dResp = await resResp.json().catch(() => ({}));
        const rawResp = Array.isArray(dResp)
          ? dResp
          : dResp.responsables ?? dResp.items ?? dResp.data ?? [];
        if (Array.isArray(rawResp)) {
          responsablesList = rawResp
            .map((item: Record<string, unknown>) => ({
              id: Number(item.id),
              nombre: String(item.nombre ?? ''),
              tipo: String(item.tipo ?? 'profesor'),
              rut: typeof item.rut === 'string' ? item.rut : null,
              activo:
                item.activo === undefined
                  ? 1
                  : item.activo === true || item.activo === 1 || item.activo === '1'
                  ? 1
                  : 0,
            }))
            .filter((r) => r.activo !== 0 && r.nombre);
        }
      }

      return { espaciosList, reservasList, responsablesList, error: null };
    } catch {
      return {
        espaciosList: null,
        reservasList: null,
        responsablesList: null,
        error: 'Error al cargar reservas de espacios',
      };
    }
  }, []);

  const applyFetchedDatos = useCallback(
    (result: {
      espaciosList: Espacio[] | null;
      reservasList: ReservaEspacio[] | null;
      responsablesList: ResponsableOption[] | null;
      error: string | null;
    }) => {
      if (result.espaciosList) {
        setEspacios(result.espaciosList);
        if (result.espaciosList.length > 0) {
          setEspacioId((prev) => {
            if (prev) return prev;
            const voleibol = result.espaciosList!.find(
              (e) =>
                e.nombre.toLowerCase().includes('vól') ||
                e.nombre.toLowerCase().includes('vol') ||
                e.tipo === 'cancha_voleibol'
            );
            return String((voleibol ?? result.espaciosList![0]).id);
          });
        }
      }
      if (result.reservasList) setReservas(result.reservasList);
      if (result.responsablesList) setResponsables(result.responsablesList);
      if (result.error) setFeedback({ type: 'error', message: result.error });
      setLoading(false);
    },
    []
  );

  const cargarDatos = useCallback(async () => {
    const result = await fetchDatos();
    applyFetchedDatos(result);
  }, [fetchDatos, applyFetchedDatos]);

  useEffect(() => {
    let active = true;
    void fetchDatos().then((result) => {
      if (!active) return;
      applyFetchedDatos(result);
    });
    return () => {
      active = false;
    };
  }, [fetchDatos, applyFetchedDatos]);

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
      const espA = a.espacio_nombre || espacioMap.get(a.espacio_id)?.nombre || '';
      const espB = b.espacio_nombre || espacioMap.get(b.espacio_id)?.nombre || '';

      let cmp = 0;
      switch (sortKey) {
        case 'espacio':
          cmp = espA.localeCompare(espB);
          break;
        case 'fecha':
          cmp = a.fecha.localeCompare(b.fecha) || a.hora_inicio.localeCompare(b.hora_inicio);
          break;
        case 'horario':
          cmp = a.hora_inicio.localeCompare(b.hora_inicio);
          break;
        case 'solicitante':
          cmp = a.solicitante.localeCompare(b.solicitante);
          break;
        case 'tipo_uso':
          cmp = a.tipo_uso.localeCompare(b.tipo_uso);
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
    if (horaInicio >= horaFin) {
      setFeedback({ type: 'error', message: 'La hora de inicio debe ser anterior a la hora de fin.' });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/reservas-espacios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_id: Number(espacioId),
          fecha,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
          solicitante: solicitante.trim(),
          rut: rut.trim() || null,
          tipo_uso: tipoUso,
          estado: 'confirmada',
          notas: notas.trim() || null,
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
      setNotas('');
      setRut('');
      setSelectedResponsableId('');
      setFeedback({ type: 'success', message: 'Reserva registrada correctamente' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al crear la reserva' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleSelectResponsable = (respId: string) => {
    setSelectedResponsableId(respId);
    if (!respId) return;
    const found = responsables.find((r) => String(r.id) === respId);
    if (found) {
      setSolicitante(found.nombre);
      if (found.rut) {
        setRut(found.rut);
      }
    }
  };

  const abrirModalLlaves = (r: ReservaEspacio) => {
    setLlavesModalReserva(r);
    setLlavesEntregadas(Boolean(r.llaves_entregadas));
    setHoraEntrega(r.hora_entrega_llaves ?? '');
    setObsInicio(r.obs_inicio ?? '');
    setLlavesDevueltas(Boolean(r.llaves_devueltas));
    setHoraDevolucion(r.hora_devolucion_llaves ?? '');
    setObsTermino(r.obs_termino ?? '');
  };

  const handleGuardarLlaves = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!llavesModalReserva) return;
    setSavingLlaves(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/reservas-espacios/${llavesModalReserva.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llaves_entregadas: llavesEntregadas,
          hora_entrega_llaves: horaEntrega.trim() || null,
          obs_inicio: obsInicio.trim() || null,
          llaves_devueltas: llavesDevueltas,
          hora_devolucion_llaves: horaDevolucion.trim() || null,
          obs_termino: obsTermino.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo actualizar el registro de llaves y observaciones',
        });
        return;
      }
      setLlavesModalReserva(null);
      setFeedback({
        type: 'success',
        message: 'Control de llaves y observaciones guardado correctamente',
      });
      await cargarDatos();
    } catch {
      setFeedback({
        type: 'error',
        message: 'Error de conexión al guardar llaves y observaciones',
      });
    } finally {
      setSavingLlaves(false);
    }
  };

  const handleEliminar = async (id: number) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/reservas-espacios/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo cancelar la reserva' });
        return;
      }
      setFeedback({ type: 'success', message: 'Reserva eliminada correctamente' });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar reserva' });
    }
  };

  const sortArrow = (key: SortKey) =>
    sortKey === key ? (sortDir === 'asc' ? ' ↑' : ' ↓') : '';

  const estadoBadgeClass = (estado: string) => {
    if (estado === 'cancelada') {
      return 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60';
    }
    if (estado === 'pendiente') {
      return 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60';
    }
    return 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60';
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
              Reserva de canchas y salas con registro automático en auditoría.
            </p>
          </div>
          {selectedEspacio && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
              Capacidad máx.: {selectedEspacio.capacidad_default} personas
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
                  {e.nombre} (Máx. {e.capacidad_default})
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
              Tipo de uso
            </label>
            <select
              value={tipoUso}
              onChange={(e) => setTipoUso(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              {TIPO_USO_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="reserva-responsable-select"
              className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Responsable registrado (selector rápido)
            </label>
            <select
              id="reserva-responsable-select"
              value={selectedResponsableId}
              onChange={(e) => handleSelectResponsable(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              <option value="">Seleccionar de la lista (o escribir manual)...</option>
              {responsables.map((resp) => (
                <option key={resp.id} value={resp.id}>
                  {resp.nombre} ({formatTipoResponsableLabel(resp.tipo)})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Solicitante / Responsable
            </label>
            <input
              type="text"
              required
              value={solicitante}
              onChange={(e) => {
                setSolicitante(e.target.value);
                if (selectedResponsableId) setSelectedResponsableId('');
              }}
              placeholder="Nombre de profesor, club o particular"
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              RUT (opcional)
            </label>
            <input
              type="text"
              value={rut}
              onChange={(e) => setRut(e.target.value)}
              placeholder="12.345.678-9"
              className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Notas / Actividad
            </label>
            <input
              type="text"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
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
          <table className="w-full min-w-[720px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                {(
                  [
                    ['espacio', 'Espacio'],
                    ['fecha', 'Fecha'],
                    ['horario', 'Horario'],
                    ['solicitante', 'Solicitante'],
                    ['tipo_uso', 'Tipo de Uso'],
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
                {canManage && (
                  <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Acciones
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Cargando reservas...
                  </td>
                </tr>
              ) : sortedReservas.length === 0 ? (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    No hay reservas registradas.
                  </td>
                </tr>
              ) : (
                sortedReservas.map((r) => {
                  const esp = espacioMap.get(r.espacio_id);
                  return (
                    <tr key={r.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40 transition-colors">
                      <td className="px-5 py-3.5 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        <div>{r.espacio_nombre || esp?.nombre || `Espacio #${r.espacio_id}`}</div>
                        {r.notas && (
                          <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {r.notas}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.fecha}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.hora_inicio} – {r.hora_fin}
                      </td>
                      <td className="px-5 py-3.5 text-sm text-zinc-800 dark:text-zinc-200">
                        <div>{r.solicitante}</div>
                        {r.rut && (
                          <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                            {r.rut}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap capitalize">
                        {r.tipo_uso.replace(/_/g, ' ')}
                      </td>
                      <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border ${estadoBadgeClass(
                              r.estado
                            )}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            {r.estado || 'confirmada'}
                          </span>
                          {(r.llaves_entregadas || r.llaves_devueltas) && (
                            <div className="flex flex-wrap items-center gap-1">
                              {r.llaves_entregadas && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">
                                  Llaves entregadas
                                  {r.hora_entrega_llaves ? ` · ${r.hora_entrega_llaves}` : ''}
                                </span>
                              )}
                              {r.llaves_devueltas && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                                  Devueltas
                                  {r.hora_devolucion_llaves ? ` · ${r.hora_devolucion_llaves}` : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      {canManage && (
                        <td className="px-5 py-3.5 text-sm text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => abrirModalLlaves(r)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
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
                              <path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
                            </svg>
                            <span>Llaves / Obs.</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEliminar(r.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
                          >
                            Eliminar
                          </button>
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

      {/* Modal Control de Llaves y Observaciones */}
      {llavesModalReserva && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-llaves-title"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-lg p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="modal-llaves-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                >
                  Control de Llaves y Observaciones
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                  {llavesModalReserva.espacio_nombre ||
                    espacioMap.get(llavesModalReserva.espacio_id)?.nombre ||
                    `Espacio #${llavesModalReserva.espacio_id}`}{' '}
                  · {llavesModalReserva.fecha} ({llavesModalReserva.hora_inicio}–
                  {llavesModalReserva.hora_fin}) · {llavesModalReserva.solicitante}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLlavesModalReserva(null)}
                aria-label="Cerrar modal"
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

            <form onSubmit={handleGuardarLlaves} className="mt-5 space-y-4">
              {/* Inicio de actividad */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Inicio de actividad
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={llavesEntregadas}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setLlavesEntregadas(checked);
                        if (checked && !horaEntrega) {
                          setHoraEntrega(getCurrentHHMM());
                        }
                      }}
                      className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                    />
                    <span>Llaves entregadas</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="modal-hora-entrega"
                      className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Hora de entrega
                    </label>
                    <input
                      id="modal-hora-entrega"
                      type="time"
                      value={horaEntrega}
                      onChange={(e) => setHoraEntrega(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-obs-inicio"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                  >
                    Observaciones de inicio
                  </label>
                  <textarea
                    id="modal-obs-inicio"
                    rows={2}
                    maxLength={500}
                    value={obsInicio}
                    onChange={(e) => setObsInicio(e.target.value)}
                    placeholder="Estado de la sala, equipamiento entregado o notas al iniciar..."
                    className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              {/* Término de actividad */}
              <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-4 space-y-3">
                <div className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-300">
                  Término de actividad
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-900 dark:text-zinc-100 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={llavesDevueltas}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setLlavesDevueltas(checked);
                        if (checked && !horaDevolucion) {
                          setHoraDevolucion(getCurrentHHMM());
                        }
                      }}
                      className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                    />
                    <span>Llaves devueltas</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="modal-hora-devolucion"
                      className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Hora de devolución
                    </label>
                    <input
                      id="modal-hora-devolucion"
                      type="time"
                      value={horaDevolucion}
                      onChange={(e) => setHoraDevolucion(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-obs-termino"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                  >
                    Observaciones de término
                  </label>
                  <textarea
                    id="modal-obs-termino"
                    rows={2}
                    maxLength={500}
                    value={obsTermino}
                    onChange={(e) => setObsTermino(e.target.value)}
                    placeholder="Novedades al finalizar, estado de luces/equipos o cierre..."
                    className="w-full px-3 py-2 rounded-lg text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setLlavesModalReserva(null)}
                  className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingLlaves}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium disabled:opacity-50 transition cursor-pointer"
                >
                  {savingLlaves ? 'Guardando...' : 'Guardar Registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
