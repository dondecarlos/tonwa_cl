import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi } from '@/lib/api-errors';
import { listarAlumnos } from '@/lib/db-local';

export const GET = withApi(async (req: NextRequest) => {
  await requireSession(req, ['administrador', 'digitador']);

  try {
    const { searchParams } = new URL(req.url);
    const estado = searchParams.get('estado') || undefined;
    const q = searchParams.get('q') || undefined;

    const alumnos = await listarAlumnos(estado, q);
    return NextResponse.json({ success: true, alumnos }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
});
