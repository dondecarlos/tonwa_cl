import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  actualizarReservaEspacio,
  cancelarReservaEspacio,
  ESTADOS_RESERVA_ESPACIO,
  registrarAuditoria,
  ReservaSolapadaError,
  type EstadoReservaEspacio,
} from '@/lib/espacios';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const updates: {
      espacio_id?: number;
      fecha?: string;
      hora_inicio?: string;
      hora_fin?: string;
      solicitante?: string;
      rut?: string | null;
      tipo_uso?: string;
      estado?: EstadoReservaEspacio;
      notas?: string | null;
    } = {};

    if (body?.espacio_id !== undefined) {
      const eid = Number(body.espacio_id);
      if (!Number.isInteger(eid) || eid <= 0) {
        return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
      }
      updates.espacio_id = eid;
    }
    if (body?.fecha !== undefined) {
      const fecha = typeof body.fecha === 'string' ? body.fecha.trim() : '';
      if (!DATE_RE.test(fecha)) {
        return NextResponse.json({ error: 'fecha debe tener formato YYYY-MM-DD' }, { status: 400 });
      }
      updates.fecha = fecha;
    }
    if (body?.hora_inicio !== undefined) {
      const h = typeof body.hora_inicio === 'string' ? body.hora_inicio.trim() : '';
      if (!TIME_RE.test(h)) {
        return NextResponse.json({ error: 'hora_inicio debe tener formato HH:mm' }, { status: 400 });
      }
      updates.hora_inicio = h;
    }
    if (body?.hora_fin !== undefined) {
      const h = typeof body.hora_fin === 'string' ? body.hora_fin.trim() : '';
      if (!TIME_RE.test(h)) {
        return NextResponse.json({ error: 'hora_fin debe tener formato HH:mm' }, { status: 400 });
      }
      updates.hora_fin = h;
    }
    if (body?.solicitante !== undefined) {
      const s = typeof body.solicitante === 'string' ? body.solicitante.trim() : '';
      if (!s || s.length > 150) {
        return NextResponse.json({ error: 'solicitante inválido' }, { status: 400 });
      }
      updates.solicitante = s;
    }
    if (body?.rut !== undefined) {
      updates.rut = typeof body.rut === 'string' ? body.rut.trim() || null : null;
    }
    if (body?.tipo_uso !== undefined) {
      const tu = typeof body.tipo_uso === 'string' ? body.tipo_uso.trim() : '';
      if (tu) updates.tipo_uso = tu;
    }
    if (body?.estado !== undefined) {
      const est = typeof body.estado === 'string' ? body.estado.trim() : '';
      if (!ESTADOS_RESERVA_ESPACIO.includes(est as EstadoReservaEspacio)) {
        return NextResponse.json(
          { error: 'estado inválido (use confirmada, pendiente o cancelada)' },
          { status: 400 }
        );
      }
      updates.estado = est as EstadoReservaEspacio;
    }
    if (body?.notas !== undefined) {
      updates.notas = typeof body.notas === 'string' ? body.notas.trim() || null : null;
    }

    const updated = await actualizarReservaEspacio(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Reserva no encontrada' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR',
      entidad: 'reservas_espacios',
      detalle: `Reserva #${updated.id} (${updated.solicitante}, estado: ${updated.estado}) actualizada`,
    });

    return NextResponse.json(
      { success: true, reserva: updated, message: 'Reserva actualizada correctamente' },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof ReservaSolapadaError) {
      return NextResponse.json(
        { error: error.message, conflicto: error.conflicto },
        { status: 409 }
      );
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const cancelled = await cancelarReservaEspacio(id);
    if (!cancelled) {
      return NextResponse.json({ error: 'Reserva no encontrada' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CANCELAR',
      entidad: 'reservas_espacios',
      detalle: `Reserva #${cancelled.id} en ${cancelled.espacio_nombre ?? `espacio #${cancelled.espacio_id}`} (${cancelled.fecha} ${cancelled.hora_inicio}-${cancelled.hora_fin}, solicitante: "${cancelled.solicitante}") cancelada`,
    });

    return NextResponse.json(
      { success: true, reserva: cancelled, message: 'Reserva cancelada correctamente' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

function parseLlaveFlag(
  value: unknown,
  field: string
): { ok: true; value: 0 | 1 } | { ok: false; error: string } {
  if (typeof value === 'boolean') return { ok: true, value: value ? 1 : 0 };
  if (value === 1 || value === '1' || value === 'true') return { ok: true, value: 1 };
  if (value === 0 || value === '0' || value === 'false') return { ok: true, value: 0 };
  return { ok: false, error: `${field} debe ser booleano o 0/1` };
}

function parseLlaveTexto(
  value: unknown,
  field: string,
  maxLen: number
): { ok: true; value: string } | { ok: false; error: string } {
  if (value === null) return { ok: true, value: '' };
  if (typeof value !== 'string') {
    return { ok: false, error: `${field} debe ser texto` };
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    return { ok: false, error: `${field} supera el máximo de ${maxLen} caracteres` };
  }
  return { ok: true, value: trimmed };
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: {
      llaves_entregadas?: number;
      hora_entrega_llaves?: string;
      obs_inicio?: string;
      llaves_devueltas?: number;
      hora_devolucion_llaves?: string;
      obs_fin?: string;
    } = {};

    const flagFields = ['llaves_entregadas', 'llaves_devueltas'] as const;
    for (const field of flagFields) {
      if (body[field] === undefined) continue;
      const parsed = parseLlaveFlag(body[field], field);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      updates[field] = parsed.value;
    }

    const textFields: Array<{
      key: 'hora_entrega_llaves' | 'obs_inicio' | 'hora_devolucion_llaves' | 'obs_fin';
      maxLen: number;
    }> = [
      { key: 'hora_entrega_llaves', maxLen: 50 },
      { key: 'obs_inicio', maxLen: 1000 },
      { key: 'hora_devolucion_llaves', maxLen: 50 },
      { key: 'obs_fin', maxLen: 1000 },
    ];
    for (const { key, maxLen } of textFields) {
      if (body[key] === undefined) continue;
      const parsed = parseLlaveTexto(body[key], key, maxLen);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }
      updates[key] = parsed.value;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'Debe proporcionar al menos un campo de llaves u observaciones' },
        { status: 400 }
      );
    }

    const updated = await actualizarReservaEspacio(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Reserva no encontrada' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR_LLAVES',
      entidad: 'reservas_espacios',
      detalle: `Reserva #${updated.id} (${updated.solicitante}): llaves_entregadas=${updated.llaves_entregadas} (${updated.hora_entrega_llaves || '-'}), llaves_devueltas=${updated.llaves_devueltas} (${updated.hora_devolucion_llaves || '-'})`,
    });

    return NextResponse.json(
      {
        success: true,
        reserva: updated,
        message: 'Control de llaves actualizado correctamente',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
