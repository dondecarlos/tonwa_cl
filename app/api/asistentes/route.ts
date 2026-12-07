import { NextRequest, NextResponse } from 'next/server';
import { buscarAlumnoPorRut, crearAlumno, registrarAsistencia, obtenerAsistenciasPorTurno, obtenerTurnoActual } from '@/lib/db-local';

// GET /api/asistentes
// Obtener asistencias presentes en turno actual
export async function GET(req: NextRequest) {
  try {
    const turno = obtenerTurnoActual();

    if (!turno) {
      return NextResponse.json(
        { error: 'No hay turno activo para hoy' },
        { status: 404 }
      );
    }

    const asistencias = obtenerAsistenciasPorTurno(turno.id);

    return NextResponse.json(
      {
        success: true,
        turno: {
          id: turno.id,
          fecha: turno.fecha,
          horaInicio: turno.horaInicio,
          horaFin: turno.horaFin,
          presente: asistencias.length,
          maximo: turno.capacidadMax,
          estado: asistencias.length >= turno.capacidadMax ? 'lleno' : 'abierto',
        },
        asistencias,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

// POST /api/asistentes
// Registrar alumno nuevo + entrada a sala
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { rut, nombre, edad } = body;

    if (!rut || !nombre || !edad) {
      return NextResponse.json(
        { error: 'RUT, nombre y edad requeridos' },
        { status: 400 }
      );
    }

    const turno = obtenerTurnoActual();

    if (!turno) {
      return NextResponse.json(
        { error: 'No hay turno activo para hoy' },
        { status: 404 }
      );
    }

    // Verificar cupos
    if (turno.capacidadActual >= turno.capacidadMax) {
      return NextResponse.json(
        { error: 'Cupos llenos para este turno' },
        { status: 409 }
      );
    }

    // Buscar o crear alumno
    let alumno = buscarAlumnoPorRut(rut);
    if (!alumno) {
      alumno = crearAlumno(rut, nombre, parseInt(edad as string, 10));
    }

    // Registrar asistencia
    const asistencia = registrarAsistencia(alumno.id, turno.id, new Date().toISOString());

    return NextResponse.json(
      {
        success: true,
        alumno,
        asistencia,
        message: 'Alumno registrado correctamente',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
