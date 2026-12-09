export const CHILE_TIME_ZONE = 'America/Santiago';

export interface ChileDateTime {
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:MM
  segundos: string; // SS
  minutosDelDia: number; // 0..1439
  timestamp: string; // YYYY-MM-DD HH:MM:SS
  isoLocal: string; // YYYY-MM-DDTHH:MM:SS
}

const chilePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CHILE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function obtenerFechaHoraChile(date: Date = new Date()): ChileDateTime {
  const parts = chilePartsFormatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year ?? '1970';
  const month = map.month ?? '01';
  const day = map.day ?? '01';
  const hourRaw = map.hour === '24' ? '00' : (map.hour ?? '00');
  const minute = map.minute ?? '00';
  const second = map.second ?? '00';

  const fecha = `${year}-${month}-${day}`;
  const hora = `${hourRaw}:${minute}`;
  const minutosDelDia = parseInt(hourRaw, 10) * 60 + parseInt(minute, 10);

  return {
    fecha,
    hora,
    segundos: second,
    minutosDelDia,
    timestamp: `${fecha} ${hora}:${second}`,
    isoLocal: `${fecha}T${hora}:${second}`,
  };
}

export function obtenerFechaChileHoy(date: Date = new Date()): string {
  return obtenerFechaHoraChile(date).fecha;
}

export function obtenerTimestampChile(date: Date = new Date()): string {
  return obtenerFechaHoraChile(date).timestamp;
}

export function horaAMinutos(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr || '0', 10);
  const m = parseInt(mStr || '0', 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function minutosAHora(totalMinutos: number): string {
  const normalized = ((Math.floor(totalMinutos) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sumarMinutos(hhmm: string, deltaMin: number): string {
  return minutosAHora(horaAMinutos(hhmm) + deltaMin);
}

export function restarMinutos(hhmm: string, deltaMin: number): string {
  return minutosAHora(horaAMinutos(hhmm) - deltaMin);
}
