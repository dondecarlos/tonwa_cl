'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  formatearRutConDv,
  validarCorreoElectronico,
  validarRutChileno,
  validarTelefonoChilenoPersonal,
} from '@/lib/validaciones-cl';

export type TipoResponsable = string;
type FiltroTipoResponsable = 'todos' | 'clubes_particulares' | TipoResponsable;

interface ResponsableItem {
  id: number;
  nombre: string;
  tipo: TipoResponsable;
  especialidades: string | null;
  rut: string | null;
  telefono: string | null;
  correo: string | null;
  activo: number;
  created_at?: string | null;
}

interface ResponsablesPanelProps {
  canEdit?: boolean;
}

interface TipoOption {
  value: string;
  label: string;
}

const DEFAULT_TIPO_OPTIONS: TipoOption[] = [
  { value: 'profesor', label: 'Profesor' },
  { value: 'encargado_area', label: 'Encargado de Área' },
  { value: 'trabajador', label: 'Trabajador' },
  { value: 'club', label: 'Club' },
  { value: 'particular', label: 'Particular' },
];

const TIPO_META: Record<string, { label: string; badgeClass: string }> = {
  profesor: {
    label: 'Profesor',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60',
  },
  encargado_area: {
    label: 'Encargado de Área',
    badgeClass:
      'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 border-sky-200 dark:border-sky-900/60',
  },
  trabajador: {
    label: 'Trabajador',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-900/60',
  },
  club: {
    label: 'Club',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-900/60',
  },
  particular: {
    label: 'Particular',
    badgeClass:
      'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700',
  },
};

const CUSTOM_BADGE_CLASS =
  'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-900/60';

const BASE_ESPECIALIDADES: string[] = [
  'Sala de Máquinas',
  'Cancha de Fútbol',
  'Cancha de Vóleibol',
  'Gimnasio',
  'Zumba',
  'Baile Entretenido',
  'Fútbol',
  'Vóleibol',
  'Funcional',
  'Spinning',
  'Pilates',
  'Yoga',
];

