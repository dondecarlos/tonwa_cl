import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import { getSessionUserFromRequest, sha256Hex } from '@/lib/auth';
import { validarRut } from '@/lib/rut';
import { obtenerFechaHoraChile } from '@/lib/chile-time';
import { listarDiasEspeciales } from '@/lib/dias-especiales';
import {
  buscarReservaEnMemoriaPorSolicitud,
  crearReservaEspacio,
  eliminarReservaEnMemoria,
  intervaloDentroDeProgramacion,
  listarReservasEspacios,
  listarTiposUsoReserva,
  obtenerEspacioPorId,
  obtenerPoliticaFeriadoParaFecha,
  registrarAuditoria,
  ReservaSolapadaError,
  verificarChoqueClaseFija,
  verificarSolapamientoReserva,
  type EstadoReservaEspacio,
} from '@/lib/espacios';
import {
  buscarResponsableMemoria,
  type ResponsableRow,
} from '@/app/api/responsables/route';
import {
  ensureTicketsTables,
  getTicketsD1,
  getTicketsMemoryStore,
  type TicketHistorialRow,
  type TicketItemRow,
  type TicketRow,
} from '@/app/api/tickets/route';
import {
  eliminarEventoTicketEnMemoria,
  registrarEventoTicketEnMemoria,
} from '@/app/api/calendario-modular/route';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^(?:[01]\d|2[0-3]):(?:00|30)$/;
const REQUEST_ID_RE = /^[A-Za-z0-9_-]{12,80}$/;
const TIPOS_USO_BASE = [
  'entrenamiento',
  'partido',
  'clase_dirigida',
  'evento',
  'mantenimiento',
];
const PRIORIDADES = ['normal', 'alta', 'urgente'] as const;
let memoriaReservaQueue: Promise<void> = Promise.resolve();

async function serializarReservaEnMemoria<T>(operation: () => Promise<T>): Promise<T> {
  const previous = memoriaReservaQueue;
  let release!: () => void;
  memoriaReservaQueue = new Promise<void>((resolve) => {
    release = resolve;
  });
  await previous;
  try {
    return await operation();
  } finally {
    release();
  }
}

type InsumoEntrada = {
  item_id: number | null;
  item_nombre: string;
  cantidad_solicitada: number;
};

function fechaValida(value: string): boolean {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day
  );
}

