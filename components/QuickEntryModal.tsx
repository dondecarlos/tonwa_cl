'use client';

import { useEffect, useRef, useState } from 'react';
import { validarRut } from '@/lib/rut';

export interface QuickEntryAlumnoInfo {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  estado: string;
}

export interface QuickEntryTurnoInfo {
  id: number;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  presente: number;
  maximo: number;
  estado: 'abierto' | 'lleno' | 'cerrado';
  ingresoCerrado?: boolean;
  horaLimiteIngreso?: string | null;
}

export interface QuickEntryEspacioInfo {
  id: number;
  nombre: string;
  activo?: number;
  tipo?: string | null;
  nivel_piso?: string | null;
  estado_operativo?: string | null;
  motivo_estado?: string | null;
  aplica_colacion?: number | null;
  colacion_inicio?: string | null;
  colacion_fin?: string | null;
}

interface QuickEntryModalProps {
  isOpen: boolean;
  onClose: () => void;
  turno: QuickEntryTurnoInfo;
  turnoSeleccionado: string;
  onRegistered: (espacioId?: number | null) => Promise<void> | void;
  espacioNombre?: string;
  actividadNombre?: string;
  espacios?: QuickEntryEspacioInfo[];
  selectedEspacioId?: string;
  onSelectEspacio?: (espacioId: string) => void;
}

interface SpaceTone {
  topBar: string;
  headerBg: string;
}

function normalizeSpaceText(value?: string | null): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function getEspacioNivel(nivel?: string | null): string {
  const trimmed = nivel?.trim();
  if (!trimmed) return 'Piso 1';
  if (/^\d+$/.test(trimmed)) return `Piso ${trimmed}`;
  const pisoMatch = trimmed.match(/^piso\s+(\d+)$/i);
  if (pisoMatch) return `Piso ${pisoMatch[1]}`;
  return trimmed;
}

