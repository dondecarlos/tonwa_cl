import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  actualizarTipoEspacioPersonalizado,
  eliminarTipoEspacioPersonalizado,
  registrarAuditoria,
} from '@/lib/espacios';

function parsePositiveIntId(rawId: string): number | null {
  if (!/^\d+$/.test(rawId)) return null;
  const id = Number(rawId);
  return Number.isInteger(id) && id > 0 ? id : null;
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
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const id = parsePositiveIntId(rawId);
    if (!id) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: 'Cuerpo JSON inválido' }, { status: 400 });
    }

    const nombre = typeof body?.nombre === 'string' ? body.nombre.trim() : '';
    if (nombre.length < 2 || nombre.length > 60) {
      return NextResponse.json(
        { error: 'El nombre debe tener entre 2 y 60 caracteres' },
        { status: 400 }
      );
    }

    const tipo = await actualizarTipoEspacioPersonalizado(id, nombre);
    if (!tipo) {
      return NextResponse.json({ error: 'Tipo de espacio no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR',
      entidad: 'tipos_espacio',
      detalle: `Tipo de espacio #${tipo.id} renombrado a "${tipo.nombre}"`,
    });

    return NextResponse.json({ success: true, tipo }, { status: 200 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Ya existe un tipo con ese nombre' }, { status: 409 });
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
    const id = parsePositiveIntId(rawId);
    if (!id) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const deleted = await eliminarTipoEspacioPersonalizado(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Tipo de espacio no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'tipos_espacio',
      detalle: `Tipo de espacio #${id} eliminado`,
    });

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('EN_USO')) {
      return NextResponse.json(
        { error: msg.replace(/^EN_USO:\s*/, '') },
        { status: 409 }
      );
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
