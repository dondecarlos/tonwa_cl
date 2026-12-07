import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  try {
    // TODO: Verificar JWT
    // TODO: Obtener asistentes del usuario

    return NextResponse.json(
      {
        asistentes: [],
        message: 'GET /api/asistentes (TODO: implementar DB)',
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { nombre, email, telefono } = body;

    if (!nombre || !email) {
      return NextResponse.json(
        { error: 'Nombre y email requeridos' },
        { status: 400 }
      );
    }

    // TODO: Verificar JWT
    // TODO: Insertar asistente en DB

    return NextResponse.json(
      {
        asistente: { id: 1, nombre, email, telefono, estado: 'activo' },
        message: 'Asistente creado (TODO: implementar DB)',
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
