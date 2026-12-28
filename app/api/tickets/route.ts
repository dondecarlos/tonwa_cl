import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  AppError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { registrarAuditoria } from '@/lib/espacios';
import { obtenerFechaHoraChile } from '@/lib/chile-time';

export const AREAS_TICKET = [
  'inventario',
  'aseo',
  'seguridad',
  'mantenimiento',
  'profesores',
  'administrativo',
  'comunicados',
  'objetos_perdidos',
  'general',
] as const;
export const PRIORIDADES_TICKET = ['normal', 'alta', 'urgente'] as const;
export const ESTADOS_TICKET = [
  'pendiente',
  'observada_parcial',
  'aprobada',
  'rechazada',
  'cancelada',
  'entregada',
  'devuelta',
  'escalada',
  'cerrada',
] as const;

export type AreaTicket = (typeof AREAS_TICKET)[number];
export type PrioridadTicket = (typeof PRIORIDADES_TICKET)[number];
export type EstadoTicket = (typeof ESTADOS_TICKET)[number];

export interface TicketItemRow {
  id: number;
  ticket_id: number;
  item_id: number | null;
  item_nombre: string;
  cantidad_solicitada: number;
  cantidad_aprobada: number | null;
  observacion_item: string;
}

export interface TicketHistorialRow {
  id: number;
  ticket_id: number;
  accion: string;
  estado_resultante: EstadoTicket;
  usuario_nombre: string;
  usuario_rol: string;
  mensaje: string;
  created_at: string;
}

export interface TicketRow {
  id: number;
  folio: string;
  area_destino: AreaTicket;
  prioridad: PrioridadTicket;
  titulo: string;
  reserva_espacio_id: number | null;
  solicitud_id?: string | null;
  espacio_id: number | null;
  espacio_nombre: string;
  solicitante_nombre: string;
  solicitante_rut: string;
  fecha_actividad: string;
  hora_inicio: string;
  hora_fin: string;
  estado: EstadoTicket;
  observacion_solicitante: string;
  observacion_respuesta: string;
  respondido_por: string;
  calendario_evento_id: number | null;
  roles_destino: string;
  difundir_calendarios: number;
  ticket_referencia_id: number | null;
  ticket_referencia_folio: string;
  created_at: string;
  updated_at: string;
  items: TicketItemRow[];
  historial: TicketHistorialRow[];
}

interface TicketMemoryStore {
  nextTicketId: number;
  nextItemId: number;
  nextHistorialId: number;
  tickets: TicketRow[];
}

const globalForTickets = globalThis as unknown as {
  __tonwaTicketsMemoryStore?: TicketMemoryStore;
};

export function getTicketsMemoryStore(): TicketMemoryStore {
  if (!globalForTickets.__tonwaTicketsMemoryStore) {
    globalForTickets.__tonwaTicketsMemoryStore = {
      nextTicketId: 1,
      nextItemId: 1,
      nextHistorialId: 1,
      tickets: [],
    };
  }
  return globalForTickets.__tonwaTicketsMemoryStore;
}

export async function getTicketsD1(): Promise<D1Database | null> {
  try {
    // @ts-expect-error cloudflare:workers is provided at runtime by Cloudflare Workers
    const cfMod = await import('cloudflare:workers');
    const env = (cfMod as { env?: { DB?: D1Database } }).env;
    return env?.DB ?? null;
  } catch {
    return null;
  }
}

