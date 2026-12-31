'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ClasesFijasSection, {
  CLASE_FIJA_COLOR_META,
  CLASE_FIJA_COLORS,
  DIA_SHORT_BY_CODE,
  DIAS_SEMANA,
  getDisponibilidadMinutes,
  getSlotBlockState,
  GRID_INITIAL_FOCUS_SLOT,
  GRID_SLOT_COUNT,
  LUN_SAB_CODES,
  LUN_VIE_CODES,
  parseTimeToMinutes,
  pruneClasesFijasByRestrictions,
  pruneRangesByRestrictions,
  rangesFitGrid,
  rangesToSlots,
  slotsToRanges,
  slotTime,
  summarizeWeeklySchedule,
  type ActividadHorarioRango,
  type ClaseFijaColor,
  type ClaseFijaItem,
  type DiaSemanaCode,
  type ResponsableOption,
} from '@/components/espacios/ClasesFijasSection';
import { obtenerFeriadosChileAnio } from '@/lib/feriados-chile';

type TipoEspacio = 'gimnasio' | 'sala_maquinas' | 'cancha_voleibol' | 'otro';
type EstadoOperativo = 'operativo' | 'en_mantenimiento' | 'fuera_de_servicio';
type FiltroEstado = 'todos' | 'activos';
type TipoFrecuenciaActividad = 'continuada' | 'aleatoria';
type FeriadoModo = 'cerrado' | 'medio_dia' | 'normal';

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
  horarios_por_dia?: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
  fechas_aleatorias: ActividadFechaAleatoria[];
}

interface FeriadoExcepcionConfig {
  fecha: string;
  modo: FeriadoModo;
  inicio?: string;
  fin?: string;
}

interface FeriadosConfig {
  modo: FeriadoModo;
  inicio: string;
  fin: string;
  configured: boolean;
  excepciones: FeriadoExcepcionConfig[];
}

interface ParsedProgramacion {
  baseActividades: ActividadProgramada[];
  clasesFijas: ClaseFijaItem[];
  feriados: FeriadosConfig;
}

interface EspacioItem {
  id: number;
  nombre: string;
  tipo: TipoEspacio;
  tipo_personalizado_id?: number | null;
  tipo_personalizado?: string | null;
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

interface TipoPersonalizado {
  id: number;
  nombre: string;
}

const TIPO_OPTIONS: { value: TipoEspacio; label: string }[] = [
  { value: 'gimnasio', label: 'Gimnasio' },
  { value: 'sala_maquinas', label: 'Sala de máquinas' },
  { value: 'cancha_voleibol', label: 'Cancha de vóleibol' },
  { value: 'otro', label: 'Otro espacio' },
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

const TIME_OPTIONS_30M: string[] = Array.from({ length: 32 }, (_, i) => {
  const h = Math.floor(i / 2) + 7;
  const m = i % 2 === 0 ? '00' : '30';
  return `${String(h).padStart(2, '0')}:${m}`;
});

interface HorarioGridProps {
  activityIndex: number;
  days: DiaSemanaCode[];
  horariosPorDia?: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
  blockedColacion?: { inicio: string; fin: string } | null;
  disponibilidad?: { inicio: string; fin: string };
  onCommit: (activityIndex: number, horarios: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>) => void;
}

const HorarioGrid = memo(function HorarioGrid({
  activityIndex,
  days,
  horariosPorDia,
  blockedColacion,
  disponibilidad,
  onCommit,
}: HorarioGridProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ day: DiaSemanaCode; enabled: boolean; lastSlot: number; visited: Set<string> } | null>(null);
  const pointerTypeRef = useRef<string | null>(null);
  const slotsRef = useRef<Partial<Record<DiaSemanaCode, Set<number>>>>({});
  const selectedDays = useMemo(
    () => DIAS_SEMANA.filter((day) => days.includes(day.code)),
    [days]
  );
  const firstEditableDay = selectedDays.findIndex((day) =>
    rangesFitGrid(horariosPorDia?.[day.code] ?? [])
  );
  const colacionInicioKey = blockedColacion?.inicio ?? '';
  const colacionFinKey = blockedColacion?.fin ?? '';
  const dispInicioKey = disponibilidad?.inicio ?? '06:00';
  const dispFinKey = disponibilidad?.fin ?? '00:00';

  const slotStates = useMemo(
    () =>
      Array.from({ length: GRID_SLOT_COUNT }, (_, slot) =>
        getSlotBlockState(
          slot,
          colacionInicioKey && colacionFinKey
            ? { inicio: colacionInicioKey, fin: colacionFinKey }
            : null,
          { inicio: dispInicioKey, fin: dispFinKey }
        )
      ),
    [colacionInicioKey, colacionFinKey, dispInicioKey, dispFinKey]
  );
  const initialFocusSlot = useMemo(() => {
    if (!slotStates[GRID_INITIAL_FOCUS_SLOT]?.isSlotBlocked) {
      return GRID_INITIAL_FOCUS_SLOT;
    }
    return slotStates.findIndex((state) => !state.isSlotBlocked);
  }, [slotStates]);

  useEffect(() => {
    slotsRef.current = Object.fromEntries(
      selectedDays.map((day) => {
        const ranges = horariosPorDia?.[day.code] ?? [];
        if (!rangesFitGrid(ranges)) {
          return [day.code, new Set<number>()];
        }
        const filtered = new Set<number>();
        for (const slot of rangesToSlots(ranges)) {
          if (!slotStates[slot]?.isSlotBlocked) {
            filtered.add(slot);
          }
        }
        return [day.code, filtered];
      })
    ) as Partial<Record<DiaSemanaCode, Set<number>>>;
  }, [horariosPorDia, selectedDays, slotStates]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport && !viewport.dataset.defaultTimeScroll) {
      viewport.scrollLeft = GRID_INITIAL_FOCUS_SLOT * 26;
      viewport.dataset.defaultTimeScroll = 'true';
    }
  }, []);

  const updateCell = (day: DiaSemanaCode, slot: number, enabled: boolean) => {
    if (slotStates[slot]?.isSlotBlocked) return;
    const slots = new Set(slotsRef.current[day] ?? []);
    if (enabled) slots.add(slot);
    else slots.delete(slot);
    slotsRef.current = { ...slotsRef.current, [day]: slots };
    const cell = viewportRef.current?.querySelector<HTMLButtonElement>(
      `[data-schedule-cell="${activityIndex}-${day}-${slot}"]`
    );
    cell?.setAttribute('data-selected', String(enabled));
    cell?.setAttribute('aria-pressed', String(enabled));
  };

