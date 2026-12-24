import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarAuditoria } from '@/lib/espacios';

const MODULOS_CALENDARIO = ['personal', 'inventario', 'mantenimiento'] as const;
const ESTADOS_EVENTO = ['programado', 'en_curso', 'completado', 'cancelado'] as const;

type ModuloCalendario = (typeof MODULOS_CALENDARIO)[number];
type EstadoEvento = (typeof ESTADOS_EVENTO)[number];

interface CalendarioEventoRow {
  id: number;
  ticket_id?: number | null;
  modulo: ModuloCalendario;
  titulo: string;
  responsable_nombre: string;
  area_o_recurso: string;
  fecha: string;
  hora_inicio: string;
  hora_fin: string;
  estado: EstadoEvento;
  color: string;
  notas: string;
  created_at: string | null;
  updated_at: string | null;
}

interface CalendarioModularMemoryStore {
  nextId: number;
  items: CalendarioEventoRow[];
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HALF_HOUR_RE = /^([01]\d|2[0-3]):(00|30)$/;
const COLOR_RE = /^[a-z0-9_-]{2,24}$/i;

const SELECT_EVENTO_FIELDS =
  'id, ticket_id, modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas, created_at, updated_at';

const globalForCalendarioModular = globalThis as unknown as {
  __tonwaCalendarioModularMemoryStore?: CalendarioModularMemoryStore;
};

function getMemoryStore(): CalendarioModularMemoryStore {
  if (!globalForCalendarioModular.__tonwaCalendarioModularMemoryStore) {
    const now = new Date().toISOString();
    globalForCalendarioModular.__tonwaCalendarioModularMemoryStore = {
      nextId: 7,
      items: [
        {
          id: 1,
          modulo: 'personal',
          titulo: 'Inducción Personal Nuevo',
          responsable_nombre: 'Natalia Peralta',
          area_o_recurso: 'Recepción',
          fecha: '2026-12-10',
          hora_inicio: '09:00',
          hora_fin: '10:00',
          estado: 'programado',
          color: 'emerald',
          notas: 'Inducción operativa y protocolos de apertura.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 2,
          modulo: 'personal',
          titulo: 'Reunión Coordinación Profesores',
          responsable_nombre: 'Lucas Díaz',
          area_o_recurso: 'Sala de Máquinas',
          fecha: '2026-12-11',
          hora_inicio: '11:00',
          hora_fin: '12:00',
          estado: 'programado',
          color: 'sky',
          notas: 'Planificación semanal de turnos y talleres.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 3,
          modulo: 'inventario',
          titulo: 'Conteo Semanal Balones Vóleibol',
          responsable_nombre: 'Joaquín Peralta',
          area_o_recurso: 'Bodega Principal',
          fecha: '2026-12-10',
          hora_inicio: '10:00',
          hora_fin: '11:00',
          estado: 'programado',
          color: 'emerald',
          notas: 'Verificación física de stock disponible y en uso.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 4,
          modulo: 'inventario',
          titulo: 'Entrega Petos Deportivos',
          responsable_nombre: 'Amaro Díaz',
          area_o_recurso: 'Cancha Vóleibol',
          fecha: '2026-12-11',
          hora_inicio: '15:00',
          hora_fin: '16:00',
          estado: 'programado',
          color: 'violet',
          notas: 'Asignación de set de petos para jornada de tarde.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 5,
          modulo: 'mantenimiento',
          titulo: 'Cambio Red Aro Básquetbol',
          responsable_nombre: 'Joaquín Peralta',
          area_o_recurso: 'Cancha Multiuso',
          fecha: '2026-12-10',
          hora_inicio: '14:00',
          hora_fin: '15:30',
          estado: 'programado',
          color: 'amber',
          notas: 'Reemplazo de red en aro norte por desgaste.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 6,
          modulo: 'mantenimiento',
          titulo: 'Mantención Preventiva Máquinas',
          responsable_nombre: 'Joaquín Peralta',
          area_o_recurso: 'Sala de Máquinas 1',
          fecha: '2026-12-11',
          hora_inicio: '08:00',
          hora_fin: '09:30',
          estado: 'programado',
          color: 'sky',
          notas: 'Revisión de poleas, cables y lubricación general.',
          created_at: now,
          updated_at: now,
        },
      ],
    };
  }
  return globalForCalendarioModular.__tonwaCalendarioModularMemoryStore;
}

export function registrarEventoTicketEnMemoria(
  input: Omit<CalendarioEventoRow, 'id' | 'created_at' | 'updated_at'>
): CalendarioEventoRow {
  const store = getMemoryStore();
  const existing = store.items.find((item) => item.ticket_id === input.ticket_id);
  if (existing) return existing;
  const now = new Date().toISOString();
  const created: CalendarioEventoRow = {
    ...input,
    id: store.nextId++,
    created_at: now,
    updated_at: now,
  };
  store.items.push(created);
  return created;
}

export function eliminarEventoTicketEnMemoria(ticketId: number): void {
  const store = getMemoryStore();
  store.items = store.items.filter((item) => item.ticket_id !== ticketId);
}

export function actualizarEventoTicketEnMemoria(
  ticketId: number,
  input: { titulo: string; estado: EstadoEvento; notas: string }
): void {
  const event = getMemoryStore().items.find((item) => item.ticket_id === ticketId);
  if (!event) return;
  event.titulo = input.titulo.slice(0, 180);
  event.estado = input.estado;
  event.notas = input.notas.slice(0, 500);
  event.updated_at = new Date().toISOString();
}

async function getD1Binding(): Promise<D1Database | null> {
  const cfWorkersSpec = 'cloudflare:workers';
  try {
    const cfMod = (await import(/* @vite-ignore */ cfWorkersSpec)) as {
      env?: { DB?: D1Database };
    };
    return cfMod?.env?.DB ?? null;
  } catch {
    return null;
  }
}

function parseModulo(value: unknown): ModuloCalendario {
  const modulo = typeof value === 'string' ? value.trim() : '';
  if (!MODULOS_CALENDARIO.includes(modulo as ModuloCalendario)) {
    throw new ValidationError(
      `modulo es obligatorio y debe ser uno de: ${MODULOS_CALENDARIO.join(', ')}`
    );
  }
  return modulo as ModuloCalendario;
}

function parsePositiveId(value: unknown, field = 'id'): number {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`${field} debe ser un entero positivo`);
  }
  return parsed;
}

