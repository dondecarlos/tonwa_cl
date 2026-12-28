import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  AppError,
  NotFoundError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { registrarAuditoria } from '@/lib/espacios';
import { obtenerFechaHoraChile } from '@/lib/chile-time';
import { actualizarEventoTicketEnMemoria } from '@/app/api/calendario-modular/route';
import {
  AREAS_TICKET,
  ensureTicketsTables,
  getTicketsD1,
  getTicketsMemoryStore,
  insertTicketHistorial,
  isTicketOwner,
  type AreaTicket,
  type TicketHistorialRow,
  type TicketItemRow,
  type TicketRow,
} from '../route';

async function syncTicketToCalendar(
  db: D1Database,
  ticket: Omit<TicketRow, 'items' | 'historial'>,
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
          ticket_id, modulo, titulo, responsable_nombre, area_o_recurso,
          fecha, hora_inicio, hora_fin, estado, color, notas, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'programado', 'emerald', ?, ?, ?)`
      )
      .bind(
        ticket.id,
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
    const closingNote =
      observacion ||
      (typeof body?.nota === 'string' ? body.nota.trim().slice(0, 600) : '') ||
      (typeof body?.mensaje === 'string' ? body.mensaje.trim().slice(0, 600) : '');

    const validActions = [
      'aprobar',
      'observar',
      'rechazar',
      'aceptar_observacion',
      'reenviar',
      'escalar',
      'derivar',
      'cerrar',
      'cancelar',
      'entregar',
      'devolver',
    ];
    if (!validActions.includes(accion)) {
      throw new ValidationError(`Acción inválida: ${accion}`);
    }

    const managementActions = ['aprobar', 'observar', 'rechazar', 'entregar', 'devolver', 'derivar'];
    const requesterActions = ['aceptar_observacion', 'reenviar', 'escalar', 'cerrar', 'cancelar'];

    // Acciones del departamento requieren administrador o digitador
    if (managementActions.includes(accion)) {
      if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
        throw new AppError(
          'FORBIDDEN',
          403,
          'Solo personal autorizado (administrador/digitador) puede gestionar este ticket'
        );
      }
    }

    const nuevaAreaRaw =
      typeof body?.nueva_area === 'string' ? body.nueva_area.trim() : '';
    if (accion === 'derivar') {
      if (!AREAS_TICKET.includes(nuevaAreaRaw as AreaTicket)) {
        throw new ValidationError('Debes indicar una nueva área válida para derivar');
      }
      if (!observacion) {
        throw new ValidationError('Debes indicar el motivo de la derivación');
      }
    }

    const now = obtenerFechaHoraChile().timestamp;
    const usuarioNombre = sessionUser.nombre || sessionUser.username;
    const usuarioRol = sessionUser.rol || '';
    const db = await getTicketsD1();

    if (!db) {
      const store = getTicketsMemoryStore();
      const ticket = store.tickets.find((t) => t.id === ticketId);
      if (!ticket) throw new NotFoundError('Ticket no encontrado');
      if (
        sessionUser.rol === 'usuario' &&
        requesterActions.includes(accion) &&
        !isTicketOwner(ticket.solicitante_nombre, sessionUser)
      ) {
        throw new AppError('FORBIDDEN', 403, 'No tienes permisos para modificar este ticket');
      }

      let mensajeHistorial = '';
      if (accion === 'aprobar') {
        ticket.estado = 'aprobada';
        ticket.observacion_respuesta = observacion || 'Aprobado completo';
        ticket.respondido_por = usuarioNombre;
        for (const it of ticket.items) {
          it.cantidad_aprobada = it.cantidad_solicitada;
        }
        mensajeHistorial = ticket.observacion_respuesta;
      } else if (accion === 'observar') {
        if (!observacion) throw new ValidationError('Debes indicar una observación');
        ticket.estado = 'observada_parcial';
        ticket.observacion_respuesta = observacion;
        ticket.respondido_por = usuarioNombre;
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
        mensajeHistorial = observacion;
      } else if (accion === 'rechazar') {
        if (!observacion) throw new ValidationError('Debes indicar el motivo del rechazo');
        ticket.estado = 'rechazada';
        ticket.observacion_respuesta = observacion;
        ticket.respondido_por = usuarioNombre;
        mensajeHistorial = observacion;
      } else if (accion === 'aceptar_observacion') {
        if (ticket.estado !== 'observada_parcial') {
          throw new ValidationError('Solo se puede aceptar observación en tickets con estado observada_parcial');
        }
        ticket.estado = 'aprobada';
        mensajeHistorial = observacion || 'Observación aceptada por el solicitante';
      } else if (accion === 'reenviar') {
        ticket.estado = 'pendiente';
        if (typeof body?.titulo === 'string' && body.titulo.trim()) {
          ticket.titulo = body.titulo.trim().slice(0, 180);
        }
        if (typeof body?.observacion_solicitante === 'string') {
          ticket.observacion_solicitante = body.observacion_solicitante.trim().slice(0, 600);
        }
        mensajeHistorial =
          observacion ||
          (typeof body?.observacion_solicitante === 'string' && body.observacion_solicitante.trim()
            ? body.observacion_solicitante.trim().slice(0, 600)
            : 'Ticket reenviado');
      } else if (accion === 'escalar') {
        if (!observacion) throw new ValidationError('Debes indicar el motivo del escalamiento');
        ticket.estado = 'escalada';
        ticket.observacion_respuesta = observacion;
        ticket.respondido_por = usuarioNombre;
        mensajeHistorial = observacion;
      } else if (accion === 'derivar') {
        const areaAnterior = ticket.area_destino;
        const nuevaArea = nuevaAreaRaw as AreaTicket;
        const msg = `Derivado de ${areaAnterior} a ${nuevaArea}: ${observacion}`;
        ticket.area_destino = nuevaArea;
        ticket.estado = 'pendiente';
        ticket.observacion_respuesta = msg;
        ticket.respondido_por = usuarioNombre;
        mensajeHistorial = msg;
      } else if (accion === 'cerrar') {
        ticket.estado = 'cerrada';
        if (closingNote) {
          ticket.observacion_respuesta = closingNote;
          ticket.respondido_por = usuarioNombre;
        }
        mensajeHistorial = closingNote || 'Ticket cerrado';
      } else if (accion === 'cancelar') {
        ticket.estado = 'cancelada';
        mensajeHistorial = observacion || 'Ticket cancelado';
      } else if (accion === 'entregar') {
        ticket.estado = 'entregada';
        mensajeHistorial = observacion || 'Insumos entregados';
      } else if (accion === 'devolver') {
        ticket.estado = 'devuelta';
        mensajeHistorial = observacion || 'Insumos devueltos';
      }
      ticket.updated_at = now;
      ticket.historial = ticket.historial ?? [];
      ticket.historial.push({
        id: store.nextHistorialId++,
        ticket_id: ticket.id,
        accion,
        estado_resultante: ticket.estado,
        usuario_nombre: usuarioNombre,
        usuario_rol: usuarioRol,
        mensaje: mensajeHistorial,
        created_at: now,
      });
      if (ticket.calendario_evento_id) {
        const eventState =
          ticket.estado === 'rechazada' || ticket.estado === 'cancelada'
            ? 'cancelado'
            : ticket.estado === 'entregada' || ticket.estado === 'devuelta' || ticket.estado === 'cerrada'
              ? 'completado'
              : 'programado';
        const statusText =
          ticket.estado === 'aprobada'
            ? 'Disponibilidad confirmada por Inventario.'
            : ticket.estado === 'observada_parcial'
              ? 'Pendiente: Inventario propuso una entrega parcial.'
              : ticket.estado === 'rechazada' || ticket.estado === 'cancelada'
                ? 'Solicitud cancelada o rechazada por Inventario.'
                : ticket.estado === 'entregada'
                  ? 'Insumos entregados.'
                  : ticket.estado === 'devuelta'
                    ? 'Insumos devueltos.'
                    : 'Solicitud pendiente de confirmación por Inventario.';
        actualizarEventoTicketEnMemoria(ticket.id, {
          titulo: `Solicitud ${ticket.estado} · ${ticket.titulo}`,
          estado: eventState,
          notas: [statusText, ticket.observacion_respuesta].filter(Boolean).join(' | '),
        });
      }
      return NextResponse.json({ success: true, ticket }, { status: 200 });
    }

    await ensureTicketsTables(db);

    const row = await db
      .prepare('SELECT * FROM solicitudes_tickets WHERE id = ?')
      .bind(ticketId)
      .first<Omit<TicketRow, 'items' | 'historial'>>();
    if (!row) throw new NotFoundError('Ticket no encontrado');
    if (
      sessionUser.rol === 'usuario' &&
      requesterActions.includes(accion) &&
      !isTicketOwner(row.solicitante_nombre, sessionUser)
    ) {
      throw new AppError('FORBIDDEN', 403, 'No tienes permisos para modificar este ticket');
    }

    const itemsRes = await db
      .prepare('SELECT * FROM solicitudes_tickets_items WHERE ticket_id = ? ORDER BY id ASC')
      .bind(ticketId)
      .all<TicketItemRow>();
    const items = itemsRes.results ?? [];

    let nuevaAreaDestino = row.area_destino;
    let nuevoEstado = row.estado;
    let nuevoTitulo = row.titulo;
    let nuevaObsSolicitante = row.observacion_solicitante;
    let nuevaObsRespuesta = row.observacion_respuesta;
    let respondidoPor = row.respondido_por;
    let calendarioEventoId = row.calendario_evento_id;
    let mensajeHistorial = '';

    const shouldSyncCalendar =
      body?.agendar_calendario === true ||
      row.reserva_espacio_id !== null ||
      Number(row.difundir_calendarios ?? 0) === 1;

    if (accion === 'aprobar') {
      nuevoEstado = 'aprobada';
      nuevaObsRespuesta = observacion || 'Aprobado completo';
      respondidoPor = usuarioNombre;
      mensajeHistorial = nuevaObsRespuesta;
      for (const it of items) {
        it.cantidad_aprobada = it.cantidad_solicitada;
        await db
          .prepare('UPDATE solicitudes_tickets_items SET cantidad_aprobada = ? WHERE id = ?')
          .bind(it.cantidad_solicitada, it.id)
          .run();
      }
      if (!calendarioEventoId && shouldSyncCalendar) {
        calendarioEventoId = await syncTicketToCalendar(
          db,
          { ...row, observacion_respuesta: nuevaObsRespuesta },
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
      respondidoPor = usuarioNombre;
      mensajeHistorial = observacion;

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
      respondidoPor = usuarioNombre;
      mensajeHistorial = observacion;
    } else if (accion === 'aceptar_observacion') {
      if (row.estado !== 'observada_parcial') {
        throw new ValidationError('Solo se puede aceptar observación en tickets con estado observada_parcial');
      }
      nuevoEstado = 'aprobada';
      mensajeHistorial = observacion || 'Observación aceptada por el solicitante';
      if (!calendarioEventoId && shouldSyncCalendar) {
        calendarioEventoId = await syncTicketToCalendar(db, row, items, now);
      }
    } else if (accion === 'reenviar') {
      nuevoEstado = 'pendiente';
      if (typeof body?.titulo === 'string' && body.titulo.trim()) {
        nuevoTitulo = body.titulo.trim().slice(0, 180);
      }
      if (typeof body?.observacion_solicitante === 'string') {
        nuevaObsSolicitante = body.observacion_solicitante.trim().slice(0, 600);
      }
      mensajeHistorial =
        observacion ||
        (typeof body?.observacion_solicitante === 'string' && body.observacion_solicitante.trim()
          ? body.observacion_solicitante.trim().slice(0, 600)
          : 'Ticket reenviado');
    } else if (accion === 'escalar') {
      if (!observacion) {
        throw new ValidationError('Debes indicar el motivo del escalamiento');
      }
      nuevoEstado = 'escalada';
      nuevaObsRespuesta = observacion;
      respondidoPor = usuarioNombre;
      mensajeHistorial = observacion;
    } else if (accion === 'derivar') {
      const areaAnterior = row.area_destino;
      const nuevaArea = nuevaAreaRaw as AreaTicket;
      const msg = `Derivado de ${areaAnterior} a ${nuevaArea}: ${observacion}`;
      nuevaAreaDestino = nuevaArea;
      nuevoEstado = 'pendiente';
      nuevaObsRespuesta = msg;
      respondidoPor = usuarioNombre;
      mensajeHistorial = msg;
    } else if (accion === 'cerrar') {
      nuevoEstado = 'cerrada';
      if (closingNote) {
        nuevaObsRespuesta = closingNote;
        respondidoPor = usuarioNombre;
      }
      mensajeHistorial = closingNote || 'Ticket cerrado';
    } else if (accion === 'cancelar') {
      nuevoEstado = 'cancelada';
      mensajeHistorial = observacion || 'Ticket cancelado';
    } else if (accion === 'entregar') {
      nuevoEstado = 'entregada';
      mensajeHistorial = observacion || 'Insumos entregados';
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
              usuarioNombre,
              `Entrega por ticket ${row.folio}`,
              row.fecha_actividad || obtenerFechaHoraChile().fecha,
              now
            )
            .run();
        }
      }
    } else if (accion === 'devolver') {
      nuevoEstado = 'devuelta';
      mensajeHistorial = observacion || 'Insumos devueltos';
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
              usuarioNombre,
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
         SET area_destino = ?, estado = ?, titulo = ?, observacion_solicitante = ?,
             observacion_respuesta = ?, respondido_por = ?,
             calendario_evento_id = ?, updated_at = ?
         WHERE id = ?`
      )
      .bind(
        nuevaAreaDestino,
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

    if (calendarioEventoId) {
      const eventoEstado =
        nuevoEstado === 'rechazada' || nuevoEstado === 'cancelada'
          ? 'cancelado'
          : nuevoEstado === 'entregada' || nuevoEstado === 'devuelta' || nuevoEstado === 'cerrada'
            ? 'completado'
            : 'programado';
      const estadoSolicitud =
        nuevoEstado === 'aprobada'
          ? 'Disponibilidad confirmada por Inventario.'
          : nuevoEstado === 'observada_parcial'
            ? 'Pendiente: Inventario propuso una entrega parcial.'
            : nuevoEstado === 'rechazada' || nuevoEstado === 'cancelada'
              ? 'Solicitud cancelada o rechazada por Inventario.'
              : nuevoEstado === 'entregada'
                ? 'Insumos entregados.'
                : nuevoEstado === 'devuelta'
                  ? 'Insumos devueltos.'
                  : nuevaObsRespuesta || 'Solicitud pendiente de confirmación por Inventario.';
      const eventoNotas = [
        estadoSolicitud,
        row.espacio_nombre ? `Espacio: ${row.espacio_nombre}` : '',
        nuevaObsRespuesta ? `Obs. Inventario: ${nuevaObsRespuesta}` : '',
        nuevaObsSolicitante ? `Obs. Solicitante: ${nuevaObsSolicitante}` : '',
      ]
        .filter(Boolean)
        .join(' | ')
        .slice(0, 500);
      await db
        .prepare(
          `UPDATE calendario_eventos
           SET titulo = ?, estado = ?, notas = ?, updated_at = ?
           WHERE id = ?`
        )
        .bind(
          `Solicitud ${nuevoEstado} · ${row.titulo}`.slice(0, 180),
          eventoEstado,
          eventoNotas,
          now,
          calendarioEventoId
        )
        .run();
    }

    await insertTicketHistorial(db, {
      ticket_id: ticketId,
      accion,
      estado_resultante: nuevoEstado,
      usuario_nombre: usuarioNombre,
      usuario_rol: usuarioRol,
      mensaje: mensajeHistorial,
      created_at: now,
    });

    const historialRes = await db
      .prepare('SELECT * FROM solicitudes_tickets_historial WHERE ticket_id = ? ORDER BY id ASC')
      .bind(ticketId)
      .all<TicketHistorialRow>();
    const historial = historialRes.results ?? [];

    await registrarAuditoria({
      usuario: sessionUser.username,
      rol: sessionUser.rol,
      accion: `TICKET_${accion.toUpperCase()}`,
      entidad: 'solicitudes_tickets',
      detalle: `${row.folio} → ${nuevoEstado}${nuevaObsRespuesta ? ` (${nuevaObsRespuesta})` : ''}`,
    });

    const ticket: TicketRow = {
      ...row,
      area_destino: nuevaAreaDestino,
      titulo: nuevoTitulo,
      observacion_solicitante: nuevaObsSolicitante,
      roles_destino: row.roles_destino ?? 'todos',
      difundir_calendarios: Number(row.difundir_calendarios ?? 0),
      ticket_referencia_id: row.ticket_referencia_id ?? null,
      ticket_referencia_folio: row.ticket_referencia_folio ?? '',
      estado: nuevoEstado,
      observacion_respuesta: nuevaObsRespuesta,
      respondido_por: respondidoPor,
      calendario_evento_id: calendarioEventoId,
      updated_at: now,
      items,
      historial,
    };

    return NextResponse.json({ success: true, ticket }, { status: 200 });
  }
);