export async function ensureTicketsTables(db: D1Database): Promise<void> {
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS solicitudes_tickets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        folio TEXT NOT NULL UNIQUE,
        area_destino TEXT NOT NULL DEFAULT 'inventario',
        prioridad TEXT NOT NULL DEFAULT 'normal',
        titulo TEXT NOT NULL,
        reserva_espacio_id INTEGER,
        espacio_id INTEGER,
        espacio_nombre TEXT NOT NULL DEFAULT '',
        solicitante_nombre TEXT NOT NULL,
        solicitante_rut TEXT NOT NULL DEFAULT '',
        fecha_actividad TEXT NOT NULL DEFAULT '',
        hora_inicio TEXT NOT NULL DEFAULT '',
        hora_fin TEXT NOT NULL DEFAULT '',
        estado TEXT NOT NULL DEFAULT 'pendiente',
        observacion_solicitante TEXT NOT NULL DEFAULT '',
        observacion_respuesta TEXT NOT NULL DEFAULT '',
        respondido_por TEXT NOT NULL DEFAULT '',
        calendario_evento_id INTEGER,
        roles_destino TEXT NOT NULL DEFAULT 'todos',
        difundir_calendarios INTEGER NOT NULL DEFAULT 0,
        ticket_referencia_id INTEGER,
        ticket_referencia_folio TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  try {
    await db
      .prepare(
        "ALTER TABLE solicitudes_tickets ADD COLUMN roles_destino TEXT NOT NULL DEFAULT 'todos'"
      )
      .run();
  } catch {
    // Columna ya existe en tabla previa
  }

  try {
    await db
      .prepare(
        'ALTER TABLE solicitudes_tickets ADD COLUMN difundir_calendarios INTEGER NOT NULL DEFAULT 0'
      )
      .run();
  } catch {
    // Columna ya existe en tabla previa
  }

  try {
    await db
      .prepare('ALTER TABLE solicitudes_tickets ADD COLUMN ticket_referencia_id INTEGER')
      .run();
  } catch {
    // Columna ya existe en tabla previa
  }

  try {
    await db
      .prepare(
        "ALTER TABLE solicitudes_tickets ADD COLUMN ticket_referencia_folio TEXT NOT NULL DEFAULT ''"
      )
      .run();
  } catch {
    // Columna ya existe en tabla previa
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS solicitudes_tickets_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER NOT NULL,
        item_id INTEGER,
        item_nombre TEXT NOT NULL,
        cantidad_solicitada INTEGER NOT NULL,
        cantidad_aprobada INTEGER,
        observacion_item TEXT NOT NULL DEFAULT ''
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS solicitudes_tickets_historial (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ticket_id INTEGER NOT NULL,
        accion TEXT NOT NULL,
        estado_resultante TEXT NOT NULL,
        usuario_nombre TEXT NOT NULL,
        usuario_rol TEXT NOT NULL DEFAULT '',
        mensaje TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

}

export async function insertTicketHistorial(
  db: D1Database,
  entry: Omit<TicketHistorialRow, 'id'>
): Promise<TicketHistorialRow> {
  const res = await db
    .prepare(
      `INSERT INTO solicitudes_tickets_historial (
        ticket_id, accion, estado_resultante, usuario_nombre, usuario_rol, mensaje, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      entry.ticket_id,
      entry.accion,
      entry.estado_resultante,
      entry.usuario_nombre,
      entry.usuario_rol,
      entry.mensaje,
      entry.created_at
    )
    .run();

  return {
    id: Number(res.meta.last_row_id),
    ...entry,
  };
}

function buildFolio(seq: number): string {
  const { fecha } = obtenerFechaHoraChile();
  const compact = fecha.replace(/-/g, '');
  return `TCK-${compact}-${String(seq).padStart(3, '0')}`;
}

export const AREAS_VISIBLE_USUARIO: readonly AreaTicket[] = [
  'inventario',
  'profesores',
  'comunicados',
  'objetos_perdidos',
] as const;

export function getSessionUserNames(sessionUser: {
  usuario?: string;
  username?: string;
  nombre?: string;
}): string[] {
  const candidates = [sessionUser.usuario, sessionUser.username, sessionUser.nombre]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase());
  return Array.from(new Set(candidates));
}

export function isTicketOwner(
  ticketSolicitante: string | null | undefined,
  sessionUser: { usuario?: string; username?: string; nombre?: string }
): boolean {
  const normalized = (ticketSolicitante ?? '').trim().toLowerCase();
  if (!normalized) return false;
  return getSessionUserNames(sessionUser).includes(normalized);
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  const isStaff = sessionUser.rol === 'administrador' || sessionUser.rol === 'digitador';

  const area = req.nextUrl.searchParams.get('area')?.trim() || '';
  const estado = req.nextUrl.searchParams.get('estado')?.trim() || '';
  const reservaIdParam = req.nextUrl.searchParams.get('reservaEspacioId')?.trim() || '';

  const db = await getTicketsD1();
  if (!db) {
    const store = getTicketsMemoryStore();
    let tickets = [...store.tickets];
    if (!isStaff) {
      tickets = tickets
        .filter(
          (t) =>
            AREAS_VISIBLE_USUARIO.includes(t.area_destino) ||
            isTicketOwner(t.solicitante_nombre, sessionUser)
        )
        .map((t) =>
          isTicketOwner(t.solicitante_nombre, sessionUser) ? t : { ...t, solicitante_rut: '' }
        );
    }
    if (area) tickets = tickets.filter((t) => t.area_destino === area);
    if (estado) tickets = tickets.filter((t) => t.estado === estado);
    if (reservaIdParam) {
      const rid = Number(reservaIdParam);
      tickets = tickets.filter((t) => t.reserva_espacio_id === rid);
    }
    tickets.sort((a, b) => b.id - a.id);

    const resumen = {
      total: tickets.length,
      pendientes: tickets.filter((t) => t.estado === 'pendiente').length,
      observadas: tickets.filter((t) => t.estado === 'observada_parcial').length,
      aprobadas: tickets.filter((t) => t.estado === 'aprobada').length,
      entregadas: tickets.filter((t) => t.estado === 'entregada').length,
    };

    return NextResponse.json({ success: true, tickets, resumen }, { status: 200 });
  }

  await ensureTicketsTables(db);

  const conditions: string[] = [];
  const params: unknown[] = [];

  if (!isStaff) {
    const areaPlaceholders = AREAS_VISIBLE_USUARIO.map(() => '?').join(', ');
    const userNames = getSessionUserNames(sessionUser);
    if (userNames.length > 0) {
      const namePlaceholders = userNames.map(() => '?').join(', ');
      conditions.push(
        `(area_destino IN (${areaPlaceholders}) OR LOWER(TRIM(solicitante_nombre)) IN (${namePlaceholders}))`
      );
      params.push(...AREAS_VISIBLE_USUARIO, ...userNames);
    } else {
      conditions.push(`area_destino IN (${areaPlaceholders})`);
      params.push(...AREAS_VISIBLE_USUARIO);
    }
  }

  if (area && AREAS_TICKET.includes(area as AreaTicket)) {
    conditions.push('area_destino = ?');
    params.push(area);
  }
  if (estado && ESTADOS_TICKET.includes(estado as EstadoTicket)) {
    conditions.push('estado = ?');
    params.push(estado);
  }
  if (reservaIdParam) {
    const rid = Number(reservaIdParam);
    if (Number.isInteger(rid) && rid > 0) {
      conditions.push('reserva_espacio_id = ?');
      params.push(rid);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rowsRes = await db
    .prepare(`SELECT * FROM solicitudes_tickets ${whereClause} ORDER BY id DESC LIMIT 200`)
    .bind(...params)
    .all<Omit<TicketRow, 'items' | 'historial'>>();

  const ticketRows = rowsRes.results ?? [];
  const ticketIds = ticketRows.map((t) => t.id);
  const itemsByTicket = new Map<number, TicketItemRow[]>();
  const historialByTicket = new Map<number, TicketHistorialRow[]>();

  if (ticketIds.length > 0) {
    const placeholders = ticketIds.map(() => '?').join(',');
    const itemsRes = await db
      .prepare(`SELECT * FROM solicitudes_tickets_items WHERE ticket_id IN (${placeholders}) ORDER BY id ASC`)
      .bind(...ticketIds)
      .all<TicketItemRow>();

    for (const item of itemsRes.results ?? []) {
      const list = itemsByTicket.get(item.ticket_id) ?? [];
      list.push(item);
      itemsByTicket.set(item.ticket_id, list);
    }

    const historialRes = await db
      .prepare(
        `SELECT * FROM solicitudes_tickets_historial WHERE ticket_id IN (${placeholders}) ORDER BY id ASC`
      )
      .bind(...ticketIds)
      .all<TicketHistorialRow>();

    for (const entry of historialRes.results ?? []) {
      const list = historialByTicket.get(entry.ticket_id) ?? [];
      list.push(entry);
      historialByTicket.set(entry.ticket_id, list);
    }
  }

  const tickets: TicketRow[] = ticketRows.map((row) => ({
    ...row,
    solicitante_rut:
      isStaff || isTicketOwner(row.solicitante_nombre, sessionUser) ? row.solicitante_rut : '',
    roles_destino: row.roles_destino ?? 'todos',
    difundir_calendarios: Number(row.difundir_calendarios ?? 0),
    ticket_referencia_id: row.ticket_referencia_id ?? null,
    ticket_referencia_folio: row.ticket_referencia_folio ?? '',
    items: itemsByTicket.get(row.id) ?? [],
    historial: historialByTicket.get(row.id) ?? [],
  }));

  const resumen = {
    total: tickets.length,
    pendientes: tickets.filter((t) => t.estado === 'pendiente').length,
    observadas: tickets.filter((t) => t.estado === 'observada_parcial').length,
    aprobadas: tickets.filter((t) => t.estado === 'aprobada').length,
    entregadas: tickets.filter((t) => t.estado === 'entregada').length,
  };

  return NextResponse.json({ success: true, tickets, resumen }, { status: 200 });
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  const body = await req.json();

  const areaDestino = (
    typeof body?.area_destino === 'string' ? body.area_destino.trim() : 'inventario'
  ) as AreaTicket;
  if (!AREAS_TICKET.includes(areaDestino)) {
    throw new ValidationError('area_destino inválida');
  }

  const prioridad = (
    typeof body?.prioridad === 'string' ? body.prioridad.trim() : 'normal'
  ) as PrioridadTicket;
  if (!PRIORIDADES_TICKET.includes(prioridad)) {
    throw new ValidationError('prioridad inválida');
  }

  const titulo =
    typeof body?.titulo === 'string' && body.titulo.trim()
      ? body.titulo.trim().slice(0, 180)
      : `Solicitud de ${areaDestino}`;

  const sessionDisplayName = (
    (typeof sessionUser.nombre === 'string' && sessionUser.nombre.trim()) ||
    sessionUser.username ||
    sessionUser.usuario
  )
    .trim()
    .slice(0, 120);
  const solicitanteNombre =
    sessionUser.rol === 'usuario'
      ? sessionDisplayName
      : typeof body?.solicitante_nombre === 'string' && body.solicitante_nombre.trim()
        ? body.solicitante_nombre.trim().slice(0, 120)
        : sessionDisplayName;

  const solicitanteRut =
    typeof body?.solicitante_rut === 'string' ? body.solicitante_rut.trim().slice(0, 20) : '';
  const espacioId =
    body?.espacio_id !== undefined && body?.espacio_id !== null && body?.espacio_id !== ''
      ? Number(body.espacio_id)
      : null;
  const espacioNombre =
    typeof body?.espacio_nombre === 'string' ? body.espacio_nombre.trim().slice(0, 120) : '';
  const reservaEspacioId =
    body?.reserva_espacio_id !== undefined &&
    body?.reserva_espacio_id !== null &&
    body?.reserva_espacio_id !== ''
      ? Number(body.reserva_espacio_id)
      : null;
  const fechaActividad =
    typeof body?.fecha_actividad === 'string' ? body.fecha_actividad.trim().slice(0, 20) : '';
  const horaInicio =
    typeof body?.hora_inicio === 'string' ? body.hora_inicio.trim().slice(0, 10) : '';
  const horaFin =
    typeof body?.hora_fin === 'string' ? body.hora_fin.trim().slice(0, 10) : '';
  const observacionSolicitante =
    typeof body?.observacion_solicitante === 'string'
      ? body.observacion_solicitante.trim().slice(0, 600)
      : '';
  const rolesDestino =
    typeof body?.roles_destino === 'string' && body.roles_destino.trim()
      ? body.roles_destino.trim().slice(0, 120)
      : 'todos';
  const difundirCalendarios =
    body?.difundir_calendarios === 1 ||
    body?.difundir_calendarios === true ||
    body?.difundir_calendarios === '1'
      ? 1
      : 0;
  if (sessionUser.rol === 'usuario' && areaDestino === 'comunicados' && difundirCalendarios === 1) {
    throw new AppError(
      'FORBIDDEN',
      403,
      'Solo personal autorizado puede difundir comunicados a calendarios'
    );
  }
  const ticketReferenciaIdRaw =
    body?.ticket_referencia_id !== undefined &&
    body?.ticket_referencia_id !== null &&
    body?.ticket_referencia_id !== ''
      ? Number(body.ticket_referencia_id)
      : null;
  const ticketReferenciaId =
    ticketReferenciaIdRaw !== null &&
    Number.isInteger(ticketReferenciaIdRaw) &&
    ticketReferenciaIdRaw > 0
      ? ticketReferenciaIdRaw
      : null;
  const ticketReferenciaFolio =
    typeof body?.ticket_referencia_folio === 'string'
      ? body.ticket_referencia_folio.trim().slice(0, 40)
      : '';

  const rawItems = Array.isArray(body?.items) ? body.items : [];
  const parsedItems: Array<{
    item_id: number | null;
    item_nombre: string;
    cantidad_solicitada: number;
  }> = [];

  for (const raw of rawItems) {
    const itemNombre = typeof raw?.item_nombre === 'string' ? raw.item_nombre.trim() : '';
    const qty = Number(raw?.cantidad_solicitada ?? raw?.cantidad ?? 0);
    if (!itemNombre || !Number.isInteger(qty) || qty <= 0) {
      throw new ValidationError('Cada insumo debe tener nombre y cantidad entera positiva');
    }
    parsedItems.push({
      item_id: raw?.item_id ? Number(raw.item_id) : null,
      item_nombre: itemNombre.slice(0, 140),
      cantidad_solicitada: qty,
    });
  }

  if (areaDestino === 'inventario' && parsedItems.length === 0) {
    throw new ValidationError('Una solicitud de inventario requiere al menos un insumo');
  }

  const now = obtenerFechaHoraChile().timestamp;
  const shouldBroadcast =
    areaDestino === 'comunicados' && difundirCalendarios === 1 && Boolean(fechaActividad);
  const initialEstado: EstadoTicket = shouldBroadcast ? 'aprobada' : 'pendiente';
  const usuarioHistorialNombre = sessionUser.nombre || sessionUser.username;
  const usuarioHistorialRol = sessionUser.rol || '';
  const mensajeHistorialInicial =
    observacionSolicitante ||
    (shouldBroadcast ? 'Comunicado difundido a calendarios' : 'Solicitud creada');
  const db = await getTicketsD1();

  if (!db) {
    const store = getTicketsMemoryStore();
    const id = store.nextTicketId++;
    const folio = buildFolio(id);
    const items: TicketItemRow[] = parsedItems.map((it) => ({
      id: store.nextItemId++,
      ticket_id: id,
      item_id: it.item_id,
      item_nombre: it.item_nombre,
      cantidad_solicitada: it.cantidad_solicitada,
      cantidad_aprobada: null,
      observacion_item: '',
    }));
    const initialHistorial: TicketHistorialRow = {
      id: store.nextHistorialId++,
      ticket_id: id,
      accion: 'creado',
      estado_resultante: initialEstado,
      usuario_nombre: usuarioHistorialNombre,
      usuario_rol: usuarioHistorialRol,
      mensaje: mensajeHistorialInicial,
      created_at: now,
    };

    const ticket: TicketRow = {
      id,
      folio,
      area_destino: areaDestino,
      prioridad,
      titulo,
      reserva_espacio_id: reservaEspacioId,
      espacio_id: espacioId,
      espacio_nombre: espacioNombre,
      solicitante_nombre: solicitanteNombre,
      solicitante_rut: solicitanteRut,
      fecha_actividad: fechaActividad,
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      estado: initialEstado,
      observacion_solicitante: observacionSolicitante,
      observacion_respuesta: shouldBroadcast ? 'Comunicado difundido a calendarios' : '',
      respondido_por: shouldBroadcast ? solicitanteNombre : '',
      calendario_evento_id: null,
      roles_destino: rolesDestino,
      difundir_calendarios: difundirCalendarios,
      ticket_referencia_id: ticketReferenciaId,
      ticket_referencia_folio: ticketReferenciaFolio,
      created_at: now,
      updated_at: now,
      items,
      historial: [initialHistorial],
    };
    store.tickets.push(ticket);
    return NextResponse.json({ success: true, ticket }, { status: 201 });
  }

  await ensureTicketsTables(db);

  const countRes = await db
    .prepare('SELECT COUNT(*) as total FROM solicitudes_tickets')
    .first<{ total: number }>();
  const folio = buildFolio((countRes?.total ?? 0) + 1);
  const observacionRespuestaInit = shouldBroadcast ? 'Comunicado difundido a calendarios' : '';
  const respondidoPorInit = shouldBroadcast ? solicitanteNombre : '';

  const insertRes = await db
    .prepare(
      `INSERT INTO solicitudes_tickets (
        folio, area_destino, prioridad, titulo, reserva_espacio_id,
        espacio_id, espacio_nombre, solicitante_nombre, solicitante_rut,
        fecha_actividad, hora_inicio, hora_fin, estado,
        observacion_solicitante, observacion_respuesta, respondido_por,
        roles_destino, difundir_calendarios, ticket_referencia_id, ticket_referencia_folio,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      folio,
      areaDestino,
      prioridad,
      titulo,
      reservaEspacioId,
      espacioId,
      espacioNombre,
      solicitanteNombre,
      solicitanteRut,
      fechaActividad,
      horaInicio,
      horaFin,
      initialEstado,
      observacionSolicitante,
      observacionRespuestaInit,
      respondidoPorInit,
      rolesDestino,
      difundirCalendarios,
      ticketReferenciaId,
      ticketReferenciaFolio,
      now,
      now
    )
    .run();

  const ticketId = Number(insertRes.meta.last_row_id);
  const savedItems: TicketItemRow[] = [];

  for (const it of parsedItems) {
    const itemRes = await db
      .prepare(
        `INSERT INTO solicitudes_tickets_items (
          ticket_id, item_id, item_nombre, cantidad_solicitada, cantidad_aprobada, observacion_item
        ) VALUES (?, ?, ?, ?, NULL, '')`
      )
      .bind(ticketId, it.item_id, it.item_nombre, it.cantidad_solicitada)
      .run();

    savedItems.push({
      id: Number(itemRes.meta.last_row_id),
      ticket_id: ticketId,
      item_id: it.item_id,
      item_nombre: it.item_nombre,
      cantidad_solicitada: it.cantidad_solicitada,
      cantidad_aprobada: null,
      observacion_item: '',
    });
  }

  let calendarioEventoId: number | null = null;
  if (shouldBroadcast) {
    const modulosDifusion = ['personal', 'inventario', 'mantenimiento'] as const;
    const tituloEvento = `[Comunicado] ${titulo}`.slice(0, 180);
    const horaInicioEvento = horaInicio || '09:00';
    const horaFinEvento = horaFin || '10:00';
    const notasEvento = [
      rolesDestino !== 'todos' ? `Roles: ${rolesDestino}` : '',
      observacionSolicitante,
    ]
      .filter(Boolean)
      .join(' | ')
      .slice(0, 500);

    for (const modulo of modulosDifusion) {
      try {
        const evRes = await db
          .prepare(
            `INSERT INTO calendario_eventos (
              modulo, titulo, responsable_nombre, area_o_recurso,
              fecha, hora_inicio, hora_fin, estado, color, notas, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmado', 'emerald', ?, ?, ?)`
          )
          .bind(
            modulo,
            tituloEvento,
            solicitanteNombre,
            espacioNombre || 'Comunicado General',
            fechaActividad,
            horaInicioEvento,
            horaFinEvento,
            notasEvento,
            now,
            now
          )
          .run();

        if (calendarioEventoId === null) {
          calendarioEventoId = Number(evRes.meta.last_row_id);
        }
      } catch (err) {
        console.error(`[tickets] No se pudo difundir comunicado al calendario (${modulo}):`, err);
      }
    }

    if (calendarioEventoId !== null) {
      await db
        .prepare('UPDATE solicitudes_tickets SET calendario_evento_id = ? WHERE id = ?')
        .bind(calendarioEventoId, ticketId)
        .run();
    }
  }

  const initialHistorial = await insertTicketHistorial(db, {
    ticket_id: ticketId,
    accion: 'creado',
    estado_resultante: initialEstado,
    usuario_nombre: usuarioHistorialNombre,
    usuario_rol: usuarioHistorialRol,
    mensaje: mensajeHistorialInicial,
    created_at: now,
  });

  await registrarAuditoria({
    usuario: sessionUser.username,
    rol: sessionUser.rol,
    accion: 'CREAR_TICKET',
    entidad: 'solicitudes_tickets',
    detalle: `${folio} (${areaDestino}) — ${titulo}`,
  });

  const ticket: TicketRow = {
    id: ticketId,
    folio,
    area_destino: areaDestino,
    prioridad,
    titulo,
    reserva_espacio_id: reservaEspacioId,
    espacio_id: espacioId,
    espacio_nombre: espacioNombre,
    solicitante_nombre: solicitanteNombre,
    solicitante_rut: solicitanteRut,
    fecha_actividad: fechaActividad,
    hora_inicio: horaInicio,
    hora_fin: horaFin,
    estado: initialEstado,
    observacion_solicitante: observacionSolicitante,
    observacion_respuesta: observacionRespuestaInit,
    respondido_por: respondidoPorInit,
    calendario_evento_id: calendarioEventoId,
    roles_destino: rolesDestino,
    difundir_calendarios: difundirCalendarios,
    ticket_referencia_id: ticketReferenciaId,
    ticket_referencia_folio: ticketReferenciaFolio,
    created_at: now,
    updated_at: now,
    items: savedItems,
    historial: [initialHistorial],
  };

  return NextResponse.json({ success: true, ticket }, { status: 201 });
});
