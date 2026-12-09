import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { validarRut } from '@/lib/rut';
import {
  buscarAlumnoPorRut,
  crearAlumno,
  registrarAsistencia,
  obtenerAsistenciasPorTurno,
  resolverTurnoActualChile,
  contarPresentesEnTurno,
} from '@/lib/db-local';

// GET /api/asistentes
// Obtener asistencias del turno actual (o especificado en ?turno=HH:MM)
export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const turnoParam = searchParams.get('turno');
    const horaInicioSolicitada =
      turnoParam && /^\d{2}:\d{2}$/.test(turnoParam) ? turnoParam : null;

    const evaluacion = await resolverTurnoActualChile(horaInicioSolicitada);

    if (evaluacion.sinTurnosDisponibles || !evaluacion.turno) {
      return NextResponse.json(
        {
          success: true,
          sinTurnosDisponibles: true,
          cierreAnticipadoMin: evaluacion.cierreAnticipadoMin,
          horaLimiteIngreso: null,
          ingresoCerrado: true,
          horaActualChile: evaluacion.horaActualChile,
          fechaChile: evaluacion.fechaChile,
          turno: null,
          asistencias: [],
        },
        { status: 200 }
      );
    }

    const { turno } = evaluacion;
    const asistencias = await obtenerAsistenciasPorTurno(turno.id);
    const presentes = asistencias.filter((a) => a.estado === 'presente').length;
    const estadoTurno =
      turno.estado === 'cerrado'
        ? 'cerrado'
        : presentes >= turno.capacidadMax
          ? 'lleno'
          : 'abierto';

    return NextResponse.json(
      {
        success: true,
        sinTurnosDisponibles: false,
        cierreAnticipadoMin: evaluacion.cierreAnticipadoMin,
        horaLimiteIngreso: evaluacion.horaLimiteIngreso,
        ingresoCerrado: evaluacion.ingresoCerrado,
        horaActualChile: evaluacion.horaActualChile,
        fechaChile: evaluacion.fechaChile,
        turno: {
          id: turno.id,
          fecha: turno.fecha,
          horaInicio: turno.horaInicio,
          horaFin: turno.horaFin,
          presente: presentes,
          maximo: turno.capacidadMax,
          estado: estadoTurno,
          cierreAnticipadoMin: evaluacion.cierreAnticipadoMin,
          horaLimiteIngreso: evaluacion.horaLimiteIngreso,
          ingresoCerrado: evaluacion.ingresoCerrado,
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
// Registrar entrada a sala (creando alumno si no existe)
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'digitador' && sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol digitador o administrador' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { rut, nombre, edad, turno: horaInicio } = body ?? {};

    if (!rut || typeof rut !== 'string') {
      return NextResponse.json({ error: 'RUT requerido' }, { status: 400 });
    }

    const validacion = validarRut(rut);
    if (!validacion.valido || !validacion.rutLimpio) {
      return NextResponse.json({ error: validacion.mensaje }, { status: 400 });
    }

    const rutLimpio = validacion.rutLimpio;
    const horaInicioSolicitada =
      typeof horaInicio === 'string' && /^\d{2}:\d{2}$/.test(horaInicio) ? horaInicio : null;
    const evaluacion = await resolverTurnoActualChile(horaInicioSolicitada);

    if (evaluacion.sinTurnosDisponibles || !evaluacion.turno) {
      return NextResponse.json(
        { error: 'La jornada ha finalizado. No hay turnos disponibles para hoy.' },
        { status: 409 }
      );
    }

    const { turno } = evaluacion;

    if (turno.estado === 'cerrado') {
      return NextResponse.json(
        { error: `El turno ${turno.horaInicio}–${turno.horaFin} ya se encuentra cerrado.` },
        { status: 409 }
      );
    }

    if (evaluacion.ingresoCerrado) {
      return NextResponse.json(
        {
          error: `El ingreso para el turno ${turno.horaInicio}–${turno.horaFin} cerró a las ${evaluacion.horaLimiteIngreso} (${evaluacion.cierreAnticipadoMin} minutos antes del fin de turno).`,
        },
        { status: 409 }
      );
    }

    // Verificar capacidad máxima (25 presentes por turno)
    const presentesActuales = await contarPresentesEnTurno(turno.id);
    if (presentesActuales >= turno.capacidadMax) {
      return NextResponse.json(
        { error: 'Cupos llenos para este turno' },
        { status: 409 }
      );
    }

    // Buscar o crear alumno
    let alumno = await buscarAlumnoPorRut(rutLimpio);
    if (!alumno) {
      if (!nombre || typeof nombre !== 'string' || !nombre.trim()) {
        return NextResponse.json(
          { error: 'Nombre requerido para alumno nuevo' },
          { status: 400 }
        );
      }

      const edadNum = Number(edad);
      if (!Number.isInteger(edadNum) || edadNum <= 15 || edadNum > 120) {
        return NextResponse.json(
          { error: 'Edad inválida (debe ser mayor a 15 años)' },
          { status: 400 }
        );
      }

      alumno = await crearAlumno(rutLimpio, nombre.trim(), edadNum);
    }

    // Evitar duplicado activo en el mismo turno
    const asistenciasTurno = await obtenerAsistenciasPorTurno(turno.id);
    const yaPresente = asistenciasTurno.some(
      (a) => a.alumnoId === alumno!.id && a.estado === 'presente'
    );
    if (yaPresente) {
      return NextResponse.json(
        { error: 'El alumno ya se encuentra registrado en este turno' },
        { status: 409 }
      );
    }

    // Registrar asistencia
    const asistencia = await registrarAsistencia(
      alumno.id,
      turno.id,
      new Date().toISOString()
    );

    const nuevoPresente = presentesActuales + 1;

    return NextResponse.json(
      {
        success: true,
        alumno,
        asistencia,
        turno: {
          id: turno.id,
          fecha: turno.fecha,
          horaInicio: turno.horaInicio,
          horaFin: turno.horaFin,
          presente: nuevoPresente,
          maximo: turno.capacidadMax,
          estado: nuevoPresente >= turno.capacidadMax ? 'lleno' : 'abierto',
        },
        message: 'Alumno registrado correctamente',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
