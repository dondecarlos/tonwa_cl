import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  crearTipoEspacioPersonalizado,
  listarTiposEspacioPersonalizados,
  registrarAuditoria,
} from '@/lib/espacios';

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const tipos = await listarTiposEspacioPersonalizados();
    return NextResponse.json({ success: true, tipos }, { status: 200 });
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
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const nombre = typeof body?.nombre === 'string' ? body.nombre.trim() : '';
    if (nombre.length < 2 || nombre.length > 60) {
      return NextResponse.json(
        { error: 'El nombre debe tener entre 2 y 60 caracteres' },
        { status: 400 }
      );
    }

    const tipo = await crearTipoEspacioPersonalizado(nombre);
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'tipos_espacio',
      detalle: `Tipo de espacio #${tipo.id} "${tipo.nombre}" creado`,
    });
    return NextResponse.json({ success: true, tipo }, { status: 201 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE')) {
      return NextResponse.json({ error: 'Ya existe un tipo con ese nombre' }, { status: 409 });
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