function formatTipoLabel(value: string): string {
  const meta = TIPO_META[value];
  if (meta) return meta.label;
  return value
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function getTipoMeta(tipo: string): { label: string; badgeClass: string } {
  return (
    TIPO_META[tipo] ?? {
      label: formatTipoLabel(tipo),
      badgeClass: CUSTOM_BADGE_CLASS,
    }
  );
}

function normalizeSearchKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function parseEspecialidadesList(raw: string | null | undefined): string[] {
  if (!raw) return [];
  const seen = new Set<string>();
  const list: string[] = [];
  for (const part of raw.split(',')) {
    const clean = part.trim();
    if (!clean) continue;
    const key = normalizeSearchKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(clean);
  }
  return list;
}

function normalizeTipoResponsable(raw: unknown): TipoResponsable {
  const clean = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (!clean) return 'profesor';

  const sinAcentos = clean.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (sinAcentos === 'profesor') return 'profesor';
  if (
    sinAcentos === 'encargado_area' ||
    sinAcentos === 'encargado de area' ||
    sinAcentos === 'encargado'
  ) {
    return 'encargado_area';
  }
  if (sinAcentos === 'trabajador') return 'trabajador';
  if (sinAcentos === 'club') return 'club';
  if (sinAcentos === 'particular') return 'particular';
  return clean;
}

function normalizeResponsable(raw: Record<string, unknown>): ResponsableItem {
  const rawActivo = raw.activo;
  const activo =
    rawActivo === undefined
      ? 1
      : rawActivo === true || rawActivo === 1 || rawActivo === '1'
      ? 1
      : 0;

  return {
    id: Number(raw.id),
    nombre: String(raw.nombre ?? ''),
    tipo: normalizeTipoResponsable(raw.tipo),
    especialidades:
      typeof raw.especialidades === 'string'
        ? raw.especialidades
        : typeof raw.areas === 'string'
        ? raw.areas
        : typeof raw.especialidad === 'string'
        ? raw.especialidad
        : null,
    rut: typeof raw.rut === 'string' ? raw.rut : null,
    telefono:
      typeof raw.telefono === 'string'
        ? raw.telefono
        : typeof raw.fono === 'string'
        ? raw.fono
        : null,
    correo:
      typeof raw.correo === 'string'
        ? raw.correo
        : typeof raw.email === 'string'
        ? raw.email
        : null,
    activo,
    created_at: typeof raw.created_at === 'string' ? raw.created_at : null,
  };
}

export default function ResponsablesPanel({ canEdit = true }: ResponsablesPanelProps) {
  const [responsables, setResponsables] = useState<ResponsableItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; message: string } | null>(
    null
  );

  // Filter state
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipoResponsable>('todos');

  // Form state (create / edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [tipo, setTipo] = useState<TipoResponsable>('profesor');
  const [customTipos, setCustomTipos] = useState<TipoOption[]>([]);
  const [showCrearTipo, setShowCrearTipo] = useState(false);
  const [nuevoTipo, setNuevoTipo] = useState('');

  const [selectedEspecialidades, setSelectedEspecialidades] = useState<string[]>([]);
  const [customEspecialidades, setCustomEspecialidades] = useState<string[]>([]);
  const [especialidadSearch, setEspecialidadSearch] = useState('');
  const [showCrearEspecialidad, setShowCrearEspecialidad] = useState(false);
  const [nuevaEspecialidad, setNuevaEspecialidad] = useState('');

  const [rut, setRut] = useState('');
  const [telefono, setTelefono] = useState('');
  const [correo, setCorreo] = useState('');
  const [activo, setActivo] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchResponsables = useCallback(async (): Promise<{
    items: ResponsableItem[] | null;
    error: string | null;
  }> => {
    try {
      const res = await fetch('/api/responsables', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          items: null,
          error: data.error || 'No se pudieron cargar los responsables',
        };
      }
      const rawList = Array.isArray(data)
        ? data
        : data.responsables ?? data.items ?? data.data ?? [];
      return {
        items: Array.isArray(rawList)
          ? rawList.map((item) => normalizeResponsable(item as Record<string, unknown>))
          : [],
        error: null,
      };
    } catch {
      return {
        items: null,
        error: 'Error de conexión al cargar responsables',
      };
    }
  }, []);

  const cargarResponsables = useCallback(async () => {
    const { items, error } = await fetchResponsables();
    if (items) setResponsables(items);
    if (error) setFeedback({ type: 'error', message: error });
    setLoading(false);
  }, [fetchResponsables]);

  useEffect(() => {
    let active = true;
    void fetchResponsables().then(({ items, error }) => {
      if (!active) return;
      if (items) setResponsables(items);
      if (error) setFeedback({ type: 'error', message: error });
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [fetchResponsables]);

  const tipoOptions = useMemo(() => {
    const map = new Map<string, TipoOption>();
    for (const opt of DEFAULT_TIPO_OPTIONS) {
      map.set(opt.value, opt);
    }
    for (const opt of customTipos) {
      if (!map.has(opt.value)) {
        map.set(opt.value, opt);
      }
    }
    for (const r of responsables) {
      if (r.tipo && !map.has(r.tipo)) {
        map.set(r.tipo, { value: r.tipo, label: formatTipoLabel(r.tipo) });
      }
    }
    return Array.from(map.values());
  }, [customTipos, responsables]);

  const especialidadesCatalogo = useMemo(() => {
    const map = new Map<string, string>();
    const addItem = (item: string) => {
      const clean = item.trim();
      if (!clean) return;
      const key = normalizeSearchKey(clean);
      if (!map.has(key)) map.set(key, clean);
    };

    for (const base of BASE_ESPECIALIDADES) addItem(base);
    for (const r of responsables) {
      for (const esp of parseEspecialidadesList(r.especialidades)) {
        addItem(esp);
      }
    }
    for (const custom of customEspecialidades) addItem(custom);
    for (const selected of selectedEspecialidades) addItem(selected);

    return Array.from(map.values());
  }, [responsables, customEspecialidades, selectedEspecialidades]);

  const filteredEspecialidades = useMemo(() => {
    const q = normalizeSearchKey(especialidadSearch);
    if (!q) return especialidadesCatalogo;
    return especialidadesCatalogo.filter((esp) =>
      normalizeSearchKey(esp).includes(q)
    );
  }, [especialidadesCatalogo, especialidadSearch]);

  const resetForm = () => {
    setEditingId(null);
    setNombre('');
    setTipo('profesor');
    setShowCrearTipo(false);
    setNuevoTipo('');
    setSelectedEspecialidades([]);
    setEspecialidadSearch('');
    setShowCrearEspecialidad(false);
    setNuevaEspecialidad('');
    setRut('');
    setTelefono('');
    setCorreo('');
    setActivo(true);
  };

  const handleStartEdit = (item: ResponsableItem) => {
    setEditingId(item.id);
    setNombre(item.nombre);
    setTipo(item.tipo);
    setShowCrearTipo(false);
    setNuevoTipo('');
    setSelectedEspecialidades(parseEspecialidadesList(item.especialidades));
    setEspecialidadSearch('');
    setShowCrearEspecialidad(false);
    setNuevaEspecialidad('');
    setRut(item.rut ?? '');
    setTelefono(item.telefono ?? '');
    setCorreo(item.correo ?? '');
    setActivo(item.activo !== 0);
    setFeedback(null);
  };

  const handleAgregarTipo = () => {
    const cleanText = nuevoTipo.trim().replace(/\s+/g, ' ');
    const value = cleanText.toLowerCase();
    if (!value || value.length < 2 || value.length > 40) {
      setFeedback({
        type: 'error',
        message: 'El nuevo tipo debe tener entre 2 y 40 caracteres.',
      });
      return;
    }
    if (!/^[a-z0-9áéíóúüñ][a-z0-9áéíóúüñ _-]*[a-z0-9áéíóúüñ]$/.test(value)) {
      setFeedback({
        type: 'error',
        message: 'El tipo solo puede incluir letras, números, espacios, guiones o guión bajo.',
      });
      return;
    }

    const label = formatTipoLabel(cleanText);
    setCustomTipos((prev) =>
      prev.some((opt) => opt.value === value) ? prev : [...prev, { value, label }]
    );
    setTipo(value);
    setNuevoTipo('');
    setShowCrearTipo(false);
    setFeedback(null);
  };

  const handleAgregarEspecialidad = () => {
    const clean = nuevaEspecialidad.trim().replace(/\s+/g, ' ');
    if (!clean) {
      setFeedback({
        type: 'error',
        message: 'Ingresa el nombre de la especialidad o área.',
      });
      return;
    }
    const key = normalizeSearchKey(clean);
    const existing = especialidadesCatalogo.find(
      (esp) => normalizeSearchKey(esp) === key
    );
    const canonical = existing ?? clean;

    if (!existing) {
      setCustomEspecialidades((prev) => [...prev, canonical]);
    }
    setSelectedEspecialidades((prev) =>
      prev.some((esp) => normalizeSearchKey(esp) === key) ? prev : [...prev, canonical]
    );
    setNuevaEspecialidad('');
    setShowCrearEspecialidad(false);
    setFeedback(null);
  };

  const toggleEspecialidad = (esp: string) => {
    const key = normalizeSearchKey(esp);
    setSelectedEspecialidades((prev) =>
      prev.some((item) => normalizeSearchKey(item) === key)
        ? prev.filter((item) => normalizeSearchKey(item) !== key)
        : [...prev, esp]
    );
  };

  const handleRutBlur = () => {
    const trimmed = rut.trim();
    if (!trimmed) return;
    setRut(formatearRutConDv(trimmed));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || !nombre.trim()) return;

    setFeedback(null);

    let rutFinal = '';
    if (rut.trim()) {
      const resRut = validarRutChileno(rut);
      if (!resRut.valido) {
        setFeedback({
          type: 'error',
          message: resRut.error || 'El RUT ingresado no es válido.',
        });
        return;
      }
      rutFinal = resRut.formateado;
      setRut(rutFinal);
    }

    let telefonoFinal = '';
    if (telefono.trim()) {
      const resTelefono = validarTelefonoChilenoPersonal(telefono);
      if (!resTelefono.valido) {
        setFeedback({
          type: 'error',
          message: resTelefono.error || 'El teléfono ingresado no es válido.',
        });
        return;
      }
      telefonoFinal = resTelefono.normalizado;
      setTelefono(telefonoFinal);
    }

    let correoFinal = '';
    if (correo.trim()) {
      const resCorreo = validarCorreoElectronico(correo);
      if (!resCorreo.valido) {
        setFeedback({
          type: 'error',
          message: resCorreo.error || 'El correo electrónico ingresado no es válido.',
        });
        return;
      }
      correoFinal = correo.trim();
    }

    setSubmitting(true);

    const especialidadesJoined = selectedEspecialidades.join(', ');
    const payload = {
      nombre: nombre.trim(),
      tipo,
      especialidades: especialidadesJoined || null,
      rut: rutFinal || null,
      telefono: telefonoFinal || null,
      correo: correoFinal || null,
      activo: activo ? 1 : 0,
    };

    try {
      const isEditing = editingId !== null;
      const url = '/api/responsables';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEditing ? { id: editingId, ...payload } : payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFeedback({
          type: 'error',
          message:
            data.error ||
            (isEditing
              ? 'No se pudo actualizar el responsable'
              : 'No se pudo registrar el responsable'),
        });
        return;
      }

      resetForm();
      setFeedback({
        type: 'success',
        message: isEditing
          ? 'Responsable actualizado correctamente'
          : 'Responsable registrado correctamente',
      });
      await cargarResponsables();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al guardar responsable' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEliminar = async (item: ResponsableItem) => {
    if (!canEdit) return;
    const confirmed = window.confirm(
      `¿Eliminar a "${item.nombre}" (${getTipoMeta(item.tipo).label})?`
    );
    if (!confirmed) return;

    setDeletingId(item.id);
    setFeedback(null);

    try {
      const res = await fetch(`/api/responsables?id=${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: 'error',
          message: data.error || 'No se pudo eliminar el responsable',
        });
        return;
      }
      if (editingId === item.id) {
        resetForm();
      }
      setFeedback({ type: 'success', message: 'Responsable eliminado correctamente' });
      await cargarResponsables();
    } catch {
      setFeedback({ type: 'error', message: 'Error de conexión al eliminar responsable' });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredResponsables = useMemo(() => {
    if (filtroTipo === 'todos') return responsables;
    if (filtroTipo === 'clubes_particulares') {
      return responsables.filter((r) => r.tipo === 'club' || r.tipo === 'particular');
    }
    return responsables.filter((r) => r.tipo === filtroTipo);
  }, [responsables, filtroTipo]);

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

      {/* Formulario Agregar / Editar */}
      {canEdit && (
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
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <polyline points="16 11 18 13 22 9" />
                </svg>
              </div>
              <div>
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
                  {editingId !== null ? 'Editar Responsable' : 'Agregar Responsable / Profesor'}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Registra profesores, encargados de área, trabajadores, clubes o solicitantes particulares.
                </p>
              </div>
            </div>

            {editingId !== null && (
              <button
                type="button"
                onClick={resetForm}
                className="self-start sm:self-auto px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-xs font-medium transition cursor-pointer"
              >
                Cancelar edición
              </button>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3.5 items-start"
          >
            <div className="sm:col-span-2">
              <label
                htmlFor="resp-nombre"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Nombre *
              </label>
              <input
                id="resp-nombre"
                type="text"
                required
                maxLength={150}
                value={nombre}
                onChange={(e) => setNombre(e.target.value)}
                placeholder="Ej. Valentina Soto o Club Deportivo Tonwa"
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-2">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="resp-tipo"
                  className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Tipo *
                </label>
                <button
                  type="button"
                  onClick={() => setShowCrearTipo((prev) => !prev)}
                  className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  + Crear tipo
                </button>
              </div>
              <select
                id="resp-tipo"
                value={tipo}
                onChange={(e) => setTipo(e.target.value as TipoResponsable)}
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {tipoOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>

              {showCrearTipo && (
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={40}
                    value={nuevoTipo}
                    onChange={(e) => setNuevoTipo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAgregarTipo();
                      } else if (e.key === 'Escape') {
                        setShowCrearTipo(false);
                        setNuevoTipo('');
                      }
                    }}
                    placeholder="Ej. Kinesiólogo"
                    aria-label="Nuevo tipo de responsable"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={handleAgregarTipo}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer shrink-0"
                  >
                    Agregar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCrearTipo(false);
                      setNuevoTipo('');
                    }}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="resp-rut"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                RUT
              </label>
              <input
                id="resp-rut"
                type="text"
                maxLength={20}
                value={rut}
                onChange={(e) => setRut(e.target.value)}
                onBlur={handleRutBlur}
                placeholder="12.345.678-9"
                className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="resp-telefono"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Teléfono
              </label>
              <input
                id="resp-telefono"
                type="text"
                maxLength={30}
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="+56 9 1234 5678"
                className="w-full px-3 py-2 rounded-lg text-sm font-mono bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="resp-especialidades-search"
                  className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                >
                  Especialidades / Áreas
                </label>
                <button
                  type="button"
                  onClick={() => setShowCrearEspecialidad((prev) => !prev)}
                  className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  + Crear especialidad
                </button>
              </div>

              {showCrearEspecialidad && (
                <div className="mb-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={60}
                    value={nuevaEspecialidad}
                    onChange={(e) => setNuevaEspecialidad(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAgregarEspecialidad();
                      } else if (e.key === 'Escape') {
                        setShowCrearEspecialidad(false);
                        setNuevaEspecialidad('');
                      }
                    }}
                    placeholder="Ej. Halterofilia"
                    aria-label="Nueva especialidad o área"
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                  <button
                    type="button"
                    onClick={handleAgregarEspecialidad}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer shrink-0"
                  >
                    Agregar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCrearEspecialidad(false);
                      setNuevaEspecialidad('');
                    }}
                    className="px-2 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              <input
                id="resp-especialidades-search"
                type="text"
                value={especialidadSearch}
                onChange={(e) => setEspecialidadSearch(e.target.value)}
                placeholder="Buscar especialidad o área..."
                className="w-full px-3 py-1.5 rounded-lg text-xs bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 mb-2"
              />

              <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/60">
                {filteredEspecialidades.length === 0 ? (
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Sin especialidades que coincidan.
                  </span>
                ) : (
                  filteredEspecialidades.map((esp) => {
                    const key = normalizeSearchKey(esp);
                    const isSelected = selectedEspecialidades.some(
                      (item) => normalizeSearchKey(item) === key
                    );
                    return (
                      <button
                        key={esp}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => toggleEspecialidad(esp)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        {isSelected && <span aria-hidden="true">✓</span>}
                        <span>{esp}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="resp-correo"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Correo
              </label>
              <input
                id="resp-correo"
                type="email"
                maxLength={150}
                value={correo}
                onChange={(e) => setCorreo(e.target.value)}
                placeholder="correo@ejemplo.cl"
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="resp-activo"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                Estado
              </label>
              <select
                id="resp-activo"
                value={activo ? '1' : '0'}
                onChange={(e) => setActivo(e.target.value === '1')}
                className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                <option value="1">Activo</option>
                <option value="0">Inactivo</option>
              </select>
            </div>

            <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
              <button
                type="submit"
                disabled={submitting || !nombre.trim()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer"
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
                  {editingId !== null ? (
                    <>
                      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
                      <polyline points="17 21 17 13 7 13 7 21" />
                      <polyline points="7 3 7 8 15 8" />
                    </>
                  ) : (
                    <>
                      <line x1="12" y1="5" x2="12" y2="19" />
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </>
                  )}
                </svg>
                <span>
                  {submitting
                    ? 'Guardando...'
                    : editingId !== null
                    ? 'Guardar Cambios'
                    : 'Agregar'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Tabla de Responsables */}
      <div className="bg-white dark:bg-zinc-900 rounded-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden shadow-xs">
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight">
              Listado de Responsables y Profesores
            </h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
              {filteredResponsables.length} de {responsables.length} registros
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="filtro-tipo-resp" className="sr-only">
              Filtrar por tipo
            </label>
            <select
              id="filtro-tipo-resp"
              value={filtroTipo}
              onChange={(e) => setFiltroTipo(e.target.value as FiltroTipoResponsable)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            >
              <option value="todos">Todos los tipos</option>
              <option value="clubes_particulares">Clubes y Particulares</option>
              {tipoOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px]">
            <thead className="bg-zinc-50 dark:bg-zinc-950/60 border-b border-zinc-200 dark:border-zinc-800">
              <tr>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Nombre / RUT
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Tipo
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Especialidades / Áreas
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Contacto
                </th>
                <th className="px-5 py-3 text-left text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                  Estado
                </th>
                {canEdit && (
                  <th className="px-5 py-3 text-right text-[11px] font-medium text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">
                    Acciones
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
              {loading ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    Cargando responsables...
                  </td>
                </tr>
              ) : filteredResponsables.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 6 : 5}
                    className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    No hay responsables registrados para el filtro seleccionado.
                  </td>
                </tr>
              ) : (
                filteredResponsables.map((r) => {
                  const tipoMeta = getTipoMeta(r.tipo);
                  const isActivo = r.activo !== 0;
                  const isEditingThis = editingId === r.id;
                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${
                        isEditingThis
                          ? 'bg-emerald-50/40 dark:bg-emerald-950/20'
                          : 'hover:bg-zinc-50 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <td className="px-5 py-3.5 text-sm">
                        <div className="font-medium text-zinc-900 dark:text-zinc-100">
                          {r.nombre}
                        </div>
                        {r.rut && (
                          <div className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400 mt-0.5">
                            {r.rut}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border ${tipoMeta.badgeClass}`}
                        >
                          {tipoMeta.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-zinc-700 dark:text-zinc-300">
                        {r.especialidades ? (
                          <div className="flex flex-wrap gap-1">
                            {r.especialidades
                              .split(',')
                              .map((esp) => esp.trim())
                              .filter(Boolean)
                              .map((esp, idx) => (
                                <span
                                  key={`${r.id}-esp-${idx}`}
                                  className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700"
                                >
                                  {esp}
                                </span>
                              ))}
                          </div>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-xs text-zinc-600 dark:text-zinc-400">
                        {r.telefono || r.correo ? (
                          <div className="space-y-0.5">
                            {r.telefono && (
                              <div className="font-mono tabular-nums">{r.telefono}</div>
                            )}
                            {r.correo && <div>{r.correo}</div>}
                          </div>
                        ) : (
                          <span className="text-zinc-400 dark:text-zinc-500">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                            isActivo
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-900/60'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isActivo ? 'bg-emerald-500' : 'bg-zinc-400'
                            }`}
                          />
                          {isActivo ? 'Activo' : 'Inactivo'}
                        </span>
                      </td>
                      {canEdit && (
                        <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(r)}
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
                            disabled={deletingId === r.id}
                            onClick={() => handleEliminar(r)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium disabled:opacity-50 transition cursor-pointer"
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
                            <span>{deletingId === r.id ? 'Eliminando...' : 'Eliminar'}</span>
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
    </div>
  );
}
