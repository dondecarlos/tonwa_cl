import { NextRequest, NextResponse } from 'next/server';
import { eliminarAsistencia } from '@/lib/db-local';

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;

    if (!id) {
      return NextResponse.json({ error: 'ID requerido' }, { status: 400 });
    }

    // TODO: Implementar update en DB
    return NextResponse.json(
      {
        success: true,
        message: 'Funcionalidad en desarrollo',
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

    const deleted = eliminarAsistencia(parseInt(id, 10));

    if (!deleted) {
      return NextResponse.json({ error: 'Asistencia no encontrada' }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Alumno eliminado de la sala',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
