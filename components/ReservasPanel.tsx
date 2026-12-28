'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import { horaAMinutos, obtenerFechaHoraChile } from '@/lib/chile-time';
import {
  validarCorreoElectronico,
  validarRutChileno,
  validarTelefonoChilenoPersonal,
} from '@/lib/validaciones-cl';
import ReservaFormCard from './reservas/ReservaFormCard';
import {
  ReservaInsumosModal,
  ReservaLlavesModal,
  TipoUsoModal,
} from './reservas/ReservaModals';
import ReservasTable from './reservas/ReservasTable';
import {
  ALL_TIME_SLOTS,
  dedupeTiposUso,
  DEFAULT_TIPO_USO_OPTIONS,
  getDefaultHoraFin,
  getInitialSchedule,
  normalizeEstadoOperativo,
  rangosProgramados,
  START_TIME_SLOTS,
  sumarDiasYMD,
  sumarMesesClamped,
  type Espacio,
  type FeedbackState,
  type InsumoReservaItem,
  type InventarioOption,
  type PrioridadInsumos,
  type ReservaEspacio,
  type ResponsableOption,
  type SolicitanteTipo,
  type SortKey,
  type TipoUsoOption,
} from './reservas/reservas-types';

interface ReservasPanelProps {
  user: AuthUser;
  canEdit?: boolean;
}

function readOptionalText(record: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string') return value;
  }
  return null;
}

