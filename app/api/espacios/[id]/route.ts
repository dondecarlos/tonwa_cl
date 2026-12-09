import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  actualizarEspacio,
  eliminarEspacio,
  registrarAuditoria,
  TIPOS_ESPACIO,
  type TipoEspacio,
} from '@/lib/espacios';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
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
      nombre?: string;
      tipo?: TipoEspacio;
      capacidad_default?: number;
      activo?: number;
    } = {};

    if (body?.nombre !== undefined) {
      const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
      if (!nombre || nombre.length > 120) {
        return NextResponse.json(
          { error: 'nombre es obligatorio (máximo 120 caracteres)' },
          { status: 400 }
        );
      }
      updates.nombre = nombre;
    }

    if (body?.tipo !== undefined) {
      const tipo = typeof body.tipo === 'string' ? body.tipo.trim() : '';
      if (!TIPOS_ESPACIO.includes(tipo as TipoEspacio)) {
        return NextResponse.json(
          { error: 'tipo inválido (use gimnasio, sala_maquinas, cancha_voleibol u otro)' },
          { status: 400 }
        );
      }
      updates.tipo = tipo as TipoEspacio;
    }

    if (body?.capacidad_default !== undefined) {
      const cap = Number(body.capacidad_default);
      if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
        return NextResponse.json(
          { error: 'capacidad_default debe ser un entero entre 1 y 500' },
          { status: 400 }
        );
      }
      updates.capacidad_default = cap;
    }

    if (body?.activo !== undefined) {
      updates.activo = body.activo ? 1 : 0;
    }

    const updated = await actualizarEspacio(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Espacio no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR',
      entidad: 'espacios',
      detalle: `Espacio #${updated.id} "${updated.nombre}" actualizado`,
    });

    return NextResponse.json(
      { success: true, espacio: updated, message: 'Espacio actualizado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE')) {
      return NextResponse.json(
        { error: 'Ya existe un espacio con ese nombre' },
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
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const deleted = await eliminarEspacio(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Espacio no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'espacios',
      detalle: `Espacio #${id} eliminado`,
    });

    return NextResponse.json(
      { success: true, message: 'Espacio eliminado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
