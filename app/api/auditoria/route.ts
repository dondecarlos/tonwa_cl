import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { listarAuditoria } from '@/lib/espacios';

export async function GET(req: NextRequest) {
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

    const rawLimit = req.nextUrl.searchParams.get('limit');
    const limit = rawLimit ? parseInt(rawLimit, 10) : 100;
    const registros = await listarAuditoria(Number.isNaN(limit) ? 100 : limit);

    return NextResponse.json({ success: true, registros }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
