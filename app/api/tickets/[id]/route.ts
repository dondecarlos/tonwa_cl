import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  NotFoundError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { registrarAuditoria } from '@/lib/espacios';
import { obtenerFechaHoraChile } from '@/lib/chile-time';
import {
  ensureTicketsTables,
  getTicketsD1,
  getTicketsMemoryStore,
  type TicketItemRow,
  type TicketRow,
} from '../route';

async function syncTicketToCalendar(
  db: D1Database,
  ticket: TicketRow,
  items: TicketItemRow[],
  now: string
): Promise<number | null> {
  if (!ticket.fecha_actividad) return null;

  const modulo =
    ticket.area_destino === 'mantenimiento' ? 'mantenimiento' : 'inventario';
  const resumenItems = items
    .map((it) => `${it.cantidad_aprobada ?? it.cantidad_solicitada}× ${it.item_nombre}`)
    .join(', ');
  const tituloEvento = `${ticket.folio}: ${resumenItems || ticket.titulo}`;
  const horaInicio = ticket.hora_inicio || '09:00';
  const horaFin = ticket.hora_fin || '10:00';
  const notas = [
    ticket.espacio_nombre ? `Espacio: ${ticket.espacio_nombre}` : '',
    ticket.observacion_respuesta ? `Obs. Depto: ${ticket.observacion_respuesta}` : '',
    ticket.observacion_solicitante ? `Obs. Solicitante: ${ticket.observacion_solicitante}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  try {
    const res = await db
      .prepare(
        `INSERT INTO calendario_eventos (
          modulo, titulo, responsable_nombre, area_o_recurso,
          fecha, hora_inicio, hora_fin, estado, color, notas, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'confirmado', 'emerald', ?, ?, ?)`
      )
      .bind(
        modulo,
        tituloEvento.slice(0, 180),
        ticket.solicitante_nombre,
        ticket.espacio_nombre || 'Entrega directa',
        ticket.fecha_actividad,
        horaInicio,
        horaFin,
        notas.slice(0, 500),
        now,
        now
      )
      .run();

    return Number(res.meta.last_row_id);
  } catch (err) {
    console.error('[tickets] No se pudo crear evento en calendario_eventos:', err);
    return null;
  }
}

export const PATCH = withApi(
  async (req: NextRequest, context?: { params?: Promise<{ id: string }> }) => {
    const sessionUser = await requireSession(req);
    const params = context?.params ? await context.params : { id: '' };
    const ticketId = Number(params.id);
    if (!Number.isInteger(ticketId) || ticketId <= 0) {
      throw new ValidationError('ID de ticket inválido');
    }

    const body = await req.json();
    const accion = typeof body?.accion === 'string' ? body.accion.trim() : '';
    const observacion =
      typeof body?.observacion_respuesta === 'string'
        ? body.observacion_respuesta.trim().slice(0, 600)
        : '';

    const validActions = [
      'aprobar',
      'observar',
      'rechazar',
      'aceptar_observacion',
      'reenviar',
      'cancelar',
      'entregar',
      'devolver',
    ];
    if (!validActions.includes(accion)) {
      throw new ValidationError(`Acción inválida: ${accion}`);
    }

    // Acciones del departamento requieren administrador o digitador
    if (['aprobar', 'observar', 'rechazar', 'entregar', 'devolver'].includes(accion)) {
      if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
        throw new ValidationError(
          'Solo personal autorizado (administrador/digitador) puede gestionar este ticket'
        );
      }
    }

    const now = obtenerFechaHoraChile().timestamp;
    const db = await getTicketsD1();

    if (!db) {
      const store = getTicketsMemoryStore();
      const ticket = store.tickets.find((t) => t.id === ticketId);
      if (!ticket) throw new NotFoundError('Ticket no encontrado');

      if (accion === 'aprobar') {
        ticket.estado = 'aprobada';
        ticket.observacion_respuesta = observacion || 'Aprobado completo';
        ticket.respondido_por = sessionUser.nombre || sessionUser.username;
        for (const it of ticket.items) {
          it.cantidad_aprobada = it.cantidad_solicitada;
        }
      } else if (accion === 'observar') {
        if (!observacion) throw new ValidationError('Debes indicar una observación');
        ticket.estado = 'observada_parcial';
        ticket.observacion_respuesta = observacion;
        ticket.respondido_por = sessionUser.nombre || sessionUser.username;
        const ajustes = Array.isArray(body?.items) ? body.items : [];
        for (const it of ticket.items) {
          const aj = ajustes.find((a: { id?: number }) => Number(a.id) === it.id);
          if (aj && aj.cantidad_aprobada !== undefined) {
            it.cantidad_aprobada = Math.max(0, Number(aj.cantidad_aprobada));
            it.observacion_item = String(aj.observacion_item || '').slice(0, 200);
          } else {
            it.cantidad_aprobada = it.cantidad_solicitada;
          }
        }
      } else if (accion === 'rechazar') {
        if (!observacion) throw new ValidationError('Debes indicar el motivo del rechazo');
        ticket.estado = 'rechazada';
        ticket.observacion_respuesta = observacion;
        ticket.respondido_por = sessionUser.nombre || sessionUser.username;
      } else if (accion === 'aceptar_observacion') {
        ticket.estado = 'aprobada';
      } else if (accion === 'reenviar') {
        ticket.estado = 'pendiente';
        if (typeof body?.titulo === 'string' && body.titulo.trim()) {
          ticket.titulo = body.titulo.trim().slice(0, 180);
        }
        if (typeof body?.observacion_solicitante === 'string') {
          ticket.observacion_solicitante = body.observacion_solicitante.trim().slice(0, 600);
        }
      } else if (accion === 'cancelar') {
        ticket.estado = 'cancelada';
      } else if (accion === 'entregar') {
        ticket.estado = 'entregada';
      } else if (accion === 'devolver') {
        ticket.estado = 'devuelta';
      }
      ticket.updated_at = now;
      return NextResponse.json({ success: true, ticket }, { status: 200 });
    }

    await ensureTicketsTables(db);

    const row = await db
      .prepare('SELECT * FROM solicitudes_tickets WHERE id = ?')
      .bind(ticketId)
      .first<Omit<TicketRow, 'items'>>();
    if (!row) throw new NotFoundError('Ticket no encontrado');

    const itemsRes = await db
      .prepare('SELECT * FROM solicitudes_tickets_items WHERE ticket_id = ? ORDER BY id ASC')
      .bind(ticketId)
      .all<TicketItemRow>();
    const items = itemsRes.results ?? [];

    let nuevoEstado = row.estado;
    let nuevoTitulo = row.titulo;
    let nuevaObsSolicitante = row.observacion_solicitante;
    let nuevaObsRespuesta = row.observacion_respuesta;
    let respondidoPor = row.respondido_por;
    let calendarioEventoId = row.calendario_evento_id;

    if (accion === 'aprobar') {
      nuevoEstado = 'aprobada';
      nuevaObsRespuesta = observacion || 'Aprobado completo';
      respondidoPor = sessionUser.nombre || sessionUser.username;
      for (const it of items) {
        it.cantidad_aprobada = it.cantidad_solicitada;
        await db
          .prepare('UPDATE solicitudes_tickets_items SET cantidad_aprobada = ? WHERE id = ?')
          .bind(it.cantidad_solicitada, it.id)
          .run();
      }
      if (!calendarioEventoId) {
        calendarioEventoId = await syncTicketToCalendar(
          db,
          { ...row, observacion_respuesta: nuevaObsRespuesta, items },
          items,
          now
        );
      }
    } else if (accion === 'observar') {
      if (!observacion) {
        throw new ValidationError('Debes indicar una observación al proponer cantidades parciales');
      }
      nuevoEstado = 'observada_parcial';
      nuevaObsRespuesta = observacion;
      respondidoPor = sessionUser.nombre || sessionUser.username;

      const ajustes = Array.isArray(body?.items) ? body.items : [];
      for (const it of items) {
        const aj = ajustes.find((a: { id?: number }) => Number(a.id) === it.id);
        const qty =
          aj && aj.cantidad_aprobada !== undefined
            ? Math.max(0, Number(aj.cantidad_aprobada))
            : it.cantidad_solicitada;
        const obsItem = aj ? String(aj.observacion_item || '').slice(0, 200) : '';
        it.cantidad_aprobada = qty;
        it.observacion_item = obsItem;
        await db
          .prepare(
            'UPDATE solicitudes_tickets_items SET cantidad_aprobada = ?, observacion_item = ? WHERE id = ?'
          )
          .bind(qty, obsItem, it.id)
          .run();
      }
    } else if (accion === 'rechazar') {
      if (!observacion) {
        throw new ValidationError('Debes indicar el motivo del rechazo');
      }
      nuevoEstado = 'rechazada';
      nuevaObsRespuesta = observacion;
      respondidoPor = sessionUser.nombre || sessionUser.username;
    } else if (accion === 'aceptar_observacion') {
      nuevoEstado = 'aprobada';
      if (!calendarioEventoId) {
        calendarioEventoId = await syncTicketToCalendar(
          db,
          { ...row, items },
          items,
          now
        );
      }
    } else if (accion === 'reenviar') {
      nuevoEstado = 'pendiente';
      if (typeof body?.titulo === 'string' && body.titulo.trim()) {
        nuevoTitulo = body.titulo.trim().slice(0, 180);
      }
      if (typeof body?.observacion_solicitante === 'string') {
        nuevaObsSolicitante = body.observacion_solicitante.trim().slice(0, 600);
      }
    } else if (accion === 'cancelar') {
      nuevoEstado = 'cancelada';
    } else if (accion === 'entregar') {
      nuevoEstado = 'entregada';
      // Registrar préstamos en inventario_movimientos y descontar stock_disponible
      for (const it of items) {
        const qty = it.cantidad_aprobada ?? it.cantidad_solicitada;
        if (it.item_id && qty > 0) {
          await db
            .prepare(
              `UPDATE inventario_items
               SET stock_disponible = MAX(0, stock_disponible - ?),
                   stock_en_uso = stock_en_uso + ?,
                   updated_at = ?
               WHERE id = ?`
            )
            .bind(qty, qty, now, it.item_id)
            .run();

          await db
            .prepare(
              `INSERT INTO inventario_movimientos (
                item_id, item_nombre, tipo, cantidad, espacio_destino,
                responsable_nombre, responsable_cargo, autorizado_por,
                estado_prestamo, motivo, fecha, created_at
              ) VALUES (?, ?, 'entrega_prestamo', ?, ?, ?, 'Solicitante', ?, 'activo', ?, ?, ?)`
            )
            .bind(
              it.item_id,
              it.item_nombre,
              qty,
              row.espacio_nombre || 'Entrega directa',
              row.solicitante_nombre,
              sessionUser.nombre || sessionUser.username,
              `Entrega por ticket ${row.folio}`,
              row.fecha_actividad || obtenerFechaHoraChile().fecha,
              now
            )
            .run();
        }
      }
    } else if (accion === 'devolver') {
      nuevoEstado = 'devuelta';
      for (const it of items) {
        const qty = it.cantidad_aprobada ?? it.cantidad_solicitada;
        if (it.item_id && qty > 0) {
          await db
            .prepare(
              `UPDATE inventario_items
               SET stock_disponible = stock_disponible + ?,
                   stock_en_uso = MAX(0, stock_en_uso - ?),
                   updated_at = ?
               WHERE id = ?`
            )
            .bind(qty, qty, now, it.item_id)
            .run();

          await db
            .prepare(
              `INSERT INTO inventario_movimientos (
                item_id, item_nombre, tipo, cantidad, espacio_destino,
                responsable_nombre, responsable_cargo, autorizado_por,
                estado_prestamo, motivo, fecha, created_at
              ) VALUES (?, ?, 'devolucion', ?, ?, ?, 'Solicitante', ?, 'devuelto', ?, ?, ?)`
            )
            .bind(
              it.item_id,
              it.item_nombre,
              qty,
              row.espacio_nombre || 'Devolución bodega',
              row.solicitante_nombre,
              sessionUser.nombre || sessionUser.username,
              `Devolución por ticket ${row.folio}`,
              obtenerFechaHoraChile().fecha,
              now
            )
            .run();
        }
      }
    }

    await db
      .prepare(
        `UPDATE solicitudes_tickets
         SET estado = ?, titulo = ?, observacion_solicitante = ?,
             observacion_respuesta = ?, respondido_por = ?,
             calendario_evento_id = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nuevoEstado,
        nuevoTitulo,
        nuevaObsSolicitante,
        nuevaObsRespuesta,
        respondidoPor,
        calendarioEventoId,
        now,
        ticketId
      )
      .run();

    await registrarAuditoria({
      usuario: sessionUser.username,
      rol: sessionUser.rol,
      accion: `TICKET_${accion.toUpperCase()}`,
      entidad: 'solicitudes_tickets',
      detalle: `${row.folio} → ${nuevoEstado}${nuevaObsRespuesta ? ` (${nuevaObsRespuesta})` : ''}`,
    });

    const ticket: TicketRow = {
      ...row,
      titulo: nuevoTitulo,
      observacion_solicitante: nuevaObsSolicitante,
      roles_destino: row.roles_destino ?? 'todos',
      difundir_calendarios: Number(row.difundir_calendarios ?? 0),
      estado: nuevoEstado,
      observacion_respuesta: nuevaObsRespuesta,
      respondido_por: respondidoPor,
      calendario_evento_id: calendarioEventoId,
      updated_at: now,
      items,
    };

    return NextResponse.json({ success: true, ticket }, { status: 200 });
  }
);
