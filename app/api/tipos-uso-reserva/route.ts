import { NextRequest, NextResponse } from 'next/server';
import { ConflictError, ValidationError, requireSession, withApi } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { crearTipoUsoReserva, listarTiposUsoReserva } from '@/lib/espacios';

export const GET = withApi(async (req: NextRequest) => {
  const user = await requireSession(req);
  await apiRateLimiter(user.usuario);
  const tipos = await listarTiposUsoReserva();
  return NextResponse.json({ success: true, tipos }, { status: 200 });
});

export const POST = withApi(async (req: NextRequest) => {
  const user = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(user.usuario);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const nombre = typeof body.nombre === 'string' ? body.nombre : '';
  if (nombre.trim().length < 3 || nombre.trim().length > 60) {
    throw new ValidationError('El tipo de uso debe tener entre 3 y 60 caracteres');
  }
  try {
    const tipo = await crearTipoUsoReserva(nombre);
    return NextResponse.json({ success: true, tipo }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message.includes('UNIQUE')) {
      throw new ConflictError('Ya existe un tipo de uso con ese nombre');
    }
    throw error;
  }
});
