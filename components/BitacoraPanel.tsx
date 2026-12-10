'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AuthUser } from '@/lib/auth';
import { generarPdfInstitucional } from '@/lib/pdf-report';

interface BitacoraPanelProps {
  user: AuthUser;
}

type Prioridad = 'baja' | 'media' | 'alta' | 'critica';
type EstadoBitacora = 'abierto' | 'en_proceso' | 'resuelto' | 'cerrado';
type CategoriaBitacora =
  | 'infraestructura'
  | 'equipamiento'
  | 'seguridad'
  | 'operacional'
  | 'convivencia'
  | 'otro';
type TipoRegistro = 'incidente' | 'cierre_sin_novedades';

type CategoriaMantenimiento =
  | 'infraestructura'
  | 'servicios_basicos'
  | 'equipamiento'
  | 'seguridad'
  | 'limpieza'
  | 'otro';

interface BitacoraItem {
  id: number;
  fecha: string;
  hora?: string;
  tipo_registro: TipoRegistro;
  espacio: string;
  espacio_id?: number | null;
  categoria: string;
  prioridad: Prioridad;
  responsable: string;
  responsable_solucion?: string | null;
  descripcion: string;
  acciones?: string | null;
  estado: EstadoBitacora;
  created_at?: string | null;
}

interface EspacioOption {
  id: number;
  nombre: string;
}

interface QuickPreset {
  id: string;
  label: string;
  titulo: string;
  categoria: CategoriaBitacora;
  prioridad: Prioridad;
  descripcion: string;
  acciones: string;
  espacioSugerido?: string;
}

const QUICK_INCIDENT_PRESETS: QuickPreset[] = [
  {
    id: 'lesionado',
    label: 'Lesionado / Ambulancia',
    titulo: 'Lesionado / Ambulancia',
    categoria: 'seguridad',
    prioridad: 'critica',
    descripcion:
      'Lesionado / Ambulancia: Usuario lesionado en el recinto; se requiere atención médica de urgencia.',
    acciones: 'Primeros auxilios aplicados y solicitud de ambulancia / traslado.',
  },
  {
    id: 'seguridad',
    label: 'Llamado a Seguridad / Intrusión',
    titulo: 'Llamado a Seguridad / Intrusión',
    categoria: 'seguridad',
    prioridad: 'alta',
    descripcion:
      'Llamado a Seguridad / Intrusión: Situación de riesgo o ingreso no autorizado que requiere apoyo inmediato de seguridad.',
    acciones: 'Aviso cursado a personal de seguridad y control de acceso.',
  },
  {
    id: 'agua_luz',
    label: 'Corte de Agua / Luz',
    titulo: 'Corte de Agua / Luz',
    categoria: 'infraestructura',
    prioridad: 'critica',
    descripcion:
      'Corte de Agua / Luz: Interrupción de suministro eléctrico o de agua potable en instalaciones.',
    acciones: 'Revisión de tablero / válvulas y derivación urgente a mantención.',
  },
  {
    id: 'papel_sanitario',
    label: 'Falta Papel / Sanitario',
    titulo: 'Falta Papel / Sanitario',
    categoria: 'otro',
    prioridad: 'media',
    descripcion:
      'Falta Papel / Sanitario: Desabastecimiento de papel higiénico, jabón o insumos en baños/camarines.',
    acciones: 'Notificación a personal de aseo para reposición inmediata.',
    espacioSugerido: 'Sanitarios / Camarines',
  },
  {
    id: 'red_equipamiento',
    label: 'Red / Equipamiento Roto',
    titulo: 'Red / Equipamiento Roto',
    categoria: 'equipamiento',
    prioridad: 'alta',
    descripcion:
      'Red / Equipamiento Roto: Daño en red de cancha, aro o equipamiento deportivo que afecta el uso seguro.',
    acciones: 'Elemento retirado o señalizado; se solicita reparación o reemplazo.',
  },
];

const CATEGORIAS_OPCIONES: { value: CategoriaBitacora; label: string }[] = [
  { value: 'infraestructura', label: 'Infraestructura' },
  { value: 'equipamiento', label: 'Equipamiento' },
  { value: 'seguridad', label: 'Seguridad' },
  { value: 'operacional', label: 'Operación' },
  { value: 'convivencia', label: 'Conducta / Usuarios' },
  { value: 'otro', label: 'Aseo / Sanitario / Otro' },
];

const CATEGORIA_LABELS: Record<string, string> = {
  infraestructura: 'Infraestructura',
  equipamiento: 'Equipamiento',
  seguridad: 'Seguridad',
  operacional: 'Operación',
  convivencia: 'Conducta / Usuarios',
  cierre: 'Cierre operativo',
  otro: 'Aseo / Otro',
};