function normalizeHHMM(raw?: string | null): string | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null;
  }
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function getEffectiveHHMM(horaInicio?: string): string {
  const normalized = normalizeHHMM(horaInicio);
  if (normalized) return normalized;
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function isInColacionWindow(esp: QuickEntryEspacioInfo, currentHHMM: string): boolean {
  if (esp.aplica_colacion !== 1) return false;
  const inicio = normalizeHHMM(esp.colacion_inicio) ?? '13:00';
  const fin = normalizeHHMM(esp.colacion_fin) ?? '14:00';
  return inicio <= currentHHMM && currentHHMM < fin;
}

function isOperationalSpace(estado?: string | null): boolean {
  const clean = normalizeSpaceText(estado || 'operativo');
  if (
    clean.includes('mantenc') ||
    clean === 'mantenimiento' ||
    clean === 'en_mantencion' ||
    clean === 'en_mantenimiento' ||
    clean.includes('fuera') ||
    clean === 'cerrado' ||
    clean === 'inactivo'
  ) {
    return false;
  }
  return true;
}

function getSpaceTone(nombre?: string | null, tipo?: string | null): SpaceTone {
  const nameNorm = normalizeSpaceText(nombre);
  const typeNorm = normalizeSpaceText(tipo);

  if (typeNorm === 'sala_maquinas' || nameNorm.includes('maquina')) {
    return {
      topBar: 'bg-red-600',
      headerBg: 'bg-red-50/70 dark:bg-red-950/30',
    };
  }

  if (
    typeNorm === 'cancha_voleibol' ||
    nameNorm.includes('cancha') ||
    nameNorm.includes('voleibol') ||
    nameNorm.includes('voley') ||
    nameNorm.includes('futbol')
  ) {
    return {
      topBar: 'bg-amber-500',
      headerBg: 'bg-amber-50/70 dark:bg-amber-950/30',
    };
  }

  if (
    typeNorm === 'gimnasio' ||
    nameNorm.includes('gimnasio') ||
    nameNorm.includes('baile') ||
    nameNorm.includes('multiproposito')
  ) {
    return {
      topBar: 'bg-emerald-600',
      headerBg: 'bg-emerald-50/70 dark:bg-emerald-950/30',
    };
  }

  return {
    topBar: 'bg-zinc-700',
    headerBg: 'bg-zinc-50 dark:bg-zinc-950/60',
  };
}

function cleanRutChars(value: string): string {
  return value.replace(/[^0-9kK]/g, '');
}

function formatFechaDDMMYYYY(fecha?: string): string {
  if (fecha && /^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    const [y, m, d] = fecha.split('-');
    return `${d}/${m}/${y}`;
  }
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

export default function QuickEntryModal({
  isOpen,
  onClose,
  turno,
  turnoSeleccionado,
  onRegistered,
  espacioNombre,
  actividadNombre,
  espacios,
  selectedEspacioId,
  onSelectEspacio,
}: QuickEntryModalProps) {
  const [rut, setRut] = useState('');
  const [rutStatus, setRutStatus] = useState<'idle' | 'short' | 'validating' | 'valid' | 'invalid'>('idle');
  const [rutMessage, setRutMessage] = useState('');
  const [alumnoExistente, setAlumnoExistente] = useState<QuickEntryAlumnoInfo | null>(null);

  // Campos para alumno nuevo
  const [nombre, setNombre] = useState('');
  const [apellido, setApellido] = useState('');
  const [edad, setEdad] = useState('');
  const [sexo, setSexo] = useState<'H' | 'M' | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [sessionCount, setSessionCount] = useState(0);
  const [selectedNivel, setSelectedNivel] = useState<string>('__all__');
  const [spaceSearch, setSpaceSearch] = useState('');
  const [spacePickerOpen, setSpacePickerOpen] = useState(false);
  const [soloDisponiblesAhora, setSoloDisponiblesAhora] = useState(true);

  const rutInputRef = useRef<HTMLInputElement | null>(null);
  const nombreInputRef = useRef<HTMLInputElement | null>(null);
  const apellidoInputRef = useRef<HTMLInputElement | null>(null);
  const edadInputRef = useRef<HTMLInputElement | null>(null);
  const submitButtonRef = useRef<HTMLButtonElement | null>(null);
  const spaceSearchRef = useRef<HTMLInputElement | null>(null);
  const spacePickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const validateTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const bannerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lleno = turno.presente >= turno.maximo;
  const turnoIngresoCerrado = Boolean(turno.ingresoCerrado || turno.estado === 'cerrado');

  const resetForm = (focusRut = true) => {
    if (validateTimerRef.current) {
      clearTimeout(validateTimerRef.current);
      validateTimerRef.current = null;
    }
    requestSeqRef.current += 1;
    setRut('');
    setRutStatus('idle');
    setRutMessage('');
    setAlumnoExistente(null);
    setNombre('');
    setApellido('');
    setEdad('');
    setSexo(null);
    setErrorMsg(null);
    if (focusRut) {
      setTimeout(() => {
        rutInputRef.current?.focus();
      }, 20);
    }
  };

  // Auto-focus RUT input on open and reset state
  useEffect(() => {
    if (isOpen) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset transient form state each time the modal opens.
      setSuccessBanner(null);
      setSessionCount(0);
      setSelectedNivel('__all__');
      setSpaceSearch('');
      setSpacePickerOpen(false);
      setSoloDisponiblesAhora(true);
      resetForm(true);
    } else {
      if (validateTimerRef.current) clearTimeout(validateTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
    }
    return () => {
      if (validateTimerRef.current) clearTimeout(validateTimerRef.current);
    };
  }, [isOpen]);

  // Auto-dismiss centered error popup after 4.5s
  useEffect(() => {
    if (!errorMsg) return;
    const t = setTimeout(() => {
      setErrorMsg(null);
      rutInputRef.current?.select();
      rutInputRef.current?.focus();
    }, 4500);
    return () => clearTimeout(t);
  }, [errorMsg]);

  // Escape closes the active layer; F3 opens the full space picker.
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (errorMsg) {
          setErrorMsg(null);
          rutInputRef.current?.select();
          rutInputRef.current?.focus();
          return;
        }
        if (spacePickerOpen) {
          setSpacePickerOpen(false);
          setSpaceSearch('');
          spacePickerButtonRef.current?.focus();
          return;
        }
        onClose();
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (errorMsg) return;
        setSpacePickerOpen(true);
        requestAnimationFrame(() => {
          spaceSearchRef.current?.focus();
          spaceSearchRef.current?.select();
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, errorMsg, spacePickerOpen]);

  const handleRutChange = (value: string) => {
    const cleaned = cleanRutChars(value).slice(0, 9);
    const formatted = cleaned.length >= 2 ? `${cleaned.slice(0, -1)}-${cleaned.slice(-1)}` : cleaned;
    setRut(formatted);
    setErrorMsg(null);

    if (validateTimerRef.current) {
      clearTimeout(validateTimerRef.current);
      validateTimerRef.current = null;
    }

    if (!cleaned) {
      requestSeqRef.current += 1;
      setRutStatus('idle');
      setRutMessage('');
      setAlumnoExistente(null);
      return;
    }

    if (cleaned.length < 8) {
      requestSeqRef.current += 1;
      setRutStatus('short');
      setRutMessage('Escribe solo números y dígito verificador (sin guión, ej. 123456789)');
      setAlumnoExistente(null);
      return;
    }

    const localValidation = validarRut(formatted);
    if (!localValidation.valido) {
      requestSeqRef.current += 1;
      setRutStatus('invalid');
      setRutMessage(localValidation.mensaje || 'RUT inválido');
      setAlumnoExistente(null);
      return;
    }

    setRutStatus('validating');
    setRutMessage('Validando RUT...');

    const seq = ++requestSeqRef.current;
    validateTimerRef.current = setTimeout(async () => {
      try {
        const res = await fetch('/api/alumnos/validate-rut', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rut: formatted }),
        });
        const data = await res.json();

        if (seq !== requestSeqRef.current) return;

        if (!res.ok || !data.valid) {
          setRutStatus('invalid');
          setRutMessage(
            res.status === 401
              ? 'Tu sesión expiró. Vuelve a iniciar sesión.'
              : data.message || data.mensaje || 'RUT inválido'
          );
          setAlumnoExistente(null);
          return;
        }

        setRutStatus('valid');
        if (data.existente && data.alumno) {
          setAlumnoExistente(data.alumno);
          setSexo(null);
          setRutMessage('RUT válido — Alumno registrado');
        } else {
          setAlumnoExistente(null);
          setRutMessage('RUT válido — Alumno nuevo, completa los datos');
          setTimeout(() => {
            nombreInputRef.current?.focus();
          }, 20);
        }
      } catch {
        if (seq !== requestSeqRef.current) return;
        setRutStatus('invalid');
        setRutMessage('Error de conexión al validar RUT');
        setAlumnoExistente(null);
      }
    }, 120);
  };

  const activeEspacio =
    espacios?.find((esp) => String(esp.id) === String(selectedEspacioId ?? '')) ?? null;
  const activeEspacioNombre = activeEspacio?.nombre ?? '';
  const espacioNoOperativo = Boolean(
    activeEspacio && (activeEspacio.activo === 0 || !isOperationalSpace(activeEspacio.estado_operativo))
  );
  const ingresoCerrado = turnoIngresoCerrado || espacioNoOperativo;

  const isNewStudent = rutStatus === 'valid' && !alumnoExistente;
  const fullName = `${nombre} ${apellido}`.trim();
  const edadNum = Number(edad);
  const canSubmit =
    !lleno &&
    !ingresoCerrado &&
    !submitting &&
    rutStatus === 'valid' &&
    (Boolean(alumnoExistente) ||
      (nombre.trim().length > 0 && Number.isInteger(edadNum) && edadNum > 15 && edadNum <= 120));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const espacioId = selectedEspacioId ? Number(selectedEspacioId) : null;
      const espacioNombrePayload = activeEspacioNombre || espacioNombre || '';
      const payload = alumnoExistente
        ? {
            rut,
            nombre: alumnoExistente.nombre,
            edad: alumnoExistente.edad,
            turno: turnoSeleccionado,
            espacio_id: espacioId,
            espacio_nombre: espacioNombrePayload,
          }
        : {
            rut,
            nombre: fullName,
            edad: edadNum,
            sexo,
            turno: turnoSeleccionado,
            espacio_id: espacioId,
            espacio_nombre: espacioNombrePayload,
          };

      const res = await fetch('/api/asistentes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (res.status === 409) {
          setErrorMsg(data.error || 'El alumno ya está registrado en este turno o la sala está completa.');
        } else {
          setErrorMsg(data.error || 'No se pudo registrar el ingreso.');
        }
        setSubmitting(false);
        return;
      }

      const registeredName = data.alumno?.nombre || payload.nombre;
      setSessionCount((c) => c + 1);
      setSuccessBanner(`Ingresado: ${registeredName}`);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = setTimeout(() => {
        setSuccessBanner(null);
      }, 3500);

      resetForm(true);
      setSubmitting(false);
      // Refrescar el dashboard en segundo plano sin bloquear el siguiente ingreso
      void Promise.resolve(onRegistered(espacioId)).catch(() => {});
      return;
    } catch {
      setErrorMsg('Error de conexión al registrar el ingreso.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  const displayEspacioNombre = activeEspacio?.nombre ?? espacioNombre;
  const tone = getSpaceTone(displayEspacioNombre, activeEspacio?.tipo);
  const operationalEspacios = (espacios ?? []).filter(
    (esp) => esp.activo !== 0 && isOperationalSpace(esp.estado_operativo)
  );
  const hasColacionFilter = operationalEspacios.some((esp) => esp.aplica_colacion === 1);
  const currentHHMM = getEffectiveHHMM(turno.horaInicio);
  const availableEspacios =
    hasColacionFilter && soloDisponiblesAhora
      ? operationalEspacios.filter((esp) => !isInColacionWindow(esp, currentHHMM))
      : operationalEspacios;
  const showSpaceSwitcher = Boolean(
    espacios && espacios.length > 0 && onSelectEspacio && operationalEspacios.length > 0
  );
  const niveles = Array.from(
    new Set(availableEspacios.map((esp) => getEspacioNivel(esp.nivel_piso)))
  ).sort((a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' }));
  const effectiveNivel =
    selectedNivel !== '__all__' && niveles.includes(selectedNivel) ? selectedNivel : '__all__';
  const spaceSearchNorm = normalizeSpaceText(spaceSearch);
  const filteredEspacios = availableEspacios.filter((esp) => {
    if (effectiveNivel !== '__all__' && getEspacioNivel(esp.nivel_piso) !== effectiveNivel) {
      return false;
    }
    if (spaceSearchNorm && !normalizeSpaceText(esp.nombre).includes(spaceSearchNorm)) {
      return false;
    }
    return true;
  });
  const selectedEspacioVisible = filteredEspacios.find(
    (esp) => String(esp.id) === String(selectedEspacioId ?? '')
  );
  const visibleEspacios = spaceSearchNorm
    ? filteredEspacios
    : selectedEspacioVisible
      ? [selectedEspacioVisible, ...filteredEspacios.filter((esp) => esp !== selectedEspacioVisible).slice(0, 1)]
      : filteredEspacios.slice(0, 2);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 backdrop-blur-[2px] p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-entry-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white dark:bg-zinc-900 rounded-xl shadow-lg border border-zinc-200 dark:border-zinc-800 w-full max-w-lg sm:max-w-xl max-h-[92dvh] flex flex-col overflow-hidden">
        <div className={`h-1.5 w-full shrink-0 ${tone.topBar}`} aria-hidden="true" />
        {/* Header */}
        <div className={`px-4 sm:px-5 py-3.5 sm:py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-start justify-between gap-3 shrink-0 ${tone.headerBg}`}>
          <div className="min-w-0">
            <h2 id="quick-entry-title" className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight flex items-center gap-2">
              <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span>Ingreso Rápido</span>
              {sessionCount > 0 && (
                <span className="text-[11px] font-medium tabular-nums bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800/70 px-1.5 py-0.5 rounded-md">
                  +{sessionCount}
                </span>
              )}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 tabular-nums">
              {formatFechaDDMMYYYY(turno.fecha)} · Turno {turno.horaInicio}–{turno.horaFin}
              {displayEspacioNombre
                ? ` · ${displayEspacioNombre}${actividadNombre ? ` (${actividadNombre})` : ''}`
                : actividadNombre
                ? ` · ${actividadNombre}`
                : ''}
            </p>
            {turnoSeleccionado && (
              <p
                role="status"
                className="mt-2 inline-flex items-center rounded-md border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-1 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
              >
                Registro anticipado para el siguiente turno
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className={`px-2.5 py-1 rounded-md text-xs font-medium tabular-nums border ${
                lleno
                  ? 'bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400 border-red-200 dark:border-red-900/60'
                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
              }`}
            >
              {turno.presente}/{turno.maximo}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar Ingreso Rápido"
              className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
        </div>

        {/* Scrollable content (space selector + body) */}
        <div className="overflow-y-auto min-h-0 flex-1">
        {/* 1-click space selector */}
        {showSpaceSwitcher && (
          <div className="px-4 sm:px-5 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/40 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Sala seleccionada
              </span>
              <button
                ref={spacePickerButtonRef}
                type="button"
                aria-expanded={spacePickerOpen}
                aria-controls="quick-space-picker"
                onClick={() => {
                  const opening = !spacePickerOpen;
                  setSpaceSearch('');
                  setSpacePickerOpen(opening);
                  if (opening) requestAnimationFrame(() => spaceSearchRef.current?.focus());
                }}
                className="inline-flex items-center gap-1.5 min-h-10 sm:min-h-9 px-2.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 text-xs font-medium hover:bg-zinc-100 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="11" cy="11" r="8" />
                  <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <span>Buscar sala</span>
                <kbd className="hidden sm:inline-block rounded border border-zinc-200 dark:border-zinc-700 px-1 py-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">F3</kbd>
              </button>
            </div>

            {!spacePickerOpen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {visibleEspacios.map((esp) => {
                const espIdStr = String(esp.id);
                const isSelected = espIdStr === String(selectedEspacioId ?? '');
                const espTone = getSpaceTone(esp.nombre, esp.tipo);
                const inColacion = isInColacionWindow(esp, currentHHMM);
                return (
                  <button
                    key={esp.id}
                    type="button"
                    onClick={() => {
                      onSelectEspacio?.(espIdStr);
                      setSpaceSearch('');
                      setSpacePickerOpen(false);
                      rutInputRef.current?.focus();
                    }}
                    aria-pressed={isSelected}
                    title={inColacion ? `${esp.nombre} (En colación)` : esp.nombre}
                    className={`w-full min-w-0 flex items-center gap-2 min-h-11 px-3 py-2 rounded-lg text-xs font-medium text-left border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-500 dark:bg-emerald-800 dark:text-white dark:border-emerald-300 dark:ring-1 dark:ring-emerald-300/80'
                        : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full shrink-0 ${espTone.topBar}`} />
                    <span className="truncate flex-1">{esp.nombre}</span>
                    {isSelected && (
                      <svg className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
            )}

            {spacePickerOpen && (
              <div
                id="quick-space-picker"
                role="region"
                aria-label="Buscar y seleccionar sala"
                className="w-full rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3 shadow-sm space-y-2.5"
              >
                <div className="relative">
                  <svg className="w-4 h-4 text-zinc-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    ref={spaceSearchRef}
                    type="text"
                    inputMode="search"
                    value={spaceSearch}
                    onChange={(e) => setSpaceSearch(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const firstMatch = filteredEspacios[0];
                        if (firstMatch) {
                          onSelectEspacio?.(String(firstMatch.id));
                          setSpaceSearch('');
                          setSpacePickerOpen(false);
                          rutInputRef.current?.focus();
                        }
                      }
                    }}
                    placeholder="Buscar sala…"
                    aria-label="Buscar sala"
                    className="w-full h-11 sm:h-10 pl-9 pr-10 rounded-lg text-sm sm:text-xs bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 border border-zinc-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 dark:focus:border-emerald-500"
                  />
                  {spaceSearch && (
                    <button
                      type="button"
                      aria-label="Limpiar búsqueda de sala"
                      onClick={() => {
                        setSpaceSearch('');
                        spaceSearchRef.current?.focus();
                      }}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 min-w-8 min-h-8 flex items-center justify-center rounded text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                    >
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                      </svg>
                    </button>
                  )}
                </div>

                {(niveles.length > 1 || hasColacionFilter) && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {niveles.length > 1 && (
                      <select
                        aria-label="Filtrar salas por nivel"
                        value={effectiveNivel}
                        onChange={(e) => setSelectedNivel(e.target.value)}
                        className="flex-1 min-w-[140px] h-10 sm:h-9 px-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-700 dark:text-zinc-300"
                      >
                        <option value="__all__">Todos los niveles</option>
                        {niveles.map((nivel) => <option key={nivel} value={nivel}>{nivel}</option>)}
                      </select>
                    )}
                    {hasColacionFilter && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={soloDisponiblesAhora}
                        onClick={() => setSoloDisponiblesAhora((prev) => !prev)}
                        className={`shrink-0 inline-flex items-center gap-1.5 min-h-10 sm:min-h-9 px-3 rounded-full text-xs font-medium border cursor-pointer ${
                          soloDisponiblesAhora
                            ? 'bg-emerald-50 dark:bg-emerald-800 text-emerald-700 dark:text-emerald-50 border-emerald-200 dark:border-emerald-300 dark:ring-1 dark:ring-emerald-300/80'
                            : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        Solo disponibles
                      </button>
                    )}
                  </div>
                )}

                {filteredEspacios.length === 0 ? (
                  <p role="status" className="py-2 text-xs text-zinc-500 dark:text-zinc-400">
                    {spaceSearch.trim() ? `Sin salas que coincidan con “${spaceSearch.trim()}”.` : 'No hay salas disponibles.'}
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{filteredEspacios.length} {filteredEspacios.length === 1 ? 'sala' : 'salas'}</span>
                      <span>Desliza para ver todas</span>
                    </div>
                    <div className="max-h-[42dvh] sm:max-h-64 md:max-h-72 overflow-y-auto overscroll-contain touch-pan-y pr-0.5 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {filteredEspacios.map((esp) => {
                        const espIdStr = String(esp.id);
                        const isSelected = espIdStr === String(selectedEspacioId ?? '');
                        const espTone = getSpaceTone(esp.nombre, esp.tipo);
                        const inColacion = isInColacionWindow(esp, currentHHMM);
                        return (
                          <button
                            key={esp.id}
                            type="button"
                            onClick={() => {
                              onSelectEspacio?.(espIdStr);
                              setSpaceSearch('');
                              setSpacePickerOpen(false);
                              rutInputRef.current?.focus();
                            }}
                            aria-pressed={isSelected}
                            title={
                              inColacion
                                ? `${esp.nombre} (En colación ${normalizeHHMM(esp.colacion_inicio) ?? '13:00'}–${normalizeHHMM(esp.colacion_fin) ?? '14:00'})`
                                : esp.nombre
                            }
                            className={`w-full min-w-0 flex items-center gap-2 min-h-11 px-3 py-2 rounded-lg text-xs font-medium text-left border transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-900 ${
                              isSelected
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-500 dark:bg-emerald-800 dark:text-white dark:border-emerald-300 dark:ring-1 dark:ring-emerald-300/80'
                                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full shrink-0 ${espTone.topBar}`}
                            />
                            <span className="truncate flex-1">{esp.nombre}</span>
                            {inColacion && (
                              <span
                                className={`shrink-0 text-[10px] px-1.5 py-0.5 rounded ${
                                  isSelected
                                    ? 'bg-white/20 text-current'
                                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                Colación
                              </span>
                            )}
                            {isSelected && (
                              <svg className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Brief green confirmation banner */}
          {successBanner && (
            <div
              role="status"
              className="px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300 text-xs font-medium flex items-center justify-between gap-2"
            >
              <span className="flex items-center gap-2">
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                <span>{successBanner}</span>
              </span>
              <span className="text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0">
                Listo para el siguiente
              </span>
            </div>
          )}

          {/* Sala completa warning */}
          {lleno && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-400 text-xs font-medium flex items-start gap-2"
            >
              <svg className="w-4 h-4 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
              </svg>
              <span className="tabular-nums">
                Sala completa ({turno.presente}/{turno.maximo}). Espera a que se libere un cupo para registrar nuevos ingresos.
              </span>
            </div>
          )}

          {espacioNoOperativo && activeEspacio ? (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-red-700 dark:text-red-300 text-xs font-medium"
            >
              {activeEspacio.nombre} no acepta ingresos: {activeEspacio.activo === 0
                ? 'está inactiva'
                : normalizeSpaceText(activeEspacio.estado_operativo).includes('mantenc')
                  ? 'está en mantenimiento'
                  : 'está fuera de servicio'}.
              {activeEspacio.motivo_estado?.trim() ? ` Motivo: ${activeEspacio.motivo_estado.trim()}.` : ''}
            </div>
          ) : ingresoCerrado && !lleno ? (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-300 text-xs font-medium"
            >
              El ingreso a este turno cerró{turno.horaLimiteIngreso ? ` a las ${turno.horaLimiteIngreso}` : ''}. Selecciona un turno disponible para continuar.
            </div>
          ) : null}

          {/* Centered modal popup for API error (e.g. student already present in another room) */}
          {errorMsg && (
            <div
              role="alertdialog"
              aria-modal="true"
              aria-labelledby="quick-entry-error-title"
              className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-zinc-950/55 backdrop-blur-[1px]"
              onClick={() => {
                setErrorMsg(null);
                rutInputRef.current?.select();
                rutInputRef.current?.focus();
              }}
            >
              <div
                className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-amber-300 dark:border-amber-800 shadow-2xl p-5 space-y-4"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 flex items-center justify-center text-amber-600 dark:text-amber-400 shrink-0">
                    <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                      <line x1="12" y1="9" x2="12" y2="13" />
                      <line x1="12" y1="17" x2="12.01" y2="17" />
                    </svg>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3
                      id="quick-entry-error-title"
                      className="text-sm font-semibold text-zinc-900 dark:text-zinc-50"
                    >
                      Aviso de Ingreso
                    </h3>
                    <p className="mt-1.5 text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {errorMsg}
                    </p>
                  </div>
                </div>

                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      setErrorMsg(null);
                      rutInputRef.current?.select();
                      rutInputRef.current?.focus();
                    }}
                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* RUT Input */}
            <div>
              <label
                htmlFor="quick-rut-input"
                className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
              >
                RUT del Alumno *
              </label>
              <input
                ref={rutInputRef}
                id="quick-rut-input"
                type="text"
                autoComplete="off"
                value={rut}
                disabled={lleno || ingresoCerrado || submitting}
                onChange={(e) => handleRutChange(e.target.value)}
                placeholder="Ej: 12345678-5"
                className={`w-full px-3.5 py-2.5 text-base font-mono tabular-nums border rounded-lg bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-600 focus:outline-none focus:ring-2 transition disabled:opacity-60 ${
                  rutStatus === 'invalid'
                    ? 'border-red-500 focus:ring-red-500/20'
                    : rutStatus === 'valid'
                    ? 'border-emerald-600 dark:border-emerald-500 focus:ring-emerald-600/20'
                    : 'border-zinc-200 dark:border-zinc-800 focus:border-emerald-600 dark:focus:border-emerald-500 focus:ring-emerald-600/20'
                }`}
              />
              {rutMessage && (
                <p
                  className={`mt-1.5 text-xs font-medium ${
                    rutStatus === 'invalid'
                      ? 'text-red-600 dark:text-red-400'
                      : rutStatus === 'valid'
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  {rutMessage}
                </p>
              )}
            </div>

            {/* Path A: RUT existente */}
            {rutStatus === 'valid' && alumnoExistente && (
              <div className="p-3.5 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>Alumno Registrado</span>
                  </div>
                  <div className="text-base font-semibold text-zinc-900 dark:text-zinc-50 mt-0.5 truncate">
                    {alumnoExistente.nombre}
                  </div>
                  <div className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                    Edad: {alumnoExistente.edad} años · RUT: <span className="font-mono">{alumnoExistente.rut}</span>
                  </div>
                </div>
                <kbd className="text-[11px] font-mono px-2 py-1 rounded-md bg-white dark:bg-zinc-900 border border-emerald-200 dark:border-emerald-800/70 text-emerald-700 dark:text-emerald-400 shrink-0">
                  Enter
                </kbd>
              </div>
            )}

            {/* Path B: RUT nuevo */}
            {isNewStudent && (
              <div className="p-4 rounded-lg bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  Nuevo Alumno — Completa sus datos
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="quick-nombre-input"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Nombre *
                    </label>
                    <input
                      ref={nombreInputRef}
                      id="quick-nombre-input"
                      type="text"
                      value={nombre}
                      disabled={submitting}
                      onChange={(e) => setNombre(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          apellidoInputRef.current?.focus();
                        }
                      }}
                      placeholder="Juan"
                      className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="quick-apellido-input"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Apellido
                    </label>
                    <input
                      ref={apellidoInputRef}
                      id="quick-apellido-input"
                      type="text"
                      value={apellido}
                      disabled={submitting}
                      onChange={(e) => setApellido(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          edadInputRef.current?.focus();
                        }
                      }}
                      placeholder="Pérez"
                      className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-3 items-end">
                  <div>
                    <label
                      htmlFor="quick-edad-input"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Edad (&gt;15) *
                    </label>
                    <input
                      ref={edadInputRef}
                      id="quick-edad-input"
                      type="number"
                      min={16}
                      max={120}
                      value={edad}
                      disabled={submitting}
                      onChange={(e) => setEdad(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing && canSubmit) {
                          e.preventDefault();
                          submitButtonRef.current?.focus();
                        }
                      }}
                      placeholder="22"
                      className="w-full px-3 py-2 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>
                  <div>
                    <span
                      id="quick-sexo-label"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Sexo (opcional)
                    </span>
                    <div
                      role="group"
                      aria-labelledby="quick-sexo-label"
                      className="grid grid-cols-2 gap-1 p-1 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800"
                    >
                      {(
                        [
                          { value: 'H', label: 'Hombre' },
                          { value: 'M', label: 'Mujer' },
                        ] as const
                      ).map((option) => {
                        const selected = sexo === option.value;
                        return (
                          <button
                            key={option.value}
                            type="button"
                            disabled={submitting}
                            aria-pressed={selected}
                            onClick={() =>
                              setSexo((prev) => (prev === option.value ? null : option.value))
                            }
                            className={`px-3 py-1 rounded-full text-sm font-medium transition cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              selected
                                ? 'bg-emerald-600 text-white'
                                : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-100'
                            }`}
                          >
                            {option.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex items-center justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 text-sm font-medium hover:bg-zinc-50 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Cerrar <span className="text-zinc-400 dark:text-zinc-500 text-xs ml-0.5">(Esc)</span>
              </button>

              <button
                ref={submitButtonRef}
                type="submit"
                disabled={!canSubmit}
                className="flex-1 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-200 dark:disabled:bg-zinc-800 disabled:text-zinc-400 dark:disabled:text-zinc-600 text-white font-medium py-2 px-4 rounded-lg transition text-sm disabled:cursor-not-allowed cursor-pointer"
              >
                {submitting ? 'Registrando...' : 'Registrar Ingreso'}
              </button>
            </div>
          </form>
        </div>
        </div>
      </div>
    </div>
  );
}
