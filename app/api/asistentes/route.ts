import { NextRequest, NextResponse } from 'next/server';

// GET /api/asistentes?fecha=YYYY-MM-DD&hora=HH:00
// Obtener asistencias presentes en un turno específico (tabla en tiempo real)
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fecha = searchParams.get('fecha');
    const hora = searchParams.get('hora');

    // TODO: Verificar auth
    // TODO: Buscar en DB asistencias para fecha + hora
    // TODO: Retornar lista de alumnos en ese turno

    return NextResponse.json(
      {
        asistencias: [],
        turno: { fecha, hora, presente: 0, maximo: 25 },
        message: 'GET /api/asistentes (TODO: conectar DB)',
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

// POST /api/asistentes
// Registrar alumno nuevo + entrada a sala
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { rut, nombre, edad, fecha, horaInicio } = body;

    if (!rut || !nombre || !edad || !fecha || !horaInicio) {
      return NextResponse.json(
        { error: 'RUT, nombre, edad, fecha y hora requeridos' },
        { status: 400 }
      );
    }

    // TODO: Verificar auth
    // TODO: Crear alumno en DB (si no existe)
    // TODO: Crear asistencia en DB
    // TODO: Verificar cupos (max 25)
    // TODO: Retornar alumno + turno

    return NextResponse.json(
      {
        success: true,
        alumno: { id: 1, rut, nombre, edad },
        asistencia: { id: 1, estado: 'presente', entrada: new Date().toISOString() },
        message: 'Alumno registrado (TODO: conectar DB)',
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