function parseRequiredText(value: unknown, field: string, maxLen: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLen) {
    throw new ValidationError(`${field} es obligatorio (máximo ${maxLen} caracteres)`);
  }
  return text;
}

function parseOptionalText(value: unknown, field: string, maxLen: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} debe ser texto`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(`${field} supera el máximo de ${maxLen} caracteres`);
  }
  return trimmed;
}

function parseFecha(value: unknown): string {
  const fecha = typeof value === 'string' ? value.trim() : '';
  if (!DATE_RE.test(fecha)) {
    throw new ValidationError('fecha debe tener formato YYYY-MM-DD');
  }
  const [y, m, d] = fecha.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    throw new ValidationError('fecha inválida');
  }
  return fecha;
}

function parseHoraMediaHora(value: unknown, field: string): string {
  const hora = typeof value === 'string' ? value.trim() : '';
  if (!HALF_HOUR_RE.test(hora)) {
    throw new ValidationError(
      `${field} debe tener formato HH:mm en bloques de 30 minutos (:00 o :30)`
    );
  }
  return hora;
}

function validateTimeRange(horaInicio: string, horaFin: string): void {
  if (horaFin <= horaInicio) {
    throw new ValidationError('hora_fin debe ser posterior a hora_inicio');
  }
}

function parseEstado(value: unknown, defaultEstado?: EstadoEvento): EstadoEvento {
  if (value === undefined || value === null || value === '') {
    if (defaultEstado) return defaultEstado;
  }
  const estado = typeof value === 'string' ? value.trim() : '';
  if (!ESTADOS_EVENTO.includes(estado as EstadoEvento)) {
    throw new ValidationError(
      `estado inválido (use ${ESTADOS_EVENTO.join(', ')})`
    );
  }
  return estado as EstadoEvento;
}

function parseColor(value: unknown, defaultColor = 'emerald'): string {
  if (value === undefined || value === null || value === '') {
    return defaultColor;
  }
  if (typeof value !== 'string') {
    throw new ValidationError('color debe ser texto');
  }
  const color = value.trim().toLowerCase();
  if (!COLOR_RE.test(color)) {
    throw new ValidationError('color inválido');
  }
  return color;
}

function buildConflictMessage(
  modulo: ModuloCalendario,
  responsableNombre: string,
  fecha: string,
  conflicto: Pick<CalendarioEventoRow, 'titulo' | 'hora_inicio' | 'hora_fin'>
): string {
  return `Conflicto de horario en ${modulo}: ${responsableNombre} ya tiene asignado "${conflicto.titulo}" el ${fecha} de ${conflicto.hora_inicio} a ${conflicto.hora_fin}`;
}

async function assertNoWorkerConflict(params: {
  db: D1Database | null;
  modulo: ModuloCalendario;
  responsableNombre: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  excludeId?: number;
}): Promise<void> {
  const {
    db,
    modulo,
    responsableNombre,
    fecha,
    horaInicio,
    horaFin,
    excludeId,
  } = params;

  const normalizedWorker = responsableNombre.trim().toLowerCase();

  if (db) {
    const query =
      excludeId !== undefined
        ? `SELECT id, titulo, hora_inicio, hora_fin FROM calendario_eventos WHERE modulo = ? AND fecha = ? AND estado != 'cancelado' AND LOWER(TRIM(responsable_nombre)) = ? AND hora_inicio < ? AND hora_fin > ? AND id != ? LIMIT 1`
        : `SELECT id, titulo, hora_inicio, hora_fin FROM calendario_eventos WHERE modulo = ? AND fecha = ? AND estado != 'cancelado' AND LOWER(TRIM(responsable_nombre)) = ? AND hora_inicio < ? AND hora_fin > ? LIMIT 1`;

    const bindings: (string | number)[] = [
      modulo,
      fecha,
      normalizedWorker,
      horaFin,
      horaInicio,
    ];
    if (excludeId !== undefined) {
      bindings.push(excludeId);
    }

    const conflicto = await db
      .prepare(query)
      .bind(...bindings)
      .first<Pick<CalendarioEventoRow, 'id' | 'titulo' | 'hora_inicio' | 'hora_fin'>>();

    if (conflicto) {
      throw new ConflictError(
        buildConflictMessage(modulo, responsableNombre, fecha, conflicto)
      );
    }
    return;
  }

  const store = getMemoryStore();
  const conflicto = store.items.find(
    (item) =>
      item.modulo === modulo &&
      item.fecha === fecha &&
      item.estado !== 'cancelado' &&
      (excludeId === undefined || item.id !== excludeId) &&
      item.responsable_nombre.trim().toLowerCase() === normalizedWorker &&
      horaInicio < item.hora_fin &&
      horaFin > item.hora_inicio
  );

  if (conflicto) {
    throw new ConflictError(
      buildConflictMessage(modulo, responsableNombre, fecha, conflicto)
    );
  }
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const modulo = parseModulo(req.nextUrl.searchParams.get('modulo'));

  const db = await getD1Binding();
  if (!db) {
    const eventos = getMemoryStore()
      .items.filter((item) => item.modulo === modulo)
      .sort(
        (a, b) =>
          a.fecha.localeCompare(b.fecha) ||
          a.hora_inicio.localeCompare(b.hora_inicio) ||
          a.id - b.id
      );

    return NextResponse.json({ success: true, modulo, eventos }, { status: 200 });
  }

  const { results } = await db
    .prepare(
      `SELECT ${SELECT_EVENTO_FIELDS} FROM calendario_eventos WHERE modulo = ? ORDER BY fecha ASC, hora_inicio ASC, id ASC`
    )
    .bind(modulo)
    .all<CalendarioEventoRow>();

  return NextResponse.json(
    { success: true, modulo, eventos: results ?? [] },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const modulo = parseModulo(body.modulo);
  const titulo = parseRequiredText(body.titulo, 'titulo', 200);
  const responsableNombre = parseRequiredText(
    body.responsable_nombre,
    'responsable_nombre',
    150
  );
  const areaORecurso = parseOptionalText(body.area_o_recurso, 'area_o_recurso', 150);
  const fecha = parseFecha(body.fecha);
  const horaInicio = parseHoraMediaHora(body.hora_inicio, 'hora_inicio');
  const horaFin = parseHoraMediaHora(body.hora_fin, 'hora_fin');
  validateTimeRange(horaInicio, horaFin);

  const estado = parseEstado(body.estado, 'programado');
  const color = parseColor(body.color, 'emerald');
  const notas = parseOptionalText(body.notas, 'notas', 1000);

  const db = await getD1Binding();

  if (estado !== 'cancelado') {
    await assertNoWorkerConflict({
      db,
      modulo,
      responsableNombre,
      fecha,
      horaInicio,
      horaFin,
    });
  }

  let created: CalendarioEventoRow | null = null;
  if (db) {
    created = await db
      .prepare(
        `INSERT INTO calendario_eventos (modulo, titulo, responsable_nombre, area_o_recurso, fecha, hora_inicio, hora_fin, estado, color, notas) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${SELECT_EVENTO_FIELDS}`
      )
      .bind(
        modulo,
        titulo,
        responsableNombre,
        areaORecurso,
        fecha,
        horaInicio,
        horaFin,
        estado,
        color,
        notas
      )
      .first<CalendarioEventoRow>();
  } else {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    created = {
      id: store.nextId++,
      modulo,
      titulo,
      responsable_nombre: responsableNombre,
      area_o_recurso: areaORecurso,
      fecha,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      estado,
      color,
      notas,
      created_at: now,
      updated_at: now,
    };
    store.items.push(created);
  }

  if (created) {
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: `calendario_${modulo}`,
      detalle: `Evento #${created.id} "${created.titulo}" (${created.responsable_nombre}, ${created.fecha} ${created.hora_inicio}-${created.hora_fin})`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      evento: created,
      message: 'Evento de calendario creado correctamente',
    },
    { status: 201 }
  );
});

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = parsePositiveId(body.id);
  const modulo = parseModulo(body.modulo);

  const db = await getD1Binding();
  let existing: CalendarioEventoRow | null = null;

  if (db) {
    existing = await db
      .prepare(
        `SELECT ${SELECT_EVENTO_FIELDS} FROM calendario_eventos WHERE id = ? AND modulo = ?`
      )
      .bind(id, modulo)
      .first<CalendarioEventoRow>();
  } else {
    existing =
      getMemoryStore().items.find((item) => item.id === id && item.modulo === modulo) ??
      null;
  }

  if (!existing) {
    throw new NotFoundError('Evento de calendario no encontrado');
  }
  if (existing.ticket_id) {
    throw new ConflictError('Este evento está vinculado a una solicitud de inventario; gestiona los cambios desde el ticket.');
  }

  const titulo =
    body.titulo !== undefined
      ? parseRequiredText(body.titulo, 'titulo', 200)
      : existing.titulo;
  const responsableNombre =
    body.responsable_nombre !== undefined
      ? parseRequiredText(body.responsable_nombre, 'responsable_nombre', 150)
      : existing.responsable_nombre;
  const areaORecurso =
    body.area_o_recurso !== undefined
      ? parseOptionalText(body.area_o_recurso, 'area_o_recurso', 150)
      : existing.area_o_recurso;
  const fecha =
    body.fecha !== undefined ? parseFecha(body.fecha) : existing.fecha;
  const horaInicio =
    body.hora_inicio !== undefined
      ? parseHoraMediaHora(body.hora_inicio, 'hora_inicio')
      : existing.hora_inicio;
  const horaFin =
    body.hora_fin !== undefined
      ? parseHoraMediaHora(body.hora_fin, 'hora_fin')
      : existing.hora_fin;
  validateTimeRange(horaInicio, horaFin);

  const estado =
    body.estado !== undefined ? parseEstado(body.estado) : existing.estado;
  const color =
    body.color !== undefined
      ? parseColor(body.color, existing.color)
      : existing.color;
  const notas =
    body.notas !== undefined
      ? parseOptionalText(body.notas, 'notas', 1000)
      : existing.notas;

  if (estado !== 'cancelado') {
    await assertNoWorkerConflict({
      db,
      modulo,
      responsableNombre,
      fecha,
      horaInicio,
      horaFin,
      excludeId: id,
    });
  }

  let updated: CalendarioEventoRow | null = null;
  if (db) {
    updated = await db
      .prepare(
        `UPDATE calendario_eventos SET titulo = ?, responsable_nombre = ?, area_o_recurso = ?, fecha = ?, hora_inicio = ?, hora_fin = ?, estado = ?, color = ?, notas = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND modulo = ? RETURNING ${SELECT_EVENTO_FIELDS}`
      )
      .bind(
        titulo,
        responsableNombre,
        areaORecurso,
        fecha,
        horaInicio,
        horaFin,
        estado,
        color,
        notas,
        id,
        modulo
      )
      .first<CalendarioEventoRow>();
  } else {
    const store = getMemoryStore();
    const idx = store.items.findIndex((item) => item.id === id && item.modulo === modulo);
    if (idx === -1) {
      throw new NotFoundError('Evento de calendario no encontrado');
    }
    const nextRow: CalendarioEventoRow = {
      ...store.items[idx],
      titulo,
      responsable_nombre: responsableNombre,
      area_o_recurso: areaORecurso,
      fecha,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      estado,
      color,
      notas,
      updated_at: new Date().toISOString(),
    };
    store.items[idx] = nextRow;
    updated = nextRow;
  }

  if (!updated) {
    throw new NotFoundError('Evento de calendario no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR',
    entidad: `calendario_${modulo}`,
    detalle: `Evento #${updated.id} "${updated.titulo}" actualizado (${updated.responsable_nombre}, ${updated.fecha} ${updated.hora_inicio}-${updated.hora_fin}, estado=${updated.estado})`,
  });

  return NextResponse.json(
    {
      success: true,
      evento: updated,
      message: 'Evento de calendario actualizado correctamente',
    },
    { status: 200 }
  );
});

