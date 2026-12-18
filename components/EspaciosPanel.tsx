'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';

type TipoEspacio = 'gimnasio' | 'sala_maquinas' | 'cancha_voleibol' | 'otro';
type EstadoOperativo = 'operativo' | 'en_mantenimiento' | 'fuera_de_servicio';
type FiltroEstado = 'todos' | 'activos' | 'inactivos';
type DiaSemanaCode = 'L' | 'M' | 'X' | 'J' | 'V' | 'S' | 'D';
type TipoFrecuenciaActividad = 'continuada' | 'aleatoria';

interface ActividadHorarioRango {
  inicio: string;
  fin: string;
}

interface ActividadFechaAleatoria {
  fecha: string;
  inicio: string;
  fin: string;
}

interface ActividadProgramada {
  nombre: string;
  tipo_frecuencia: TipoFrecuenciaActividad;
  dias: DiaSemanaCode[];
  horarios: ActividadHorarioRango[];
  fechas_aleatorias: ActividadFechaAleatoria[];
}

interface EspacioItem {
  id: number;
  nombre: string;
  tipo: TipoEspacio;
  capacidad_default: number;
  descripcion: string;
  activo: number;
  created_at: string | null;
  nivel_piso?: string;
  estado_operativo?: EstadoOperativo;
  motivo_estado?: string;
  es_multiproposito?: number;
  actividades_permitidas?: string;
  aplica_colacion?: number;
  colacion_inicio?: string;
  colacion_fin?: string;
  programacion_actividades?: string;
}

interface EspaciosPanelProps {
  canEdit?: boolean;
  mode?: 'list' | 'create';
}

const TIPO_OPTIONS: { value: TipoEspacio; label: string }[] = [
  { value: 'gimnasio', label: 'Gimnasio' },
  { value: 'sala_maquinas', label: 'Sala de Máquinas' },
  { value: 'cancha_voleibol', label: 'Cancha de Vóleibol' },
  { value: 'otro', label: 'Otro' },
];

