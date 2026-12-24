import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi } from '@/lib/api-errors';

export const GET = withApi(async (req: NextRequest) => {
  await requireSession(req);

  try {
    const { searchParams } = new URL(req.url);
    const asistenteId = searchParams.get('asistenteId');
    const fecha = searchParams.get('fecha');

    // TODO: Verificar JWT
    // TODO: Obtener reservas con filtros opcionales

    return NextResponse.json(
      {
        reservas: [],
        filters: { asistenteId, fecha },
        message: 'GET /api/reservas (TODO: implementar DB)',
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
});

export const POST = withApi(async (req: NextRequest) => {
  await requireSession(req);

  try {
    const body = await req.json();
    const { asistenteId, fecha, hora, duracion, descripcion } = body;

    if (!asistenteId || !fecha || !hora) {
      return NextResponse.json(
        { error: 'AistenteId, fecha y hora requeridos' },
        { status: 400 }
      );
    }

    // TODO: Verificar JWT
    // TODO: Insertar reserva en DB

    return NextResponse.json(
      {
        reserva: {
          id: 1,
          asistenteId,
          fecha,
          hora,
          duracion: duracion || 60,
          descripcion,
          estado: 'pendiente',
        },
        message: 'Reserva creada (TODO: implementar DB)',
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
});