function sumarDias(fecha: string, dias: number): string {
  const [year, month, day] = fecha.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + dias));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function sumarMesClamped(fecha: string): string {
  const [year, month, day] = fecha.split('-').map(Number);
  const target = new Date(Date.UTC(year, month, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

function texto(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function folioTicket(fecha: string, solicitudId: string): string {
  return `TCK-${fecha.replace(/-/g, '')}-${solicitudId.replace(/[^a-z0-9]/gi, '').slice(-8).toUpperCase()}`;
}

function parseInsumos(raw: unknown, notas: string): InsumoEntrada[] {
  const items: InsumoEntrada[] = [];
  if (Array.isArray(raw)) {
    if (raw.length > 20) throw new Error('Puedes solicitar hasta 20 artículos por reserva');
    for (const value of raw) {
      const row = value as Record<string, unknown>;
      const nombre = texto(row?.item_nombre, 140);
      const cantidad = Number(row?.cantidad_solicitada ?? row?.cantidad);
      const itemIdRaw = row?.item_id;
      const itemId = itemIdRaw === null || itemIdRaw === undefined || itemIdRaw === '' ? null : Number(itemIdRaw);
      if (!nombre || !Number.isInteger(cantidad) || cantidad < 1 || cantidad > 500) {
        throw new Error('Cada insumo debe tener nombre y una cantidad entera entre 1 y 500');
      }
      if (itemId !== null && (!Number.isInteger(itemId) || itemId <= 0)) {
        throw new Error('El identificador de un artículo no es válido');
      }
      items.push({ item_id: itemId, item_nombre: nombre, cantidad_solicitada: cantidad });
    }
  }
  if (items.length === 0 && notas) {
    items.push({
      item_id: null,
      item_nombre: 'Revisar insumos indicados en las notas',
      cantidad_solicitada: 1,
    });
  }
  if (items.length === 0) throw new Error('Agrega un artículo o describe los insumos en las notas');
  return items;
}

async function obtenerResponsableInterno(
  id: number,
  db: D1Database | null
): Promise<ResponsableRow | null> {
  if (!db) return buscarResponsableMemoria(id);
  return db
    .prepare(
      'SELECT id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at FROM responsables WHERE id = ? LIMIT 1'
    )
    .bind(id)
    .first<ResponsableRow>();
}

function responseReserva(
  reserva: Record<string, unknown>,
  ticket: TicketRow | null,
  status = 201
) {
  const reservaPublica = Object.fromEntries(
    Object.entries(reserva).filter(([key]) => !['telefono', 'correo', 'solicitud_hash'].includes(key))
  );
  return NextResponse.json(
    {
      success: true,
      reserva: reservaPublica,
      ...(ticket ? { ticket } : {}),
      message: 'Reserva de espacio creada correctamente',
    },
    { status }
  );
}

const REDACTED_RESERVA_FIELDS_USUARIO = new Set([
  'rut',
  'solicitante_rut',
  'notas',
  'observaciones',
  'notas_inicio',
  'notas_termino',
  'observaciones_llaves',
  'obs_inicio',
  'obs_fin',
  'telefono',
  'correo',
]);

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const rawEspacioId = req.nextUrl.searchParams.get('espacioId');
    const fecha = req.nextUrl.searchParams.get('fecha') || undefined;
    const estado = req.nextUrl.searchParams.get('estado') || undefined;
    const espacioId = rawEspacioId ? parseInt(rawEspacioId, 10) : undefined;

    const reservas = await listarReservasEspacios({
      espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : undefined,
      fecha,
      estado,
    });

    const reservasRespuesta =
      sessionUser.rol === 'usuario'
        ? reservas.map((r) =>
            Object.fromEntries(
              Object.entries(r).filter(([key]) => !REDACTED_RESERVA_FIELDS_USUARIO.has(key))
            )
          )
        : reservas;

    return NextResponse.json({ success: true, reservas: reservasRespuesta }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador o digitador' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const espacioId = Number(body?.espacio_id);
    const fecha = texto(body?.fecha, 10);
    const horaInicio = texto(body?.hora_inicio, 5);
    const horaFin = texto(body?.hora_fin, 5);
    const solicitudId = texto(body?.solicitud_id, 80);
    if (body?.solicitante_tipo !== 'interno' && body?.solicitante_tipo !== 'externo') {
      return NextResponse.json({ error: 'solicitante_tipo debe ser interno o externo' }, { status: 400 });
    }
    const solicitanteTipo = body.solicitante_tipo;
    const tipoUso = texto(body?.tipo_uso, 60);
    const notasActividad = texto(body?.notas, 600);
    const rutIngresado = texto(body?.rut, 20);
    const solicitudRaw = body?.solicitud_insumos;

    if (!Number.isInteger(espacioId) || espacioId <= 0) {
      return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
    }
    if (!fechaValida(fecha)) {
      return NextResponse.json({ error: 'fecha inválida; usa YYYY-MM-DD' }, { status: 400 });
    }
    const hoy = obtenerFechaHoraChile().fecha;
    const fechaMinima = sumarDias(hoy, 1);
    const fechaMaxima = sumarMesClamped(hoy);
    if (fecha < fechaMinima || fecha > fechaMaxima) {
      return NextResponse.json(
        { error: `La fecha debe estar entre ${fechaMinima} y ${fechaMaxima} (hora de Chile)` },
        { status: 400 }
      );
    }
    if (!TIME_RE.test(horaInicio) || !TIME_RE.test(horaFin) || horaInicio >= horaFin) {
      return NextResponse.json(
        { error: 'Las horas deben usar bloques de 30 minutos y el inicio debe ser anterior al fin' },
        { status: 400 }
      );
    }
    if (!REQUEST_ID_RE.test(solicitudId)) {
      return NextResponse.json({ error: 'solicitud_id inválido; vuelve a enviar la reserva' }, { status: 400 });
    }
    if (!tipoUso) {
      return NextResponse.json({ error: 'Selecciona un tipo de uso' }, { status: 400 });
    }

    const d1 = await getTicketsD1();
    const espacio = await obtenerEspacioPorId(espacioId);
    if (!espacio || espacio.activo !== 1 || espacio.estado_operativo !== 'operativo') {
      return NextResponse.json({ error: 'El espacio no está habilitado para reservas' }, { status: 409 });
    }
    const politicaFeriado = obtenerPoliticaFeriadoParaFecha(espacio, fecha);
    if (politicaFeriado?.modo === 'cerrado') {
      return NextResponse.json(
        {
          error: `El espacio permanece cerrado el feriado «${politicaFeriado.feriado.nombre}» (${fecha})`,
        },
        { status: 409 }
      );
    }
    if (
      politicaFeriado?.modo === 'medio_dia' &&
      (horaInicio < politicaFeriado.inicio || horaFin > politicaFeriado.fin)
    ) {
      return NextResponse.json(
        {
          error: `En el feriado «${politicaFeriado.feriado.nombre}» el espacio solo atiende de ${politicaFeriado.inicio} a ${politicaFeriado.fin}`,
        },
        { status: 409 }
      );
    }

    let diasEspeciales: Awaited<ReturnType<typeof listarDiasEspeciales>> = [];
    try {
      diasEspeciales = await listarDiasEspeciales();
    } catch {
      diasEspeciales = [];
    }
    for (const item of diasEspeciales) {
      if (item.fecha !== fecha) continue;
      if (item.tipo !== 'mantenimiento' && item.tipo !== 'cerrado') continue;

      const bloquea =
        item.jornada === 'dia_completo' ||
        (item.jornada === 'manana' && horaInicio < '14:00') ||
        (item.jornada === 'tarde' && horaFin > '14:00');

      if (bloquea) {
        const tipoEtiqueta =
          item.tipo === 'mantenimiento' ? 'mantenimiento programado' : 'cierre programado';
        const jornadaEtiqueta =
          item.jornada === 'dia_completo'
            ? 'día completo'
            : item.jornada === 'manana'
              ? 'jornada mañana'
              : 'jornada tarde';
        return NextResponse.json(
          {
            error: `El recinto está bloqueado por ${tipoEtiqueta} (${jornadaEtiqueta}): ${item.motivo}`,
          },
          { status: 409 }
        );
      }
    }

    if (!intervaloDentroDeProgramacion(espacio, fecha, horaInicio, horaFin)) {
      return NextResponse.json(
        { error: 'El horario solicitado no está dentro de la programación disponible del espacio' },
        { status: 409 }
      );
    }
    const choqueClaseFija = verificarChoqueClaseFija(espacio, fecha, horaInicio, horaFin);
    if (choqueClaseFija) {
      return NextResponse.json(
        {
          error: `El horario choca con la clase fija «${choqueClaseFija.actividad}» (${choqueClaseFija.responsable}, ${choqueClaseFija.inicio}-${choqueClaseFija.fin})`,
        },
        { status: 409 }
      );
    }

    const tiposUso = await listarTiposUsoReserva();
    const tiposPermitidos = new Set([...TIPOS_USO_BASE, ...tiposUso.map((tipo) => tipo.nombre.toLocaleLowerCase())]);
    if (!tiposPermitidos.has(tipoUso.toLocaleLowerCase())) {
      return NextResponse.json({ error: 'El tipo de uso ya no está disponible; actualiza la lista' }, { status: 400 });
    }

    let solicitante = '';
    let rut = '';
    let telefono = '';
    let correo = '';
    let responsableId: number | null = null;
    if (solicitanteTipo === 'externo') {
      solicitante = texto(body?.solicitante, 150);
      if (solicitante.split(/\s+/).filter(Boolean).length < 2) {
        return NextResponse.json({ error: 'Ingresa el nombre completo del solicitante externo' }, { status: 400 });
      }
      const rutValidado = validarRut(rutIngresado);
      if (!rutIngresado || !rutValidado.valido) {
        return NextResponse.json({ error: rutValidado.mensaje }, { status: 400 });
      }
      rut = rutValidado.rutLimpio ?? rutIngresado;
      telefono = texto(body?.telefono, 40);
      if (telefono.replace(/\D/g, '').length < 8 || telefono.replace(/\D/g, '').length > 15) {
        return NextResponse.json({ error: 'Ingresa un teléfono válido para el solicitante externo' }, { status: 400 });
      }
      correo = texto(body?.correo, 150).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
        return NextResponse.json({ error: 'Ingresa un correo válido para el solicitante externo' }, { status: 400 });
      }
    } else {
      responsableId = Number(body?.responsable_id);
      if (!Number.isInteger(responsableId) || responsableId <= 0) {
        return NextResponse.json({ error: 'Selecciona un funcionario o responsable interno' }, { status: 400 });
      }
      const responsable = await obtenerResponsableInterno(responsableId, d1);
      if (!responsable || responsable.activo !== 1 || !['profesor', 'encargado_area'].includes(responsable.tipo)) {
        return NextResponse.json({ error: 'El responsable interno no está disponible' }, { status: 400 });
      }
      solicitante = responsable.nombre;
      rut = responsable.rut ?? '';
      telefono = responsable.telefono ?? '';
      correo = responsable.correo ?? '';
    }

    let ticketInput: null | {
      prioridad: (typeof PRIORIDADES)[number];
      titulo: string;
      notas: string;
      items: InsumoEntrada[];
    } = null;
    if (solicitudRaw !== undefined && solicitudRaw !== null) {
      if (!solicitudRaw || typeof solicitudRaw !== 'object' || Array.isArray(solicitudRaw)) {
        return NextResponse.json({ error: 'solicitud_insumos inválida' }, { status: 400 });
      }
      const raw = solicitudRaw as Record<string, unknown>;
      const prioridad = texto(raw.prioridad, 12) as (typeof PRIORIDADES)[number];
      if (!PRIORIDADES.includes(prioridad)) {
        return NextResponse.json({ error: 'Selecciona una prioridad válida para la solicitud de insumos' }, { status: 400 });
      }
      const notasTicket = texto(raw.notas, 600);
      let items: InsumoEntrada[];
      try {
        items = parseInsumos(raw.items, notasTicket);
      } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : 'Artículos inválidos' }, { status: 400 });
      }
      if (d1) {
        for (const item of items) {
          if (item.item_id === null) continue;
          const catalogItem = await d1
            .prepare('SELECT id, nombre FROM inventario_items WHERE id = ? LIMIT 1')
            .bind(item.item_id)
            .first<{ id: number; nombre: string }>();
          if (!catalogItem) {
            return NextResponse.json({ error: `El artículo “${item.item_nombre}” ya no existe en el inventario` }, { status: 409 });
          }
          item.item_nombre = catalogItem.nombre;
        }
      }
      ticketInput = {
        prioridad,
        titulo: texto(raw.titulo, 180) || `Insumos ${espacio.nombre} · ${fecha} ${horaInicio}-${horaFin}`,
        notas: notasTicket,
        items,
      };
    }

    const estado = 'confirmada' as EstadoReservaEspacio;
    const canonicalInput = {
      espacioId,
      fecha,
      horaInicio,
      horaFin,
      solicitanteTipo,
      responsableId,
      solicitante,
      rut,
      telefono,
      correo,
      tipoUso,
      notasActividad,
      ticketInput,
    };
    const solicitudHash = await sha256Hex(JSON.stringify(canonicalInput));

    if (d1) {
      const existing = await d1
        .prepare('SELECT * FROM reservas_espacios WHERE solicitud_id = ? LIMIT 1')
        .bind(solicitudId)
        .first<Record<string, unknown>>();
      if (existing) {
        if (existing.solicitud_hash !== solicitudHash) {
          return NextResponse.json({ error: 'Este identificador ya se usó con otros datos. Inicia una nueva solicitud.' }, { status: 409 });
        }
        const existingTicket = ticketInput
          ? await d1
              .prepare('SELECT * FROM solicitudes_tickets WHERE solicitud_id = ? LIMIT 1')
              .bind(solicitudId)
              .first<TicketRow>()
          : null;
        return responseReserva(existing, existingTicket ?? null, 200);
      }

      if (ticketInput) await ensureTicketsTables(d1);

      try {
        await verificarSolapamientoReserva(
          { espacio_id: espacioId, fecha, hora_inicio: horaInicio, hora_fin: horaFin }
        );
      } catch (error) {
        if (error instanceof ReservaSolapadaError) {
          return NextResponse.json({ error: error.message, conflicto: error.conflicto }, { status: 409 });
        }
        throw error;
      }

      const now = obtenerFechaHoraChile().timestamp;
      const batch: ReturnType<D1Database['prepare']>[] = [];
      batch.push(
        d1
          .prepare(
            `INSERT INTO reservas_espacios (
              espacio_id, fecha, hora_inicio, hora_fin, solicitante, rut, tipo_uso, estado, notas,
              solicitante_tipo, responsable_id, telefono, correo, solicitud_id, solicitud_hash
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(solicitud_id) WHERE solicitud_id IS NOT NULL DO NOTHING`
          )
          .bind(
            espacioId,
            fecha,
            horaInicio,
            horaFin,
            solicitante,
            rut,
            tipoUso,
            estado,
            notasActividad || null,
            solicitanteTipo,
            responsableId,
            telefono,
            correo,
            solicitudId,
            solicitudHash
          )
      );

      if (ticketInput) {
        const folio = folioTicket(obtenerFechaHoraChile().fecha, solicitudId);
        batch.push(
          d1
            .prepare(
              `INSERT INTO solicitudes_tickets (
                folio, solicitud_id, area_destino, prioridad, titulo, reserva_espacio_id,
                espacio_id, espacio_nombre, solicitante_nombre, solicitante_rut,
                fecha_actividad, hora_inicio, hora_fin, estado, observacion_solicitante,
                roles_destino, difundir_calendarios, created_at, updated_at
              )
              SELECT ?, ?, 'inventario', ?, ?, r.id, ?, ?, ?, ?, ?, ?, ?, 'pendiente', ?, 'todos', 0, ?, ?
              FROM reservas_espacios r WHERE r.solicitud_id = ? AND r.solicitud_hash = ?
              ON CONFLICT(solicitud_id) WHERE solicitud_id IS NOT NULL DO NOTHING`
            )
            .bind(
              folio,
              solicitudId,
              ticketInput.prioridad,
              ticketInput.titulo,
              espacioId,
              espacio.nombre,
              solicitante,
              rut,
              fecha,
              horaInicio,
              horaFin,
              ticketInput.notas,
              now,
              now,
              solicitudId,
              solicitudHash
            )
        );

        for (const [index, item] of ticketInput.items.entries()) {
          batch.push(
            d1
              .prepare(
                `INSERT INTO solicitudes_tickets_items (
                  ticket_id, solicitud_linea, item_id, item_nombre, cantidad_solicitada, cantidad_aprobada, observacion_item
                )
                SELECT t.id, ?, ?, ?, ?, NULL, '' FROM solicitudes_tickets t WHERE t.solicitud_id = ?
                ON CONFLICT(solicitud_linea) WHERE solicitud_linea IS NOT NULL DO NOTHING`
              )
              .bind(`${solicitudId}:${index}`, item.item_id, item.item_nombre, item.cantidad_solicitada, solicitudId)
          );
        }

        batch.push(
          d1
            .prepare(
              `INSERT INTO solicitudes_tickets_historial (
                ticket_id, solicitud_id, accion, estado_resultante, usuario_nombre, usuario_rol, mensaje, created_at
              )
              SELECT t.id, ?, 'creado', 'pendiente', ?, ?, ?, ?
              FROM solicitudes_tickets t WHERE t.solicitud_id = ?
              ON CONFLICT(solicitud_id) WHERE solicitud_id IS NOT NULL DO NOTHING`
            )
            .bind(solicitudId, sessionUser.usuario, sessionUser.rol, ticketInput.notas || 'Solicitud creada desde una reserva', now, solicitudId)
        );

        const itemSummary = ticketInput.items.map((item) => `${item.cantidad_solicitada}× ${item.item_nombre}`).join(', ');
        const eventoTitulo = `Solicitud pendiente · ${ticketInput.titulo}`.slice(0, 180);
        const eventoNotas = [
          'Pendiente de confirmación de disponibilidad por Inventario.',
          `Solicitud: ${folio}`,
          `Insumos: ${itemSummary}`,
          ticketInput.notas,
        ]
          .filter(Boolean)
          .join(' | ')
          .slice(0, 500);
        batch.push(
          d1
            .prepare(
              `INSERT INTO calendario_eventos (
                ticket_id, modulo, titulo, responsable_nombre, area_o_recurso, fecha,
                hora_inicio, hora_fin, estado, color, notas, created_at, updated_at
              )
              SELECT t.id, 'inventario', ?, ?, ?, ?, ?, ?, 'programado', 'amber', ?, ?, ?
              FROM solicitudes_tickets t WHERE t.solicitud_id = ?
              ON CONFLICT(ticket_id) WHERE ticket_id IS NOT NULL DO NOTHING`
            )
            .bind(eventoTitulo, solicitante, espacio.nombre, fecha, horaInicio, horaFin, eventoNotas, now, now, solicitudId)
        );
        batch.push(
          d1
            .prepare(
              `UPDATE solicitudes_tickets
               SET calendario_evento_id = (
                 SELECT e.id FROM calendario_eventos e WHERE e.ticket_id = solicitudes_tickets.id LIMIT 1
               ), updated_at = ?
               WHERE solicitud_id = ? AND calendario_evento_id IS NULL`
            )
            .bind(now, solicitudId)
        );
      }

      await d1.batch(batch as Parameters<D1Database['batch']>[0]);
      const created = await d1
        .prepare('SELECT * FROM reservas_espacios WHERE solicitud_id = ? LIMIT 1')
        .bind(solicitudId)
        .first<Record<string, unknown>>();
      if (!created) throw new Error('No se pudo recuperar la reserva creada');
      if (created.solicitud_hash !== solicitudHash) {
        return NextResponse.json({ error: 'Este identificador ya se usó con otros datos. Inicia una nueva solicitud.' }, { status: 409 });
      }
      const createdTicket = ticketInput
        ? await d1
            .prepare('SELECT * FROM solicitudes_tickets WHERE solicitud_id = ? LIMIT 1')
            .bind(solicitudId)
            .first<TicketRow>()
        : null;
      if (createdTicket) {
        const [itemsResult, historialResult] = await Promise.all([
          d1
            .prepare('SELECT * FROM solicitudes_tickets_items WHERE ticket_id = ? ORDER BY id ASC')
            .bind(createdTicket.id)
            .all<TicketItemRow>(),
          d1
            .prepare('SELECT * FROM solicitudes_tickets_historial WHERE ticket_id = ? ORDER BY id ASC')
            .bind(createdTicket.id)
            .all<TicketHistorialRow>(),
        ]);
        createdTicket.items = itemsResult.results ?? [];
        createdTicket.historial = historialResult.results ?? [];
      }
      await registrarAuditoria({
        usuario: sessionUser.usuario,
        rol: sessionUser.rol,
        accion: 'CREAR',
        entidad: 'reservas_espacios',
        detalle: `Reserva #${created.id} en espacio #${espacioId} (${fecha} ${horaInicio}-${horaFin})${createdTicket ? ` con ticket ${createdTicket.folio}` : ''}`,
      });
      return responseReserva(created, createdTicket ?? null);
    }

    return await serializarReservaEnMemoria(async () => {
      const existingMemory = buscarReservaEnMemoriaPorSolicitud(solicitudId);
      if (existingMemory) {
        if (existingMemory.solicitud_hash !== solicitudHash) {
          return NextResponse.json({ error: 'Este identificador ya se usó con otros datos. Inicia una nueva solicitud.' }, { status: 409 });
        }
        const existingTicket = getTicketsMemoryStore().tickets.find((ticket) => ticket.solicitud_id === solicitudId) ?? null;
        return responseReserva(existingMemory as unknown as Record<string, unknown>, existingTicket, 200);
      }

      const store = getTicketsMemoryStore();
      let reservaId: number | null = null;
      let ticketId: number | null = null;
      try {
      const created = await crearReservaEspacio({
        espacio_id: espacioId,
        fecha,
        hora_inicio: horaInicio,
        hora_fin: horaFin,
        solicitante,
        rut,
        solicitante_tipo: solicitanteTipo,
        responsable_id: responsableId,
        telefono,
        correo,
        solicitud_id: solicitudId,
        solicitud_hash: solicitudHash,
        tipo_uso: tipoUso,
        estado,
        notas: notasActividad || null,
      });
      reservaId = created.id;
      let ticket: TicketRow | null = null;
      if (ticketInput) {
        const now = obtenerFechaHoraChile().timestamp;
        ticketId = store.nextTicketId++;
        const folio = folioTicket(hoy, solicitudId);
        const items: TicketItemRow[] = ticketInput.items.map((item) => ({
          id: store.nextItemId++,
          ticket_id: ticketId as number,
          item_id: item.item_id,
          item_nombre: item.item_nombre,
          cantidad_solicitada: item.cantidad_solicitada,
          cantidad_aprobada: null,
          observacion_item: '',
        }));
        const historial: TicketHistorialRow = {
          id: store.nextHistorialId++,
          ticket_id: ticketId,
          accion: 'creado',
          estado_resultante: 'pendiente',
          usuario_nombre: sessionUser.usuario,
          usuario_rol: sessionUser.rol,
          mensaje: ticketInput.notas || 'Solicitud creada desde una reserva',
          created_at: now,
        };
        ticket = {
          id: ticketId,
          folio,
          solicitud_id: solicitudId,
          area_destino: 'inventario',
          prioridad: ticketInput.prioridad,
          titulo: ticketInput.titulo,
          reserva_espacio_id: created.id,
          espacio_id: espacioId,
          espacio_nombre: espacio.nombre,
          solicitante_nombre: solicitante,
          solicitante_rut: rut,
          fecha_actividad: fecha,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
          estado: 'pendiente',
          observacion_solicitante: ticketInput.notas,
          observacion_respuesta: '',
          respondido_por: '',
          calendario_evento_id: null,
          roles_destino: 'todos',
          difundir_calendarios: 0,
          ticket_referencia_id: null,
          ticket_referencia_folio: '',
          created_at: now,
          updated_at: now,
          items,
          historial: [historial],
        };
        store.tickets.push(ticket);
        const itemSummary = items.map((item) => `${item.cantidad_solicitada}× ${item.item_nombre}`).join(', ');
        const event = registrarEventoTicketEnMemoria({
          ticket_id: ticketId,
          modulo: 'inventario',
          titulo: `Solicitud pendiente · ${ticketInput.titulo}`.slice(0, 180),
          responsable_nombre: solicitante,
          area_o_recurso: espacio.nombre,
          fecha,
          hora_inicio: horaInicio,
          hora_fin: horaFin,
          estado: 'programado',
          color: 'amber',
          notas: [
            'Pendiente de confirmación de disponibilidad por Inventario.',
            `Solicitud: ${folio}`,
            `Insumos: ${itemSummary}`,
            ticketInput.notas,
          ].filter(Boolean).join(' | ').slice(0, 500),
        });
        ticket.calendario_evento_id = event.id;
      }
      await registrarAuditoria({
        usuario: sessionUser.usuario,
        rol: sessionUser.rol,
        accion: 'CREAR',
        entidad: 'reservas_espacios',
        detalle: `Reserva #${created.id} en espacio #${espacioId} (${fecha} ${horaInicio}-${horaFin})${ticket ? ` con ticket ${ticket.folio}` : ''}`,
      });
      return responseReserva(created as unknown as Record<string, unknown>, ticket);
      } catch (error) {
        if (ticketId !== null) {
          eliminarEventoTicketEnMemoria(ticketId);
          store.tickets = store.tickets.filter((ticket) => ticket.id !== ticketId);
        }
        if (reservaId !== null) eliminarReservaEnMemoria(reservaId);
        throw error;
      }
    });
  } catch (error) {
    if (error instanceof ReservaSolapadaError) {
      return NextResponse.json({ error: error.message, conflicto: error.conflicto }, { status: 409 });
    }
    const errorMessage = error instanceof Error ? error.message : '';
    if (errorMessage.includes('RESERVA_SOLAPADA')) {
      return NextResponse.json({ error: 'Conflicto de horario: el espacio ya está reservado en ese bloque.' }, { status: 409 });
    }
    console.error(error);
    return NextResponse.json({ error: 'No se pudo completar la reserva y su solicitud asociada' }, { status: 500 });
  }
}
