'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import {
  horaAMinutos,
  minutosAHora,
  obtenerFechaHoraChile,
  sumarMinutos,
} from '@/lib/chile-time';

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

const MIN_HORA_MINUTOS = 7 * 60; // 07:00
const MAX_HORA_MINUTOS = 22 * 60; // 22:00
const BLOQUE_MINUTOS = 30;

const ALL_TIME_SLOTS: string[] = Array.from(
  { length: (MAX_HORA_MINUTOS - MIN_HORA_MINUTOS) / BLOQUE_MINUTOS + 1 },
  (_, idx) => minutosAHora(MIN_HORA_MINUTOS + idx * BLOQUE_MINUTOS)
);

const START_TIME_SLOTS: string[] = ALL_TIME_SLOTS.slice(0, -1); // 07:00 .. 21:30

function sumarDiasYMD(ymd: string, dias: number): string {
  const [y, m, d] = ymd.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(Date.UTC(y, m - 1, d + dias));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getDefaultHoraFin(inicioHHMM: string): string {
  const plus60 = sumarMinutos(inicioHHMM, 60);
  if (horaAMinutos(plus60) <= MAX_HORA_MINUTOS && ALL_TIME_SLOTS.includes(plus60)) {
    return plus60;
  }
  const plus30 = sumarMinutos(inicioHHMM, 30);
  if (horaAMinutos(plus30) <= MAX_HORA_MINUTOS && ALL_TIME_SLOTS.includes(plus30)) {
    return plus30;
  }
  return '22:00';
}

function getNextAvailableStartSlot(minutosDelDia: number): string | null {
  const nextBoundary = (Math.floor(minutosDelDia / BLOQUE_MINUTOS) + 1) * BLOQUE_MINUTOS;
  const candidate = Math.max(MIN_HORA_MINUTOS, nextBoundary);
  if (candidate > MAX_HORA_MINUTOS - BLOQUE_MINUTOS) {
    return null;
  }
  return minutosAHora(candidate);
}

function getInitialSchedule(): { fecha: string; horaInicio: string; horaFin: string } {
  const nowChile = obtenerFechaHoraChile();
  const nextSlot = getNextAvailableStartSlot(nowChile.minutosDelDia);
  if (nextSlot) {
    return {
      fecha: nowChile.fecha,
      horaInicio: nextSlot,
      horaFin: getDefaultHoraFin(nextSlot),
    };
  }
  return {
    fecha: sumarDiasYMD(nowChile.fecha, 1),
    horaInicio: '07:00',
    horaFin: '08:00',
  };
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

  const [chileNow, setChileNow] = useState(() => obtenerFechaHoraChile());
  const fechaHoyChile = chileNow.fecha;

  // Form state
  const [initialSchedule] = useState(() => getInitialSchedule());
  const [espacioId, setEspacioId] = useState('');
  const [fecha, setFecha] = useState(initialSchedule.fecha);
  const [horaInicio, setHoraInicio] = useState(initialSchedule.horaInicio);
  const [horaFin, setHoraFin] = useState(initialSchedule.horaFin);
  const [selectedResponsableId, setSelectedResponsableId] = useState('');
  const [solicitante, setSolicitante] = useState(user.nombre || user.usuario);
  const [rut, setRut] = useState('');
  const [tipoUso, setTipoUso] = useState('entrenamiento');
  const [notas, setNotas] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Solicitud de insumos vinculada a la reserva (Ticketera)
  const [inventarioOptions, setInventarioOptions] = useState<
    Array<{ id: number; nombre: string; stock_disponible: number }>
  >([]);
  const [insumosReserva, setInsumosReserva] = useState<
    Array<{ item_id: number | null; item_nombre: string; cantidad_solicitada: number }>
  >([]);
  const [insumoSelectId, setInsumoSelectId] = useState('');
  const [insumoCustom, setInsumoCustom] = useState('');
  const [insumoQty, setInsumoQty] = useState(1);

  useEffect(() => {
    fetch('/api/inventario', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.items && Array.isArray(d.items)) {
          setInventarioOptions(
            d.items.map((it: { id: number; nombre: string; stock_disponible: number }) => ({
              id: Number(it.id),
              nombre: String(it.nombre),
              stock_disponible: Number(it.stock_disponible ?? 0),
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  // Table filter & sorting state
  const [mostrarCanceladas, setMostrarCanceladas] = useState(false);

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

  useEffect(() => {
    const syncChileTime = () => setChileNow(obtenerFechaHoraChile());
    const interval = setInterval(syncChileTime, 30000);
    window.addEventListener('focus', syncChileTime);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', syncChileTime);
    };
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
        const activos = result.espaciosList.filter((e) => e.activo !== 0);
        const candidatos = activos.length > 0 ? activos : result.espaciosList;
        if (candidatos.length > 0) {
          setEspacioId((prev) => {
            if (prev && candidatos.some((e) => String(e.id) === prev)) return prev;
            const voleibol = candidatos.find(
              (e) =>
                e.nombre.toLowerCase().includes('vól') ||
                e.nombre.toLowerCase().includes('vol') ||
                e.tipo === 'cancha_voleibol'
            );
            return String((voleibol ?? candidatos[0]).id);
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

  const activeEspacios = useMemo(() => {
    const activos = espacios.filter((e) => e.activo !== 0);
    return activos.length > 0 ? activos : espacios;
  }, [espacios]);

  const selectedEspacio = espacioId ? espacioMap.get(Number(espacioId)) : undefined;

  const horaInicioOptions = useMemo(() => {
    if (fecha < fechaHoyChile) return [];
    if (fecha === fechaHoyChile) {
      return START_TIME_SLOTS.filter((slot) => horaAMinutos(slot) > chileNow.minutosDelDia);
    }
    return START_TIME_SLOTS;
  }, [fecha, fechaHoyChile, chileNow.minutosDelDia]);

  const effectiveHoraInicio = useMemo(() => {
    if (horaInicioOptions.length === 0) return '';
    return horaInicioOptions.includes(horaInicio) ? horaInicio : horaInicioOptions[0];
  }, [horaInicio, horaInicioOptions]);

  const horaFinOptions = useMemo(() => {
    if (!effectiveHoraInicio) return [];
    const startMin = horaAMinutos(effectiveHoraInicio);
    return ALL_TIME_SLOTS.filter((slot) => horaAMinutos(slot) > startMin);
  }, [effectiveHoraInicio]);

  const effectiveHoraFin = useMemo(() => {
    if (horaFinOptions.length === 0) return '';
    return horaFinOptions.includes(horaFin)
      ? horaFin
      : getDefaultHoraFin(effectiveHoraInicio);
  }, [horaFin, horaFinOptions, effectiveHoraInicio]);

  const handleFechaChange = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    const nowChile = obtenerFechaHoraChile();
    setChileNow(nowChile);
    if (nuevaFecha < nowChile.fecha) {
      return;
    }
    const opciones =
      nuevaFecha === nowChile.fecha
        ? START_TIME_SLOTS.filter((slot) => horaAMinutos(slot) > nowChile.minutosDelDia)
        : START_TIME_SLOTS;
    if (opciones.length === 0) {
      setHoraInicio('');
      setHoraFin('');
      return;
    }
    if (!opciones.includes(horaInicio)) {
      const nextStart = opciones[0];
      setHoraInicio(nextStart);
      setHoraFin(getDefaultHoraFin(nextStart));
    } else if (!ALL_TIME_SLOTS.some((s) => s === horaFin && horaAMinutos(s) > horaAMinutos(horaInicio))) {
      setHoraFin(getDefaultHoraFin(horaInicio));
    }
  };

  const handleHoraInicioChange = (nuevoInicio: string) => {
    setHoraInicio(nuevoInicio);
    setHoraFin(getDefaultHoraFin(nuevoInicio));
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const canceladasCount = useMemo(
    () => reservas.filter((r) => r.estado === 'cancelada').length,
    [reservas]
  );

  const visibleReservas = useMemo(() => {
    return mostrarCanceladas
      ? reservas
      : reservas.filter((r) => r.estado !== 'cancelada');
  }, [reservas, mostrarCanceladas]);

  const sortedReservas = useMemo(() => {
    return [...visibleReservas].sort((a, b) => {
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
  }, [visibleReservas, sortKey, sortDir, espacioMap]);

  const handleReservar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!espacioId || !solicitante.trim()) return;

    const nowChile = obtenerFechaHoraChile();
    setChileNow(nowChile);

    if (!fecha || fecha < nowChile.fecha) {
      setFeedback({
        type: 'error',
        message: 'No es posible reservar en fechas anteriores a hoy (hora de Santiago de Chile).',
      });
      return;
    }

    if (!effectiveHoraInicio || !effectiveHoraFin) {
      setFeedback({
        type: 'error',
        message: 'No quedan bloques horarios disponibles para la fecha seleccionada.',
      });
      return;
    }

    if (fecha === nowChile.fecha && horaAMinutos(effectiveHoraInicio) <= nowChile.minutosDelDia) {
      setFeedback({
        type: 'error',
        message: 'No es posible reservar en un horario que ya pasó (hora de Santiago de Chile).',
      });
      return;
    }

    if (effectiveHoraInicio >= effectiveHoraFin) {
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
          hora_inicio: effectiveHoraInicio,
          hora_fin: effectiveHoraFin,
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
      // Si el usuario agregó insumos, crear ticket pendiente en la Ticketera
      let ticketMsg = '';
      if (insumosReserva.length > 0) {
        const espObj = espacios.find((e) => String(e.id) === String(espacioId));
        try {
          const tRes = await fetch('/api/tickets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              area_destino: 'inventario',
              titulo: `Insumos para ${espObj?.nombre || 'Sala'} (${fecha})`,
              reserva_espacio_id: data?.reserva?.id ?? data?.id ?? null,
              espacio_id: Number(espacioId) || null,
              espacio_nombre: espObj?.nombre || '',
              solicitante_nombre: solicitante.trim(),
              solicitante_rut: rut.trim(),
              fecha_actividad: fecha,
              hora_inicio: effectiveHoraInicio,
              hora_fin: effectiveHoraFin,
              observacion_solicitante: notas.trim(),
              items: insumosReserva,
            }),
          });
          if (tRes.ok) {
            const tData = await tRes.json().catch(() => ({}));
            ticketMsg = ` · Ticket ${tData?.ticket?.folio || ''} enviado a Inventario (Pendiente)`;
          }
        } catch {
          ticketMsg = ' (aviso: no se pudo enviar el ticket de insumos)';
        }
      }

      setNotas('');
      setRut('');
      setSelectedResponsableId('');
      setInsumosReserva([]);
      setFeedback({
        type: 'success',
        message: `Reserva registrada correctamente${ticketMsg}`,
      });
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
      setReservas((prev) =>
        prev.map((r) => (r.id === id ? { ...r, estado: 'cancelada' } : r))
      );
      setFeedback({
        type: 'success',
        message: 'Reserva cancelada y ocultada de la lista principal',
      });
      await cargarDatos();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al cancelar reserva' });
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
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/60">
              Capacidad máx.: {selectedEspacio.capacidad_default} personas
            </span>
          )}
        </div>

        <form onSubmit={handleReservar} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Espacio
            </label>
            <select
              required
              value={espacioId}
              onChange={(e) => setEspacioId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            >
              {activeEspacios.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.nombre} (Máx. {e.capacidad_default})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="reserva-fecha-input"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Fecha
            </label>
            <input
              id="reserva-fecha-input"
              name="fecha"
              type="date"
              required
              min={fechaHoyChile}
              value={fecha}
              onChange={(e) => handleFechaChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100"
            />
          </div>

          <div>
            <label
              htmlFor="reserva-hora-inicio-select"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Inicio (bloques 30m)
            </label>
            <select
              id="reserva-hora-inicio-select"
              name="hora_inicio"
              required
              disabled={horaInicioOptions.length === 0}
              value={effectiveHoraInicio}
              onChange={(e) => handleHoraInicioChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
            >
              {horaInicioOptions.length === 0 ? (
                <option value="">Sin bloques disponibles hoy</option>
              ) : (
                horaInicioOptions.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="reserva-hora-fin-select"
              className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
            >
              Fin (bloques 30m)
            </label>
            <select
              id="reserva-hora-fin-select"
              name="hora_fin"
              required
              disabled={horaFinOptions.length === 0}
              value={effectiveHoraFin}
              onChange={(e) => setHoraFin(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 disabled:opacity-50"
            >
              {horaFinOptions.length === 0 ? (
                <option value="">—</option>
              ) : (
                horaFinOptions.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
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
              className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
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
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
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
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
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
            <label className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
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

          {/* Solicitud de insumos / equipamiento adicional (Ticketera) */}
          <div className="sm:col-span-2 lg:col-span-6 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 p-3 space-y-2">
            <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Solicitar insumos o equipamiento adicional para esta reserva (envía ticket a Inventario)
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                value={insumoSelectId}
                onChange={(e) => {
                  setInsumoSelectId(e.target.value);
                  if (e.target.value) setInsumoCustom('');
                }}
                className="flex-1 min-w-[180px] px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
              >
                <option value="">-- Elegir del inventario --</option>
                {inventarioOptions.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.nombre} (Disp: {it.stock_disponible})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={insumoCustom}
                onChange={(e) => {
                  setInsumoCustom(e.target.value);
                  if (e.target.value) setInsumoSelectId('');
                }}
                placeholder="O escribir ej: Parlante, Alargador"
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
              />
              <input
                type="number"
                min={1}
                value={insumoQty}
                onChange={(e) => setInsumoQty(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 px-2.5 py-1.5 rounded-lg text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100"
              />
              <button
                type="button"
                onClick={() => {
                  if (insumoSelectId) {
                    const found = inventarioOptions.find((i) => i.id === Number(insumoSelectId));
                    if (!found) return;
                    setInsumosReserva((prev) => [
                      ...prev,
                      { item_id: found.id, item_nombre: found.nombre, cantidad_solicitada: Math.max(1, insumoQty) },
                    ]);
                    setInsumoSelectId('');
                    setInsumoQty(1);
                  } else if (insumoCustom.trim()) {
                    setInsumosReserva((prev) => [
                      ...prev,
                      { item_id: null, item_nombre: insumoCustom.trim(), cantidad_solicitada: Math.max(1, insumoQty) },
                    ]);
                    setInsumoCustom('');
                    setInsumoQty(1);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 dark:bg-zinc-700 text-white text-xs font-medium hover:bg-zinc-700 dark:hover:bg-zinc-600 cursor-pointer"
              >
                + Agregar insumo
              </button>
            </div>
            {insumosReserva.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {insumosReserva.map((it, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 px-2.5 py-0.5 text-xs text-emerald-800 dark:text-emerald-200"
                  >
                    <strong className="tabular-nums">{it.cantidad_solicitada}×</strong> {it.item_nombre}
                    <button
                      type="button"
                      onClick={() => setInsumosReserva((prev) => prev.filter((_, i) => i !== idx))}
                      className="hover:text-rose-500 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting || !effectiveHoraInicio || !effectiveHoraFin}
              className="w-full px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer"
            >
              {submitting ? 'Reservando...' : 'Reservar'}
            </button>
          </div>
        </form>
      </div>

      {/* Sortable Bookings Table */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Reservas Programadas
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {sortedReservas.length} {sortedReservas.length === 1 ? 'reserva' : 'reservas'} · Haz clic en los encabezados para ordenar
            </p>
          </div>

          <label className="inline-flex items-center gap-2 self-start sm:self-auto px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={mostrarCanceladas}
              onChange={(e) => setMostrarCanceladas(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 cursor-pointer"
            />
            <span>Mostrar canceladas</span>
            {canceladasCount > 0 && (
              <span className="px-1.5 py-1 rounded bg-zinc-200/80 dark:bg-zinc-800 text-xs font-semibold tabular-nums text-zinc-600 dark:text-zinc-400">
                {canceladasCount}
              </span>
            )}
          </label>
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
                  <th key={key} className="px-5 py-3 text-left text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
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
                  <th className="px-5 py-3 text-right text-xs font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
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
                      <td className="px-5 py-3 text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        <div>{r.espacio_nombre || esp?.nombre || `Espacio #${r.espacio_id}`}</div>
                        {r.notas && (
                          <div className="text-xs font-normal text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {r.notas}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.fecha}
                      </td>
                      <td className="px-5 py-3 text-sm font-mono tabular-nums text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                        {r.hora_inicio} – {r.hora_fin}
                      </td>
                      <td className="px-5 py-3 text-sm text-zinc-800 dark:text-zinc-200">
                        <div>{r.solicitante}</div>
                        {r.rut && (
                          <div className="text-xs font-mono text-zinc-500 dark:text-zinc-400">
                            {r.rut}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3 text-xs font-medium text-zinc-700 dark:text-zinc-300 whitespace-nowrap capitalize">
                        {r.tipo_uso.replace(/_/g, ' ')}
                      </td>
                      <td className="px-5 py-3 text-sm whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-2 px-2 py-1 rounded-md text-xs font-medium uppercase tracking-wider border ${estadoBadgeClass(
                              r.estado
                            )}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-current" />
                            {r.estado || 'confirmada'}
                          </span>
                          {(r.llaves_entregadas || r.llaves_devueltas) && (
                            <div className="flex flex-wrap items-center gap-1">
                              {r.llaves_entregadas && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60">
                                  Llaves entregadas
                                  {r.hora_entrega_llaves ? ` · ${r.hora_entrega_llaves}` : ''}
                                </span>
                              )}
                              {r.llaves_devueltas && (
                                <span className="inline-flex items-center gap-1 px-1.5 py-1 rounded-md text-[10px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
                                  Devueltas
                                  {r.hora_devolucion_llaves ? ` · ${r.hora_devolucion_llaves}` : ''}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </td>
                      {canManage && (
                        <td className="px-5 py-3 text-sm text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => abrirModalLlaves(r)}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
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
                            className="px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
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
                          setHoraEntrega(obtenerFechaHoraChile().hora);
                        }
                      }}
                      className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                    />
                    <span>Llaves entregadas</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="modal-hora-entrega"
                      className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Hora de entrega
                    </label>
                    <input
                      id="modal-hora-entrega"
                      type="time"
                      value={horaEntrega}
                      onChange={(e) => setHoraEntrega(e.target.value)}
                      className="px-3 py-1.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-obs-inicio"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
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
                          setHoraDevolucion(obtenerFechaHoraChile().hora);
                        }
                      }}
                      className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                    />
                    <span>Llaves devueltas</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="modal-hora-devolucion"
                      className="text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Hora de devolución
                    </label>
                    <input
                      id="modal-hora-devolucion"
                      type="time"
                      value={horaDevolucion}
                      onChange={(e) => setHoraDevolucion(e.target.value)}
                      className="px-3 py-1.5 rounded-lg text-sm font-mono tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="modal-obs-termino"
                    className="block text-xs font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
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