const ESTADOS_BITACORA: { value: EstadoBitacora; label: string }[] = [
  { value: 'abierto', label: 'Abierto' },
  { value: 'en_proceso', label: 'En proceso' },
  { value: 'resuelto', label: 'Resuelto' },
  { value: 'cerrado', label: 'Cerrado' },
];

const PRIORIDAD_BADGE: Record<Prioridad, { label: string; className: string }> = {
  baja: {
    label: 'Baja',
    className:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700',
  },
  media: {
    label: 'Media',
    className:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  alta: {
    label: 'Alta',
    className:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  critica: {
    label: 'Crítica',
    className:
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

function normalizeEstado(raw: unknown): EstadoBitacora {
  const clean = String(raw ?? '').trim().toLowerCase();
  if (clean === 'en_proceso') return 'en_proceso';
  if (clean === 'resuelto') return 'resuelto';
  if (clean === 'cerrado') return 'cerrado';
  return 'abierto';
}

function normalizeBitacoraItem(raw: Record<string, unknown>): BitacoraItem {
  const espacioNombre =
    typeof raw.espacio === 'string' && raw.espacio.trim()
      ? raw.espacio.trim()
      : typeof raw.espacio_nombre === 'string' && raw.espacio_nombre.trim()
      ? raw.espacio_nombre.trim()
      : 'General';

  const responsable =
    typeof raw.responsable === 'string' && raw.responsable.trim()
      ? raw.responsable.trim()
      : typeof raw.responsable_actividad === 'string' && raw.responsable_actividad.trim()
      ? raw.responsable_actividad.trim()
      : typeof raw.registrado_por === 'string' && raw.registrado_por.trim()
      ? raw.registrado_por.trim()
      : '—';

  const rawPrioridad = String(raw.prioridad ?? 'media').trim().toLowerCase();
  const prioridad: Prioridad =
    rawPrioridad === 'baja' ||
    rawPrioridad === 'media' ||
    rawPrioridad === 'alta' ||
    rawPrioridad === 'critica'
      ? rawPrioridad
      : 'media';

  const tipo_registro: TipoRegistro =
    raw.tipo_registro === 'cierre_sin_novedades' ? 'cierre_sin_novedades' : 'incidente';

  return {
    id: Number(raw.id),
    fecha: typeof raw.fecha === 'string' ? raw.fecha : getTodayYMD(),
    hora: typeof raw.hora === 'string' ? raw.hora : undefined,
    tipo_registro,
    espacio: espacioNombre,
    espacio_id: typeof raw.espacio_id === 'number' ? raw.espacio_id : null,
    categoria: typeof raw.categoria === 'string' ? raw.categoria : 'operacional',
    prioridad,
    responsable,
    responsable_solucion:
      typeof raw.responsable_solucion === 'string' ? raw.responsable_solucion : null,
    descripcion: typeof raw.descripcion === 'string' ? raw.descripcion : '',
    acciones: typeof raw.acciones === 'string' ? raw.acciones : null,
    estado: normalizeEstado(raw.estado),
    created_at: typeof raw.created_at === 'string' ? raw.created_at : null,
  };
}

function mapCategoriaToMantenimiento(
  categoria: string,
  descripcion: string
): CategoriaMantenimiento {
  const cat = categoria.trim().toLowerCase();
  const desc = descripcion.toLowerCase();

  if (
    desc.includes('agua') ||
    desc.includes('luz') ||
    desc.includes('eléctric') ||
    desc.includes('electric')
  ) {
    return 'servicios_basicos';
  }
  if (
    desc.includes('papel') ||
    desc.includes('sanitario') ||
    desc.includes('baño') ||
    desc.includes('aseo') ||
    cat.includes('aseo') ||
    cat.includes('limpieza')
  ) {
    return 'limpieza';
  }
  if (cat === 'equipamiento' || desc.includes('red') || desc.includes('equipamiento')) {
    return 'equipamiento';
  }
  if (cat === 'seguridad') return 'seguridad';
  if (cat === 'infraestructura') return 'infraestructura';
  return 'otro';
}

interface ParsedBitacoraDetalle {
  personaInvolucrada: string | null;
  areaAfectada: string | null;
  detalle: string;
}

const PERSONA_TAG_RE = /\[Persona\s+que\s+ingres[oó]\s*:\s*([^\]]+)\]/i;
const AREA_TAG_RE = /\[[ÁA]rea\s*\/\s*Sistema\s*:\s*([^\]]+)\]/i;
const STRUCTURED_PREFIX_RE =
  /^\s*(?:\[(?:Persona\s+que\s+ingres[oó]|[ÁA]rea\s*\/\s*Sistema)\s*:[^\]]*\]\s*(?:·\s*)?)+/i;

function parseBitacoraDetalle(rawDescripcion: string): ParsedBitacoraDetalle {
  const personaMatch = rawDescripcion.match(PERSONA_TAG_RE);
  const areaMatch = rawDescripcion.match(AREA_TAG_RE);
  const detalle = rawDescripcion.replace(STRUCTURED_PREFIX_RE, '').trim();

  return {
    personaInvolucrada: personaMatch?.[1]?.trim() || null,
    areaAfectada: areaMatch?.[1]?.trim() || null,
    detalle: detalle || rawDescripcion.trim(),
  };
}

function sanitizeTagValue(value: string): string {
  return value.trim().replace(/[\[\]]/g, '').replace(/\s+/g, ' ');
}

function isSecurityAlertItem(item: BitacoraItem, parsed: ParsedBitacoraDetalle): boolean {
  if (item.tipo_registro === 'cierre_sin_novedades') return false;
  if (item.categoria.trim().toLowerCase() === 'seguridad') return true;
  if (parsed.personaInvolucrada) return true;
  return /intrusi[oó]n|llamado a seguridad/i.test(item.descripcion);
}

function buildTicketTitle(item: BitacoraItem): string {
  const { detalle } = parseBitacoraDetalle(item.descripcion);
  const clean = detalle.trim().replace(/\s+/g, ' ');
  if (!clean) return `Incidente #${item.id}`;
  const colonIdx = clean.indexOf(':');
  if (colonIdx > 3 && colonIdx <= 65) {
    return clean.slice(0, colonIdx).trim();
  }
  return clean.length > 90 ? `${clean.slice(0, 87).trim()}...` : clean;
}

function BitacoraAlertBadges({
  isSeguridad,
  parsed,
  espacio,
}: {
  isSeguridad: boolean;
  parsed: ParsedBitacoraDetalle;
  espacio: string;
}) {
  if (isSeguridad) {
    return (
      <div className="mb-1.5 inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/40 text-xs">
        <span className="inline-flex items-center gap-1.5 font-semibold text-red-700 dark:text-red-300">
          <svg
            className="w-4 h-4 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.75}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          <span>Persona que ingresó: {parsed.personaInvolucrada || 'No declarada'}</span>
        </span>
        <span className="text-red-300 dark:text-red-800" aria-hidden="true">
          ·
        </span>
        <span className="inline-flex items-center px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/50 text-[11px] font-medium text-amber-800 dark:text-amber-300">
          Área/Sistema: {parsed.areaAfectada || espacio}
        </span>
      </div>
    );
  }

  if (!parsed.personaInvolucrada && !parsed.areaAfectada) return null;

  return (
    <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
      {parsed.personaInvolucrada && (
        <span className="inline-flex items-center px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
          Involucrado: {parsed.personaInvolucrada}
        </span>
      )}
      {parsed.areaAfectada && (
        <span className="inline-flex items-center px-2 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
          Área/Sistema: {parsed.areaAfectada}
        </span>
      )}
    </div>
  );
}

function BitacoraItemActions({
  item,
  isCierre,
  isDerivado,
  isDerivando,
  isUpdating,
  compactLabel,
  onDerivar,
  onEstadoChange,
}: {
  item: BitacoraItem;
  isCierre: boolean;
  isDerivado: boolean;
  isDerivando: boolean;
  isUpdating: boolean;
  compactLabel?: boolean;
  onDerivar: (item: BitacoraItem) => void;
  onEstadoChange: (id: number, estado: EstadoBitacora) => void;
}) {
  return (
    <div className="inline-flex items-center justify-end gap-2 flex-wrap">
      {!isCierre &&
        (isDerivado ? (
          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60">
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
            Derivado
          </span>
        ) : (
          <button
            type="button"
            disabled={isDerivando}
            onClick={() => onDerivar(item)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:text-emerald-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 transition cursor-pointer disabled:opacity-50"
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
              <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" />
            </svg>
            {isDerivando ? 'Derivando...' : compactLabel ? 'Derivar' : 'Derivar a Mantenimiento'}
          </button>
        ))}

      <select
        aria-label={`Cambiar estado del registro ${item.id}`}
        value={item.estado}
        disabled={isUpdating}
        onChange={(e) => onEstadoChange(item.id, e.target.value as EstadoBitacora)}
        className="px-2.5 py-1 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer disabled:opacity-50"
      >
        {ESTADOS_BITACORA.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export default function BitacoraPanel({ user }: BitacoraPanelProps) {
  const defaultResponsable = user.nombre || user.usuario;

  const [registros, setRegistros] = useState<BitacoraItem[]>([]);
  const [espacios, setEspacios] = useState<EspacioOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [derivadosIds, setDerivadosIds] = useState<Set<number>>(() => new Set());
  const [derivandoId, setDerivandoId] = useState<number | null>(null);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Form mode: incident/observation vs closing without incidents
  const [modo, setModo] = useState<'incidente' | 'cierre_sin_novedades'>('incidente');
  const [espacio, setEspacio] = useState('Sala de Máquinas');
  const [categoria, setCategoria] = useState<CategoriaBitacora>('infraestructura');
  const [prioridad, setPrioridad] = useState<Prioridad>('media');
  const [responsable, setResponsable] = useState(defaultResponsable);
  const [personaInvolucrada, setPersonaInvolucrada] = useState('');
  const [areaAfectada, setAreaAfectada] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [acciones, setAcciones] = useState('');
  const personaInputRef = useRef<HTMLInputElement | null>(null);
  const isSeguridadSelected = modo === 'incidente' && categoria === 'seguridad';

  // Table filters
  const [estadoFilter, setEstadoFilter] = useState<string>('todos');
  const [prioridadFilter, setPrioridadFilter] = useState<string>('todas');
  const [search, setSearch] = useState('');

  const fetchBitacora = useCallback(async (): Promise<{
    items: BitacoraItem[] | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/bitacora', { cache: 'no-store' });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        return {
          items: null,
          error: body.error || `Error HTTP ${res.status}`,
        };
      }
      const data = await res.json();
      const rawList = Array.isArray(data.registros)
        ? data.registros
        : Array.isArray(data.items)
        ? data.items
        : Array.isArray(data)
        ? data
        : [];
      return {
        items: rawList.map((item: unknown) =>
          normalizeBitacoraItem(item as Record<string, unknown>)
        ),
        error: null,
      };
    } catch (err) {
      return {
        items: null,
        error: err instanceof Error ? err.message : 'No se pudo cargar la bitácora',
      };
    }
  }, []);

  const cargarBitacora = useCallback(async () => {
    const { items, error } = await fetchBitacora();
    if (items) setRegistros(items);
    if (error) setFeedback({ type: 'error', message: error });
    setLoading(false);
  }, [fetchBitacora]);

  const fetchDerivadosMantenimiento = useCallback(async (): Promise<Set<number> | null> => {
    try {
      const res = await fetch('/api/mantenimiento', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = await res.json().catch(() => ({}));
      if (!Array.isArray(data.tickets)) return null;
      const ids = new Set<number>();
      for (const t of data.tickets as Array<{ incidente_id?: number | null }>) {
        if (typeof t.incidente_id === 'number' && t.incidente_id > 0) {
          ids.add(t.incidente_id);
        }
      }
      return ids;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchBitacora().then(({ items, error }) => {
      if (!active) return;
      if (items) setRegistros(items);
      if (error) setFeedback({ type: 'error', message: error });
      setLoading(false);
    });
    void fetchDerivadosMantenimiento().then((ids) => {
      if (active && ids) setDerivadosIds(ids);
    });
    fetch('/api/espacios?activos=true', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.espacios) && data.espacios.length > 0) {
          setEspacios(data.espacios);
          setEspacio(data.espacios[0].nombre);
        }
      })
      .catch(() => {
        // keep default space options
      });
    return () => {
      active = false;
    };
  }, [fetchBitacora, fetchDerivadosMantenimiento]);

  const handleApplyQuickPreset = (preset: QuickPreset) => {
    setModo('incidente');
    setActivePresetId(preset.id);
    setCategoria(preset.categoria);
    setPrioridad(preset.prioridad);
    setDescripcion(preset.descripcion);
    setAcciones(preset.acciones);
    if (preset.espacioSugerido) {
      setEspacio(preset.espacioSugerido);
      setAreaAfectada(preset.espacioSugerido);
    }
    setFeedback(null);
    if (preset.categoria === 'seguridad') {
      requestAnimationFrame(() => {
        personaInputRef.current?.focus();
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isCierre = modo === 'cierre_sin_novedades';
    const isSeguridad = !isCierre && categoria === 'seguridad';
    const personaClean = sanitizeTagValue(personaInvolucrada);
    const areaClean = sanitizeTagValue(areaAfectada);

    if (isSeguridad && !personaClean) {
      setFeedback({
        type: 'error',
        message:
          'En alertas de Seguridad / Intrusión es obligatorio declarar la persona que ingresó o está involucrada.',
      });
      personaInputRef.current?.focus();
      return;
    }

    const descBase = isCierre
      ? descripcion.trim() || 'Cierre operativo de jornada sin novedades.'
      : descripcion.trim();

    if (!descBase) {
      setFeedback({ type: 'error', message: 'La descripción es obligatoria' });
      return;
    }

    const areaFinal = areaClean || (isSeguridad ? sanitizeTagValue(espacio) || 'Recinto general' : '');
    const prefixParts: string[] = [];
    if (!isCierre && personaClean) {
      prefixParts.push(`[Persona que ingresó: ${personaClean}]`);
    }
    if (!isCierre && areaFinal) {
      prefixParts.push(`[Área/Sistema: ${areaFinal}]`);
    }

    const descFinal =
      prefixParts.length > 0 ? `${prefixParts.join(' · ')} ${descBase}` : descBase;

    if (descFinal.length > 1000) {
      setFeedback({
        type: 'error',
        message: 'La descripción combinada supera el máximo de 1000 caracteres.',
      });
      return;
    }

    const matchedEspacio = espacios.find((sp) => sp.nombre === espacio);

    setSaving(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/bitacora', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fecha: getTodayYMD(),
          tipo_registro: isCierre ? 'cierre_sin_novedades' : 'incidente',
          espacio_id: matchedEspacio ? matchedEspacio.id : null,
          espacio: espacio.trim() || 'General',
          categoria: isCierre ? 'cierre' : categoria,
          prioridad: isCierre ? 'baja' : prioridad,
          responsable_actividad: responsable.trim() || defaultResponsable,
          descripcion: descFinal,
          acciones: isCierre ? 'Jornada cerrada sin incidentes' : acciones.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo guardar el registro');
      }
      setPersonaInvolucrada('');
      setAreaAfectada('');
      setDescripcion('');
      setAcciones('');
      setActivePresetId(null);
      setFeedback({
        type: 'success',
        message: isCierre
          ? 'Cierre operativo sin novedades registrado'
          : 'Incidente / observación registrado en bitácora',
      });
      await cargarBitacora();
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al guardar en bitácora',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleEstadoChange = async (id: number, nuevoEstado: EstadoBitacora) => {
    setUpdatingId(id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/bitacora/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo actualizar el estado');
      }
      setRegistros((prev) =>
        prev.map((item) => (item.id === id ? { ...item, estado: nuevoEstado } : item))
      );
      setFeedback({ type: 'success', message: `Registro #${id} actualizado` });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al actualizar estado',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleDerivarMantenimiento = async (item: BitacoraItem) => {
    if (derivadosIds.has(item.id)) return;
    setDerivandoId(item.id);
    setFeedback(null);

    const descripcionTicket = item.acciones
      ? `${item.descripcion}\n\nAcciones en bitácora: ${item.acciones}`
      : item.descripcion;

    try {
      const res = await fetch('/api/mantenimiento', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          espacio_nombre: item.espacio || 'General',
          titulo: buildTicketTitle(item),
          categoria: mapCategoriaToMantenimiento(item.categoria, item.descripcion),
          prioridad: item.prioridad,
          asignado_a: item.responsable_solucion || '',
          descripcion: descripcionTicket,
          incidente_id: item.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'No se pudo derivar el incidente a Mantenimiento');
      }
      setDerivadosIds((prev) => {
        const next = new Set(prev);
        next.add(item.id);
        return next;
      });
      const ticketId = data?.ticket?.id;
      setFeedback({
        type: 'success',
        message: ticketId
          ? `Incidente #${item.id} derivado a Mantenimiento (Ticket #${ticketId})`
          : `Incidente #${item.id} derivado a Mantenimiento`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Error al derivar a Mantenimiento',
      });
    } finally {
      setDerivandoId(null);
    }
  };

  const filteredRegistros = useMemo(() => {
    const q = search.trim().toLowerCase();
    return registros.filter((r) => {
      if (estadoFilter !== 'todos' && r.estado !== estadoFilter) return false;
      if (prioridadFilter !== 'todas' && r.prioridad !== prioridadFilter) return false;
      if (q) {
        const hay = `${r.espacio} ${r.categoria} ${r.descripcion} ${r.responsable} ${r.acciones ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [registros, estadoFilter, prioridadFilter, search]);

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const resueltos = filteredRegistros.filter(
        (r) => r.estado === 'resuelto' || r.estado === 'cerrado'
      ).length;
      const pendientes = filteredRegistros.length - resueltos;
      await generarPdfInstitucional({
        titulo: 'Bitácora Operativa e Incidentes',
        subtitulo: 'Registro institucional de novedades, incidentes y cierres operativos',
        periodo: getTodayYMD(),
        filtros: `Estado: ${estadoFilter} · Prioridad: ${prioridadFilter}`,
        responsable: defaultResponsable,
        resumen: [
          { label: 'Total Registros', value: filteredRegistros.length },
          { label: 'Pendientes / Activos', value: pendientes },
          { label: 'Resueltos / Cerrados', value: resueltos },
        ],
        columnas: [
          'Fecha',
          'Tipo',
          'Espacio',
          'Categoría',
          'Prioridad',
          'Descripción',
          'Responsable',
          'Estado',
        ],
        filas: filteredRegistros.map((r) => [
          r.fecha || r.created_at?.slice(0, 10) || '—',
          r.tipo_registro === 'cierre_sin_novedades' ? 'Cierre sin novedades' : 'Incidente / Obs.',
          r.espacio,
          CATEGORIA_LABELS[r.categoria] ?? r.categoria,
          r.prioridad.toUpperCase(),
          r.descripcion,
          r.responsable,
          ESTADOS_BITACORA.find((e) => e.value === r.estado)?.label ?? r.estado,
        ]),
        nombreArchivo: `bitacora-operativa-${getTodayYMD()}.pdf`,
      });
    } catch {
      setFeedback({ type: 'error', message: 'No se pudo generar el PDF de bitácora' });
    } finally {
      setExportingPdf(false);
    }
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
            className="text-xs underline opacity-80 hover:opacity-100 shrink-0 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Acceso rápido de incidente */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 px-5 py-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <svg
              className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
              Acceso rápido de incidente
            </span>
          </div>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Rellena título, categoría y severidad en 1 clic
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {QUICK_INCIDENT_PRESETS.map((preset) => {
            const isSelected = activePresetId === preset.id && modo === 'incidente';
            const prioMeta = PRIORIDAD_BADGE[preset.prioridad];
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyQuickPreset(preset)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500/60 text-emerald-800 dark:text-emerald-300'
                    : 'bg-zinc-50 dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:border-emerald-400 dark:hover:border-emerald-700 hover:bg-emerald-50/50 dark:hover:bg-emerald-950/20'
                }`}
              >
                <span>{preset.label}</span>
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium uppercase tracking-wider border ${prioMeta.className}`}
                >
                  {prioMeta.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Registration Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Nuevo Registro de Bitácora
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Documenta incidentes, observaciones o registra el cierre operativo sin novedades.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setModo('incidente')}
              className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                modo === 'incidente'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Incidente / Observación
            </button>
            <button
              type="button"
              onClick={() => {
                setModo('cierre_sin_novedades');
                setActivePresetId(null);
              }}
              className={`px-3 py-1.5 rounded-md font-medium transition cursor-pointer ${
                modo === 'cierre_sin_novedades'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              Cierre sin novedades
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Espacio
            </label>
            {espacios.length > 0 ? (
              <select
                value={espacio}
                onChange={(e) => setEspacio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
              >
                {espacios.map((e) => (
                  <option key={e.id} value={e.nombre}>
                    {e.nombre}
                  </option>
                ))}
                <option value="Sanitarios / Camarines">Sanitarios / Camarines</option>
                <option value="General">General / Recinto completo</option>
              </select>
            ) : (
              <input
                type="text"
                value={espacio}
                onChange={(e) => setEspacio(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            )}
          </div>

          {modo === 'incidente' && (
            <>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Categoría
                </label>
                <select
                  value={categoria}
                  onChange={(e) => setCategoria(e.target.value as CategoriaBitacora)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  {CATEGORIAS_OPCIONES.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                  Prioridad
                </label>
                <select
                  value={prioridad}
                  onChange={(e) => setPrioridad(e.target.value as Prioridad)}
                  className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 cursor-pointer"
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                  <option value="critica">Crítica</option>
                </select>
              </div>
            </>
          )}

          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              Responsable
            </label>
            <input
              type="text"
              value={responsable}
              onChange={(e) => setResponsable(e.target.value)}
              required
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        {modo === 'incidente' && (
          <div
            className={`grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border p-3 transition ${
              isSeguridadSelected
                ? 'border-red-300 dark:border-red-900/70 bg-red-50/50 dark:bg-red-950/20'
                : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40'
            }`}
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="bitacora-persona-involucrada"
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider ${
                    isSeguridadSelected
                      ? 'text-red-700 dark:text-red-300'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {isSeguridadSelected && (
                    <svg
                      className="w-4 h-4 shrink-0 text-red-600 dark:text-red-400"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <line x1="12" y1="8" x2="12" y2="12" />
                      <line x1="12" y1="16" x2="12.01" y2="16" />
                    </svg>
                  )}
                  <span>
                    {isSeguridadSelected
                      ? 'Persona que ingresó / Involucrada'
                      : 'Persona involucrada / Quien ingresó'}
                  </span>
                </label>
                {isSeguridadSelected && (
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">
                    Obligatorio
                  </span>
                )}
              </div>
              <input
                id="bitacora-persona-involucrada"
                ref={personaInputRef}
                type="text"
                value={personaInvolucrada}
                onChange={(e) => setPersonaInvolucrada(e.target.value)}
                required={isSeguridadSelected}
                aria-required={isSeguridadSelected}
                placeholder="Ej. Nombre, RUT o descripción de quien ingresó al recinto / oficina / sistema"
                className={`w-full px-3 py-2 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 border focus:outline-none focus:ring-2 ${
                  isSeguridadSelected
                    ? 'bg-white dark:bg-zinc-950 border-red-300 dark:border-red-800 focus:ring-red-500/20 focus:border-red-500'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600/20 focus:border-emerald-600'
                }`}
              />
              {isSeguridadSelected && (
                <p className="mt-1 text-[11px] text-red-700 dark:text-red-300">
                  Obligatorio en alertas de seguridad o intrusión para trazabilidad inmediata.
                </p>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="bitacora-area-afectada"
                  className={`inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider ${
                    isSeguridadSelected
                      ? 'text-amber-800 dark:text-amber-300'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {isSeguridadSelected && (
                    <svg
                      className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                  )}
                  <span>Área / Sistema afectado</span>
                </label>
                {isSeguridadSelected && (
                  <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                    Si queda vacío usa el Espacio
                  </span>
                )}
              </div>
              <input
                id="bitacora-area-afectada"
                type="text"
                value={areaAfectada}
                onChange={(e) => setAreaAfectada(e.target.value)}
                placeholder="Ej. Oficina administración, Sala de Máquinas, Sistema web"
                className={`w-full px-3 py-2 rounded-lg text-xs text-zinc-900 dark:text-zinc-100 border focus:outline-none focus:ring-2 ${
                  isSeguridadSelected
                    ? 'bg-white dark:bg-zinc-950 border-amber-300 dark:border-amber-800/70 focus:ring-amber-500/20 focus:border-amber-500'
                    : 'bg-white dark:bg-zinc-950 border-zinc-200 dark:border-zinc-800 focus:ring-emerald-600/20 focus:border-emerald-600'
                }`}
              />
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
              {modo === 'cierre_sin_novedades' ? 'Nota de cierre (opcional)' : 'Descripción'}
            </label>
            <textarea
              rows={2}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              required={modo === 'incidente'}
              placeholder={
                modo === 'cierre_sin_novedades'
                  ? 'Cierre operativo de jornada sin novedades.'
                  : 'Describe lo ocurrido con detalle...'
              }
              className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
            />
          </div>

          {modo === 'incidente' && (
            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1">
                Acciones tomadas (opcional)
              </label>
              <textarea
                rows={2}
                value={acciones}
                onChange={(e) => setAcciones(e.target.value)}
                placeholder="Medidas inmediatas aplicadas o derivación..."
                className="w-full px-3 py-2 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 resize-none"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
          >
            {saving
              ? 'Guardando...'
              : modo === 'cierre_sin_novedades'
              ? 'Registrar Cierre sin Novedades'
              : 'Registrar en Bitácora'}
          </button>
        </div>
      </form>

      {/* Table & Export */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Registros de Bitácora
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {filteredRegistros.length} de {registros.length} registro(s)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar..."
              className="px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 w-36 sm:w-44"
            />
            <select
              value={estadoFilter}
              onChange={(e) => setEstadoFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
            >
              <option value="todos">Todos los estados</option>
              {ESTADOS_BITACORA.map((e) => (
                <option key={e.value} value={e.value}>
                  {e.label}
                </option>
              ))}
            </select>
            <select
              value={prioridadFilter}
              onChange={(e) => setPrioridadFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 cursor-pointer"
            >
              <option value="todas">Todas prioridades</option>
              <option value="baja">Baja</option>
              <option value="media">Media</option>
              <option value="alta">Alta</option>
              <option value="critica">Crítica</option>
            </select>

            <button
              type="button"
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-medium transition cursor-pointer disabled:opacity-50"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="12" y1="18" x2="12" y2="12" />
                <polyline points="9 15 12 18 15 15" />
              </svg>
              {exportingPdf ? 'Generando...' : 'Exportar PDF'}
            </button>
          </div>
        </div>

        <div>
          {loading ? (
            <div className="p-6 text-xs text-zinc-500 dark:text-zinc-400">Cargando bitácora...</div>
          ) : filteredRegistros.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No se encontraron registros en la bitácora.
            </div>
          ) : (
            <>
              {/* Mobile responsive cards */}
              <div className="md:hidden divide-y divide-zinc-200 dark:divide-zinc-800">
                {filteredRegistros.map((r) => {
                  const prio = PRIORIDAD_BADGE[r.prioridad] ?? PRIORIDAD_BADGE.media;
                  const isCierre = r.tipo_registro === 'cierre_sin_novedades';
                  const isDerivado = derivadosIds.has(r.id);
                  const isDerivando = derivandoId === r.id;
                  const parsed = parseBitacoraDetalle(r.descripcion);
                  const isSeguridad = isSecurityAlertItem(r, parsed);

                  return (
                    <div key={r.id} className="p-4 space-y-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-medium text-zinc-900 dark:text-zinc-100">
                            {r.espacio}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                            {r.fecha || r.created_at?.slice(0, 10) || '—'}
                            {r.hora ? ` · ${r.hora}` : ''} ·{' '}
                            {isCierre
                              ? 'Cierre sin novedades'
                              : CATEGORIA_LABELS[r.categoria] ?? r.categoria}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border shrink-0 ${prio.className}`}
                        >
                          {prio.label}
                        </span>
                      </div>

                      <BitacoraAlertBadges
                        isSeguridad={isSeguridad}
                        parsed={parsed}
                        espacio={r.espacio}
                      />

                      <div className="text-zinc-900 dark:text-zinc-100">{parsed.detalle}</div>
                      {r.acciones && (
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Acción: {r.acciones}
                        </div>
                      )}

                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Resp.: <strong className="font-medium text-zinc-700 dark:text-zinc-300">{r.responsable}</strong>
                        </span>
                        <BitacoraItemActions
                          item={r}
                          isCierre={isCierre}
                          isDerivado={isDerivado}
                          isDerivando={isDerivando}
                          isUpdating={updatingId === r.id}
                          compactLabel
                          onDerivar={handleDerivarMantenimiento}
                          onEstadoChange={handleEstadoChange}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full min-w-[840px]">
                  <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
                    <tr>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Fecha
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Espacio / Categoría
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Prioridad
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Detalle
                      </th>
                      <th className="px-4 py-2.5 text-left text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Responsable
                      </th>
                      <th className="px-4 py-2.5 text-right text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Estado / Derivación
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800 text-xs">
                    {filteredRegistros.map((r) => {
                      const prio = PRIORIDAD_BADGE[r.prioridad] ?? PRIORIDAD_BADGE.media;
                      const isCierre = r.tipo_registro === 'cierre_sin_novedades';
                      const isDerivado = derivadosIds.has(r.id);
                      const isDerivando = derivandoId === r.id;
                      const parsed = parseBitacoraDetalle(r.descripcion);
                      const isSeguridad = isSecurityAlertItem(r, parsed);

                      return (
                        <tr key={r.id} className="hover:bg-zinc-50/70 dark:hover:bg-zinc-800/30 align-top">
                          <td className="px-4 py-3 tabular-nums whitespace-nowrap text-zinc-700 dark:text-zinc-300">
                            <div>{r.fecha || r.created_at?.slice(0, 10) || '—'}</div>
                            {r.hora && (
                              <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                {r.hora}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-medium text-zinc-900 dark:text-zinc-100">
                              {r.espacio}
                            </div>
                            <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                              {isCierre
                                ? 'Cierre sin novedades'
                                : CATEGORIA_LABELS[r.categoria] ?? r.categoria}
                            </div>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium uppercase tracking-wider border ${prio.className}`}
                            >
                              {prio.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-md">
                            <BitacoraAlertBadges
                              isSeguridad={isSeguridad}
                              parsed={parsed}
                              espacio={r.espacio}
                            />
                            <div className="text-zinc-900 dark:text-zinc-100">{parsed.detalle}</div>
                            {r.acciones && (
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                                Acción: {r.acciones}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-zinc-700 dark:text-zinc-300 whitespace-nowrap">
                            {r.responsable}
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap">
                            <BitacoraItemActions
                              item={r}
                              isCierre={isCierre}
                              isDerivado={isDerivado}
                              isDerivando={isDerivando}
                              isUpdating={updatingId === r.id}
                              onDerivar={handleDerivarMantenimiento}
                              onEstadoChange={handleEstadoChange}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
