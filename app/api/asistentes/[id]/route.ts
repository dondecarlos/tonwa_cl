import { NextRequest, NextResponse } from 'next/server';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const body = await req.json();
    const { nombre, edad, estado, notas } = body;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    return NextResponse.json(
      {
        success: true,
        asistencia: { id: parseInt(id), nombre, edad, estado, notas },
        message: 'Asistencia actualizada (TODO: conectar DB)',
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Asistencia eliminada (TODO: conectar DB)',
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
