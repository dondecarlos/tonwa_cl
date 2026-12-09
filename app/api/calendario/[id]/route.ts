import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  actualizarHorario,
  eliminarHorario,
  HorarioInvalidoError,
  HorarioSolapadoError,
  registrarAuditoria,
} from '@/lib/espacios';

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const HALF_HOUR_RE = /^([01]\d|2[0-3]):(00|30)$/;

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
      profesor_nombre?: string;
      dia_semana?: number;
      hora_inicio?: string;
      hora_fin?: string;
      capacidad_clase?: number;
      activo?: number;
    } = {};

    if (body?.espacio_id !== undefined) {
      const eid = Number(body.espacio_id);
      if (!Number.isInteger(eid) || eid <= 0) {
        return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
      }
      updates.espacio_id = eid;
    }
    if (body?.profesor_nombre !== undefined) {
      const nombre = typeof body.profesor_nombre === 'string' ? body.profesor_nombre.trim() : '';
      if (!nombre || nombre.length > 120) {
        return NextResponse.json(
          { error: 'profesor_nombre es obligatorio (máximo 120 caracteres)' },
          { status: 400 }
        );
      }
      updates.profesor_nombre = nombre;
    }
    if (body?.dia_semana !== undefined) {
      const dia = Number(body.dia_semana);
      if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
        return NextResponse.json(
          { error: 'dia_semana debe ser un entero entre 1 y 7' },
          { status: 400 }
        );
      }
      updates.dia_semana = dia;
    }
    if (body?.hora_inicio !== undefined) {
      const h = typeof body.hora_inicio === 'string' ? body.hora_inicio.trim() : '';
      if (!TIME_RE.test(h)) {
        return NextResponse.json({ error: 'hora_inicio debe tener formato HH:mm' }, { status: 400 });
      }
      if (!HALF_HOUR_RE.test(h)) {
        return NextResponse.json(
          { error: 'Los horarios solo permiten bloques de 30 minutos o 1 hora (:00 o :30)' },
          { status: 400 }
        );
      }
      updates.hora_inicio = h;
    }
    if (body?.hora_fin !== undefined) {
      const h = typeof body.hora_fin === 'string' ? body.hora_fin.trim() : '';
      if (!TIME_RE.test(h)) {
        return NextResponse.json({ error: 'hora_fin debe tener formato HH:mm' }, { status: 400 });
      }
      if (!HALF_HOUR_RE.test(h)) {
        return NextResponse.json(
          { error: 'Los horarios solo permiten bloques de 30 minutos o 1 hora (:00 o :30)' },
          { status: 400 }
        );
      }
      updates.hora_fin = h;
    }
    if (body?.capacidad_clase !== undefined) {
      const cap = Number(body.capacidad_clase);
      if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
        return NextResponse.json(
          { error: 'capacidad_clase debe ser un entero entre 1 y 500' },
          { status: 400 }
        );
      }
      updates.capacidad_clase = cap;
    }
    if (body?.activo !== undefined) {
      updates.activo = body.activo ? 1 : 0;
    }

    const updated = await actualizarHorario(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Horario no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR',
      entidad: 'calendario',
      detalle: `Horario #${updated.id} (${updated.profesor_nombre}) actualizado`,
    });

    return NextResponse.json(
      { success: true, horario: updated, message: 'Horario actualizado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof HorarioSolapadoError) {
      return NextResponse.json(
        { error: error.message, conflicto: error.conflicto },
        { status: 409 }
      );
    }
    if (error instanceof HorarioInvalidoError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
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

    const deleted = await eliminarHorario(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Horario no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'calendario',
      detalle: `Horario #${id} eliminado`,
    });

    return NextResponse.json(
      { success: true, message: 'Horario eliminado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    if (error instanceof HorarioSolapadoError) {
      return NextResponse.json(
        { error: error.message, conflicto: error.conflicto },
        { status: 409 }
      );
    }
    if (error instanceof HorarioInvalidoError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