export default function ReservasPanel({ user, canEdit }: ReservasPanelProps) {
  const canManage = canEdit ?? (user.rol === 'administrador' || user.rol === 'digitador');

  const [espacios, setEspacios] = useState<Espacio[]>([]);
  const [reservas, setReservas] = useState<ReservaEspacio[]>([]);
  const [responsables, setResponsables] = useState<ResponsableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  const [chileNow, setChileNow] = useState(() => obtenerFechaHoraChile());
  const fechaHoyChile = chileNow.fecha;

  // Form state
  const [initialSchedule] = useState(() => getInitialSchedule());
  const [espacioId, setEspacioId] = useState('');
  const [fecha, setFecha] = useState(initialSchedule.fecha);
  const [horaInicio, setHoraInicio] = useState(initialSchedule.horaInicio);
  const [horaFin, setHoraFin] = useState(initialSchedule.horaFin);
  const [selectedResponsableId, setSelectedResponsableId] = useState('');
  const [responsableSearch, setResponsableSearch] = useState('');
  const [solicitanteTipo, setSolicitanteTipo] = useState<SolicitanteTipo>('interno');
  const [solicitante, setSolicitante] = useState('');
  const [rut, setRut] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [tipoUso, setTipoUso] = useState('entrenamiento');
  const [tipoUsoCatalogo, setTipoUsoCatalogo] = useState<TipoUsoOption[]>(() =>
    dedupeTiposUso(DEFAULT_TIPO_USO_OPTIONS)
  );
  const [tipoUsoModal, setTipoUsoModal] = useState(false);
  const [nuevoTipoUso, setNuevoTipoUso] = useState('');
  const [savingTipoUso, setSavingTipoUso] = useState(false);
  const [notas, setNotas] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Solicitud de insumos vinculada a la reserva (Ticketera)
  const [inventarioOptions, setInventarioOptions] = useState<InventarioOption[]>([]);
  const [insumosReserva, setInsumosReserva] = useState<InsumoReservaItem[]>([]);
  const [mostrarModalInsumos, setMostrarModalInsumos] = useState(false);
  const [solicitudInsumosActiva, setSolicitudInsumosActiva] = useState(false);
  const [solicitudId, setSolicitudId] = useState('');
  const [prioridadInsumos, setPrioridadInsumos] = useState<PrioridadInsumos>('normal');
  const [tituloInsumos, setTituloInsumos] = useState('');
  const [notasInsumos, setNotasInsumos] = useState('');

  // Table filter & sorting state
  const [mostrarCanceladas, setMostrarCanceladas] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('fecha');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  // Llaves / Observaciones modal state
  const [llavesModalReserva, setLlavesModalReserva] = useState<ReservaEspacio | null>(null);
  const [llavesEntregadas, setLlavesEntregadas] = useState(false);
  const [horaEntrega, setHoraEntrega] = useState('');
  const [obsInicio, setObsInicio] = useState('');
  const [llavesDevueltas, setLlavesDevueltas] = useState(false);
  const [horaDevolucion, setHoraDevolucion] = useState('');
  const [obsFin, setObsFin] = useState('');
  const [savingLlaves, setSavingLlaves] = useState(false);

  useEffect(() => {
    fetch('/api/tipos-uso-reserva', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (Array.isArray(d?.tipos)) {
          const fromApi = d.tipos.map((t: { nombre: string }) => ({
            value: String(t.nombre ?? ''),
            label: String(t.nombre ?? ''),
          }));
          setTipoUsoCatalogo(dedupeTiposUso([...DEFAULT_TIPO_USO_OPTIONS, ...fromApi]));
        }
      })
      .catch(() => {});
  }, []);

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
          estado_operativo: normalizeEstadoOperativo(e.estado_operativo),
          motivo_estado:
            typeof e.motivo_estado === 'string' && e.motivo_estado.trim()
              ? e.motivo_estado.trim()
              : null,
          programacion_actividades:
            typeof e.programacion_actividades === 'string' ? e.programacion_actividades : '[]',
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
          notas:
            typeof r.notas === 'string' ? r.notas : typeof r.motivo === 'string' ? r.motivo : null,
          llaves_entregadas: Boolean(r.llaves_entregadas ?? r.llavesEntregadas),
          hora_entrega_llaves: readOptionalText(r, [
            'hora_entrega_llaves',
            'horaEntregaLlaves',
            'hora_entrega',
          ]),
          obs_inicio: readOptionalText(r, ['obs_inicio', 'observaciones_inicio', 'obsInicio']),
          llaves_devueltas: Boolean(r.llaves_devueltas ?? r.llavesDevueltas),
          hora_devolucion_llaves: readOptionalText(r, [
            'hora_devolucion_llaves',
            'horaDevolucionLlaves',
            'hora_devolucion',
          ]),
          obs_fin: readOptionalText(r, [
            'obs_fin',
            'obs_termino',
            'observaciones_termino',
            'obsTermino',
          ]),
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
              telefono: typeof item.telefono === 'string' ? item.telefono : '',
              correo: typeof item.correo === 'string' ? item.correo : '',
              activo:
                item.activo === undefined
                  ? 1
                  : item.activo === true || item.activo === 1 || item.activo === '1'
                  ? 1
                  : 0,
            }))
            .filter(
              (r) => r.activo !== 0 && r.nombre && ['profesor', 'encargado_area'].includes(r.tipo)
            );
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
        const operativos = candidatos.filter(
          (e) => (e.estado_operativo ?? 'operativo') === 'operativo'
        );
        const poolPreferido = operativos.length > 0 ? operativos : candidatos;

        if (poolPreferido.length > 0) {
          setEspacioId((prev) => {
            if (
              prev &&
              operativos.some((e) => String(e.id) === prev)
            ) {
              return prev;
            }
            if (
              prev &&
              operativos.length === 0 &&
              candidatos.some((e) => String(e.id) === prev)
            ) {
              return prev;
            }
            const voleibol = poolPreferido.find(
              (e) =>
                e.nombre.toLowerCase().includes('vól') ||
                e.nombre.toLowerCase().includes('vol') ||
                e.tipo === 'cancha_voleibol'
            );
            return String((voleibol ?? poolPreferido[0]).id);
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
  const fechaMinima = sumarDiasYMD(fechaHoyChile, 1);
  const fechaMaxima = sumarMesesClamped(fechaHoyChile, 1);

  const horariosFecha = useMemo(
    () => rangosProgramados(selectedEspacio, fecha),
    [selectedEspacio, fecha]
  );

  const horaInicioOptions = useMemo(() => {
    return START_TIME_SLOTS.filter((slot) =>
      horariosFecha.some(
        (r) =>
          horaAMinutos(slot) >= horaAMinutos(r.inicio) &&
          horaAMinutos(slot) < horaAMinutos(r.fin)
      )
    );
  }, [horariosFecha]);

  const effectiveHoraInicio = useMemo(() => {
    if (horaInicioOptions.length === 0) return '';
    return horaInicioOptions.includes(horaInicio) ? horaInicio : horaInicioOptions[0];
  }, [horaInicio, horaInicioOptions]);

  const horaFinOptions = useMemo(() => {
    if (!effectiveHoraInicio) return [];
    const startMin = horaAMinutos(effectiveHoraInicio);
    const rangos = [...horariosFecha]
      .filter((r) => horaAMinutos(r.fin) > horaAMinutos(r.inicio))
      .sort((a, b) => horaAMinutos(a.inicio) - horaAMinutos(b.inicio));
    const primero = rangos.find(
      (r) => startMin >= horaAMinutos(r.inicio) && startMin < horaAMinutos(r.fin)
    );
    if (!primero) return [];
    let finContinuo = horaAMinutos(primero.fin);
    for (const rango of rangos) {
      const inicio = horaAMinutos(rango.inicio);
      const fin = horaAMinutos(rango.fin);
      if (inicio <= finContinuo && fin > finContinuo) finContinuo = fin;
    }
    return ALL_TIME_SLOTS.filter(
      (slot) => horaAMinutos(slot) > startMin && horaAMinutos(slot) <= finContinuo
    );
  }, [effectiveHoraInicio, horariosFecha]);

  const effectiveHoraFin = useMemo(() => {
    if (horaFinOptions.length === 0) return '';
    return horaFinOptions.includes(horaFin) ? horaFin : horaFinOptions[0];
  }, [horaFin, horaFinOptions]);

  const handleFechaChange = (nuevaFecha: string) => {
    setFecha(nuevaFecha);
    const nowChile = obtenerFechaHoraChile();
    setChileNow(nowChile);
    if (
      nuevaFecha < sumarDiasYMD(nowChile.fecha, 1) ||
      nuevaFecha > sumarMesesClamped(nowChile.fecha, 1)
    ) {
      return;
    }
    const opciones = START_TIME_SLOTS.filter((slot) =>
      rangosProgramados(selectedEspacio, nuevaFecha).some(
        (r) =>
          horaAMinutos(slot) >= horaAMinutos(r.inicio) &&
          horaAMinutos(slot) < horaAMinutos(r.fin)
      )
    );
    if (opciones.length === 0) {
      setHoraInicio('');
      setHoraFin('');
      return;
    }
    if (!opciones.includes(horaInicio)) {
      const nextStart = opciones[0];
      setHoraInicio(nextStart);
      setHoraFin(getDefaultHoraFin(nextStart));
    } else if (
      !ALL_TIME_SLOTS.some((s) => s === horaFin && horaAMinutos(s) > horaAMinutos(horaInicio))
    ) {
      setHoraFin(getDefaultHoraFin(horaInicio));
    }
  };

  const handleHoraInicioChange = (nuevoInicio: string) => {
    setHoraInicio(nuevoInicio);
    setHoraFin(getDefaultHoraFin(nuevoInicio));
  };

  const handleChangeSolicitanteTipo = (nextTipo: SolicitanteTipo) => {
    if (nextTipo === solicitanteTipo) return;
    setSolicitanteTipo(nextTipo);
    setSolicitante('');
    setRut('');
    setTelefono('');
    setCorreo('');
    setSelectedResponsableId('');
    setResponsableSearch('');
  };

  const handleSelectResponsable = (respId: string) => {
    setSelectedResponsableId(respId);
    const found = responsables.find((r) => String(r.id) === respId);
    setResponsableSearch(found?.nombre ?? '');
    if (!respId || !found) return;
    setSolicitante(found.nombre);
    setRut(found.rut ?? '');
    setTelefono(found.telefono ?? '');
    setCorreo(found.correo ?? '');
  };

  const handleCrearTipoUso = async (event: React.FormEvent) => {
    event.preventDefault();
    const nombre = nuevoTipoUso.trim();
    if (!nombre || savingTipoUso) return;
    if (nombre.length > 60) {
      setFeedback({ type: 'error', message: 'El tipo de uso admite hasta 60 caracteres.' });
      return;
    }
    setSavingTipoUso(true);
    try {
      const response = await fetch('/api/tipos-uso-reserva', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFeedback({ type: 'error', message: data.error || 'No se pudo guardar el tipo de uso.' });
        return;
      }
      const saved = String(data.tipo?.nombre ?? nombre);
      setTipoUsoCatalogo((current) => dedupeTiposUso([...current, { value: saved, label: saved }]));
      setTipoUso(saved);
      setNuevoTipoUso('');
      setTipoUsoModal(false);
    } catch {
      setFeedback({ type: 'error', message: 'No se pudo guardar el tipo de uso.' });
    } finally {
      setSavingTipoUso(false);
    }
  };

  const handleReservar = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!espacioId) {
      setFeedback({ type: 'error', message: 'Selecciona un espacio operativo para reservar.' });
      return;
    }

    if ((selectedEspacio?.estado_operativo ?? 'operativo') !== 'operativo') {
      setFeedback({
        type: 'error',
        message: 'El espacio seleccionado no está operativo para nuevas reservas.',
      });
      return;
    }

    const nowChile = obtenerFechaHoraChile();
    setChileNow(nowChile);

    const fechaMaximaPermitida = sumarMesesClamped(nowChile.fecha, 1);
    if (!fecha || fecha < sumarDiasYMD(nowChile.fecha, 1) || fecha > fechaMaximaPermitida) {
      setFeedback({
        type: 'error',
        message: 'Selecciona una fecha desde mañana y hasta un mes después.',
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

    if (effectiveHoraInicio >= effectiveHoraFin) {
      setFeedback({
        type: 'error',
        message: 'La hora de inicio debe ser anterior a la hora de fin.',
      });
      return;
    }

    if (solicitanteTipo === 'interno' && !selectedResponsableId) {
      setFeedback({ type: 'error', message: 'Selecciona un funcionario o responsable interno.' });
      return;
    }

    let rutExterno = rut.trim();
    let telefonoExterno = telefono.trim();
    const correoExterno = correo.trim();

    if (solicitanteTipo === 'externo') {
      if (solicitante.trim().split(/\s+/).filter(Boolean).length < 2) {
        setFeedback({
          type: 'error',
          message: 'Ingresa el nombre completo (nombre y apellido) del solicitante externo.',
        });
        return;
      }
      if (!rutExterno || !telefonoExterno || !correoExterno) {
        setFeedback({
          type: 'error',
          message: 'Completa RUT, teléfono y correo del solicitante externo.',
        });
        return;
      }

      const resRut = validarRutChileno(rutExterno);
      if (!resRut.valido) {
        setFeedback({
          type: 'error',
          message: resRut.error || 'RUT chileno inválido.',
        });
        return;
      }
      rutExterno = resRut.formateado;
      setRut(rutExterno);

      const resTelefono = validarTelefonoChilenoPersonal(telefonoExterno);
      if (!resTelefono.valido) {
        setFeedback({
          type: 'error',
          message: resTelefono.error || 'Teléfono chileno personal inválido.',
        });
        return;
      }
      telefonoExterno = resTelefono.normalizado;
      setTelefono(telefonoExterno);

      const resCorreo = validarCorreoElectronico(correoExterno);
      if (!resCorreo.valido) {
        setFeedback({
          type: 'error',
          message: resCorreo.error || 'Correo electrónico inválido.',
        });
        return;
      }
    }

    if (solicitudInsumosActiva && insumosReserva.length === 0 && !notasInsumos.trim()) {
      setFeedback({
        type: 'error',
        message: 'Agrega un insumo del catálogo o describe en notas el insumo que necesitas.',
      });
      setMostrarModalInsumos(true);
      return;
    }

    setSubmitting(true);
    try {
      const selected = responsables.find((item) => String(item.id) === selectedResponsableId);
      const espObj = espacios.find((item) => String(item.id) === String(espacioId));
      const tituloSugerido = `Insumos ${espObj?.nombre || 'espacio'} · ${fecha} ${effectiveHoraInicio}-${effectiveHoraFin}`;
      const requestId = solicitudId || crypto.randomUUID();
      setSolicitudId(requestId);

      const res = await fetch('/api/reservas-espacios', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_id: Number(espacioId),
          fecha,
          hora_inicio: effectiveHoraInicio,
          hora_fin: effectiveHoraFin,
          solicitud_id: requestId,
          solicitante_tipo: solicitanteTipo,
          responsable_id: solicitanteTipo === 'interno' ? Number(selectedResponsableId) : null,
          solicitante: solicitanteTipo === 'interno' ? selected?.nombre ?? '' : solicitante.trim(),
          rut: solicitanteTipo === 'interno' ? selected?.rut ?? '' : rutExterno,
          telefono: solicitanteTipo === 'interno' ? selected?.telefono ?? '' : telefonoExterno,
          correo: solicitanteTipo === 'interno' ? selected?.correo ?? '' : correoExterno,
          tipo_uso: tipoUso,
          estado: 'confirmada',
          notas: notas.trim() || null,
          ...(solicitudInsumosActiva
            ? {
                solicitud_insumos: {
                  prioridad: prioridadInsumos,
                  titulo: tituloInsumos.trim() || tituloSugerido,
                  items: insumosReserva,
                  notas: notasInsumos.trim(),
                },
              }
            : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 409 && String(data.error ?? '').includes('identificador ya se usó')) {
          setSolicitudId('');
        }
        setFeedback({
          type: 'error',
          message:
            res.status === 409
              ? data.error || 'Conflicto de horario: el espacio ya está reservado en ese bloque.'
              : data.error || 'No se pudo registrar la reserva',
        });
        return;
      }

      const ticketMsg = data?.ticket?.folio
        ? ` · Ticket ${data.ticket.folio} enviado a Inventario (pendiente de confirmación)`
        : '';

      setNotas('');
      setSolicitante('');
      setRut('');
      setTelefono('');
      setCorreo('');
      setSelectedResponsableId('');
      setResponsableSearch('');
      setInsumosReserva([]);
      setNotasInsumos('');
      setTituloInsumos('');
      setMostrarModalInsumos(false);
      setSolicitudInsumosActiva(false);
      setSolicitudId('');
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

  const abrirModalLlaves = (r: ReservaEspacio) => {
    setLlavesModalReserva(r);
    setLlavesEntregadas(Boolean(r.llaves_entregadas));
    setHoraEntrega(r.hora_entrega_llaves ?? '');
    setObsInicio(r.obs_inicio ?? '');
    setLlavesDevueltas(Boolean(r.llaves_devueltas));
    setHoraDevolucion(r.hora_devolucion_llaves ?? '');
    setObsFin(r.obs_fin ?? '');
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
          obs_fin: obsFin.trim() || null,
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

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const stats = useMemo(() => {
    let activas = 0;
    let pendientes = 0;
    let canceladas = 0;
    for (const r of reservas) {
      if (r.estado === 'cancelada') canceladas += 1;
      else if (r.estado === 'pendiente') pendientes += 1;
      else activas += 1;
    }
    return { activas, pendientes, canceladas };
  }, [reservas]);

  const visibleReservas = useMemo(() => {
    return mostrarCanceladas ? reservas : reservas.filter((r) => r.estado !== 'cancelada');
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

  return (
    <div className="space-y-6">
      {/* Tarjeta de cabecera estándar */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600/10 dark:bg-emerald-500/15 border border-emerald-600/20 dark:border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M8 2v4" />
                <path d="M16 2v4" />
                <rect width="18" height="18" x="3" y="4" rx="2" />
                <path d="M3 10h18" />
                <path d="m9 16 2 2 4-4" />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Reservar Espacios
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 mt-0.5">
                Programa bloques de uso para espacios operativos, vincula responsables o solicitantes externos y registra entrega de llaves.
              </p>
            </div>
          </div>

          <div
            aria-label="Resumen de reservas"
            className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0"
          >
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Activas
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                {stats.activas}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-amber-700 dark:text-amber-400">
                Pendientes
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                {stats.pendientes}
              </div>
            </div>
            <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-3 py-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Canceladas
              </div>
              <div className="mt-0.5 text-base font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {stats.canceladas}
              </div>
            </div>
          </div>
        </div>
      </div>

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

      {canManage ? (
        <ReservaFormCard
          canEdit={canManage}
          activeEspacios={activeEspacios}
          selectedEspacio={selectedEspacio}
          espacioId={espacioId}
          onChangeEspacioId={setEspacioId}
          fecha={fecha}
          fechaMinima={fechaMinima}
          fechaMaxima={fechaMaxima}
          onChangeFecha={handleFechaChange}
          horaInicioOptions={horaInicioOptions}
          effectiveHoraInicio={effectiveHoraInicio}
          onChangeHoraInicio={handleHoraInicioChange}
          horaFinOptions={horaFinOptions}
          effectiveHoraFin={effectiveHoraFin}
          onChangeHoraFin={setHoraFin}
          tipoUso={tipoUso}
          tipoUsoCatalogo={tipoUsoCatalogo}
          onSelectTipoUso={setTipoUso}
          onOpenTipoUsoModal={() => setTipoUsoModal(true)}
          solicitanteTipo={solicitanteTipo}
          onChangeSolicitanteTipo={handleChangeSolicitanteTipo}
          responsables={responsables}
          selectedResponsableId={selectedResponsableId}
          responsableSearch={responsableSearch}
          onChangeResponsableSearch={(value) => {
            setResponsableSearch(value);
            setSelectedResponsableId('');
          }}
          onSelectResponsable={handleSelectResponsable}
          solicitante={solicitante}
          onChangeSolicitante={setSolicitante}
          rut={rut}
          onChangeRut={setRut}
          telefono={telefono}
          onChangeTelefono={setTelefono}
          correo={correo}
          onChangeCorreo={setCorreo}
          notas={notas}
          onChangeNotas={setNotas}
          solicitudInsumosActiva={solicitudInsumosActiva}
          insumosReserva={insumosReserva}
          notasInsumos={notasInsumos}
          prioridadInsumos={prioridadInsumos}
          onOpenInsumosModal={() => {
            setSolicitudInsumosActiva(true);
            setMostrarModalInsumos(true);
            const espNombre = selectedEspacio?.nombre || 'espacio';
            setTituloInsumos((prev) =>
              prev.trim()
                ? prev
                : `Insumos ${espNombre} · ${fecha} ${effectiveHoraInicio}-${effectiveHoraFin}`
            );
          }}
          submitting={submitting}
          onSubmit={handleReservar}
        />
      ) : (
        <div
          role="status"
          className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400"
        >
          Modo consulta: tu rol permite revisar las reservas programadas, sin crear ni modificar registros.
        </div>
      )}

      <ReservasTable
        loading={loading}
        sortedReservas={sortedReservas}
        espacioMap={espacioMap}
        canManage={canManage}
        mostrarCanceladas={mostrarCanceladas}
        canceladasCount={stats.canceladas}
        onToggleMostrarCanceladas={setMostrarCanceladas}
        sortKey={sortKey}
        sortDir={sortDir}
        onToggleSort={toggleSort}
        onOpenLlaves={abrirModalLlaves}
        onEliminar={handleEliminar}
      />

      {/* Modales renderizados fuera del <form> principal */}
      <ReservaInsumosModal
        open={mostrarModalInsumos}
        espacioNombre={selectedEspacio?.nombre || ''}
        fecha={fecha}
        horaInicio={effectiveHoraInicio}
        horaFin={effectiveHoraFin}
        tituloInsumos={tituloInsumos}
        onChangeTitulo={setTituloInsumos}
        prioridadInsumos={prioridadInsumos}
        onChangePrioridad={setPrioridadInsumos}
        inventarioOptions={inventarioOptions}
        insumosReserva={insumosReserva}
        onAddInsumo={(item) =>
          setInsumosReserva((prev) => {
            if (item.item_id === null) {
              return [...prev, item];
            }
            const invOption = inventarioOptions.find((opt) => opt.id === item.item_id);
            const maxStock = invOption ? Math.max(0, invOption.stock_disponible) : null;
            const existingIndex = prev.findIndex((el) => el.item_id === item.item_id);
            if (existingIndex !== -1) {
              const existing = prev[existingIndex];
              const nextQty =
                maxStock !== null
                  ? Math.min(existing.cantidad_solicitada + item.cantidad_solicitada, maxStock)
                  : existing.cantidad_solicitada + item.cantidad_solicitada;
              return prev.map((el, idx) =>
                idx === existingIndex ? { ...el, cantidad_solicitada: nextQty } : el
              );
            }
            const nextQty =
              maxStock !== null
                ? Math.min(item.cantidad_solicitada, maxStock)
                : item.cantidad_solicitada;
            if (nextQty <= 0) return prev;
            return [...prev, { ...item, cantidad_solicitada: nextQty }];
          })
        }
        onRemoveInsumo={(index) =>
          setInsumosReserva((prev) => prev.filter((_, i) => i !== index))
        }
        notasInsumos={notasInsumos}
        onChangeNotas={setNotasInsumos}
        onClose={() => setMostrarModalInsumos(false)}
        onCancelSolicitud={() => {
          setSolicitudInsumosActiva(false);
          setMostrarModalInsumos(false);
          setInsumosReserva([]);
          setNotasInsumos('');
          setTituloInsumos('');
        }}
      />

      <TipoUsoModal
        open={tipoUsoModal}
        nuevoTipoUso={nuevoTipoUso}
        onChangeNuevoTipoUso={setNuevoTipoUso}
        saving={savingTipoUso}
        onClose={() => setTipoUsoModal(false)}
        onSubmit={handleCrearTipoUso}
      />

      <ReservaLlavesModal
        reserva={llavesModalReserva}
        espacioMap={espacioMap}
        llavesEntregadas={llavesEntregadas}
        onChangeLlavesEntregadas={setLlavesEntregadas}
        horaEntrega={horaEntrega}
        onChangeHoraEntrega={setHoraEntrega}
        obsInicio={obsInicio}
        onChangeObsInicio={setObsInicio}
        llavesDevueltas={llavesDevueltas}
        onChangeLlavesDevueltas={setLlavesDevueltas}
        horaDevolucion={horaDevolucion}
        onChangeHoraDevolucion={setHoraDevolucion}
        obsFin={obsFin}
        onChangeObsFin={setObsFin}
        saving={savingLlaves}
        onClose={() => setLlavesModalReserva(null)}
        onSubmit={handleGuardarLlaves}
      />
    </div>
  );
}
