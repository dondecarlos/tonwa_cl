import { NextRequest, NextResponse } from 'next/server';
import { withApi, requireSession, ValidationError } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarEntrada, registrarSalida, listarAsistencia, obtenerStats } from '@/lib/asistencia';

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);

  const { searchParams } = new URL(req.url);
  const espacio_id = searchParams.get('espacio_id') || undefined;

  const registros = await listarAsistencia(espacio_id || undefined);
  const stats = await obtenerStats();

  return NextResponse.json(
    {
      success: true,
      registros,
      stats,
    },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);

  const body = await req.json();
  const { accion, espacio_id, persona_nombre, rut } = body;

  if (accion === 'entrada') {
    if (!espacio_id || !persona_nombre || !rut) {
      throw new ValidationError('Faltan campos: espacio_id, persona_nombre, rut');
    }
    const registro = await registrarEntrada({ espacio_id, persona_nombre, rut });
    return NextResponse.json({ success: true, registro }, { status: 201 });
  } else if (accion === 'salida') {
    if (!body.id) {
      throw new ValidationError('Falta id para registrar salida');
    }
    const registro = await registrarSalida(body.id);
    return NextResponse.json({ success: true, registro }, { status: 200 });
  } else {
    throw new ValidationError('accion inválida: "entrada" o "salida"');
  }
});
