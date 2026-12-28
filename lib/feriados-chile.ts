export interface FeriadoChile {
  fecha: string;
  nombre: string;
  irrenunciable?: boolean;
}

interface FeriadoFijoDef {
  mesDia: string;
  nombre: string;
  irrenunciable?: boolean;
}

const FERIADOS_FIJOS_CHILE: readonly FeriadoFijoDef[] = [
  { mesDia: '01-01', nombre: 'Año Nuevo', irrenunciable: true },
  { mesDia: '05-01', nombre: 'Día del Trabajo', irrenunciable: true },
  { mesDia: '05-21', nombre: 'Glorias Navales' },
  { mesDia: '06-20', nombre: 'Día de los Pueblos Indígenas' },
  { mesDia: '06-29', nombre: 'San Pedro y San Pablo' },
  { mesDia: '07-16', nombre: 'Virgen del Carmen' },
  { mesDia: '08-15', nombre: 'Asunción de la Virgen' },
  { mesDia: '09-18', nombre: 'Independencia Nacional', irrenunciable: true },
  { mesDia: '09-19', nombre: 'Glorias del Ejército', irrenunciable: true },
  { mesDia: '10-12', nombre: 'Encuentro de Dos Mundos' },
  { mesDia: '10-31', nombre: 'Iglesias Evangélicas' },
  { mesDia: '11-01', nombre: 'Todos los Santos' },
  { mesDia: '12-08', nombre: 'Inmaculada Concepción' },
  { mesDia: '12-25', nombre: 'Navidad', irrenunciable: true },
];

const FECHA_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Algoritmo de Meeus/Jones/Butcher para el Domingo de Pascua gregoriano. */
function calcularDomingoPascua(anio: number): Date {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(anio, mes - 1, dia));
}

function formatUtcYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function obtenerFeriadosChileAnio(anio: number): FeriadoChile[] {
  if (!Number.isInteger(anio) || anio < 1583 || anio > 9999) {
    return [];
  }

  const domingoPascua = calcularDomingoPascua(anio);
  const viernesSanto = new Date(domingoPascua.getTime());
  viernesSanto.setUTCDate(domingoPascua.getUTCDate() - 2);
  const sabadoSanto = new Date(domingoPascua.getTime());
  sabadoSanto.setUTCDate(domingoPascua.getUTCDate() - 1);

  const feriados: FeriadoChile[] = [
    ...FERIADOS_FIJOS_CHILE.map((item) => ({
      fecha: `${anio}-${item.mesDia}`,
      nombre: item.nombre,
      ...(item.irrenunciable ? { irrenunciable: true } : {}),
    })),
    { fecha: formatUtcYmd(viernesSanto), nombre: 'Viernes Santo' },
    { fecha: formatUtcYmd(sabadoSanto), nombre: 'Sábado Santo' },
  ];

  return feriados.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function obtenerFeriadoChile(fechaYmd: string): FeriadoChile | null {
  if (!FECHA_YMD_REGEX.test(fechaYmd)) {
    return null;
  }
  const anio = Number(fechaYmd.slice(0, 4));
  const feriados = obtenerFeriadosChileAnio(anio);
  return feriados.find((f) => f.fecha === fechaYmd) ?? null;
}