export const DELETE = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const searchParams = req.nextUrl.searchParams;
  let rawId: unknown = searchParams.get('id');
  let rawModulo: unknown = searchParams.get('modulo');

  if ((rawId === null || rawId === '') || (rawModulo === null || rawModulo === '')) {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    if (rawId === null || rawId === '') rawId = body.id;
    if (rawModulo === null || rawModulo === '') rawModulo = body.modulo;
  }

  const id = parsePositiveId(rawId);
  const modulo = parseModulo(rawModulo);

  const db = await getD1Binding();
  if (db) {
    const existing = await db
      .prepare(
        'SELECT id, ticket_id, titulo, responsable_nombre, fecha, hora_inicio, hora_fin FROM calendario_eventos WHERE id = ? AND modulo = ?'
      )
      .bind(id, modulo)
      .first<
        Pick<
          CalendarioEventoRow,
          'id' | 'ticket_id' | 'titulo' | 'responsable_nombre' | 'fecha' | 'hora_inicio' | 'hora_fin'
        >
      >();

    if (!existing) {
      throw new NotFoundError('Evento de calendario no encontrado');
    }
    if (existing.ticket_id) {
      throw new ConflictError('Este evento está vinculado a una solicitud de inventario; gestiona los cambios desde el ticket.');
    }

    const res = await db
      .prepare('DELETE FROM calendario_eventos WHERE id = ? AND modulo = ?')
      .bind(id, modulo)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      throw new NotFoundError('Evento de calendario no encontrado');
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: `calendario_${modulo}`,
      detalle: `Evento #${existing.id} "${existing.titulo}" (${existing.responsable_nombre}, ${existing.fecha} ${existing.hora_inicio}-${existing.hora_fin}) eliminado`,
    });
  } else {
    const store = getMemoryStore();
    const existing = store.items.find(
      (item) => item.id === id && item.modulo === modulo
    );
    if (!existing) {
      throw new NotFoundError('Evento de calendario no encontrado');
    }
    if (existing.ticket_id) {
      throw new ConflictError('Este evento está vinculado a una solicitud de inventario; gestiona los cambios desde el ticket.');
    }
    store.items = store.items.filter(
      (item) => !(item.id === id && item.modulo === modulo)
    );

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: `calendario_${modulo}`,
      detalle: `Evento #${existing.id} "${existing.titulo}" (${existing.responsable_nombre}, ${existing.fecha} ${existing.hora_inicio}-${existing.hora_fin}) eliminado`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      id,
      modulo,
      message: 'Evento de calendario eliminado correctamente',
    },
    { status: 200 }
  );
});