const TIPO_META: Record<TipoEspacio, { label: string; badgeClass: string }> = {
  gimnasio: {
    label: 'Gimnasio',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  sala_maquinas: {
    label: 'Sala de Máquinas',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
  cancha_voleibol: {
    label: 'Cancha de Vóleibol',
    badgeClass:
      'bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border-zinc-300 dark:border-zinc-700',
  },
  otro: {
    label: 'Otro',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
};

const ESTADO_OPERATIVO_OPTIONS: { value: EstadoOperativo; label: string }[] = [
  { value: 'operativo', label: 'Operativo' },
  { value: 'en_mantenimiento', label: 'En Mantención' },
  { value: 'fuera_de_servicio', label: 'Fuera de Servicio' },
];

const ESTADO_OPERATIVO_META: Record<
  EstadoOperativo,
  { label: string; badgeClass: string; dotClass: string }
> = {
  operativo: {
    label: 'Operativo',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
    dotClass: 'bg-emerald-500',
  },
  en_mantenimiento: {
    label: 'En Mantención',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
    dotClass: 'bg-amber-500',
  },
  fuera_de_servicio: {
    label: 'Fuera de Servicio',
    badgeClass:
      'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60',
    dotClass: 'bg-red-500',
  },
};

const DIAS_SEMANA: { code: DiaSemanaCode; short: string; label: string }[] = [
  { code: 'L', short: 'Lun', label: 'Lunes' },
  { code: 'M', short: 'Mar', label: 'Martes' },
  { code: 'X', short: 'Mié', label: 'Miércoles' },
  { code: 'J', short: 'Jue', label: 'Jueves' },
  { code: 'V', short: 'Vie', label: 'Viernes' },
  { code: 'S', short: 'Sáb', label: 'Sábado' },
  { code: 'D', short: 'Dom', label: 'Domingo' },
];

const DIA_SHORT_BY_CODE: Record<DiaSemanaCode, string> = {
  L: 'Lun',
  M: 'Mar',
  X: 'Mié',
  J: 'Jue',
  V: 'Vie',
  S: 'Sáb',
  D: 'Dom',
};

const LUN_VIE_CODES: DiaSemanaCode[] = ['L', 'M', 'X', 'J', 'V'];
const LUN_SAB_CODES: DiaSemanaCode[] = ['L', 'M', 'X', 'J', 'V', 'S'];

const TIME_OPTIONS_30M: string[] = Array.from({ length: 32 }, (_, i) => {
  const h = Math.floor(i / 2) + 7;
  const m = i % 2 === 0 ? '00' : '30';
  return `${String(h).padStart(2, '0')}:${m}`;
});

const VALID_DIAS_SET = new Set<DiaSemanaCode>(['L', 'M', 'X', 'J', 'V', 'S', 'D']);

function formatFechaCorta(fecha: string): string {
  const trimmed = fecha.trim();
  if (!trimmed) return 'Sin fecha';
  const parts = trimmed.split('-');
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return trimmed;
}

function parseProgramacionActividades(raw?: string | null): ActividadProgramada[] {
  if (!raw || typeof raw !== 'string') return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return [];
    const result: ActividadProgramada[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const nombreRaw =
        typeof obj.nombre === 'string' && obj.nombre.trim()
          ? obj.nombre
          : typeof obj.actividad === 'string'
          ? obj.actividad
          : '';
      const tipo_frecuencia: TipoFrecuenciaActividad =
        obj.tipo_frecuencia === 'aleatoria' ? 'aleatoria' : 'continuada';
      const diasRaw = Array.isArray(obj.dias) ? obj.dias : [];
      const dias: DiaSemanaCode[] = [];
      for (const d of diasRaw) {
        if (typeof d === 'string') {
          const upper = d.trim().toUpperCase() as DiaSemanaCode;
          if (VALID_DIAS_SET.has(upper) && !dias.includes(upper)) {
            dias.push(upper);
          }
        }
      }
      const horariosRaw = Array.isArray(obj.horarios) ? obj.horarios : [];
      const horarios: ActividadHorarioRango[] = [];
      for (const h of horariosRaw) {
        if (!h || typeof h !== 'object') continue;
        const hObj = h as Record<string, unknown>;
        const inicio = typeof hObj.inicio === 'string' ? hObj.inicio.trim() : '';
        const fin = typeof hObj.fin === 'string' ? hObj.fin.trim() : '';
        if (inicio || fin) {
          horarios.push({ inicio: inicio || '09:00', fin: fin || '10:00' });
        }
      }
      const fechasRaw = Array.isArray(obj.fechas_aleatorias) ? obj.fechas_aleatorias : [];
      const fechas_aleatorias: ActividadFechaAleatoria[] = [];
      for (const f of fechasRaw) {
        if (!f || typeof f !== 'object') continue;
        const fObj = f as Record<string, unknown>;
        const fecha = typeof fObj.fecha === 'string' ? fObj.fecha.trim() : '';
        const inicio = typeof fObj.inicio === 'string' ? fObj.inicio.trim() : '';
        const fin = typeof fObj.fin === 'string' ? fObj.fin.trim() : '';
        if (fecha || inicio || fin) {
          fechas_aleatorias.push({
            fecha,
            inicio: inicio || '09:00',
            fin: fin || '10:00',
          });
        }
      }
      result.push({
        nombre: nombreRaw,
        tipo_frecuencia,
        dias: tipo_frecuencia === 'aleatoria' ? [] : dias,
        horarios: horarios.length > 0 ? horarios : [{ inicio: '09:00', fin: '10:00' }],
        fechas_aleatorias,
      });
    }
    return result;
  } catch {
    return [];
  }
}

function createEmptyActividad(): ActividadProgramada {
  return {
    nombre: '',
    tipo_frecuencia: 'continuada',
    dias: ['L', 'X', 'V'],
    horarios: [{ inicio: '09:00', fin: '10:00' }],
    fechas_aleatorias: [{ fecha: '', inicio: '09:00', fin: '10:00' }],
  };
}

function normalizeEstadoOperativo(raw: unknown): EstadoOperativo {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'en_mantenimiento' || clean === 'fuera_de_servicio' || clean === 'operativo') {
    return clean;
  }
  return 'operativo';
}

function normalizeTipoEspacio(raw: unknown): TipoEspacio {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (
    clean === 'gimnasio' ||
    clean === 'sala_maquinas' ||
    clean === 'cancha_voleibol' ||
    clean === 'otro'
  ) {
    return clean;
  }
  return 'otro';
}

function normalizeEspacio(raw: Record<string, unknown>): EspacioItem {
  const rawActivo = raw.activo;
  const activo =
    rawActivo === undefined
      ? 1
      : rawActivo === true || rawActivo === 1 || rawActivo === '1'
      ? 1
      : 0;

  const parseFlag = (val: unknown, fallback = 0): number => {
    if (val === undefined || val === null) return fallback;
    return val === true || val === 1 || val === '1' ? 1 : 0;
  };

  return {
    id: Number(raw.id),
    nombre: String(raw.nombre ?? ''),
    tipo: normalizeTipoEspacio(raw.tipo),
    capacidad_default: Number(raw.capacidad_default ?? 25),
    descripcion: typeof raw.descripcion === 'string' ? raw.descripcion : '',
    activo,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : null,
    nivel_piso:
      typeof raw.nivel_piso === 'string' && raw.nivel_piso.trim()
        ? raw.nivel_piso.trim()
        : undefined,
    estado_operativo: normalizeEstadoOperativo(raw.estado_operativo),
    motivo_estado:
      typeof raw.motivo_estado === 'string' && raw.motivo_estado.trim()
        ? raw.motivo_estado.trim()
        : undefined,
    es_multiproposito: parseFlag(raw.es_multiproposito, 0),
    actividades_permitidas:
      typeof raw.actividades_permitidas === 'string' && raw.actividades_permitidas.trim()
        ? raw.actividades_permitidas.trim()
        : undefined,
    aplica_colacion: parseFlag(raw.aplica_colacion, 0),
    colacion_inicio:
      typeof raw.colacion_inicio === 'string' && raw.colacion_inicio.trim()
        ? raw.colacion_inicio.trim()
        : undefined,
    colacion_fin:
      typeof raw.colacion_fin === 'string' && raw.colacion_fin.trim()
        ? raw.colacion_fin.trim()
        : undefined,
    programacion_actividades:
      typeof raw.programacion_actividades === 'string' && raw.programacion_actividades.trim()
        ? raw.programacion_actividades.trim()
        : Array.isArray(raw.programacion_actividades) && raw.programacion_actividades.length > 0
        ? JSON.stringify(raw.programacion_actividades)
        : undefined,
  };
}

export default function EspaciosPanel({
  canEdit = true,
  mode = 'list',
}: EspaciosPanelProps) {
  const [espacios, setEspacios] = useState<EspacioItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Filters
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos');
  const [busqueda, setBusqueda] = useState('');

  // Form state (create / edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoEspacio>('sala_maquinas');
  const [capacidadDefault, setCapacidadDefault] = useState('25');
  const [descripcion, setDescripcion] = useState('');
  const [activo, setActivo] = useState(true);
  const [nivelPiso, setNivelPiso] = useState('');
  const [estadoOperativo, setEstadoOperativo] = useState<EstadoOperativo>('operativo');
  const [motivoEstado, setMotivoEstado] = useState('');
  const [esMultiproposito, setEsMultiproposito] = useState(false);
  const [actividadesPermitidas, setActividadesPermitidas] = useState('');
  const [aplicaColacion, setAplicaColacion] = useState(false);
  const [colacionInicio, setColacionInicio] = useState('13:00');
  const [colacionFin, setColacionFin] = useState('14:00');
  const [programacionActividades, setProgramacionActividades] = useState<ActividadProgramada[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Delete modal & quick toggle state
  const [deleteTarget, setDeleteTarget] = useState<EspacioItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const fetchEspacios = useCallback(async (): Promise<{
    items: EspacioItem[] | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/espacios', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          items: null,
          error: data.error || 'No se pudieron cargar los espacios',
        };
      }
      const rawList = Array.isArray(data)
        ? data
        : data.espacios ?? data.items ?? data.data ?? [];
      return {
        items: Array.isArray(rawList)
          ? rawList.map((item) => normalizeEspacio(item as Record<string, unknown>))
          : [],
        error: null,
      };
    } catch {
      return {
        items: null,
        error: 'Error de conexión al cargar espacios',
      };
    }
  }, []);

  const cargarEspacios = useCallback(async () => {
    const { items, error } = await fetchEspacios();
    if (items) setEspacios(items);
    if (error) setFeedback({ type: 'error', message: error });
    setLoading(false);
  }, [fetchEspacios]);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setNombre('');
    setTipo('sala_maquinas');
    setCapacidadDefault('25');
    setDescripcion('');
    setActivo(true);
    setNivelPiso('');
    setEstadoOperativo('operativo');
    setMotivoEstado('');
    setEsMultiproposito(false);
    setActividadesPermitidas('');
    setAplicaColacion(false);
    setColacionInicio('13:00');
    setColacionFin('14:00');
    setProgramacionActividades([]);
  }, []);

  useEffect(() => {
    if (mode === 'create') {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset the form when the parent switches this panel to create mode.
      resetForm();
      setLoading(false);
      return;
    }
    let active = true;
    void fetchEspacios().then(({ items, error }) => {
      if (!active) return;
      if (items) setEspacios(items);
      if (error) setFeedback({ type: 'error', message: error });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchEspacios, mode, resetForm]);

  const handleStartEdit = (item: EspacioItem) => {
    setEditingId(item.id);
    setNombre(item.nombre);
    setTipo(item.tipo);
    setCapacidadDefault(String(item.capacidad_default));
    setDescripcion(item.descripcion);
    setActivo(item.activo !== 0);
    setNivelPiso(item.nivel_piso ?? '');
    setEstadoOperativo(item.estado_operativo ?? 'operativo');
    setMotivoEstado(item.motivo_estado ?? '');
    setEsMultiproposito(item.es_multiproposito === 1);
    setActividadesPermitidas(item.actividades_permitidas ?? '');
    setAplicaColacion(item.aplica_colacion === 1);
    setColacionInicio(item.colacion_inicio || '13:00');
    setColacionFin(item.colacion_fin || '14:00');
    setProgramacionActividades(parseProgramacionActividades(item.programacion_actividades));
    setFeedback(null);
  };

  const handleAddActividad = () => {
    setProgramacionActividades((prev) => [...prev, createEmptyActividad()]);
  };

  const handleRemoveActividad = (index: number) => {
    setProgramacionActividades((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleActividadNombreChange = (index: number, value: string) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => (idx === index ? { ...act, nombre: value } : act))
    );
  };

  const handleActividadTipoFrecuenciaChange = (
    index: number,
    tipoFrecuencia: TipoFrecuenciaActividad
  ) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== index) return act;
        if (tipoFrecuencia === 'aleatoria') {
          return {
            ...act,
            tipo_frecuencia: 'aleatoria',
            fechas_aleatorias:
              act.fechas_aleatorias.length > 0
                ? act.fechas_aleatorias
                : [{ fecha: '', inicio: '09:00', fin: '10:00' }],
          };
        }
        return {
          ...act,
          tipo_frecuencia: 'continuada',
          dias: act.dias.length > 0 ? act.dias : ['L', 'X', 'V'],
          horarios:
            act.horarios.length > 0 ? act.horarios : [{ inicio: '09:00', fin: '10:00' }],
        };
      })
    );
  };

  const handleToggleActividadDia = (index: number, dia: DiaSemanaCode) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== index) return act;
        const exists = act.dias.includes(dia);
        const nextDias = exists
          ? act.dias.filter((d) => d !== dia)
          : DIAS_SEMANA.map((d) => d.code).filter(
              (code) => code === dia || act.dias.includes(code)
            );
        return { ...act, dias: nextDias };
      })
    );
  };

  const handleSetActividadLunVie = (index: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => (idx === index ? { ...act, dias: [...LUN_VIE_CODES] } : act))
    );
  };

  const handleSetActividadLunSab = (index: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => (idx === index ? { ...act, dias: [...LUN_SAB_CODES] } : act))
    );
  };

  const handleAddHorario = (actIndex: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) =>
        idx === actIndex
          ? { ...act, horarios: [...act.horarios, { inicio: '12:00', fin: '13:00' }] }
          : act
      )
    );
  };

  const handleRemoveHorario = (actIndex: number, horarioIndex: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== actIndex) return act;
        return {
          ...act,
          horarios: act.horarios.filter((_, hIdx) => hIdx !== horarioIndex),
        };
      })
    );
  };

  const handleHorarioChange = (
    actIndex: number,
    horarioIndex: number,
    field: 'inicio' | 'fin',
    value: string
  ) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== actIndex) return act;
        return {
          ...act,
          horarios: act.horarios.map((h, hIdx) =>
            hIdx === horarioIndex ? { ...h, [field]: value } : h
          ),
        };
      })
    );
  };

  const handleAddFechaAleatoria = (actIndex: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) =>
        idx === actIndex
          ? {
              ...act,
              fechas_aleatorias: [
                ...act.fechas_aleatorias,
                { fecha: '', inicio: '09:00', fin: '10:00' },
              ],
            }
          : act
      )
    );
  };

  const handleRemoveFechaAleatoria = (actIndex: number, fechaIndex: number) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== actIndex) return act;
        return {
          ...act,
          fechas_aleatorias: act.fechas_aleatorias.filter((_, fIdx) => fIdx !== fechaIndex),
        };
      })
    );
  };

  const handleFechaAleatoriaChange = (
    actIndex: number,
    fechaIndex: number,
    field: 'fecha' | 'inicio' | 'fin',
    value: string
  ) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== actIndex) return act;
        return {
          ...act,
          fechas_aleatorias: act.fechas_aleatorias.map((f, fIdx) =>
            fIdx === fechaIndex ? { ...f, [field]: value } : f
          ),
        };
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit) return;

    const cleanNombre = nombre.trim();
    const cap = Number(capacidadDefault);

    if (!cleanNombre || cleanNombre.length > 120) {
      setFeedback({
        type: 'error',
        message: 'El nombre es obligatorio (máximo 120 caracteres).',
      });
      return;
    }

    if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
      setFeedback({
        type: 'error',
        message: 'La capacidad máxima debe ser un entero entre 1 y 500.',
      });
      return;
    }

    const cleanedProgramacion: Array<{
      actividad: string;
      tipo_frecuencia: TipoFrecuenciaActividad;
      dias: DiaSemanaCode[];
      horarios: ActividadHorarioRango[];
      fechas_aleatorias?: ActividadFechaAleatoria[];
    }> = [];
    for (let i = 0; i < programacionActividades.length; i += 1) {
      const act = programacionActividades[i];
      const actNombre = act.nombre.trim();
      if (!actNombre) {
        setFeedback({
          type: 'error',
          message: `La actividad #${i + 1} en Programación de Actividades debe tener un nombre.`,
        });
        return;
      }

      if (act.tipo_frecuencia === 'aleatoria') {
        if (act.fechas_aleatorias.length === 0) {
          setFeedback({
            type: 'error',
            message: `Agrega al menos una fecha puntual para "${actNombre}".`,
          });
          return;
        }
        const cleanedFechas: ActividadFechaAleatoria[] = [];
        for (const f of act.fechas_aleatorias) {
          const fecha = f.fecha.trim();
          const inicio = f.inicio.trim();
          const fin = f.fin.trim();
          if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
            setFeedback({
              type: 'error',
              message: `Selecciona una fecha válida en "${actNombre}".`,
            });
            return;
          }
          if (!inicio || !fin || inicio >= fin) {
            setFeedback({
              type: 'error',
              message: `Revisa los horarios de "${actNombre}" (${formatFechaCorta(fecha)}): la hora de inicio debe ser menor que la de fin.`,
            });
            return;
          }
          cleanedFechas.push({ fecha, inicio, fin });
        }
        cleanedProgramacion.push({
          actividad: actNombre,
          tipo_frecuencia: 'aleatoria',
          dias: [],
          horarios: [],
          fechas_aleatorias: cleanedFechas,
        });
      } else {
        if (act.dias.length === 0) {
          setFeedback({
            type: 'error',
            message: `Selecciona al menos un día para "${actNombre}".`,
          });
          return;
        }
        if (act.horarios.length === 0) {
          setFeedback({
            type: 'error',
            message: `Agrega al menos un bloque horario para "${actNombre}".`,
          });
          return;
        }
        const cleanedHorarios: ActividadHorarioRango[] = [];
        for (const rango of act.horarios) {
          const inicio = rango.inicio.trim();
          const fin = rango.fin.trim();
          if (!inicio || !fin || inicio >= fin) {
            setFeedback({
              type: 'error',
              message: `Revisa los horarios de "${actNombre}": la hora de inicio (${inicio}) debe ser menor que la de fin (${fin}).`,
            });
            return;
          }
          // Validar solapamiento o duplicado dentro de la misma actividad
          const overlapSelf = cleanedHorarios.find(
            (h) => inicio < h.fin && fin > h.inicio
          );
          if (overlapSelf) {
            setFeedback({
              type: 'error',
              message: `Horarios solapados o duplicados en "${actNombre}": ${inicio}–${fin} choca con ${overlapSelf.inicio}–${overlapSelf.fin}.`,
            });
            return;
          }
          // Validar choque con horario de colación si aplica en este espacio
          if (aplicaColacion && colacionInicio && colacionFin && inicio < colacionFin && fin > colacionInicio) {
            setFeedback({
              type: 'error',
              message: `El horario ${inicio}–${fin} de "${actNombre}" choca con el horario de colación (${colacionInicio}–${colacionFin}).`,
            });
            return;
          }
          cleanedHorarios.push({ inicio, fin });
        }
        cleanedProgramacion.push({
          actividad: actNombre,
          tipo_frecuencia: 'continuada',
          dias: act.dias,
          horarios: cleanedHorarios,
        });
      }
    }

    setSubmitting(true);
    setFeedback(null);

    const payload = {
      nombre: cleanNombre,
      tipo,
      capacidad_default: cap,
      descripcion: descripcion.trim() || null,
      activo: activo ? 1 : 0,
      nivel_piso: nivelPiso.trim() || null,
      estado_operativo: estadoOperativo,
      motivo_estado: estadoOperativo !== 'operativo' ? motivoEstado.trim() || null : null,
      es_multiproposito: esMultiproposito ? 1 : 0,
      actividades_permitidas: actividadesPermitidas.trim() || null,
      aplica_colacion: aplicaColacion ? 1 : 0,
      colacion_inicio: aplicaColacion ? colacionInicio.trim() || '13:00' : null,
      colacion_fin: aplicaColacion ? colacionFin.trim() || '14:00' : null,
      programacion_actividades: JSON.stringify(cleanedProgramacion),
    };

    try {
      const isEditing = mode === 'list' && editingId !== null;
      const url = isEditing ? `/api/espacios/${editingId}` : '/api/espacios';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            data.error ||
            (isEditing
              ? 'No se pudo actualizar el espacio'
              : 'No se pudo crear el espacio'),
        });
        return;
      }

      resetForm();
      setFeedback({
        type: 'success',
        message:
          data.message ||
          (isEditing ? 'Espacio actualizado correctamente' : 'Espacio creado correctamente'),
      });
      if (mode === 'list') {
        await cargarEspacios();
      }
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar espacio' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActivo = async (item: EspacioItem) => {
    if (!canEdit) return;
    setTogglingId(item.id);
    setFeedback(null);
    const nextActivo = item.activo === 1 ? 0 : 1;

    try {
      const res = await fetch(`/api/espacios/${item.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ activo: nextActivo }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo cambiar el estado del espacio',
        });
        return;
      }
      setFeedback({
        type: 'success',
        message: `Espacio "${item.nombre}" ${nextActivo === 1 ? 'activado' : 'desactivado'} correctamente`,
      });
      await cargarEspacios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al actualizar estado' });
    } finally {
      setTogglingId(null);
    }
  };

  const confirmarEliminar = async () => {
    if (!canEdit || !deleteTarget) return;
    setDeleting(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/espacios/${deleteTarget.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo eliminar el espacio',
        });
        return;
      }
      if (editingId === deleteTarget.id) {
        resetForm();
      }
      setDeleteTarget(null);
      setFeedback({
        type: 'success',
        message: data.message || 'Espacio eliminado correctamente',
      });
      await cargarEspacios();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar espacio' });
    } finally {
      setDeleting(false);
    }
  };

  const stats = useMemo(() => {
    let activos = 0;
    let inactivos = 0;
    let capacidadTotal = 0;
    for (const e of espacios) {
      if (e.activo === 1) {
        activos += 1;
        capacidadTotal += e.capacidad_default;
      } else {
        inactivos += 1;
      }
    }
    return {
      total: espacios.length,
      activos,
      inactivos,
      capacidadTotal,
    };
  }, [espacios]);

  const filteredEspacios = useMemo(() => {
    const term = busqueda.trim().toLowerCase();
    return espacios.filter((e) => {
      if (filtroEstado === 'activos' && e.activo !== 1) return false;
      if (filtroEstado === 'inactivos' && e.activo !== 0) return false;
      if (!term) return true;
      const tipoLabel = TIPO_META[e.tipo].label.toLowerCase();
      return (
        e.nombre.toLowerCase().includes(term) ||
        tipoLabel.includes(term) ||
        e.descripcion.toLowerCase().includes(term) ||
        (e.nivel_piso ?? '').toLowerCase().includes(term) ||
        (e.actividades_permitidas ?? '').toLowerCase().includes(term) ||
        (e.programacion_actividades ?? '').toLowerCase().includes(term)
      );
    });
  }, [espacios, filtroEstado, busqueda]);

  const filterTabs: { id: FiltroEstado; label: string; count: number }[] = [
    { id: 'todos', label: 'Todos', count: stats.total },
    { id: 'activos', label: 'Activos', count: stats.activos },
    { id: 'inactivos', label: 'Inactivos', count: stats.inactivos },
  ];

  const isEditing = mode === 'list' && editingId !== null;
  const showForm = canEdit && (mode === 'create' || isEditing);

  return (
    <div className="space-y-6">
      {/* Header + Summary + Filters */}
      {mode === 'list' && (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4">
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
              >
                <path d="M3 21h18" />
                <path d="M5 21V7l7-4 7 4v14" />
                <path d="M9 21v-6h6v6" />
                <path d="M9 9h.01" />
                <path d="M15 9h.01" />
              </svg>
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Mantenedor de Espacios
              </h2>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
                Administra gimnasios, salas de máquinas y canchas disponibles para reservas y horarios.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <div className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Espacios
              </div>
              <div className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {stats.total}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30">
              <div className="text-[10px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Activos
              </div>
              <div className="text-base font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums mt-0.5">
                {stats.activos}
              </div>
            </div>
            <div className="px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
              <div className="text-[10px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Cupos act.
              </div>
              <div className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {stats.capacidadTotal}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div role="tablist" aria-label="Filtrar espacios por estado" className="flex flex-wrap items-center gap-2">
            {filterTabs.map((tab) => {
              const isSelected = filtroEstado === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setFiltroEstado(tab.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer border ${
                    isSelected
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`inline-flex items-center justify-center min-w-[20px] px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
                      isSelected
                        ? 'bg-white/20 text-white'
                        : 'bg-zinc-200/80 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <svg
              className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar espacio o tipo..."
              aria-label="Buscar espacio"
              className="w-full pl-9 pr-3 py-1.5 rounded-lg text-xs sm:text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>
      </div>
      )}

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

      {/* Create / Edit Form */}
      {showForm && (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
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
                  {isEditing ? (
                    <>
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </>
                  ) : (
                    <>
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </>
                  )}
                </svg>
              </div>
              <div>
                <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {isEditing ? 'Editar Espacio' : 'Nuevo Espacio'}
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {isEditing
                    ? 'Actualiza nombre, tipo, capacidad máxima o disponibilidad.'
                    : 'Registra una nueva sala, gimnasio o cancha para habilitar reservas.'}
                </p>
              </div>
            </div>

            {isEditing && (
              <button
                type="button"
                onClick={resetForm}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Cancelar edición
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div className="lg:col-span-2">
              <label
                htmlFor="espacio-nombre"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Nombre del espacio
              </label>
              <input
                id="espacio-nombre"
                type="text"
                required
                maxLength={120}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Cancha Techada Norte"
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="espacio-tipo"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Tipo
              </label>
              <select
                id="espacio-tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoEspacio)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {TIPO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="espacio-capacidad"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Capacidad máx.
              </label>
              <input
                id="espacio-capacidad"
                type="number"
                required
                min={1}
                max={500}
                value={capacidadDefault}
                onChange={(e) => setCapacidadDefault(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="espacio-descripcion"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Descripción (opcional)
              </label>
              <input
                id="espacio-descripcion"
                type="text"
                maxLength={300}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Equipamiento, piso, ubicación o notas"
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="espacio-nivel-piso"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Nivel / Piso
              </label>
              <input
                id="espacio-nivel-piso"
                type="text"
                maxLength={60}
                value={nivelPiso}
                onChange={(e) => setNivelPiso(e.target.value)}
                placeholder="Ej. Piso 1, Piso 2, Techado"
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="espacio-estado-operativo"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
              >
                Estado Operativo
              </label>
              <select
                id="espacio-estado-operativo"
                value={estadoOperativo}
                onChange={(e) => setEstadoOperativo(e.target.value as EstadoOperativo)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {ESTADO_OPERATIVO_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {estadoOperativo !== 'operativo' && (
              <div className="sm:col-span-2 lg:col-span-4">
                <label
                  htmlFor="espacio-motivo-estado"
                  className="block text-[11px] font-medium uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-1"
                >
                  Motivo de estado
                </label>
                <input
                  id="espacio-motivo-estado"
                  type="text"
                  maxLength={200}
                  value={motivoEstado}
                  onChange={(e) => setMotivoEstado(e.target.value)}
                  placeholder="Ej. Mantención preventiva de piso o reparación de iluminación"
                  className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-amber-300 dark:border-amber-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500"
                />
              </div>
            )}

            <div className="sm:col-span-2 lg:col-span-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2.5">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={esMultiproposito}
                  onChange={(e) => setEsMultiproposito(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Es multipropósito</span>
              </label>
              <div>
                <label
                  htmlFor="espacio-actividades-permitidas"
                  className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                >
                  Actividades permitidas
                </label>
                <input
                  id="espacio-actividades-permitidas"
                  type="text"
                  maxLength={300}
                  value={actividadesPermitidas}
                  onChange={(e) => setActividadesPermitidas(e.target.value)}
                  placeholder="Ej. Baile, Básquetbol, Vóleibol, Fútbol, Ajedrez"
                  className="w-full px-3 py-1.5 rounded-lg text-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-3 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-2.5">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={aplicaColacion}
                  onChange={(e) => setAplicaColacion(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Aplica horario de colación</span>
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="espacio-colacion-inicio"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                  >
                    Inicio colación
                  </label>
                  <input
                    id="espacio-colacion-inicio"
                    type="time"
                    value={colacionInicio}
                    disabled={!aplicaColacion}
                    onChange={(e) => setColacionInicio(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg text-sm tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-50"
                  />
                </div>
                <div>
                  <label
                    htmlFor="espacio-colacion-fin"
                    className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                  >
                    Fin colación
                  </label>
                  <input
                    id="espacio-colacion-fin"
                    type="time"
                    value={colacionFin}
                    disabled={!aplicaColacion}
                    onChange={(e) => setColacionFin(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg text-sm tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-50"
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 lg:col-span-6 p-4 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-zinc-700 dark:text-zinc-200">
                    Programación de Actividades (Días y Horarios)
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Indica cada actividad que se realiza aquí, en qué días de la semana y en qué horarios.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleAddActividad}
                  className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 transition cursor-pointer"
                >
                  + Agregar actividad
                </button>
              </div>

              {programacionActividades.length === 0 ? (
                <div className="px-3 py-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 text-xs text-zinc-500 dark:text-zinc-400">
                  Aún no hay actividades cargadas. Presiona &ldquo;+ Agregar actividad&rdquo; para definir clases o talleres con sus días y horarios.
                </div>
              ) : (
                <div className="space-y-3">
                  {programacionActividades.map((act, actIndex) => {
                    const isAleatoria = act.tipo_frecuencia === 'aleatoria';
                    const isLunVieSelected =
                      act.dias.length === LUN_VIE_CODES.length &&
                      LUN_VIE_CODES.every((code) => act.dias.includes(code));
                    const isLunSabSelected =
                      act.dias.length === LUN_SAB_CODES.length &&
                      LUN_SAB_CODES.every((code) => act.dias.includes(code));
                    const resumenNombre = act.nombre.trim() || 'Sin nombre';
                    const resumenDias =
                      act.dias.length > 0
                        ? act.dias.map((code) => DIA_SHORT_BY_CODE[code]).join(', ')
                        : 'Sin días seleccionados';
                    const resumenHorarios =
                      act.horarios.length > 0
                        ? act.horarios.map((h) => `${h.inicio} a ${h.fin}`).join(', ')
                        : 'Sin horario';
                    const resumenFechas =
                      act.fechas_aleatorias.length > 0
                        ? act.fechas_aleatorias
                            .map((f) => `${formatFechaCorta(f.fecha)} (${f.inicio}–${f.fin})`)
                            .join(', ')
                        : 'Sin fechas puntuales';

                    return (
                      <div
                        key={actIndex}
                        className={`p-3.5 rounded-lg border space-y-3.5 transition-colors ${
                          isAleatoria
                            ? 'bg-white dark:bg-zinc-900 border-amber-200 dark:border-amber-800/60'
                            : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-2.5">
                          <div className="flex-1 min-w-0">
                            <label
                              htmlFor={`actividad-nombre-${actIndex}`}
                              className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                            >
                              1. Nombre de la actividad
                            </label>
                            <input
                              id={`actividad-nombre-${actIndex}`}
                              type="text"
                              maxLength={100}
                              value={act.nombre}
                              onChange={(e) => handleActividadNombreChange(actIndex, e.target.value)}
                              placeholder="Ej: Baile Entretenido, Yoga, Básquetbol"
                              className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                            />
                          </div>

                          <div className="w-full lg:w-64">
                            <label
                              htmlFor={`actividad-tipo-frecuencia-${actIndex}`}
                              className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                            >
                              Tipo de clase
                            </label>
                            <select
                              id={`actividad-tipo-frecuencia-${actIndex}`}
                              value={act.tipo_frecuencia}
                              onChange={(e) =>
                                handleActividadTipoFrecuenciaChange(
                                  actIndex,
                                  e.target.value as TipoFrecuenciaActividad
                                )
                              }
                              className={`w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 cursor-pointer ${
                                isAleatoria
                                  ? 'border-amber-300 dark:border-amber-800 focus:ring-amber-500/20 focus:border-amber-500'
                                  : 'border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600/20 focus:border-emerald-600'
                              }`}
                            >
                              <option value="continuada">Clase continuada (días fijos)</option>
                              <option value="aleatoria">Clase aleatoria (fechas puntuales)</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleRemoveActividad(actIndex)}
                            className="self-start lg:self-auto inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer shrink-0"
                          >
                            Eliminar actividad
                          </button>
                        </div>

                        {!isAleatoria ? (
                          <>
                            <div className="space-y-1.5">
                              <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                2. ¿Qué días se realiza?
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {DIAS_SEMANA.map((dia) => {
                                  const isSelected = act.dias.includes(dia.code);
                                  return (
                                    <button
                                      key={dia.code}
                                      type="button"
                                      title={dia.label}
                                      aria-label={`${dia.label} para actividad ${actIndex + 1}`}
                                      aria-pressed={isSelected}
                                      onClick={() => handleToggleActividadDia(actIndex, dia.code)}
                                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition cursor-pointer ${
                                        isSelected
                                          ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                                          : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                      }`}
                                    >
                                      {dia.short}
                                    </button>
                                  );
                                })}
                                <button
                                  type="button"
                                  aria-label={`Seleccionar de Lunes a Viernes para actividad ${actIndex + 1}`}
                                  aria-pressed={isLunVieSelected}
                                  onClick={() => handleSetActividadLunVie(actIndex)}
                                  className={`ml-1 px-2.5 py-1.5 rounded-md text-xs font-medium border transition cursor-pointer ${
                                    isLunVieSelected
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  Lun–Vie
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Seleccionar de Lunes a Sábado para actividad ${actIndex + 1}`}
                                  aria-pressed={isLunSabSelected}
                                  onClick={() => handleSetActividadLunSab(actIndex)}
                                  className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition cursor-pointer ${
                                    isLunSabSelected
                                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                                      : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                  }`}
                                >
                                  Lun–Sáb
                                </button>
                              </div>
                            </div>

                            <div className="space-y-2">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                  3. ¿En qué horarios?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleAddHorario(actIndex)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border bg-zinc-50 dark:bg-zinc-950 text-emerald-700 dark:text-emerald-400 border-zinc-200 dark:border-zinc-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition cursor-pointer"
                                >
                                  + Otro horario
                                </button>
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {act.horarios.map((rango, horarioIndex) => (
                                  <div
                                    key={horarioIndex}
                                    className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800"
                                  >
                                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                                      <span>Desde</span>
                                      <select
                                        aria-label={`Hora desde ${horarioIndex + 1} de actividad ${actIndex + 1}`}
                                        value={rango.inicio}
                                        onChange={(e) =>
                                          handleHorarioChange(actIndex, horarioIndex, 'inicio', e.target.value)
                                        }
                                        className="px-2 py-1 rounded text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                                      >
                                        {TIME_OPTIONS_30M.map((val) => (
                                          <option key={val} value={val}>
                                            {val}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                                      <span>Hasta</span>
                                      <select
                                        aria-label={`Hora hasta ${horarioIndex + 1} de actividad ${actIndex + 1}`}
                                        value={rango.fin}
                                        onChange={(e) =>
                                          handleHorarioChange(actIndex, horarioIndex, 'fin', e.target.value)
                                        }
                                        className="px-2 py-1 rounded text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                                      >
                                        {TIME_OPTIONS_30M.map((val) => (
                                          <option key={val} value={val}>
                                            {val}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    {act.horarios.length > 1 && (
                                      <button
                                        type="button"
                                        title="Quitar horario"
                                        aria-label={`Quitar horario ${horarioIndex + 1}`}
                                        onClick={() => handleRemoveHorario(actIndex, horarioIndex)}
                                        className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                                      >
                                        <svg
                                          className="w-3.5 h-3.5"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth={2}
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        >
                                          <line x1="18" y1="6" x2="6" y2="18" />
                                          <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                2. Fechas puntuales
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddFechaAleatoria(actIndex)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 dark:hover:bg-amber-950/80 transition cursor-pointer"
                              >
                                + Agregar fecha
                              </button>
                            </div>

                            {act.fechas_aleatorias.length === 0 ? (
                              <div className="px-3 py-2.5 rounded-lg border border-dashed border-amber-200 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20 text-xs text-zinc-600 dark:text-zinc-400">
                                Sin fechas agregadas. Presiona &ldquo;+ Agregar fecha&rdquo; para indicar los días puntuales de esta clase.
                              </div>
                            ) : (
                              <div className="flex flex-wrap gap-2">
                                {act.fechas_aleatorias.map((itemFecha, fechaIndex) => (
                                  <div
                                    key={fechaIndex}
                                    className="inline-flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-zinc-50 dark:bg-zinc-950 border border-amber-200/80 dark:border-amber-800/50"
                                  >
                                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                                      <span>Fecha</span>
                                      <input
                                        type="date"
                                        aria-label={`Fecha puntual ${fechaIndex + 1} de actividad ${actIndex + 1}`}
                                        value={itemFecha.fecha}
                                        onChange={(e) =>
                                          handleFechaAleatoriaChange(
                                            actIndex,
                                            fechaIndex,
                                            'fecha',
                                            e.target.value
                                          )
                                        }
                                        className="px-2 py-1 rounded text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                                      />
                                    </label>
                                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                                      <span>Desde</span>
                                      <select
                                        aria-label={`Hora desde fecha ${fechaIndex + 1} de actividad ${actIndex + 1}`}
                                        value={itemFecha.inicio}
                                        onChange={(e) =>
                                          handleFechaAleatoriaChange(
                                            actIndex,
                                            fechaIndex,
                                            'inicio',
                                            e.target.value
                                          )
                                        }
                                        className="px-2 py-1 rounded text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                                      >
                                        {TIME_OPTIONS_30M.map((val) => (
                                          <option key={val} value={val}>
                                            {val}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    <label className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
                                      <span>Hasta</span>
                                      <select
                                        aria-label={`Hora hasta fecha ${fechaIndex + 1} de actividad ${actIndex + 1}`}
                                        value={itemFecha.fin}
                                        onChange={(e) =>
                                          handleFechaAleatoriaChange(
                                            actIndex,
                                            fechaIndex,
                                            'fin',
                                            e.target.value
                                          )
                                        }
                                        className="px-2 py-1 rounded text-xs tabular-nums bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-500 cursor-pointer"
                                      >
                                        {TIME_OPTIONS_30M.map((val) => (
                                          <option key={val} value={val}>
                                            {val}
                                          </option>
                                        ))}
                                      </select>
                                    </label>
                                    {act.fechas_aleatorias.length > 1 && (
                                      <button
                                        type="button"
                                        title="Quitar fecha"
                                        aria-label={`Quitar fecha ${fechaIndex + 1}`}
                                        onClick={() =>
                                          handleRemoveFechaAleatoria(actIndex, fechaIndex)
                                        }
                                        className="p-1 rounded text-zinc-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                                      >
                                        <svg
                                          className="w-3.5 h-3.5"
                                          viewBox="0 0 24 24"
                                          fill="none"
                                          stroke="currentColor"
                                          strokeWidth={2}
                                          strokeLinecap="round"
                                          strokeLinejoin="round"
                                        >
                                          <line x1="18" y1="6" x2="6" y2="18" />
                                          <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        <div
                          className={`inline-flex flex-wrap items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs ${
                            isAleatoria
                              ? 'border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                              : 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                          }`}
                        >
                          <span className="font-semibold">Resumen:</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border ${
                              isAleatoria
                                ? 'bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                : 'bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                            }`}
                          >
                            {isAleatoria ? 'Aleatoria' : 'Continuada'}
                          </span>
                          <span>
                            {resumenNombre} —{' '}
                            {isAleatoria ? (
                              <span className="tabular-nums">{resumenFechas}</span>
                            ) : (
                              <>
                                {resumenDias} ·{' '}
                                <span className="tabular-nums">{resumenHorarios}</span>
                              </>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="sm:col-span-2 lg:col-span-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={activo}
                  onChange={(e) => setActivo(e.target.checked)}
                  className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                />
                <span>Espacio activo y habilitado para reservas</span>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer"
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
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>
                  {submitting
                    ? 'Guardando...'
                    : isEditing
                    ? 'Guardar Cambios'
                    : 'Agregar Espacio'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {mode === 'create' && !canEdit && (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs text-sm text-zinc-600 dark:text-zinc-400">
          No tienes permisos para crear nuevos espacios.
        </div>
      )}

      {/* Spaces Table */}
      {mode === 'list' && (
        <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                Espacios Registrados
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                Mostrando {filteredEspacios.length} de {espacios.length} espacios
              </p>
            </div>
          </div>

          {loading ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              Cargando espacios...
            </div>
          ) : filteredEspacios.length === 0 ? (
            <div className="px-5 py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
              No hay espacios que coincidan con los filtros actuales.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800">
                  <tr>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      Espacio
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      Piso / Tipo
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      Capacidad
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      Estado
                    </th>
                    <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap">
                      Configuración
                    </th>
                    {canEdit && (
                      <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 whitespace-nowrap text-right">
                        Acciones
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                  {filteredEspacios.map((esp) => {
                    const tipoMeta = TIPO_META[esp.tipo];
                    const isActive = esp.activo === 1;
                    const estadoOp = esp.estado_operativo ?? 'operativo';
                    const estadoOpMeta = ESTADO_OPERATIVO_META[estadoOp];
                    const scheduledActivities = parseProgramacionActividades(
                      esp.programacion_actividades
                    );
                    const hasConfig =
                      esp.es_multiproposito === 1 ||
                      esp.aplica_colacion === 1 ||
                      Boolean(esp.actividades_permitidas) ||
                      scheduledActivities.length > 0;

                    return (
                      <tr
                        key={esp.id}
                        className={`hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40 transition-colors ${
                          editingId === esp.id
                            ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                            : ''
                        }`}
                      >
                        <td className="px-4 py-3.5 align-top">
                          <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-50">
                            {esp.nombre}
                          </div>
                          {esp.descripcion && (
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 max-w-xs">
                              {esp.descripcion}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            {esp.nivel_piso && (
                              <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                {esp.nivel_piso}
                              </span>
                            )}
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${tipoMeta.badgeClass}`}
                            >
                              {tipoMeta.label}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap text-xs font-medium text-zinc-700 dark:text-zinc-300 tabular-nums">
                          {esp.capacidad_default} cupos
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${estadoOpMeta.badgeClass}`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${estadoOpMeta.dotClass}`}
                              />
                              {estadoOpMeta.label}
                            </span>
                            {!isActive && (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium uppercase tracking-wider border whitespace-nowrap bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700">
                                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 dark:bg-zinc-500" />
                                Inactivo
                              </span>
                            )}
                          </div>
                          {estadoOp !== 'operativo' && esp.motivo_estado && (
                            <p
                              className={`mt-1.5 text-[11px] max-w-[220px] leading-snug ${
                                estadoOp === 'fuera_de_servicio'
                                  ? 'text-red-700 dark:text-red-300'
                                  : 'text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              <span className="font-semibold">Motivo:</span>{' '}
                              {esp.motivo_estado}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          {hasConfig ? (
                            <div className="space-y-1.5 max-w-sm">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {esp.es_multiproposito === 1 && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60">
                                    Multipropósito
                                  </span>
                                )}
                                {esp.aplica_colacion === 1 && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap tabular-nums bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60">
                                    Colación {esp.colacion_inicio || '13:00'}–
                                    {esp.colacion_fin || '14:00'}
                                  </span>
                                )}
                                {esp.actividades_permitidas && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700">
                                    Actividades: {esp.actividades_permitidas}
                                  </span>
                                )}
                              </div>
                              {scheduledActivities.length > 0 && (
                                <ul className="space-y-1">
                                  {scheduledActivities.map((act, idx) => {
                                    const isAleatoria =
                                      act.tipo_frecuencia === 'aleatoria';
                                    return (
                                      <li
                                        key={`${esp.id}-act-${idx}`}
                                        className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-snug flex flex-wrap items-center gap-1"
                                      >
                                        <span
                                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide border ${
                                            isAleatoria
                                              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800/60'
                                              : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                                          }`}
                                        >
                                          {isAleatoria ? 'Aleatoria' : 'Continuada'}
                                        </span>
                                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                          {act.nombre || 'Actividad'}
                                        </span>
                                        <span aria-hidden="true">—</span>
                                        {isAleatoria ? (
                                          <span className="tabular-nums">
                                            {act.fechas_aleatorias.length > 0
                                              ? act.fechas_aleatorias
                                                  .map(
                                                    (f) =>
                                                      `${formatFechaCorta(f.fecha)} (${f.inicio}–${f.fin})`
                                                  )
                                                  .join(', ')
                                              : 'Sin fechas puntuales'}
                                          </span>
                                        ) : (
                                          <span className="tabular-nums">
                                            {act.dias.length > 0
                                              ? act.dias
                                                  .map((d) => DIA_SHORT_BY_CODE[d] ?? d)
                                                  .join(', ')
                                              : 'Sin días'}{' '}
                                            ·{' '}
                                            {act.horarios.length > 0
                                              ? act.horarios
                                                  .map((h) => `${h.inicio}–${h.fin}`)
                                                  .join(', ')
                                              : 'Sin horario'}
                                          </span>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-zinc-400 dark:text-zinc-500">
                              —
                            </span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                disabled={togglingId === esp.id}
                                onClick={() => handleToggleActivo(esp)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer disabled:opacity-50"
                              >
                                <span>{isActive ? 'Desactivar' : 'Activar'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleStartEdit(esp)}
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
                                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                                </svg>
                                <span>Editar</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(esp)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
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
                                  <polyline points="3 6 5 6 21 6" />
                                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                                </svg>
                                <span>Eliminar</span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {mode === 'list' && deleteTarget && canEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-delete-espacio-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-sm p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 flex items-center justify-center shrink-0 text-red-600 dark:text-red-400">
                <svg
                  className="w-4 h-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
              </div>
              <div className="min-w-0">
                <h3
                  id="modal-delete-espacio-title"
                  className="text-sm font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                >
                  ¿Eliminar espacio?
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">
                  Se eliminará <strong className="text-zinc-900 dark:text-zinc-100">{deleteTarget.nombre}</strong>{' '}
                  ({TIPO_META[deleteTarget.tipo].label}). Esta acción no se puede deshacer.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={confirmarEliminar}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Eliminando...' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