  const commit = useCallback(() => {
    const next: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};
    for (const day of selectedDays) {
      next[day.code] = slotsToRanges(slotsRef.current[day.code] ?? new Set<number>());
    }
    onCommit(activityIndex, next);
  }, [activityIndex, onCommit, selectedDays]);

  useEffect(() => {
    const stopDrag = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      commit();
    };
    window.addEventListener('pointerup', stopDrag);
    window.addEventListener('pointercancel', stopDrag);
    return () => {
      window.removeEventListener('pointerup', stopDrag);
      window.removeEventListener('pointercancel', stopDrag);
    };
  }, [commit]);

  return (
    <div
      ref={viewportRef}
      className="overflow-x-auto rounded-lg border border-zinc-200 bg-white dark:border-zinc-700 dark:bg-zinc-950"
      onKeyDown={(event) => {
        const directions: Record<string, [number, number]> = {
          ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0],
        };
        const direction = directions[event.key];
        if (!direction) return;
        const cell = event.target as HTMLButtonElement;
        const row = Number(cell.dataset.row);
        const column = Number(cell.dataset.column);
        let nextRow = Math.max(0, Math.min(selectedDays.length - 1, row + direction[0]));
        while (
          nextRow !== row &&
          !rangesFitGrid(horariosPorDia?.[selectedDays[nextRow]?.code] ?? [])
        ) {
          nextRow += direction[0];
          if (nextRow < 0 || nextRow >= selectedDays.length) {
            nextRow = row;
            break;
          }
        }
        let nextColumn = Math.max(0, Math.min(GRID_SLOT_COUNT - 1, column + direction[1]));
        while (nextColumn !== column && slotStates[nextColumn]?.isSlotBlocked) {
          nextColumn += direction[1];
          if (nextColumn < 0 || nextColumn >= GRID_SLOT_COUNT) {
            nextColumn = column;
            break;
          }
        }
        if (slotStates[nextColumn]?.isSlotBlocked) return;
        event.preventDefault();
        viewportRef.current
          ?.querySelector<HTMLButtonElement>(`[data-schedule-position="${activityIndex}-${nextRow}-${nextColumn}"]`)
          ?.focus();
      }}
    >
      <div role="group" aria-label={`Horario semanal de actividad ${activityIndex + 1}`} className="min-w-[680px] w-full select-none">
        <div
          aria-hidden="true"
          className="grid border-b border-zinc-200 dark:border-zinc-700"
          style={{ gridTemplateColumns: `48px repeat(${GRID_SLOT_COUNT}, minmax(18px, 1fr))` }}
        >
          <span className="sticky left-0 z-10 flex items-center bg-zinc-50 px-2 text-[10px] font-semibold text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">Día</span>
          {Array.from({ length: GRID_SLOT_COUNT }, (_, slot) => (
            <span key={slot} className={`flex h-7 items-center justify-center border-l border-zinc-100 text-[9px] tabular-nums text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 ${slot % 2 === 0 ? 'border-l-zinc-300 dark:border-l-zinc-600' : ''}`}>
              {slot % 2 === 0 ? slotTime(slot) : ''}
            </span>
          ))}
        </div>
        {selectedDays.map((day, row) => {
          const ranges = horariosPorDia?.[day.code] ?? [];
          const gridCompatible = rangesFitGrid(ranges);
          const selectedSlots = gridCompatible ? rangesToSlots(ranges) : new Set<number>();
          return (
            <div key={day.code} className="grid border-b border-zinc-100 last:border-b-0 dark:border-zinc-800" style={{ gridTemplateColumns: `48px repeat(${GRID_SLOT_COUNT}, minmax(18px, 1fr))` }}>
              <span className="sticky left-0 z-10 flex h-8 items-center bg-zinc-50 px-2 text-xs font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">{day.short}</span>
              {Array.from({ length: GRID_SLOT_COUNT }, (_, slot) => {
                const { isColacionBlocked, isOutOfAvailability, isSlotBlocked } = slotStates[slot];
                const selected = !isSlotBlocked && selectedSlots.has(slot);
                const cellDisabled = !gridCompatible || isSlotBlocked;
                const cellTitle = isColacionBlocked
                  ? 'Bloqueado por colación'
                  : isOutOfAvailability
                  ? 'Fuera de horario de disponibilidad'
                  : `${day.label} ${slotTime(slot)}–${slotTime(slot + 1)}`;
                const stateClasses = isColacionBlocked
                  ? 'bg-amber-50/80 dark:bg-amber-950/30'
                  : isOutOfAvailability
                  ? 'bg-zinc-100 dark:bg-zinc-900 opacity-45'
                  : 'bg-white dark:bg-zinc-950 dark:hover:bg-emerald-950/70 data-[selected=true]:border-emerald-400 data-[selected=true]:bg-emerald-500 data-[selected=true]:text-white dark:data-[selected=true]:border-emerald-300 dark:data-[selected=true]:bg-emerald-400 dark:data-[selected=true]:text-zinc-950';
                return (
                  <button
                    key={slot}
                    type="button"
                    aria-label={`${day.label}, ${slotTime(slot)} a ${slotTime(slot + 1)}`}
                    aria-pressed={selected}
                    title={cellTitle}
                    data-schedule-cell={`${activityIndex}-${day.code}-${slot}`}
                    data-schedule-position={`${activityIndex}-${row}-${slot}`}
                    data-selected={selected}
                    data-row={row}
                    data-column={slot}
                    tabIndex={row === firstEditableDay && slot === initialFocusSlot && !cellDisabled ? 0 : -1}
                    disabled={cellDisabled}
                    onPointerDown={(event) => {
                      if (cellDisabled || event.button !== 0) return;
                      pointerTypeRef.current = event.pointerType;
                      if (event.pointerType !== 'mouse') return;
                      const enabled = !Boolean(slotsRef.current[day.code]?.has(slot));
                      dragRef.current = {
                        day: day.code,
                        enabled,
                        lastSlot: slot,
                        visited: new Set([`${day.code}-${slot}`]),
                      };
                      updateCell(day.code, slot, enabled);
                    }}
                    onPointerEnter={() => {
                      if (cellDisabled) return;
                      const drag = dragRef.current;
                      if (!drag) return;
                      if (drag.day === day.code) {
                        const from = Math.min(drag.lastSlot, slot);
                        const to = Math.max(drag.lastSlot, slot);
                        for (let s = from; s <= to; s += 1) {
                          const k = `${day.code}-${s}`;
                          if (!drag.visited.has(k)) {
                            drag.visited.add(k);
                            updateCell(day.code, s, drag.enabled);
                          }
                        }
                        drag.lastSlot = slot;
                      } else {
                        const key = `${day.code}-${slot}`;
                        if (drag.visited.has(key)) return;
                        drag.visited.add(key);
                        drag.day = day.code;
                        drag.lastSlot = slot;
                        updateCell(day.code, slot, drag.enabled);
                      }
                    }}
                    onClick={(event) => {
                      if (cellDisabled) return;
                      if (event.detail !== 0 && pointerTypeRef.current === 'mouse') {
                        pointerTypeRef.current = null;
                        return;
                      }
                      updateCell(day.code, slot, !Boolean(slotsRef.current[day.code]?.has(slot)));
                      pointerTypeRef.current = null;
                      commit();
                    }}
                    className={`h-8 border-l border-zinc-100 transition-colors focus-visible:z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600 disabled:cursor-not-allowed dark:border-zinc-800 ${stateClasses}`}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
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

const VALID_CLASE_FIJA_COLORS = new Set<ClaseFijaColor>(CLASE_FIJA_COLORS);

function normalizeFeriadoModo(raw: unknown): FeriadoModo {
  if (raw === 'medio_dia' || raw === 'normal' || raw === 'cerrado') {
    return raw;
  }
  return 'cerrado';
}

function parseProgramacionCompleta(raw?: string | null): ParsedProgramacion {
  const emptyResult: ParsedProgramacion = {
    baseActividades: [],
    clasesFijas: [],
    feriados: { modo: 'cerrado', inicio: '09:00', fin: '14:00', configured: false, excepciones: [] },
  };
  if (!raw || typeof raw !== 'string') return emptyResult;
  const trimmed = raw.trim();
  if (!trimmed) return emptyResult;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!Array.isArray(parsed)) return emptyResult;

    const baseActividades: ActividadProgramada[] = [];
    const clasesFijas: ClaseFijaItem[] = [];
    let feriados: FeriadosConfig = { ...emptyResult.feriados };

    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const nombreRaw =
        typeof obj.nombre === 'string' && obj.nombre.trim()
          ? obj.nombre.trim()
          : typeof obj.actividad === 'string'
          ? obj.actividad.trim()
          : '';

      if (
        obj.tipo_frecuencia === 'feriados' ||
        (nombreRaw.toLowerCase() === 'feriados' && typeof obj.feriado_modo === 'string')
      ) {
        const inicioRaw = typeof obj.feriado_inicio === 'string' ? obj.feriado_inicio.trim() : '';
        const finRaw = typeof obj.feriado_fin === 'string' ? obj.feriado_fin.trim() : '';
        const excepciones: FeriadoExcepcionConfig[] = [];
        if (Array.isArray(obj.feriado_excepciones)) {
          for (const exc of obj.feriado_excepciones) {
            if (!exc || typeof exc !== 'object') continue;
            const excObj = exc as Record<string, unknown>;
            const excFecha = typeof excObj.fecha === 'string' ? excObj.fecha.trim() : '';
            if (!/^\d{4}-\d{2}-\d{2}$/.test(excFecha)) continue;
            const excModo = normalizeFeriadoModo(excObj.modo);
            const excInicio = typeof excObj.inicio === 'string' ? excObj.inicio.trim() : '';
            const excFin = typeof excObj.fin === 'string' ? excObj.fin.trim() : '';
            excepciones.push({
              fecha: excFecha,
              modo: excModo,
              ...(parseTimeToMinutes(excInicio, false) !== null ? { inicio: excInicio } : {}),
              ...(parseTimeToMinutes(excFin, true) !== null ? { fin: excFin } : {}),
            });
          }
        }
        feriados = {
          modo: normalizeFeriadoModo(obj.feriado_modo),
          inicio: parseTimeToMinutes(inicioRaw, false) !== null ? inicioRaw : '09:00',
          fin: parseTimeToMinutes(finRaw, true) !== null ? finRaw : '14:00',
          configured: true,
          excepciones,
        };
        continue;
      }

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
      const horariosPorDiaRaw =
        obj.horarios_por_dia && typeof obj.horarios_por_dia === 'object'
          ? (obj.horarios_por_dia as Record<string, unknown>)
          : null;
      const horarios_por_dia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};
      if (tipo_frecuencia === 'continuada') {
        for (const dia of dias) {
          const rangosRaw = horariosPorDiaRaw ? horariosPorDiaRaw[dia] : horarios;
          horarios_por_dia[dia] = Array.isArray(rangosRaw)
            ? rangosRaw.flatMap((rango) => {
                if (!rango || typeof rango !== 'object') return [];
                const rangoRaw = rango as Record<string, unknown>;
                const inicio = typeof rangoRaw.inicio === 'string' ? rangoRaw.inicio.trim() : '';
                const fin = typeof rangoRaw.fin === 'string' ? rangoRaw.fin.trim() : '';
                return inicio && fin ? [{ inicio, fin }] : [];
              })
            : [];
        }
      }

      if (obj.es_clase_fija === true) {
        const rawColor = typeof obj.color === 'string' ? obj.color.trim() : '';
        const color: ClaseFijaColor = VALID_CLASE_FIJA_COLORS.has(rawColor as ClaseFijaColor)
          ? (rawColor as ClaseFijaColor)
          : CLASE_FIJA_COLORS[clasesFijas.length % CLASE_FIJA_COLORS.length];
        const parsedRespId = Number(obj.responsable_id);
        const responsable_id =
          obj.responsable_id != null && Number.isInteger(parsedRespId) && parsedRespId > 0
            ? parsedRespId
            : null;
        const responsable_nombre =
          typeof obj.responsable_nombre === 'string' ? obj.responsable_nombre.trim() : '';

        clasesFijas.push({
          es_clase_fija: true,
          nombre: nombreRaw,
          color,
          responsable_id,
          responsable_nombre,
          dias,
          horarios,
          horarios_por_dia,
        });
        continue;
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
      baseActividades.push({
        nombre: nombreRaw || (baseActividades.length === 0 ? 'Atención general' : ''),
        tipo_frecuencia,
        dias: tipo_frecuencia === 'aleatoria' ? [] : dias,
        horarios: horarios.length > 0 ? horarios : [{ inicio: '09:00', fin: '10:00' }],
        horarios_por_dia,
        fechas_aleatorias,
      });
    }
    return { baseActividades, clasesFijas, feriados };
  } catch {
    return emptyResult;
  }
}

function createEmptyActividad(nombre = ''): ActividadProgramada {
  return {
    nombre,
    tipo_frecuencia: 'continuada',
    dias: ['L', 'X', 'V'],
    horarios: [{ inicio: '09:00', fin: '10:00' }],
    horarios_por_dia: {
      L: [{ inicio: '09:00', fin: '10:00' }],
      X: [{ inicio: '09:00', fin: '10:00' }],
      V: [{ inicio: '09:00', fin: '10:00' }],
    },
    fechas_aleatorias: [{ fecha: '', inicio: '09:00', fin: '10:00' }],
  };
}

function pruneActividadesByRestrictions(
  actividades: ActividadProgramada[],
  blockedColacion: { inicio: string; fin: string } | null,
  disponibilidad: { inicio: string; fin: string }
): ActividadProgramada[] {
  return actividades.map((act) => {
    if (act.tipo_frecuencia === 'aleatoria') return act;
    const pruned = pruneRangesByRestrictions(
      act.dias,
      act.horarios_por_dia,
      blockedColacion,
      disponibilidad
    );
    return {
      ...act,
      horarios: pruned.horarios,
      horarios_por_dia: pruned.horariosPorDia,
    };
  });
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
    tipo_personalizado_id:
      Number.isInteger(Number(raw.tipo_personalizado_id)) && Number(raw.tipo_personalizado_id) > 0
        ? Number(raw.tipo_personalizado_id)
        : null,
    tipo_personalizado:
      typeof raw.tipo_personalizado === 'string' && raw.tipo_personalizado.trim()
        ? raw.tipo_personalizado.trim()
        : null,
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

  // Form state (create / edit)
  const [editingId, setEditingId] = useState<number | null>(null);
  const [nombre, setNombre] = useState('');
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [tipo, setTipo] = useState<TipoEspacio>('sala_maquinas');
  const [tipoPersonalizadoId, setTipoPersonalizadoId] = useState<number | null>(null);
  const [tiposPersonalizados, setTiposPersonalizados] = useState<TipoPersonalizado[]>([]);
  const [tiposPersonalizadosError, setTiposPersonalizadosError] = useState('');
  const [tipoModalOpen, setTipoModalOpen] = useState(false);
  const [nuevoTipoNombre, setNuevoTipoNombre] = useState('');
  const [nuevoTipoError, setNuevoTipoError] = useState('');
  const [guardandoTipo, setGuardandoTipo] = useState(false);
  const [renamingTipoId, setRenamingTipoId] = useState<number | null>(null);
  const [renamingTipoNombre, setRenamingTipoNombre] = useState('');
  const [tipoActionLoadingId, setTipoActionLoadingId] = useState<number | null>(null);
  const [tipoRowError, setTipoRowError] = useState<{ id: number; message: string } | null>(null);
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
  const [disponibilidadInicio, setDisponibilidadInicio] = useState('06:00');
  const [disponibilidadFin, setDisponibilidadFin] = useState('00:00');
  const [feriadoModo, setFeriadoModo] = useState<FeriadoModo>('cerrado');
  const [feriadoInicio, setFeriadoInicio] = useState('09:00');
  const [feriadoFin, setFeriadoFin] = useState('14:00');
  const [anioFeriados] = useState(() => new Date().getFullYear());
  const feriadosChileAnio = useMemo(
    () => obtenerFeriadosChileAnio(anioFeriados),
    [anioFeriados]
  );
  const [mostrarFeriadosChile, setMostrarFeriadosChile] = useState(false);
  const [feriadoExcepciones, setFeriadoExcepciones] = useState<
    Record<string, { modo: FeriadoModo; inicio?: string; fin?: string }>
  >({});
  const [programacionActividades, setProgramacionActividades] = useState<ActividadProgramada[]>(
    () => [createEmptyActividad('Atención general')]
  );
  const [clasesFijas, setClasesFijas] = useState<ClaseFijaItem[]>([]);
  const [responsables, setResponsables] = useState<ResponsableOption[]>([]);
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
    setTipoPersonalizadoId(null);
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
    setDisponibilidadInicio('06:00');
    setDisponibilidadFin('00:00');
    setFeriadoModo('cerrado');
    setFeriadoInicio('09:00');
    setFeriadoFin('14:00');
    setFeriadoExcepciones({});
    setMostrarFeriadosChile(false);
    setProgramacionActividades([createEmptyActividad('Atención general')]);
    setClasesFijas([]);
    setWizardStep(1);
  }, []);

  useEffect(() => {
    let active = true;
    void fetch('/api/responsables', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        const rows: unknown[] = Array.isArray(data)
          ? data
          : Array.isArray(data?.responsables)
          ? data.responsables
          : [];
        if (!active) return;
        setResponsables(
          rows.flatMap((item): ResponsableOption[] => {
            if (!item || typeof item !== 'object') return [];
            const row = item as Record<string, unknown>;
            const id = Number(row.id);
            const respNombre = typeof row.nombre === 'string' ? row.nombre.trim() : '';
            const isActivo =
              row.activo === undefined ||
              row.activo === 1 ||
              row.activo === '1' ||
              row.activo === true;
            if (!Number.isInteger(id) || id <= 0 || !respNombre || !isActivo) return [];
            return [
              {
                id,
                nombre: respNombre,
                tipo: typeof row.tipo === 'string' ? row.tipo : undefined,
                activo: 1,
              },
            ];
          })
        );
      })
      .catch(() => {
        if (active) setResponsables([]);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void fetch('/api/espacios/tipos', { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'No se pudieron cargar los tipos de espacio');
        const rows: unknown[] = Array.isArray(data.tipos) ? data.tipos : [];
        if (active) {
          setTiposPersonalizados(rows.flatMap((item): TipoPersonalizado[] => {
            if (!item || typeof item !== 'object') return [];
            const row = item as Record<string, unknown>;
            const id = Number(row.id);
            if (!Number.isInteger(id) || id <= 0 || typeof row.nombre !== 'string') return [];
            return [{ id, nombre: row.nombre.trim() }];
          }));
          setTiposPersonalizadosError('');
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setTiposPersonalizadosError(
            error instanceof Error ? error.message : 'No se pudieron cargar los tipos de espacio'
          );
        }
      });
    return () => {
      active = false;
    };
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
    setTipoPersonalizadoId(item.tipo_personalizado_id ?? null);
    if (item.tipo_personalizado_id && item.tipo_personalizado) {
      setTiposPersonalizados((current) => current.some((type) => type.id === item.tipo_personalizado_id)
        ? current
        : [...current, { id: item.tipo_personalizado_id!, nombre: item.tipo_personalizado! }]
      );
    }
    setCapacidadDefault(String(item.capacidad_default));
    setDescripcion(item.descripcion);
    setActivo(item.activo !== 0);
    setNivelPiso(item.nivel_piso ?? '');
    setEstadoOperativo(item.estado_operativo ?? 'operativo');
    setMotivoEstado(item.motivo_estado ?? '');
    setEsMultiproposito(item.es_multiproposito === 1);
    setActividadesPermitidas(item.actividades_permitidas ?? '');
    const nextAplicaColacion = item.aplica_colacion === 1;
    const nextColacionInicio = item.colacion_inicio || '13:00';
    const nextColacionFin = item.colacion_fin || '14:00';
    setAplicaColacion(nextAplicaColacion);
    setColacionInicio(nextColacionInicio);
    setColacionFin(nextColacionFin);
    setDisponibilidadInicio('06:00');
    setDisponibilidadFin('00:00');
    const parsedProg = parseProgramacionCompleta(item.programacion_actividades);
    setFeriadoModo(parsedProg.feriados.modo);
    setFeriadoInicio(parsedProg.feriados.inicio);
    setFeriadoFin(parsedProg.feriados.fin);
    const nextExcepciones: Record<string, { modo: FeriadoModo; inicio?: string; fin?: string }> = {};
    for (const exc of parsedProg.feriados.excepciones) {
      nextExcepciones[exc.fecha] = {
        modo: exc.modo,
        ...(exc.inicio ? { inicio: exc.inicio } : {}),
        ...(exc.fin ? { fin: exc.fin } : {}),
      };
    }
    setFeriadoExcepciones(nextExcepciones);
    setMostrarFeriadosChile(false);
    const initialActividades =
      parsedProg.baseActividades.length > 0
        ? parsedProg.baseActividades
        : [createEmptyActividad('Atención general')];
    const colacionConfig = nextAplicaColacion
      ? { inicio: nextColacionInicio, fin: nextColacionFin }
      : null;
    const disponibilidadConfig = { inicio: '06:00', fin: '00:00' };
    setProgramacionActividades(
      pruneActividadesByRestrictions(initialActividades, colacionConfig, disponibilidadConfig)
    );
    setClasesFijas(
      pruneClasesFijasByRestrictions(parsedProg.clasesFijas, colacionConfig, disponibilidadConfig)
    );
    setFeedback(null);
  };

  const openTipoModal = () => {
    setNuevoTipoError('');
    setRenamingTipoId(null);
    setRenamingTipoNombre('');
    setTipoRowError(null);
    setTipoModalOpen(true);
  };

  const closeTipoModal = () => {
    if (guardandoTipo || tipoActionLoadingId !== null) return;
    setTipoModalOpen(false);
    setNuevoTipoError('');
    setRenamingTipoId(null);
    setRenamingTipoNombre('');
    setTipoRowError(null);
  };

  const handleCreateTipoPersonalizado = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanNombre = nuevoTipoNombre.trim();
    if (cleanNombre.length < 2 || cleanNombre.length > 60) {
      setNuevoTipoError('Escribe un nombre de 2 a 60 caracteres.');
      return;
    }

    setGuardandoTipo(true);
    setNuevoTipoError('');
    try {
      const res = await fetch('/api/espacios/tipos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: cleanNombre }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tipo) {
        setNuevoTipoError(data.error || 'No se pudo crear el tipo.');
        return;
      }

      const created: TipoPersonalizado = {
        id: Number(data.tipo.id),
        nombre: String(data.tipo.nombre),
      };
      setTiposPersonalizados((current) => [...current, created].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
      setTipo('otro');
      setTipoPersonalizadoId(created.id);
      setTipoModalOpen(false);
      setNuevoTipoNombre('');
      setNuevoTipoError('');
      setTiposPersonalizadosError('');
      setRenamingTipoId(null);
      setRenamingTipoNombre('');
      setTipoRowError(null);
    } catch {
      setNuevoTipoError('Error de conexión al crear el tipo.');
    } finally {
      setGuardandoTipo(false);
    }
  };

  const handleStartRenameTipo = (item: TipoPersonalizado) => {
    setRenamingTipoId(item.id);
    setRenamingTipoNombre(item.nombre);
    setTipoRowError(null);
  };

  const handleCancelRenameTipo = () => {
    setRenamingTipoId(null);
    setRenamingTipoNombre('');
    setTipoRowError(null);
  };

  const handleRenameTipoPersonalizado = async (id: number) => {
    const cleanNombre = renamingTipoNombre.trim();
    if (cleanNombre.length < 2 || cleanNombre.length > 60) {
      setTipoRowError({ id, message: 'Escribe un nombre de 2 a 60 caracteres.' });
      return;
    }

    setTipoActionLoadingId(id);
    setTipoRowError(null);
    try {
      const res = await fetch(`/api/espacios/tipos/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre: cleanNombre }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tipo) {
        setTipoRowError({ id, message: data.error || 'No se pudo renombrar el tipo.' });
        return;
      }

      const updated: TipoPersonalizado = {
        id: Number(data.tipo.id),
        nombre: String(data.tipo.nombre),
      };
      setTiposPersonalizados((current) =>
        current
          .map((item) => (item.id === id ? updated : item))
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
      );
      setRenamingTipoId(null);
      setRenamingTipoNombre('');
      setTiposPersonalizadosError('');
      await cargarEspacios();
    } catch {
      setTipoRowError({ id, message: 'Error de conexión al renombrar el tipo.' });
    } finally {
      setTipoActionLoadingId(null);
    }
  };

  const handleDeleteTipoPersonalizado = async (id: number) => {
    setTipoActionLoadingId(id);
    setTipoRowError(null);
    try {
      const res = await fetch(`/api/espacios/tipos/${id}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setTipoRowError({ id, message: data.error || 'No se pudo eliminar el tipo.' });
        return;
      }

      setTiposPersonalizados((current) => current.filter((item) => item.id !== id));
      if (renamingTipoId === id) {
        setRenamingTipoId(null);
        setRenamingTipoNombre('');
      }
      if (tipoPersonalizadoId === id) {
        setTipo('sala_maquinas');
        setTipoPersonalizadoId(null);
      }
      setTiposPersonalizadosError('');
    } catch {
      setTipoRowError({ id, message: 'Error de conexión al eliminar el tipo.' });
    } finally {
      setTipoActionLoadingId(null);
    }
  };

  const handleTipoSelection = (value: string) => {
    if (value.startsWith('custom:')) {
      const id = Number(value.slice('custom:'.length));
      setTipo('otro');
      setTipoPersonalizadoId(Number.isInteger(id) && id > 0 ? id : null);
      return;
    }
    setTipo(value as TipoEspacio);
    setTipoPersonalizadoId(null);
  };

  const pruneSchedulesForConstraints = useCallback(
    (
      nextAplicaColacion: boolean,
      nextColacionInicio: string,
      nextColacionFin: string,
      nextDisponibilidadInicio: string,
      nextDisponibilidadFin: string
    ) => {
      const colacionConfig = nextAplicaColacion
        ? { inicio: nextColacionInicio, fin: nextColacionFin }
        : null;
      const disponibilidadConfig = {
        inicio: nextDisponibilidadInicio,
        fin: nextDisponibilidadFin,
      };
      setProgramacionActividades((prev) =>
        pruneActividadesByRestrictions(prev, colacionConfig, disponibilidadConfig)
      );
      setClasesFijas((prev) =>
        pruneClasesFijasByRestrictions(prev, colacionConfig, disponibilidadConfig)
      );
    },
    []
  );

  const handleAplicaColacionChange = (nextValue: boolean) => {
    setAplicaColacion(nextValue);
    pruneSchedulesForConstraints(
      nextValue,
      colacionInicio,
      colacionFin,
      disponibilidadInicio,
      disponibilidadFin
    );
  };

  const handleColacionInicioChange = (nextValue: string) => {
    setColacionInicio(nextValue);
    pruneSchedulesForConstraints(
      aplicaColacion,
      nextValue,
      colacionFin,
      disponibilidadInicio,
      disponibilidadFin
    );
  };

  const handleColacionFinChange = (nextValue: string) => {
    setColacionFin(nextValue);
    pruneSchedulesForConstraints(
      aplicaColacion,
      colacionInicio,
      nextValue,
      disponibilidadInicio,
      disponibilidadFin
    );
  };

  const handleDisponibilidadInicioChange = (nextValue: string) => {
    setDisponibilidadInicio(nextValue);
    pruneSchedulesForConstraints(
      aplicaColacion,
      colacionInicio,
      colacionFin,
      nextValue,
      disponibilidadFin
    );
  };

  const handleDisponibilidadFinChange = (nextValue: string) => {
    setDisponibilidadFin(nextValue);
    pruneSchedulesForConstraints(
      aplicaColacion,
      colacionInicio,
      colacionFin,
      disponibilidadInicio,
      nextValue
    );
  };

  const handleRemoveActividad = (index: number) => {
    setProgramacionActividades((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      if (next.length > 0 && !next[0].nombre.trim()) {
        next[0] = { ...next[0], nombre: 'Atención general' };
      }
      return next;
    });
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
        const horariosPorDia = { ...act.horarios_por_dia };
        if (exists) {
          delete horariosPorDia[dia];
        } else {
          const template =
            Object.values(act.horarios_por_dia ?? {}).find(
              (ranges) => Array.isArray(ranges) && ranges.length > 0
            ) ??
            (act.horarios.length > 0 ? act.horarios : []);
          horariosPorDia[dia] = template.map((r) => ({ ...r }));
        }
        return { ...act, dias: nextDias, horarios_por_dia: horariosPorDia };
      })
    );
  };

  const handleSetActividadDias = (index: number, dias: DiaSemanaCode[]) => {
    setProgramacionActividades((prev) =>
      prev.map((act, idx) => {
        if (idx !== index) return act;
        const template =
          Object.values(act.horarios_por_dia ?? {}).find(
            (ranges) => Array.isArray(ranges) && ranges.length > 0
          ) ??
          (act.horarios.length > 0 ? act.horarios : []);
        const horariosPorDia = Object.fromEntries(
          dias.map((dia) => {
            const existing = act.horarios_por_dia?.[dia];
            return [
              dia,
              existing && existing.length > 0
                ? existing.map((r) => ({ ...r }))
                : template.map((r) => ({ ...r })),
            ];
          })
        ) as Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
        return { ...act, dias, horarios_por_dia: horariosPorDia };
      })
    );
  };

  const handleScheduleCommit = useCallback((
    activityIndex: number,
    horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>
  ) => {
    setProgramacionActividades((prev) => prev.map((act, idx) => {
      if (idx !== activityIndex) return act;
      const horarios = Object.values(horariosPorDia).flat().filter((range, rangeIndex, all) =>
        all.findIndex((candidate) => candidate.inicio === range.inicio && candidate.fin === range.fin) === rangeIndex
      );
      return { ...act, horarios, horarios_por_dia: horariosPorDia };
    }));
  }, []);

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

    if (feriadoModo === 'medio_dia') {
      const fStartMin = parseTimeToMinutes(feriadoInicio, false);
      const fEndMin = parseTimeToMinutes(feriadoFin, true);
      if (fStartMin === null || fEndMin === null || fStartMin >= fEndMin) {
        setFeedback({
          type: 'error',
          message: 'Revisa el horario de atención en días feriados: la hora de inicio debe ser menor que la de fin.',
        });
        return;
      }
    }

    const feriadoExcepcionesPayload: FeriadoExcepcionConfig[] = [];
    for (const [excFecha, exc] of Object.entries(feriadoExcepciones).sort(([a], [b]) =>
      a.localeCompare(b)
    )) {
      if (exc.modo === 'medio_dia') {
        const inicioVal = (exc.inicio || feriadoInicio || '09:00').trim();
        const finVal = (exc.fin || feriadoFin || '14:00').trim();
        const eStartMin = parseTimeToMinutes(inicioVal, false);
        const eEndMin = parseTimeToMinutes(finVal, true);
        if (eStartMin === null || eEndMin === null || eStartMin >= eEndMin) {
          setFeedback({
            type: 'error',
            message: `Revisa el horario de medio día para el feriado ${formatFechaCorta(excFecha)}: la hora de inicio debe ser menor que la de fin.`,
          });
          return;
        }
        feriadoExcepcionesPayload.push({
          fecha: excFecha,
          modo: exc.modo,
          inicio: inicioVal,
          fin: finVal,
        });
      } else {
        feriadoExcepcionesPayload.push({
          fecha: excFecha,
          modo: exc.modo,
        });
      }
    }

    const cleanedProgramacion: Array<Record<string, unknown>> = [];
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
        const cleanedHorarios: ActividadHorarioRango[] = [];
        const horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};
        for (const dia of act.dias) {
          const cleanedDia: ActividadHorarioRango[] = [];
          for (const rango of act.horarios_por_dia?.[dia] ?? []) {
            const inicio = rango.inicio.trim();
            const fin = rango.fin.trim();
            const rangeStartMin = parseTimeToMinutes(inicio, false);
            const rangeEndMin = parseTimeToMinutes(fin, true);
            if (rangeStartMin === null || rangeEndMin === null || rangeStartMin >= rangeEndMin) {
              setFeedback({ type: 'error', message: `Revisa el horario de ${DIA_SHORT_BY_CODE[dia]} en "${actNombre}".` });
              return;
            }
            if (cleanedDia.some((range) => inicio < range.fin && fin > range.inicio)) {
              setFeedback({ type: 'error', message: `Hay horarios superpuestos el ${DIA_SHORT_BY_CODE[dia]} en "${actNombre}".` });
              return;
            }
            if (aplicaColacion && colacionInicio && colacionFin && inicio < colacionFin && fin > colacionInicio) {
              setFeedback({ type: 'error', message: `El horario de ${DIA_SHORT_BY_CODE[dia]} (${inicio}–${fin}) de "${actNombre}" coincide con la colación (${colacionInicio}–${colacionFin}).` });
              return;
            }
            const dispRange = getDisponibilidadMinutes({
              inicio: disponibilidadInicio,
              fin: disponibilidadFin,
            });
            if (rangeStartMin < dispRange.startMin || rangeEndMin > dispRange.endMin) {
              setFeedback({
                type: 'error',
                message: `El horario de ${DIA_SHORT_BY_CODE[dia]} (${inicio}–${fin}) de "${actNombre}" está fuera de la disponibilidad de la sala (${disponibilidadInicio}–${disponibilidadFin}).`,
              });
              return;
            }
            cleanedDia.push({ inicio, fin });
            if (!cleanedHorarios.some((range) => range.inicio === inicio && range.fin === fin)) {
              cleanedHorarios.push({ inicio, fin });
            }
          }
          if (cleanedDia.length === 0) {
            setFeedback({ type: 'error', message: `Marca al menos un horario para ${DIA_SHORT_BY_CODE[dia]} en "${actNombre}".` });
            return;
          }
          horariosPorDia[dia] = cleanedDia;
        }
        cleanedProgramacion.push({
          actividad: actNombre,
          tipo_frecuencia: 'continuada',
          dias: act.dias,
          horarios: cleanedHorarios,
          horarios_por_dia: horariosPorDia,
        });
      }
    }

    // Validar y agregar clases fijas (Sección 4)
    const occupiedFixedRangesByDay: Partial<
      Record<DiaSemanaCode, Array<{ inicio: string; fin: string; nombre: string }>>
    > = {};
    for (let i = 0; i < clasesFijas.length; i += 1) {
      const clase = clasesFijas[i];
      const claseNombre = clase.nombre.trim();
      if (!claseNombre) {
        setFeedback({
          type: 'error',
          message: `La clase fija #${i + 1} debe tener un nombre de actividad.`,
        });
        return;
      }
      if (clase.dias.length === 0) {
        setFeedback({
          type: 'error',
          message: `Selecciona al menos un día para la clase fija "${claseNombre}".`,
        });
        return;
      }
      const cleanedHorarios: ActividadHorarioRango[] = [];
      const horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};
      const dispRange = getDisponibilidadMinutes({
        inicio: disponibilidadInicio,
        fin: disponibilidadFin,
      });

      for (const dia of clase.dias) {
        const cleanedDia: ActividadHorarioRango[] = [];
        for (const rango of clase.horarios_por_dia?.[dia] ?? []) {
          const inicio = rango.inicio.trim();
          const fin = rango.fin.trim();
          const rangeStartMin = parseTimeToMinutes(inicio, false);
          const rangeEndMin = parseTimeToMinutes(fin, true);
          if (rangeStartMin === null || rangeEndMin === null || rangeStartMin >= rangeEndMin) {
            setFeedback({
              type: 'error',
              message: `Revisa el horario de ${DIA_SHORT_BY_CODE[dia]} en la clase fija "${claseNombre}".`,
            });
            return;
          }
          if (cleanedDia.some((range) => inicio < range.fin && fin > range.inicio)) {
            setFeedback({
              type: 'error',
              message: `Hay horarios superpuestos el ${DIA_SHORT_BY_CODE[dia]} en la clase fija "${claseNombre}".`,
            });
            return;
          }
          if (aplicaColacion && colacionInicio && colacionFin && inicio < colacionFin && fin > colacionInicio) {
            setFeedback({
              type: 'error',
              message: `El horario de ${DIA_SHORT_BY_CODE[dia]} (${inicio}–${fin}) de "${claseNombre}" coincide con la colación (${colacionInicio}–${colacionFin}).`,
            });
            return;
          }
          if (rangeStartMin < dispRange.startMin || rangeEndMin > dispRange.endMin) {
            setFeedback({
              type: 'error',
              message: `El horario de ${DIA_SHORT_BY_CODE[dia]} (${inicio}–${fin}) de "${claseNombre}" está fuera de la disponibilidad de la sala (${disponibilidadInicio}–${disponibilidadFin}).`,
            });
            return;
          }
          const collision = (occupiedFixedRangesByDay[dia] ?? []).find(
            (other) => inicio < other.fin && fin > other.inicio
          );
          if (collision) {
            setFeedback({
              type: 'error',
              message: `La clase fija "${claseNombre}" choca con "${collision.nombre}" el ${DIA_SHORT_BY_CODE[dia]} (${inicio}–${fin}).`,
            });
            return;
          }
          cleanedDia.push({ inicio, fin });
          if (!cleanedHorarios.some((range) => range.inicio === inicio && range.fin === fin)) {
            cleanedHorarios.push({ inicio, fin });
          }
        }
        if (cleanedDia.length === 0) {
          setFeedback({
            type: 'error',
            message: `Marca al menos un horario para ${DIA_SHORT_BY_CODE[dia]} en la clase fija "${claseNombre}".`,
          });
          return;
        }
        horariosPorDia[dia] = cleanedDia;
        const existingDay = occupiedFixedRangesByDay[dia] ?? [];
        occupiedFixedRangesByDay[dia] = [
          ...existingDay,
          ...cleanedDia.map((r) => ({ ...r, nombre: claseNombre })),
        ];
      }

      cleanedProgramacion.push({
        es_clase_fija: true,
        nombre: claseNombre,
        actividad: claseNombre,
        color: clase.color,
        responsable_id: clase.responsable_id,
        responsable_nombre: clase.responsable_nombre,
        tipo_frecuencia: 'continuada',
        dias: clase.dias,
        horarios: cleanedHorarios,
        horarios_por_dia: horariosPorDia,
      });
    }

    // Configuración de días feriados
    cleanedProgramacion.push({
      nombre: 'Feriados',
      tipo_frecuencia: 'feriados',
      feriado_modo: feriadoModo,
      feriado_inicio: feriadoInicio,
      feriado_fin: feriadoFin,
      ...(feriadoExcepcionesPayload.length > 0
        ? { feriado_excepciones: feriadoExcepcionesPayload }
        : {}),
      dias: [],
      horarios: [],
      fechas_aleatorias: [],
    });

    setSubmitting(true);
    setFeedback(null);

    const payload = {
      nombre: cleanNombre,
      tipo,
      tipo_personalizado_id: tipo === 'otro' ? tipoPersonalizadoId : null,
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
    let capacidadTotal = 0;
    for (const e of espacios) {
      if (e.activo === 1) {
        activos += 1;
        capacidadTotal += e.capacidad_default;
      }
    }
    return {
      total: espacios.length,
      activos,
      capacidadTotal,
    };
  }, [espacios]);

  const filteredEspacios = useMemo(() => {
    return espacios.filter((e) => {
      if (filtroEstado === 'activos' && e.activo !== 1) return false;
      return true;
    });
  }, [espacios, filtroEstado]);

  const isEditing = mode === 'list' && editingId !== null;
  const isWizard = !isEditing;

  const validateWizardStep1 = (): boolean => {
    const cleanNombre = nombre.trim();
    if (!cleanNombre || cleanNombre.length > 120) {
      setFeedback({
        type: 'error',
        message: 'Ingresa un nombre de espacio válido (1 a 120 caracteres) para continuar.',
      });
      return false;
    }
    const cap = Number(capacidadDefault);
    if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
      setFeedback({
        type: 'error',
        message: 'La capacidad máxima debe ser un número entero entre 1 y 500 personas.',
      });
      return false;
    }
    setFeedback(null);
    return true;
  };

  const validateWizardStep2 = (): boolean => {
    if (aplicaColacion && colacionInicio >= colacionFin) {
      setFeedback({
        type: 'error',
        message: 'El horario de inicio de colación debe ser anterior al de fin.',
      });
      return false;
    }
    if (feriadoModo === 'medio_dia' && feriadoInicio >= feriadoFin) {
      setFeedback({
        type: 'error',
        message: 'El horario de inicio de feriado (medio día) debe ser anterior al de fin.',
      });
      return false;
    }
    for (const [fecha, exc] of Object.entries(feriadoExcepciones)) {
      if (exc.modo === 'medio_dia') {
        const ini = exc.inicio ?? feriadoInicio;
        const fin = exc.fin ?? feriadoFin;
        if (ini >= fin) {
          setFeedback({
            type: 'error',
            message: `En la excepción de feriado ${fecha}, la hora de inicio debe ser anterior a la de fin.`,
          });
          return false;
        }
      }
    }
    setFeedback(null);
    return true;
  };

  const goToWizardStep = (targetStep: 1 | 2 | 3) => {
    if (targetStep > 1 && !validateWizardStep1()) return;
    if (targetStep > 2 && !validateWizardStep2()) return;
    setFeedback(null);
    setWizardStep(targetStep);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    if (isWizard && wizardStep < 3) {
      e.preventDefault();
      if (wizardStep === 1) {
        goToWizardStep(2);
      } else {
        goToWizardStep(3);
      }
      return;
    }
    void handleSubmit(e);
  };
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

          <div role="group" aria-label="Resumen y filtros de espacios" className="grid grid-cols-3 gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              aria-pressed={filtroEstado === 'todos'}
              aria-label={`Mostrar todos los espacios: ${stats.total}`}
              onClick={() => setFiltroEstado('todos')}
              className={`rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                filtroEstado === 'todos'
                  ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
                  : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900'
              }`}
            >
              <div className={`text-[10px] font-medium uppercase tracking-wider ${filtroEstado === 'todos' ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                Espacios
              </div>
              <div className={`mt-0.5 text-base font-semibold tabular-nums ${filtroEstado === 'todos' ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-900 dark:text-zinc-50'}`}>
                {stats.total}
              </div>
            </button>
            <button
              type="button"
              aria-pressed={filtroEstado === 'activos'}
              aria-label={`Mostrar espacios activos: ${stats.activos}`}
              onClick={() => setFiltroEstado('activos')}
              className={`rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                filtroEstado === 'activos'
                  ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
                  : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900'
              }`}
            >
              <div className={`text-[10px] font-medium uppercase tracking-wider ${filtroEstado === 'activos' ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                Activos
              </div>
              <div className={`mt-0.5 text-base font-semibold tabular-nums ${filtroEstado === 'activos' ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-900 dark:text-zinc-50'}`}>
                {stats.activos}
              </div>
            </button>
            <button
              type="button"
              aria-pressed={filtroEstado === 'activos'}
              aria-label={`Mostrar espacios activos que suman ${stats.capacidadTotal} cupos`}
              onClick={() => setFiltroEstado('activos')}
              className={`rounded-lg border px-3 py-2 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                filtroEstado === 'activos'
                  ? 'border-emerald-500 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40'
                  : 'border-zinc-200 bg-zinc-50 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:bg-zinc-900'
              }`}
            >
              <div className={`text-[10px] font-medium uppercase tracking-wider ${filtroEstado === 'activos' ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'}`}>
                Cupos act.
              </div>
              <div className={`mt-0.5 text-base font-semibold tabular-nums ${filtroEstado === 'activos' ? 'text-emerald-700 dark:text-emerald-300' : 'text-zinc-900 dark:text-zinc-50'}`}>
                {stats.capacidadTotal}
              </div>
            </button>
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

          {isWizard && (
            <nav aria-label="Pasos para crear espacio" className="mb-5">
              <ol className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { step: 1 as const, title: 'Datos básicos', desc: 'Nombre, tipo y capacidad' },
                    { step: 2 as const, title: 'Operación', desc: 'Uso, colación y horarios' },
                    { step: 3 as const, title: 'Programación', desc: 'Actividades y clases fijas' },
                  ]
                ).map((item) => {
                  const isCurrent = wizardStep === item.step;
                  const isDone = wizardStep > item.step;
                  return (
                    <li key={item.step}>
                      <button
                        type="button"
                        onClick={() => goToWizardStep(item.step)}
                        aria-current={isCurrent ? 'step' : undefined}
                        className={`w-full min-h-11 px-3 py-2.5 rounded-xl border text-left flex items-center gap-3 transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                          isCurrent
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 dark:border-emerald-700'
                            : isDone
                            ? 'bg-white dark:bg-zinc-900 border-emerald-200 dark:border-emerald-900/70 hover:bg-zinc-50 dark:hover:bg-zinc-800/60'
                            : 'bg-zinc-50/70 dark:bg-zinc-950/50 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100/70 dark:hover:bg-zinc-800/50'
                        }`}
                      >
                        <span
                          className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold tabular-nums ${
                            isCurrent
                              ? 'bg-emerald-600 text-white'
                              : isDone
                              ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                        >
                          {isDone ? (
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          ) : (
                            item.step
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span
                            className={`block text-xs font-semibold truncate ${
                              isCurrent
                                ? 'text-emerald-800 dark:text-emerald-300'
                                : 'text-zinc-800 dark:text-zinc-200'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className="block text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                            {item.desc}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </nav>
          )}

          <form onSubmit={handleFormSubmit} noValidate={isWizard} className="space-y-5">
            {/* Sección 1 — Datos básicos del espacio */}
            {(!isWizard || wizardStep === 1) && (
            <div className="space-y-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                1. Datos básicos del espacio
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 items-end">
                <div className="lg:col-span-4">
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

                <div className="lg:col-span-4">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label
                      htmlFor="espacio-tipo"
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                    >
                      Tipo de espacio
                    </label>
                    <button
                      type="button"
                      onClick={openTipoModal}
                      className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      Gestionar tipos
                    </button>
                  </div>
                  <select
                    id="espacio-tipo"
                    value={tipoPersonalizadoId !== null ? `custom:${tipoPersonalizadoId}` : tipo}
                    onChange={(event) => handleTipoSelection(event.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  >
                    {TIPO_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                    {tiposPersonalizados.map((option) => (
                      <option key={option.id} value={`custom:${option.id}`}>{option.nombre}</option>
                    ))}
                  </select>
                  {tiposPersonalizadosError && (
                    <p role="status" className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                      No se cargaron tipos personalizados: {tiposPersonalizadosError}
                    </p>
                  )}
                </div>

                <div className="lg:col-span-2">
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

                <div className="lg:col-span-2">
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

                <div className="md:col-span-2 lg:col-span-8">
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

                <div className="md:col-span-2 lg:col-span-4">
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
                  <div className="md:col-span-2 lg:col-span-12">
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
              </div>
            </div>
            )}

            {/* Sección 2 — Configuración operativa */}
            {(!isWizard || wizardStep === 2) && (
            <div className={`${isWizard ? '' : 'border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4 '}space-y-3`}>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                2. Configuración operativa
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Uso del espacio */}
                <div className="lg:col-span-6 space-y-3">
                  <fieldset>
                    <legend className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Uso del espacio
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: false, label: 'Uso específico' },
                        { value: true, label: 'Multipropósito' },
                      ].map((opt) => (
                        <button
                          key={String(opt.value)}
                          type="button"
                          aria-pressed={esMultiproposito === opt.value}
                          onClick={() => {
                            setEsMultiproposito(opt.value);
                            if (!opt.value) setActividadesPermitidas('');
                          }}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                            esMultiproposito === opt.value
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {esMultiproposito && (
                    <div>
                      <label
                        htmlFor="espacio-actividades-permitidas"
                        className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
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
                        className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>
                  )}
                </div>

                {/* Cierre por colación */}
                <div className="lg:col-span-6 space-y-3">
                  <fieldset>
                    <legend className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Cierre por colación
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { value: false, label: 'Horario continuado' },
                        { value: true, label: 'Cierra en colación' },
                      ].map((opt) => (
                        <button
                          key={String(opt.value)}
                          type="button"
                          aria-pressed={aplicaColacion === opt.value}
                          onClick={() => handleAplicaColacionChange(opt.value)}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                            aplicaColacion === opt.value
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {aplicaColacion && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="espacio-colacion-inicio"
                          className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                        >
                          Inicio colación
                        </label>
                        <input
                          id="espacio-colacion-inicio"
                          type="time"
                          value={colacionInicio}
                          onChange={(e) => handleColacionInicioChange(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="espacio-colacion-fin"
                          className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                        >
                          Fin colación
                        </label>
                        <input
                          id="espacio-colacion-fin"
                          type="time"
                          value={colacionFin}
                          onChange={(e) => handleColacionFinChange(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Horario de disponibilidad de la sala */}
                <div className="lg:col-span-12 pt-1 border-t border-zinc-100 dark:border-zinc-800/70 space-y-2.5">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Horario de disponibilidad de la sala
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                      No incluye la colación por cierre. Si no se conoce, dejar de 06:00 a 00:00.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label
                        htmlFor="espacio-disponibilidad-inicio"
                        className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                      >
                        Inicio disponibilidad
                      </label>
                      <input
                        id="espacio-disponibilidad-inicio"
                        type="time"
                        value={disponibilidadInicio}
                        onChange={(e) => handleDisponibilidadInicioChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="espacio-disponibilidad-fin"
                        className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                      >
                        Fin disponibilidad
                      </label>
                      <input
                        id="espacio-disponibilidad-fin"
                        type="time"
                        value={disponibilidadFin}
                        onChange={(e) => handleDisponibilidadFinChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                      />
                    </div>
                  </div>
                </div>

                {/* Atención en días feriados */}
                <div className="lg:col-span-12 pt-3 border-t border-zinc-100 dark:border-zinc-800/70 space-y-3">
                  <fieldset>
                    <legend className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Atención en días feriados
                    </legend>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          { value: 'cerrado', label: 'Cerrado' },
                          { value: 'medio_dia', label: 'Medio día' },
                          { value: 'normal', label: 'Horario normal' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          aria-pressed={feriadoModo === opt.value}
                          onClick={() => setFeriadoModo(opt.value)}
                          className={`px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                            feriadoModo === opt.value
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400'
                              : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>

                  {feriadoModo === 'medio_dia' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                      <div>
                        <label
                          htmlFor="espacio-feriado-inicio"
                          className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                        >
                          Inicio feriado
                        </label>
                        <input
                          id="espacio-feriado-inicio"
                          type="time"
                          value={feriadoInicio}
                          onChange={(e) => setFeriadoInicio(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="espacio-feriado-fin"
                          className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5"
                        >
                          Fin feriado
                        </label>
                        <input
                          id="espacio-feriado-fin"
                          type="time"
                          value={feriadoFin}
                          onChange={(e) => setFeriadoFin(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg text-sm tabular-nums bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <button
                      type="button"
                      aria-expanded={mostrarFeriadosChile}
                      onClick={() => setMostrarFeriadosChile((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 transition cursor-pointer"
                    >
                      <span>Personalizar feriados de Chile ({anioFeriados})</span>
                      {Object.keys(feriadoExcepciones).length > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 text-[10px] tabular-nums">
                          {Object.keys(feriadoExcepciones).length}
                        </span>
                      )}
                    </button>

                    {mostrarFeriadosChile && (
                      <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/50 divide-y divide-zinc-200/70 dark:divide-zinc-800/70 max-h-72 overflow-y-auto">
                        {feriadosChileAnio.map((feriado) => {
                          const excepcion = feriadoExcepciones[feriado.fecha];
                          const valorSelect = excepcion?.modo ?? '';
                          return (
                            <div
                              key={feriado.fecha}
                              className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                <span className="tabular-nums font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                                  {formatFechaCorta(feriado.fecha)}
                                </span>
                                <span className="text-zinc-800 dark:text-zinc-200 truncate">
                                  {feriado.nombre}
                                </span>
                                {feriado.irrenunciable && (
                                  <span className="px-1.5 py-0.5 rounded border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 text-[10px] font-medium shrink-0">
                                    Irrenunciable
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {valorSelect === 'medio_dia' && (
                                  <>
                                    <input
                                      type="time"
                                      aria-label={`Inicio medio día ${feriado.nombre}`}
                                      value={excepcion?.inicio ?? feriadoInicio}
                                      onChange={(e) =>
                                        setFeriadoExcepciones((prev) => ({
                                          ...prev,
                                          [feriado.fecha]: {
                                            modo: 'medio_dia',
                                            inicio: e.target.value,
                                            fin: prev[feriado.fecha]?.fin ?? feriadoFin,
                                          },
                                        }))
                                      }
                                      className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] tabular-nums text-zinc-900 dark:text-zinc-100"
                                    />
                                    <input
                                      type="time"
                                      aria-label={`Fin medio día ${feriado.nombre}`}
                                      value={excepcion?.fin ?? feriadoFin}
                                      onChange={(e) =>
                                        setFeriadoExcepciones((prev) => ({
                                          ...prev,
                                          [feriado.fecha]: {
                                            modo: 'medio_dia',
                                            inicio: prev[feriado.fecha]?.inicio ?? feriadoInicio,
                                            fin: e.target.value,
                                          },
                                        }))
                                      }
                                      className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-[11px] tabular-nums text-zinc-900 dark:text-zinc-100"
                                    />
                                  </>
                                )}

                                <select
                                  aria-label={`Política para ${feriado.nombre} (${feriado.fecha})`}
                                  value={valorSelect}
                                  onChange={(e) => {
                                    const nextVal = e.target.value;
                                    setFeriadoExcepciones((prev) => {
                                      const next = { ...prev };
                                      if (
                                        nextVal !== 'cerrado' &&
                                        nextVal !== 'medio_dia' &&
                                        nextVal !== 'normal'
                                      ) {
                                        delete next[feriado.fecha];
                                      } else {
                                        next[feriado.fecha] =
                                          nextVal === 'medio_dia'
                                            ? {
                                                modo: 'medio_dia',
                                                inicio:
                                                  prev[feriado.fecha]?.inicio ?? feriadoInicio,
                                                fin: prev[feriado.fecha]?.fin ?? feriadoFin,
                                              }
                                            : { modo: nextVal };
                                      }
                                      return next;
                                    });
                                  }}
                                  className="px-2 py-1 rounded border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                                >
                                  <option value="">Regla general</option>
                                  <option value="cerrado">Cerrado</option>
                                  <option value="medio_dia">Medio día</option>
                                  <option value="normal">Horario normal</option>
                                </select>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
            )}

            {/* Sección 3 — Horarios de actividades de este espacio */}
            {(!isWizard || wizardStep === 3) && (
            <>
            <div className={`${isWizard ? '' : 'border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4 '}space-y-3.5`}>
              <div>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  3. Horarios de actividades de este espacio
                </h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cada espacio tiene su propia programación. Elige los días y marca sus horas en la grilla.
                </p>
              </div>

              {programacionActividades.length === 0 ? (
                <div className="px-3 py-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 text-xs text-zinc-500 dark:text-zinc-400">
                  Aún no hay actividades cargadas. Agrega una clase o taller y define sus días y horarios.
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
                        {programacionActividades.length > 1 && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleRemoveActividad(actIndex)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer shrink-0"
                            >
                              Eliminar actividad
                            </button>
                          </div>
                        )}

                        {!isAleatoria ? (
                          <>
                            <div className="space-y-3">
                              <div className="space-y-1.5">
                                <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                  1. Selecciona los días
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
                                        className={`min-w-10 rounded-md border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                                          isSelected
                                            ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-500 dark:text-zinc-950'
                                            : 'border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                        }`}
                                      >
                                        {dia.short}
                                      </button>
                                    );
                                  })}
                                  <button
                                    type="button"
                                    aria-pressed={isLunVieSelected}
                                    onClick={() => handleSetActividadDias(actIndex, LUN_VIE_CODES)}
                                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer ${
                                      isLunVieSelected
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                    }`}
                                  >
                                    Lun–Vie
                                  </button>
                                  <button
                                    type="button"
                                    aria-pressed={isLunSabSelected}
                                    onClick={() => handleSetActividadDias(actIndex, LUN_SAB_CODES)}
                                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 cursor-pointer ${
                                      isLunSabSelected
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                    }`}
                                  >
                                    Lun–Sáb
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-1.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                    2. Marca los horarios
                                  </span>
                                  <span id={`horario-ayuda-${actIndex}`} className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                    Arrastra para marcar o borrar; en teléfono, toca cada bloque.
                                  </span>
                                </div>
                                {act.dias.length === 0 ? (
                                  <p className="rounded-lg border border-dashed border-zinc-200 px-3 py-3 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                                    Primero selecciona uno o más días.
                                  </p>
                                ) : (
                                  <HorarioGrid
                                    activityIndex={actIndex}
                                    days={act.dias}
                                    horariosPorDia={act.horarios_por_dia}
                                    blockedColacion={
                                      aplicaColacion
                                        ? { inicio: colacionInicio, fin: colacionFin }
                                        : null
                                    }
                                    disponibilidad={{
                                      inicio: disponibilidadInicio,
                                      fin: disponibilidadFin,
                                    }}
                                    onCommit={handleScheduleCommit}
                                  />
                                )}
                                {act.dias.some((dia) => !rangesFitGrid(act.horarios_por_dia?.[dia] ?? [])) && (
                                  <p role="status" className="text-xs text-amber-700 dark:text-amber-300">
                                    Hay horarios guardados fuera de los bloques de 30 minutos. Para reemplazar el horario de un día, desmárcalo y selecciónalo de nuevo.
                                  </p>
                                )}
                                <p aria-live="polite" className="text-xs text-zinc-600 dark:text-zinc-300">
                                  {summarizeWeeklySchedule(act.dias, act.horarios_por_dia)}
                                </p>
                              </div>
                            </div>
                          </>
                        ) : (
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                                1. Fechas puntuales
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddFechaAleatoria(actIndex)}
                                className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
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
                              <span className="tabular-nums">
                                {summarizeWeeklySchedule(act.dias, act.horarios_por_dia)}
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Sección 4 — Clases fijas del espacio (Profesores / Instructores) */}
            <ClasesFijasSection
              clasesFijas={clasesFijas}
              responsables={responsables}
              blockedColacion={
                aplicaColacion
                  ? { inicio: colacionInicio, fin: colacionFin }
                  : null
              }
              disponibilidad={{
                inicio: disponibilidadInicio,
                fin: disponibilidadFin,
              }}
              onChange={setClasesFijas}
            />
            </>
            )}

            <div className="border-t border-zinc-200 dark:border-zinc-800 pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {(!isWizard || wizardStep === 3) ? (
                <label className="inline-flex items-center gap-2 text-sm font-medium text-zinc-800 dark:text-zinc-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activo}
                    onChange={(e) => setActivo(e.target.checked)}
                    className="h-4 w-4 rounded border-zinc-300 dark:border-zinc-700 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30 cursor-pointer"
                  />
                  <span>Espacio activo y habilitado para reservas</span>
                </label>
              ) : (
                <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  Paso {wizardStep} de 3
                </span>
              )}

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2">
                {isWizard && wizardStep > 1 && (
                  <button
                    type="button"
                    onClick={() => goToWizardStep((wizardStep - 1) as 1 | 2)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-11 sm:min-h-9 px-4 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-sm font-medium transition cursor-pointer"
                  >
                    Volver
                  </button>
                )}

                {isWizard && wizardStep < 3 ? (
                  <button
                    key="wizard-next"
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      goToWizardStep((wizardStep + 1) as 2 | 3);
                    }}
                    className="inline-flex items-center justify-center gap-2 min-h-11 sm:min-h-9 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition cursor-pointer"
                  >
                    <span>
                      {wizardStep === 1 ? 'Siguiente: Operación' : 'Siguiente: Programación'}
                    </span>
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </button>
                ) : (
                  <button
                    key="wizard-submit"
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 min-h-11 sm:min-h-9 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-sm font-medium transition disabled:opacity-50 cursor-pointer"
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
                )}
              </div>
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
                    const tipoLabel = esp.tipo_personalizado || tipoMeta.label;
                    const isActive = esp.activo === 1;
                    const estadoOp = esp.estado_operativo ?? 'operativo';
                    const estadoOpMeta = ESTADO_OPERATIVO_META[estadoOp];
                    const parsedProg = parseProgramacionCompleta(
                      esp.programacion_actividades
                    );
                    const scheduledActivities = parsedProg.baseActividades;
                    const fixedClasses = parsedProg.clasesFijas;
                    const feriadosConfig = parsedProg.feriados;
                    const hasConfig =
                      esp.es_multiproposito === 1 ||
                      esp.aplica_colacion === 1 ||
                      Boolean(esp.actividades_permitidas) ||
                      scheduledActivities.length > 0 ||
                      fixedClasses.length > 0 ||
                      feriadosConfig.configured;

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
                              {tipoLabel}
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
                                {feriadosConfig.configured && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap tabular-nums bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700">
                                    Feriados:{' '}
                                    {feriadosConfig.modo === 'cerrado'
                                      ? 'Cerrado'
                                      : feriadosConfig.modo === 'normal'
                                      ? 'Horario normal'
                                      : `${feriadosConfig.inicio}–${feriadosConfig.fin}`}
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
                                            {summarizeWeeklySchedule(act.dias, act.horarios_por_dia)}
                                          </span>
                                        )}
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}
                              {fixedClasses.length > 0 && (
                                <ul className="space-y-1">
                                  {fixedClasses.map((clase, idx) => {
                                    const colorMeta = CLASE_FIJA_COLOR_META[clase.color];
                                    return (
                                      <li
                                        key={`${esp.id}-cf-${idx}`}
                                        className="text-[11px] text-zinc-600 dark:text-zinc-400 leading-snug flex flex-wrap items-center gap-1"
                                      >
                                        <span
                                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${colorMeta.chip}`}
                                        >
                                          <span className={`w-1.5 h-1.5 rounded-full ${colorMeta.dot}`} />
                                          Clase fija
                                        </span>
                                        <span className="font-medium text-zinc-800 dark:text-zinc-200">
                                          {clase.nombre || 'Clase'}
                                        </span>
                                        {clase.responsable_nombre && (
                                          <span className="text-zinc-500 dark:text-zinc-400">
                                            ({clase.responsable_nombre})
                                          </span>
                                        )}
                                        <span aria-hidden="true">—</span>
                                        <span className="tabular-nums">
                                          {summarizeWeeklySchedule(clase.dias, clase.horarios_por_dia)}
                                        </span>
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

      {tipoModalOpen && showForm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-tipo-espacio-title"
          onClick={(event) => {
            if (event.target === event.currentTarget) closeTipoModal();
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') closeTipoModal();
          }}
        >
          <div className="w-full max-w-md space-y-5 rounded-xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="modal-tipo-espacio-title"
                  className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
                >
                  Tipos de espacio
                </h3>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Crea, renombra o elimina tipos personalizados reutilizables.
                </p>
              </div>
              <button
                type="button"
                disabled={guardandoTipo || tipoActionLoadingId !== null}
                onClick={closeTipoModal}
                aria-label="Cerrar modal de tipos de espacio"
                className="rounded-lg p-1 text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <form
              onSubmit={handleCreateTipoPersonalizado}
              className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60"
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                Crear nuevo tipo
              </div>
              <div>
                <label
                  htmlFor="nuevo-tipo-espacio"
                  className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Nombre del tipo
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="nuevo-tipo-espacio"
                    type="text"
                    autoFocus
                    required
                    minLength={2}
                    maxLength={60}
                    disabled={guardandoTipo || tipoActionLoadingId !== null}
                    value={nuevoTipoNombre}
                    onChange={(event) => setNuevoTipoNombre(event.target.value)}
                    placeholder="Ej. Sala de yoga"
                    className="min-w-0 flex-1 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    disabled={guardandoTipo || tipoActionLoadingId !== null}
                    className="shrink-0 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:cursor-wait disabled:opacity-60"
                  >
                    {guardandoTipo ? 'Guardando…' : 'Crear'}
                  </button>
                </div>
                {nuevoTipoError && (
                  <p role="alert" className="mt-1.5 text-xs text-red-700 dark:text-red-300">
                    {nuevoTipoError}
                  </p>
                )}
              </div>
            </form>

            <div className="space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-zinc-600 dark:text-zinc-300">
                Tipos personalizados creados
              </div>
              {tiposPersonalizados.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-200 px-3 py-4 text-center text-xs text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                  No hay tipos personalizados creados aún.
                </p>
              ) : (
                <ul className="max-h-64 divide-y divide-zinc-200 overflow-y-auto rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
                  {tiposPersonalizados.map((item) => {
                    const isRenaming = renamingTipoId === item.id;
                    const isBusy = tipoActionLoadingId === item.id;
                    const rowErr = tipoRowError?.id === item.id ? tipoRowError.message : null;
                    const anyBusy = guardandoTipo || tipoActionLoadingId !== null;
                    return (
                      <li key={item.id} className="space-y-1.5 px-3 py-2.5">
                        {isRenaming ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              minLength={2}
                              maxLength={60}
                              aria-label={`Nuevo nombre para ${item.nombre}`}
                              disabled={isBusy}
                              value={renamingTipoNombre}
                              onChange={(event) => setRenamingTipoNombre(event.target.value)}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault();
                                  void handleRenameTipoPersonalizado(item.id);
                                } else if (event.key === 'Escape') {
                                  event.stopPropagation();
                                  if (!isBusy) handleCancelRenameTipo();
                                }
                              }}
                              className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:opacity-60 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                            />
                            <button
                              type="button"
                              disabled={anyBusy}
                              onClick={() => void handleRenameTipoPersonalizado(item.id)}
                              className="shrink-0 rounded-md bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              {isBusy ? 'Guardando…' : 'Guardar'}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={handleCancelRenameTipo}
                              className="shrink-0 rounded-md border border-zinc-200 px-2.5 py-1.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2">
                            <span className="min-w-0 truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                              {item.nombre}
                            </span>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => handleStartRenameTipo(item)}
                                className="rounded-md border border-zinc-200 px-2 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                              >
                                Renombrar
                              </button>
                              <button
                                type="button"
                                disabled={anyBusy}
                                onClick={() => void handleDeleteTipoPersonalizado(item.id)}
                                className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 transition hover:bg-red-100 disabled:opacity-50 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300 dark:hover:bg-red-950"
                              >
                                {isBusy ? 'Eliminando…' : 'Eliminar'}
                              </button>
                            </div>
                          </div>
                        )}
                        {rowErr && (
                          <p role="alert" className="text-[11px] text-red-700 dark:text-red-300">
                            {rowErr}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                disabled={guardandoTipo || tipoActionLoadingId !== null}
                onClick={closeTipoModal}
                className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
              >
                Cerrar
              </button>
            </div>
          </div>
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
                  ({deleteTarget.tipo_personalizado || TIPO_META[deleteTarget.tipo].label}). Esta acción no se puede deshacer.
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
