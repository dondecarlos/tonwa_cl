import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { obtenerMonitoreoDiario } from '@/lib/plan-maestro';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const rawFecha = req.nextUrl.searchParams.get('fecha')?.trim() || undefined;
    if (rawFecha && !DATE_RE.test(rawFecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }

    const data = await obtenerMonitoreoDiario(rawFecha);
    return NextResponse.json({ success: true, ...data }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
