'use client';

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';

export type DiaSemanaCode = 'L' | 'M' | 'X' | 'J' | 'V' | 'S' | 'D';

export interface ActividadHorarioRango {
  inicio: string;
  fin: string;
}

export type ClaseFijaColor = 'blue' | 'violet' | 'emerald' | 'amber' | 'cyan' | 'pink';

export interface ResponsableOption {
  id: number;
  nombre: string;
  tipo?: string;
  activo?: number;
}

export interface ClaseFijaItem {
  es_clase_fija: true;
  nombre: string;
  color: ClaseFijaColor;
  responsable_id: number | null;
  responsable_nombre: string;
  dias: DiaSemanaCode[];
  horarios: ActividadHorarioRango[];
  horarios_por_dia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
}

export const DIAS_SEMANA: { code: DiaSemanaCode; short: string; label: string }[] = [
  { code: 'L', short: 'Lun', label: 'Lunes' },
  { code: 'M', short: 'Mar', label: 'Martes' },
  { code: 'X', short: 'Mié', label: 'Miércoles' },
  { code: 'J', short: 'Jue', label: 'Jueves' },
  { code: 'V', short: 'Vie', label: 'Viernes' },
  { code: 'S', short: 'Sáb', label: 'Sábado' },
  { code: 'D', short: 'Dom', label: 'Domingo' },
];

export const DIA_SHORT_BY_CODE: Record<DiaSemanaCode, string> = {
  L: 'Lun',
  M: 'Mar',
  X: 'Mié',
  J: 'Jue',
  V: 'Vie',
  S: 'Sáb',
  D: 'Dom',
};

export const LUN_VIE_CODES: DiaSemanaCode[] = ['L', 'M', 'X', 'J', 'V'];
export const LUN_SAB_CODES: DiaSemanaCode[] = ['L', 'M', 'X', 'J', 'V', 'S'];

export const CLASE_FIJA_COLORS: readonly ClaseFijaColor[] = [
  'blue',
  'violet',
  'emerald',
  'amber',
  'cyan',
  'pink',
] as const;

export const CLASE_FIJA_COLOR_META: Record<
  ClaseFijaColor,
  {
    label: string;
    swatch: string;
    ring: string;
    cardAccent: string;
    dot: string;
    chip: string;
    hoverCell: string;
    selectedCell: string;
    occupiedCell: string;
  }
> = {
  blue: {
    label: 'Azul',
    swatch: 'bg-blue-500',
    ring: 'ring-blue-500',
    cardAccent: 'border-l-4 border-l-blue-500',
    dot: 'bg-blue-500',
    chip: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/50 dark:text-blue-200',
    hoverCell: 'hover:bg-blue-50 dark:hover:bg-blue-950/70',
    selectedCell:
      'data-[selected=true]:border-blue-400 data-[selected=true]:bg-blue-500 data-[selected=true]:text-white dark:data-[selected=true]:border-blue-300 dark:data-[selected=true]:bg-blue-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-blue-200/80 border-blue-300/80 dark:bg-blue-900/50 dark:border-blue-700/60',
  },
  violet: {
    label: 'Violeta',
    swatch: 'bg-violet-500',
    ring: 'ring-violet-500',
    cardAccent: 'border-l-4 border-l-violet-500',
    dot: 'bg-violet-500',
    chip: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-800/60 dark:bg-violet-950/50 dark:text-violet-200',
    hoverCell: 'hover:bg-violet-50 dark:hover:bg-violet-950/70',
    selectedCell:
      'data-[selected=true]:border-violet-400 data-[selected=true]:bg-violet-500 data-[selected=true]:text-white dark:data-[selected=true]:border-violet-300 dark:data-[selected=true]:bg-violet-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-violet-200/80 border-violet-300/80 dark:bg-violet-900/50 dark:border-violet-700/60',
  },
  emerald: {
    label: 'Esmeralda',
    swatch: 'bg-emerald-500',
    ring: 'ring-emerald-500',
    cardAccent: 'border-l-4 border-l-emerald-500',
    dot: 'bg-emerald-500',
    chip: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/60 dark:bg-emerald-950/50 dark:text-emerald-200',
    hoverCell: 'hover:bg-emerald-50 dark:hover:bg-emerald-950/70',
    selectedCell:
      'data-[selected=true]:border-emerald-400 data-[selected=true]:bg-emerald-500 data-[selected=true]:text-white dark:data-[selected=true]:border-emerald-300 dark:data-[selected=true]:bg-emerald-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-emerald-200/80 border-emerald-300/80 dark:bg-emerald-900/50 dark:border-emerald-700/60',
  },
  amber: {
    label: 'Ámbar',
    swatch: 'bg-amber-500',
    ring: 'ring-amber-500',
    cardAccent: 'border-l-4 border-l-amber-500',
    dot: 'bg-amber-500',
    chip: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/50 dark:text-amber-200',
    hoverCell: 'hover:bg-amber-50 dark:hover:bg-amber-950/70',
    selectedCell:
      'data-[selected=true]:border-amber-400 data-[selected=true]:bg-amber-500 data-[selected=true]:text-white dark:data-[selected=true]:border-amber-300 dark:data-[selected=true]:bg-amber-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-amber-200/80 border-amber-300/80 dark:bg-amber-900/50 dark:border-amber-700/60',
  },
  cyan: {
    label: 'Cian',
    swatch: 'bg-cyan-500',
    ring: 'ring-cyan-500',
    cardAccent: 'border-l-4 border-l-cyan-500',
    dot: 'bg-cyan-500',
    chip: 'border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-800/60 dark:bg-cyan-950/50 dark:text-cyan-200',
    hoverCell: 'hover:bg-cyan-50 dark:hover:bg-cyan-950/70',
    selectedCell:
      'data-[selected=true]:border-cyan-400 data-[selected=true]:bg-cyan-500 data-[selected=true]:text-white dark:data-[selected=true]:border-cyan-300 dark:data-[selected=true]:bg-cyan-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-cyan-200/80 border-cyan-300/80 dark:bg-cyan-900/50 dark:border-cyan-700/60',
  },
  pink: {
    label: 'Rosa',
    swatch: 'bg-pink-500',
    ring: 'ring-pink-500',
    cardAccent: 'border-l-4 border-l-pink-500',
    dot: 'bg-pink-500',
    chip: 'border-pink-200 bg-pink-50 text-pink-800 dark:border-pink-800/60 dark:bg-pink-950/50 dark:text-pink-200',
    hoverCell: 'hover:bg-pink-50 dark:hover:bg-pink-950/70',
    selectedCell:
      'data-[selected=true]:border-pink-400 data-[selected=true]:bg-pink-500 data-[selected=true]:text-white dark:data-[selected=true]:border-pink-300 dark:data-[selected=true]:bg-pink-400 dark:data-[selected=true]:text-zinc-950',
    occupiedCell:
      'bg-pink-200/80 border-pink-300/80 dark:bg-pink-900/50 dark:border-pink-700/60',
  },
};

export const GRID_START_MINUTES = 6 * 60;
export const GRID_SLOT_COUNT = (24 * 60 - GRID_START_MINUTES) / 30;
export const GRID_INITIAL_FOCUS_SLOT = (7 * 60 - GRID_START_MINUTES) / 30;

export function slotTime(slot: number): string {
  const minutes = GRID_START_MINUTES + slot * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function parseTimeToMinutes(time: string | undefined, isEnd = false): number | null {
  if (!time) return null;
  const trimmed = time.trim();
  if (isEnd && (trimmed === '00:00' || trimmed === '24:00')) {
    return 24 * 60;
  }
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

export function getDisponibilidadMinutes(disponibilidad?: { inicio: string; fin: string }): {
  startMin: number;
  endMin: number;
} {
  const startMin = parseTimeToMinutes(disponibilidad?.inicio, false) ?? GRID_START_MINUTES;
  const endMin = parseTimeToMinutes(disponibilidad?.fin, true) ?? 24 * 60;
  return { startMin, endMin };
}

export function getColacionMinutes(
  blockedColacion?: { inicio: string; fin: string } | null
): { startMin: number; endMin: number } | null {
  if (!blockedColacion) return null;
  const startMin = parseTimeToMinutes(blockedColacion.inicio, false);
  const endMin = parseTimeToMinutes(blockedColacion.fin, true);
  if (startMin === null || endMin === null || startMin >= endMin) return null;
  return { startMin, endMin };
}

export function getSlotBlockState(
  slot: number,
  blockedColacion?: { inicio: string; fin: string } | null,
  disponibilidad?: { inicio: string; fin: string }
): { isColacionBlocked: boolean; isOutOfAvailability: boolean; isSlotBlocked: boolean } {
  const slotStartMin = GRID_START_MINUTES + slot * 30;
  const slotEndMin = slotStartMin + 30;
  const colRange = getColacionMinutes(blockedColacion);
  const dispRange = getDisponibilidadMinutes(disponibilidad);
  const isColacionBlocked =
    colRange !== null && slotStartMin < colRange.endMin && slotEndMin > colRange.startMin;
  const isOutOfAvailability =
    slotStartMin < dispRange.startMin || slotEndMin > dispRange.endMin;
  return {
    isColacionBlocked,
    isOutOfAvailability,
    isSlotBlocked: isColacionBlocked || isOutOfAvailability,
  };
}

export function rangesToSlots(ranges: ActividadHorarioRango[] = []): Set<number> {
  const slots = new Set<number>();
  for (const range of ranges) {
    const startMin = parseTimeToMinutes(range.inicio, false);
    const endMin = parseTimeToMinutes(range.fin, true);
    if (startMin === null || endMin === null) continue;
    const start = (startMin - GRID_START_MINUTES) / 30;
    const end = (endMin - GRID_START_MINUTES) / 30;
    for (let slot = Math.max(0, Math.floor(start)); slot < Math.min(GRID_SLOT_COUNT, Math.ceil(end)); slot += 1) {
      slots.add(slot);
    }
  }
  return slots;
}

export function rangesFitGrid(ranges: ActividadHorarioRango[] = []): boolean {
  const gridEnd = GRID_START_MINUTES + GRID_SLOT_COUNT * 30;
  return ranges.every((range) => {
    const start = parseTimeToMinutes(range.inicio, false);
    const end = parseTimeToMinutes(range.fin, true);
    return (
      start !== null &&
      end !== null &&
      start < end &&
      start % 30 === 0 &&
      end % 30 === 0 &&
      start >= GRID_START_MINUTES &&
      end <= gridEnd
    );
  });
}

export function slotsToRanges(slots: Set<number>): ActividadHorarioRango[] {
  const ordered = [...slots].sort((a, b) => a - b);
  const ranges: ActividadHorarioRango[] = [];
  for (const slot of ordered) {
    const previous = ranges[ranges.length - 1];
    if (previous && previous.fin === slotTime(slot)) {
      previous.fin = slotTime(slot + 1);
    } else {
      ranges.push({ inicio: slotTime(slot), fin: slotTime(slot + 1) });
    }
  }
  return ranges;
}

export function summarizeWeeklySchedule(
  days: DiaSemanaCode[],
  schedules: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {}
): string {
  const groups: Array<{
    days: DiaSemanaCode[];
    signature: string;
    ranges: ActividadHorarioRango[];
    lastIndex: number;
  }> = [];
  DIAS_SEMANA.forEach((day, index) => {
    if (!days.includes(day.code)) return;
    const ranges = schedules[day.code] ?? [];
    const signature = ranges.map((range) => `${range.inicio}-${range.fin}`).join(',');
    const previous = groups[groups.length - 1];
    if (previous && previous.signature === signature && previous.lastIndex === index - 1) {
      previous.days.push(day.code);
      previous.lastIndex = index;
    } else {
      groups.push({ days: [day.code], signature, ranges, lastIndex: index });
    }
  });
  if (groups.length === 0) return 'Selecciona días y marca los horarios';
  return groups
    .map((group) => {
      const start = DIA_SHORT_BY_CODE[group.days[0]];
      const end = DIA_SHORT_BY_CODE[group.days[group.days.length - 1]];
      const dayLabel = group.days.length > 1 ? `${start}–${end}` : start;
      const hoursLabel = group.ranges.length
        ? group.ranges.map((range) => `${range.inicio}–${range.fin}`).join(' y ')
        : 'sin horario';
      return `${dayLabel} ${hoursLabel}`;
    })
    .join(' · ');
}

export function pruneRangesByRestrictions(
  dias: DiaSemanaCode[],
  horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> | undefined,
  blockedColacion: { inicio: string; fin: string } | null,
  disponibilidad: { inicio: string; fin: string }
): {
  horarios: ActividadHorarioRango[];
  horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
} {
  const colRange = getColacionMinutes(blockedColacion);
  const dispRange = getDisponibilidadMinutes(disponibilidad);
  const nextHorariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};

  for (const dia of dias) {
    const ranges = horariosPorDia?.[dia] ?? [];
    if (rangesFitGrid(ranges)) {
      const allowedSlots = new Set<number>();
      for (const slot of rangesToSlots(ranges)) {
        if (!getSlotBlockState(slot, blockedColacion, disponibilidad).isSlotBlocked) {
          allowedSlots.add(slot);
        }
      }
      nextHorariosPorDia[dia] = slotsToRanges(allowedSlots);
    } else {
      nextHorariosPorDia[dia] = ranges.filter((range) => {
        const start = parseTimeToMinutes(range.inicio, false);
        const end = parseTimeToMinutes(range.fin, true);
        if (start === null || end === null || start >= end) return false;
        if (start < dispRange.startMin || end > dispRange.endMin) return false;
        if (colRange && start < colRange.endMin && end > colRange.startMin) return false;
        return true;
      });
    }
  }

  const nextHorarios = Object.values(nextHorariosPorDia)
    .flat()
    .filter(
      (range, idx, all) =>
        all.findIndex((candidate) => candidate.inicio === range.inicio && candidate.fin === range.fin) === idx
    );

  return { horarios: nextHorarios, horariosPorDia: nextHorariosPorDia };
}

export function pruneClasesFijasByRestrictions(
  clasesFijas: ClaseFijaItem[],
  blockedColacion: { inicio: string; fin: string } | null,
  disponibilidad: { inicio: string; fin: string }
): ClaseFijaItem[] {
  return clasesFijas.map((clase) => {
    const pruned = pruneRangesByRestrictions(
      clase.dias,
      clase.horarios_por_dia,
      blockedColacion,
      disponibilidad
    );
    return {
      ...clase,
      horarios: pruned.horarios,
      horarios_por_dia: pruned.horariosPorDia,
    };
  });
}

interface OccupiedSlotInfo {
  nombre: string;
  responsableNombre: string;
  color: ClaseFijaColor;
}

interface ClaseFijaHorarioGridProps {
  classIndex: number;
  color: ClaseFijaColor;
  days: DiaSemanaCode[];
  horariosPorDia?: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
  occupiedByDay: Partial<Record<DiaSemanaCode, Map<number, OccupiedSlotInfo>>>;
  blockedColacion: { inicio: string; fin: string } | null;
  disponibilidad: { inicio: string; fin: string };
  onCommit: (
    classIndex: number,
    horarios: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>
  ) => void;
}

const ClaseFijaHorarioGrid = memo(function ClaseFijaHorarioGrid({
  classIndex,
  color,
  days,
  horariosPorDia,
  occupiedByDay,
  blockedColacion,
  disponibilidad,
  onCommit,
}: ClaseFijaHorarioGridProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ day: DiaSemanaCode; enabled: boolean; visited: Set<string> } | null>(null);
  const pointerTypeRef = useRef<string | null>(null);
  const slotsRef = useRef<Partial<Record<DiaSemanaCode, Set<number>>>>({});
  const colorMeta = CLASE_FIJA_COLOR_META[color];

  const selectedDays = useMemo(
    () => DIAS_SEMANA.filter((day) => days.includes(day.code)),
    [days]
  );
  const firstEditableDay = selectedDays.findIndex((day) =>
    rangesFitGrid(horariosPorDia?.[day.code] ?? [])
  );
  const slotStates = useMemo(
    () =>
      Array.from({ length: GRID_SLOT_COUNT }, (_, slot) =>
        getSlotBlockState(slot, blockedColacion, disponibilidad)
      ),
    [blockedColacion, disponibilidad]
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
        const dayOccupied = occupiedByDay[day.code];
        const filtered = new Set<number>();
        for (const slot of rangesToSlots(ranges)) {
          if (!slotStates[slot]?.isSlotBlocked && !dayOccupied?.has(slot)) {
            filtered.add(slot);
          }
        }
        return [day.code, filtered];
      })
    ) as Partial<Record<DiaSemanaCode, Set<number>>>;
  }, [horariosPorDia, occupiedByDay, selectedDays, slotStates]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (viewport && !viewport.dataset.defaultTimeScroll) {
      viewport.scrollLeft = GRID_INITIAL_FOCUS_SLOT * 26;
      viewport.dataset.defaultTimeScroll = 'true';
    }
  }, []);

  const isCellOccupied = useCallback(
    (day: DiaSemanaCode, slot: number): boolean => Boolean(occupiedByDay[day]?.has(slot)),
    [occupiedByDay]
  );

  const updateCell = (day: DiaSemanaCode, slot: number, enabled: boolean) => {
    if (slotStates[slot]?.isSlotBlocked || isCellOccupied(day, slot)) return;
    const slots = new Set(slotsRef.current[day] ?? []);
    if (enabled) slots.add(slot);
    else slots.delete(slot);
    slotsRef.current = { ...slotsRef.current, [day]: slots };
    const cell = viewportRef.current?.querySelector<HTMLButtonElement>(
      `[data-clase-cell="${classIndex}-${day}-${slot}"]`
    );
    cell?.setAttribute('data-selected', String(enabled));
    cell?.setAttribute('aria-pressed', String(enabled));
  };

  const commit = useCallback(() => {
    const next: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>> = {};
    for (const day of selectedDays) {
      next[day.code] = slotsToRanges(slotsRef.current[day.code] ?? new Set<number>());
    }
    onCommit(classIndex, next);
  }, [classIndex, onCommit, selectedDays]);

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
          ArrowLeft: [0, -1],
          ArrowRight: [0, 1],
          ArrowUp: [-1, 0],
          ArrowDown: [1, 0],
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
        const targetDayCode = selectedDays[nextRow]?.code;
        let nextColumn = Math.max(0, Math.min(GRID_SLOT_COUNT - 1, column + direction[1]));
        while (
          nextColumn !== column &&
          (slotStates[nextColumn]?.isSlotBlocked ||
            (targetDayCode ? isCellOccupied(targetDayCode, nextColumn) : false))
        ) {
          nextColumn += direction[1];
          if (nextColumn < 0 || nextColumn >= GRID_SLOT_COUNT) {
            nextColumn = column;
            break;
          }
        }
        if (
          slotStates[nextColumn]?.isSlotBlocked ||
          (targetDayCode ? isCellOccupied(targetDayCode, nextColumn) : false)
        ) {
          return;
        }
        event.preventDefault();
        viewportRef.current
          ?.querySelector<HTMLButtonElement>(
            `[data-clase-position="${classIndex}-${nextRow}-${nextColumn}"]`
          )
          ?.focus();
      }}
    >
      <div
        role="group"
        aria-label={`Horario semanal clase fija ${classIndex + 1}`}
        className="min-w-[680px] w-full select-none"
      >
        <div
          aria-hidden="true"
          className="grid border-b border-zinc-200 dark:border-zinc-700"
          style={{ gridTemplateColumns: `48px repeat(${GRID_SLOT_COUNT}, minmax(18px, 1fr))` }}
        >
          <span className="sticky left-0 z-10 flex items-center bg-zinc-50 px-2 text-[10px] font-semibold text-zinc-500 dark:bg-zinc-900 dark:text-zinc-400">
            Día
          </span>
          {Array.from({ length: GRID_SLOT_COUNT }, (_, slot) => (
            <span
              key={slot}
              className={`flex h-7 items-center justify-center border-l border-zinc-100 text-[9px] tabular-nums text-zinc-500 dark:border-zinc-800 dark:text-zinc-400 ${
                slot % 2 === 0 ? 'border-l-zinc-300 dark:border-l-zinc-600' : ''
              }`}
            >
              {slot % 2 === 0 ? slotTime(slot) : ''}
            </span>
          ))}
        </div>
        {selectedDays.map((day, row) => {
          const ranges = horariosPorDia?.[day.code] ?? [];
          const gridCompatible = rangesFitGrid(ranges);
          const selectedSlots = gridCompatible ? rangesToSlots(ranges) : new Set<number>();
          const dayOccupied = occupiedByDay[day.code];

          return (
            <div
              key={day.code}
              className="grid border-b border-zinc-100 last:border-b-0 dark:border-zinc-800"
              style={{ gridTemplateColumns: `48px repeat(${GRID_SLOT_COUNT}, minmax(18px, 1fr))` }}
            >
              <span className="sticky left-0 z-10 flex h-8 items-center bg-zinc-50 px-2 text-xs font-semibold text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200">
                {day.short}
              </span>
              {Array.from({ length: GRID_SLOT_COUNT }, (_, slot) => {
                const { isColacionBlocked, isOutOfAvailability, isSlotBlocked } = slotStates[slot];
                const occupiedInfo = dayOccupied?.get(slot);
                const cellDisabled = !gridCompatible || isSlotBlocked || Boolean(occupiedInfo);
                const selected = !cellDisabled && selectedSlots.has(slot);

                const cellTitle = occupiedInfo
                  ? `Ocupado por ${occupiedInfo.nombre || 'otra clase'} (${occupiedInfo.responsableNombre || 'Sin profesor'})`
                  : isColacionBlocked
                  ? 'Bloqueado por colación'
                  : isOutOfAvailability
                  ? 'Fuera de horario de disponibilidad'
                  : `${day.label} ${slotTime(slot)}–${slotTime(slot + 1)}`;

                const stateClasses = occupiedInfo
                  ? CLASE_FIJA_COLOR_META[occupiedInfo.color].occupiedCell
                  : isColacionBlocked
                  ? 'bg-amber-50/80 dark:bg-amber-950/30'
                  : isOutOfAvailability
                  ? 'bg-zinc-100 dark:bg-zinc-900 opacity-45'
                  : `bg-white dark:bg-zinc-950 ${colorMeta.hoverCell} ${colorMeta.selectedCell}`;

                return (
                  <button
                    key={slot}
                    type="button"
                    aria-label={
                      occupiedInfo
                        ? `${day.label}, ${slotTime(slot)} a ${slotTime(slot + 1)}: ${cellTitle}`
                        : `${day.label}, ${slotTime(slot)} a ${slotTime(slot + 1)}`
                    }
                    aria-pressed={selected}
                    title={cellTitle}
                    data-clase-cell={`${classIndex}-${day.code}-${slot}`}
                    data-clase-position={`${classIndex}-${row}-${slot}`}
                    data-selected={selected}
                    data-row={row}
                    data-column={slot}
                    tabIndex={
                      row === firstEditableDay && slot === initialFocusSlot && !cellDisabled ? 0 : -1
                    }
                    disabled={cellDisabled}
                    onPointerDown={(event) => {
                      if (cellDisabled || event.button !== 0) return;
                      pointerTypeRef.current = event.pointerType;
                      if (event.pointerType !== 'mouse') return;
                      const enabled = !Boolean(slotsRef.current[day.code]?.has(slot));
                      dragRef.current = {
                        day: day.code,
                        enabled,
                        visited: new Set([`${day.code}-${slot}`]),
                      };
                      updateCell(day.code, slot, enabled);
                    }}
                    onPointerEnter={() => {
                      if (cellDisabled) return;
                      const drag = dragRef.current;
                      if (!drag) return;
                      const key = `${day.code}-${slot}`;
                      if (drag.visited.has(key)) return;
                      drag.visited.add(key);
                      updateCell(day.code, slot, drag.enabled);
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

export interface ClasesFijasSectionProps {
  clasesFijas: ClaseFijaItem[];
  responsables: ResponsableOption[];
  blockedColacion: { inicio: string; fin: string } | null;
  disponibilidad: { inicio: string; fin: string };
  onChange: (next: ClaseFijaItem[]) => void;
  onResponsableCreated?: (responsable: ResponsableOption) => void;
}

export default function ClasesFijasSection({
  clasesFijas,
  responsables,
  blockedColacion,
  disponibilidad,
  onChange,
  onResponsableCreated,
}: ClasesFijasSectionProps) {
  const [localResponsables, setLocalResponsables] = useState<ResponsableOption[]>([]);
  const [creatingProfesorIndex, setCreatingProfesorIndex] = useState<number | null>(null);
  const [newProfesorNombre, setNewProfesorNombre] = useState('');
  const [savingProfesor, setSavingProfesor] = useState(false);
  const [profesorError, setProfesorError] = useState<string | null>(null);

  const allResponsables = useMemo(() => {
    if (localResponsables.length === 0) return responsables;
    const seen = new Set<number>();
    const merged: ResponsableOption[] = [];
    for (const resp of [...responsables, ...localResponsables]) {
      if (seen.has(resp.id)) continue;
      seen.add(resp.id);
      merged.push(resp);
    }
    return merged;
  }, [responsables, localResponsables]);
  const occupiedMapsByClassIndex = useMemo(() => {
    return clasesFijas.map((_, targetIdx) => {
      const mapByDay: Partial<Record<DiaSemanaCode, Map<number, OccupiedSlotInfo>>> = {};
      clasesFijas.forEach((other, otherIdx) => {
        if (otherIdx === targetIdx) return;
        const info: OccupiedSlotInfo = {
          nombre: other.nombre.trim() || `Clase #${otherIdx + 1}`,
          responsableNombre: other.responsable_nombre.trim() || 'Sin profesor',
          color: other.color,
        };
        for (const dia of other.dias) {
          const ranges = other.horarios_por_dia?.[dia] ?? [];
          if (!rangesFitGrid(ranges)) continue;
          const dayMap = mapByDay[dia] ?? new Map<number, OccupiedSlotInfo>();
          for (const slot of rangesToSlots(ranges)) {
            dayMap.set(slot, info);
          }
          mapByDay[dia] = dayMap;
        }
      });
      return mapByDay;
    });
  }, [clasesFijas]);

  const handleAddClaseFija = () => {
    const usedColors = new Set(clasesFijas.map((c) => c.color));
    const nextColor =
      CLASE_FIJA_COLORS.find((c) => !usedColors.has(c)) ??
      CLASE_FIJA_COLORS[clasesFijas.length % CLASE_FIJA_COLORS.length];

    const newItem: ClaseFijaItem = {
      es_clase_fija: true,
      nombre: '',
      color: nextColor,
      responsable_id: null,
      responsable_nombre: '',
      dias: ['L', 'X', 'V'],
      horarios: [],
      horarios_por_dia: { L: [], X: [], V: [] },
    };
    onChange([...clasesFijas, newItem]);
  };

  const handleRemoveClaseFija = (index: number) => {
    if (creatingProfesorIndex === index) {
      setCreatingProfesorIndex(null);
      setNewProfesorNombre('');
      setProfesorError(null);
    } else if (creatingProfesorIndex !== null && creatingProfesorIndex > index) {
      setCreatingProfesorIndex(creatingProfesorIndex - 1);
    }
    onChange(clasesFijas.filter((_, idx) => idx !== index));
  };

  const handleUpdateClase = (index: number, patch: Partial<ClaseFijaItem>) => {
    onChange(clasesFijas.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const handleOpenCreateProfesor = (classIndex: number) => {
    if (creatingProfesorIndex === classIndex) {
      setCreatingProfesorIndex(null);
      setNewProfesorNombre('');
      setProfesorError(null);
      return;
    }
    setCreatingProfesorIndex(classIndex);
    setNewProfesorNombre('');
    setProfesorError(null);
  };

  const handleCancelCreateProfesor = () => {
    if (savingProfesor) return;
    setCreatingProfesorIndex(null);
    setNewProfesorNombre('');
    setProfesorError(null);
  };

  const handleSaveNewProfesor = async (classIndex: number) => {
    const nombre = newProfesorNombre.trim();
    if (!nombre) {
      setProfesorError('Ingresa el nombre del profesor o instructor.');
      return;
    }
    if (nombre.length > 150) {
      setProfesorError('El nombre no puede superar 150 caracteres.');
      return;
    }

    setSavingProfesor(true);
    setProfesorError(null);

    try {
      const res = await fetch('/api/responsables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre,
          tipo: 'profesor',
          activo: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        responsable?: Partial<ResponsableOption>;
      };

      if (!res.ok) {
        throw new Error(data.error || 'No se pudo crear el profesor.');
      }

      const rawResp = data.responsable;
      const createdId = Number(rawResp?.id);
      const createdNombre =
        typeof rawResp?.nombre === 'string' && rawResp.nombre.trim()
          ? rawResp.nombre.trim()
          : nombre;

      if (!Number.isInteger(createdId) || createdId <= 0) {
        throw new Error('Respuesta inválida al crear profesor.');
      }

      const createdOption: ResponsableOption = {
        id: createdId,
        nombre: createdNombre,
        tipo: typeof rawResp?.tipo === 'string' ? rawResp.tipo : 'profesor',
        activo: 1,
      };

      setLocalResponsables((prev) =>
        prev.some((r) => r.id === createdOption.id) ? prev : [...prev, createdOption]
      );
      onResponsableCreated?.(createdOption);
      handleUpdateClase(classIndex, {
        responsable_id: createdOption.id,
        responsable_nombre: createdOption.nombre,
      });

      setCreatingProfesorIndex(null);
      setNewProfesorNombre('');
      setProfesorError(null);
    } catch (err) {
      setProfesorError(err instanceof Error ? err.message : 'Error al crear profesor.');
    } finally {
      setSavingProfesor(false);
    }
  };

  const handleToggleDia = (index: number, dia: DiaSemanaCode) => {
    onChange(
      clasesFijas.map((clase, idx) => {
        if (idx !== index) return clase;
        const exists = clase.dias.includes(dia);
        const nextDias = exists
          ? clase.dias.filter((d) => d !== dia)
          : DIAS_SEMANA.map((d) => d.code).filter(
              (code) => code === dia || clase.dias.includes(code)
            );
        const nextHorariosPorDia = { ...clase.horarios_por_dia };
        if (exists) delete nextHorariosPorDia[dia];
        else nextHorariosPorDia[dia] = nextHorariosPorDia[dia] ?? [];
        const nextHorarios = Object.values(nextHorariosPorDia)
          .flat()
          .filter(
            (range, rIdx, all) =>
              all.findIndex((c) => c.inicio === range.inicio && c.fin === range.fin) === rIdx
          );
        return {
          ...clase,
          dias: nextDias,
          horarios: nextHorarios,
          horarios_por_dia: nextHorariosPorDia,
        };
      })
    );
  };

  const handleSetDias = (index: number, dias: DiaSemanaCode[]) => {
    onChange(
      clasesFijas.map((clase, idx) => {
        if (idx !== index) return clase;
        const nextHorariosPorDia = Object.fromEntries(
          dias.map((dia) => [dia, clase.horarios_por_dia?.[dia] ?? []])
        ) as Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>;
        const nextHorarios = Object.values(nextHorariosPorDia)
          .flat()
          .filter(
            (range, rIdx, all) =>
              all.findIndex((c) => c.inicio === range.inicio && c.fin === range.fin) === rIdx
          );
        return {
          ...clase,
          dias,
          horarios: nextHorarios,
          horarios_por_dia: nextHorariosPorDia,
        };
      })
    );
  };

  const handleScheduleCommit = useCallback(
    (classIndex: number, horariosPorDia: Partial<Record<DiaSemanaCode, ActividadHorarioRango[]>>) => {
      onChange(
        clasesFijas.map((clase, idx) => {
          if (idx !== classIndex) return clase;
          const horarios = Object.values(horariosPorDia)
            .flat()
            .filter(
              (range, rIdx, all) =>
                all.findIndex((c) => c.inicio === range.inicio && c.fin === range.fin) === rIdx
            );
          return { ...clase, horarios, horarios_por_dia: horariosPorDia };
        })
      );
    },
    [clasesFijas, onChange]
  );

  return (
    <div className="border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4 space-y-3.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            4. Clases fijas del espacio (Profesores / Instructores)
          </h4>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Programa clases con horario exclusivo. Los bloques ocupados por una clase se bloquean automáticamente en las demás.
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddClaseFija}
          className="self-start sm:self-auto text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
        >
          + Agregar clase fija
        </button>
      </div>

      {clasesFijas.length > 0 && (
        <div
          aria-label="Resumen de clases fijas configuradas"
          className="flex flex-wrap items-center gap-1.5"
        >
          {clasesFijas.map((clase, idx) => {
            const meta = CLASE_FIJA_COLOR_META[clase.color];
            const nombreClase = clase.nombre.trim() || `Clase #${idx + 1}`;
            const profesor = clase.responsable_nombre.trim();
            return (
              <span
                key={`chip-${idx}`}
                className={`inline-flex flex-wrap items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs ${meta.chip}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dot}`} />
                <span className="font-semibold">{nombreClase}</span>
                {profesor && <span className="opacity-80">({profesor})</span>}
                <span aria-hidden="true">—</span>
                <span className="tabular-nums">
                  {summarizeWeeklySchedule(clase.dias, clase.horarios_por_dia)}
                </span>
              </span>
            );
          })}
        </div>
      )}

      {clasesFijas.length === 0 ? (
        <div className="px-3 py-3 rounded-lg border border-dashed border-zinc-200 dark:border-zinc-800 bg-white/70 dark:bg-zinc-900/50 text-xs text-zinc-500 dark:text-zinc-400">
          Sin clases fijas configuradas. Haz clic en &ldquo;+ Agregar clase fija&rdquo; para asignar horarios fijos a profesores o instructores.
        </div>
      ) : (
        <div className="space-y-3">
          {clasesFijas.map((clase, classIndex) => {
            const colorMeta = CLASE_FIJA_COLOR_META[clase.color];
            const isLunVieSelected =
              clase.dias.length === LUN_VIE_CODES.length &&
              LUN_VIE_CODES.every((code) => clase.dias.includes(code));
            const isLunSabSelected =
              clase.dias.length === LUN_SAB_CODES.length &&
              LUN_SAB_CODES.every((code) => clase.dias.includes(code));
            const hasSelectedResponsableInList =
              clase.responsable_id !== null &&
              allResponsables.some((r) => r.id === clase.responsable_id);

            return (
              <div
                key={classIndex}
                className={`p-3.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-3.5 ${colorMeta.cardAccent}`}
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4">
                    <label
                      htmlFor={`clase-fija-actividad-${classIndex}`}
                      className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1"
                    >
                      Actividad
                    </label>
                    <input
                      id={`clase-fija-actividad-${classIndex}`}
                      type="text"
                      maxLength={120}
                      value={clase.nombre}
                      onChange={(e) => handleUpdateClase(classIndex, { nombre: e.target.value })}
                      placeholder="Ej. Vóleibol, Baile, Ajedrez"
                      className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label
                        htmlFor={`clase-fija-profesor-${classIndex}`}
                        className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400"
                      >
                        Profesor / Instructor
                      </label>
                      <button
                        type="button"
                        onClick={() => handleOpenCreateProfesor(classIndex)}
                        className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        + Crear profesor
                      </button>
                    </div>
                    <select
                      id={`clase-fija-profesor-${classIndex}`}
                      value={clase.responsable_id !== null ? String(clase.responsable_id) : ''}
                      onChange={(e) => {
                        const rawVal = e.target.value;
                        if (!rawVal) {
                          handleUpdateClase(classIndex, {
                            responsable_id: null,
                            responsable_nombre: '',
                          });
                          return;
                        }
                        const id = Number(rawVal);
                        const match = allResponsables.find((r) => r.id === id);
                        handleUpdateClase(classIndex, {
                          responsable_id: Number.isInteger(id) && id > 0 ? id : null,
                          responsable_nombre: match?.nombre ?? clase.responsable_nombre,
                        });
                      }}
                      className="w-full px-3 py-2 rounded-lg text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    >
                      <option value="">Sin profesor asignado</option>
                      {!hasSelectedResponsableInList &&
                        clase.responsable_id !== null &&
                        clase.responsable_nombre && (
                          <option value={String(clase.responsable_id)}>
                            {clase.responsable_nombre}
                          </option>
                        )}
                      {allResponsables.map((resp) => (
                        <option key={resp.id} value={String(resp.id)}>
                          {resp.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-3">
                    <span className="block text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-1.5">
                      Color
                    </span>
                    <div
                      role="group"
                      aria-label={`Color de clase fija ${classIndex + 1}`}
                      className="flex items-center gap-2 py-1"
                    >
                      {CLASE_FIJA_COLORS.map((colorOpt) => {
                        const optMeta = CLASE_FIJA_COLOR_META[colorOpt];
                        const isSelected = clase.color === colorOpt;
                        return (
                          <button
                            key={colorOpt}
                            type="button"
                            title={optMeta.label}
                            aria-label={`Color ${optMeta.label}`}
                            aria-pressed={isSelected}
                            onClick={() => handleUpdateClase(classIndex, { color: colorOpt })}
                            className={`w-6 h-6 rounded-full flex items-center justify-center transition cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-offset-zinc-900 ${
                              optMeta.swatch
                            } ${
                              isSelected
                                ? `ring-2 ring-offset-2 ring-offset-white dark:ring-offset-zinc-900 ${optMeta.ring} scale-110`
                                : 'opacity-70 hover:opacity-100'
                            }`}
                          >
                            {isSelected && (
                              <span className="w-2 h-2 rounded-full bg-white shadow-xs" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="md:col-span-1 flex md:justify-end">
                    <button
                      type="button"
                      onClick={() => handleRemoveClaseFija(classIndex)}
                      className="inline-flex items-center justify-center px-2.5 py-2 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:bg-red-50 dark:hover:bg-red-950/40 hover:border-red-200 dark:hover:border-red-900/60 hover:text-red-700 dark:hover:text-red-400 text-xs font-medium transition cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                {creatingProfesorIndex === classIndex && (
                  <div className="p-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="text"
                        autoFocus
                        aria-label={`Nombre del nuevo profesor para clase fija ${classIndex + 1}`}
                        value={newProfesorNombre}
                        onChange={(e) => {
                          setNewProfesorNombre(e.target.value);
                          if (profesorError) setProfesorError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleSaveNewProfesor(classIndex);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            handleCancelCreateProfesor();
                          }
                        }}
                        placeholder="Nombre del profesor o instructor..."
                        maxLength={150}
                        disabled={savingProfesor}
                        className="flex-1 px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 disabled:opacity-60"
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={savingProfesor}
                          onClick={() => void handleSaveNewProfesor(classIndex)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-medium transition cursor-pointer"
                        >
                          {savingProfesor ? 'Guardando...' : 'Guardar'}
                        </button>
                        <button
                          type="button"
                          disabled={savingProfesor}
                          onClick={handleCancelCreateProfesor}
                          className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-medium transition cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                    {profesorError && (
                      <p role="alert" className="text-[11px] text-red-600 dark:text-red-400">
                        {profesorError}
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      1. Selecciona los días
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {DIAS_SEMANA.map((dia) => {
                        const isSelected = clase.dias.includes(dia.code);
                        return (
                          <button
                            key={dia.code}
                            type="button"
                            title={dia.label}
                            aria-label={`${dia.label} para clase fija ${classIndex + 1}`}
                            aria-pressed={isSelected}
                            onClick={() => handleToggleDia(classIndex, dia.code)}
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
                        onClick={() => handleSetDias(classIndex, LUN_VIE_CODES)}
                        className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Lun–Vie
                      </button>
                      <button
                        type="button"
                        aria-pressed={isLunSabSelected}
                        onClick={() => handleSetDias(classIndex, LUN_SAB_CODES)}
                        className="rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        Lun–Sáb
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                        2. Marca los horarios (anti-choque)
                      </span>
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Los bloques de otro color pertenecen a otra clase fija y están bloqueados.
                      </span>
                    </div>
                    {clase.dias.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-zinc-200 px-3 py-3 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                        Primero selecciona uno o más días.
                      </p>
                    ) : (
                      <ClaseFijaHorarioGrid
                        classIndex={classIndex}
                        color={clase.color}
                        days={clase.dias}
                        horariosPorDia={clase.horarios_por_dia}
                        occupiedByDay={occupiedMapsByClassIndex[classIndex] ?? {}}
                        blockedColacion={blockedColacion}
                        disponibilidad={disponibilidad}
                        onCommit={handleScheduleCommit}
                      />
                    )}
                    <p aria-live="polite" className="text-xs text-zinc-600 dark:text-zinc-300">
                      {summarizeWeeklySchedule(clase.dias, clase.horarios_por_dia)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
