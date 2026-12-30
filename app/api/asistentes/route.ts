import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { validarRut } from '@/lib/rut';
import { obtenerFechaChileHoy } from '@/lib/chile-time';
import { accesoBloqueadoPorSemaforo } from '@/lib/semaforo-acceso';
import { listarEspacios, obtenerEspacioPorId } from '@/lib/espacios';
import {
  actualizarAsistencia,
  buscarAlumnoPorRut,
  crearAlumno,
  registrarAsistencia,
  obtenerAsistenciasPorTurno,
  resolverTurnoActualChile,
  finalizarAsistenciasVencidasChile,
} from '@/lib/db-local';

function minutosDesdeHHMM(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((v) => Number(v));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

// GET /api/asistentes
// Obtener asistencias del turno actual (o especificado en ?turno=HH:MM y opcional ?espacioId=)
export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    await finalizarAsistenciasVencidasChile(obtenerFechaChileHoy());

    const { searchParams } = new URL(req.url);
    const turnoParam = searchParams.get('turno');
    const horaInicioSolicitada =
      turnoParam && /^\d{2}:\d{2}$/.test(turnoParam) ? turnoParam : null;

    const espacioIdParam = searchParams.get('espacioId');
    let espacioIdFiltro: number | null = null;
    if (espacioIdParam !== null && espacioIdParam.trim() !== '') {
      const parsedEspacioId = Number(espacioIdParam);
      if (!Number.isInteger(parsedEspacioId) || parsedEspacioId <= 0) {
        return NextResponse.json({ error: 'espacioId inválido' }, { status: 400 });
      }
      espacioIdFiltro = parsedEspacioId;
    }

    const evaluacion = await resolverTurnoActualChile(horaInicioSolicitada);

    if (horaInicioSolicitada && !evaluacion.turnoSolicitadoPermitido) {
      return NextResponse.json(
        {
          error:
            evaluacion.siguienteTurno?.horaInicio === horaInicioSolicitada
              ? `El siguiente turno estará disponible desde las ${evaluacion.siguienteTurno.habilitadoDesde}.`
              : evaluacion.siguienteTurno
                ? `Solo puedes seleccionar el siguiente turno (${evaluacion.siguienteTurno.horaInicio}) para registrar por adelantado.`
                : 'No hay otro turno disponible hoy.',
        },
        { status: 409 }
      );
    }

    if (evaluacion.sinTurnosDisponibles || !evaluacion.turno) {
      return NextResponse.json(
        {
          success: true,
          sinTurnosDisponibles: true,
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
    const espacioFiltroObj =
      espacioIdFiltro !== null ? await obtenerEspacioPorId(espacioIdFiltro) : null;
    const capacidadEfectiva =
      espacioFiltroObj && espacioFiltroObj.capacidad_default > 0
        ? espacioFiltroObj.capacidad_default
        : turno.capacidadMax;
    const asistencias = await obtenerAsistenciasPorTurno(turno.id, espacioIdFiltro);
    const presentes = asistencias.filter((a) => a.estado === 'presente').length;
    const estadoTurno =
      turno.estado === 'cerrado'
        ? 'cerrado'
        : presentes >= capacidadEfectiva
          ? 'lleno'
          : 'abierto';

    return NextResponse.json(
      {
        success: true,
        sinTurnosDisponibles: false,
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
          maximo: capacidadEfectiva,
          estado: estadoTurno,
          horaLimiteIngreso: evaluacion.horaLimiteIngreso,
          ingresoCerrado: evaluacion.ingresoCerrado,
          siguienteTurno: evaluacion.siguienteTurno,
          siguienteTurnoDisponible: evaluacion.siguienteTurnoDisponible,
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

    await finalizarAsistenciasVencidasChile(obtenerFechaChileHoy());

    const body = await req.json();
    const { rut, nombre, edad, sexo, turno: horaInicio, espacio_id, espacio_nombre } = body ?? {};

    if (!rut || typeof rut !== 'string') {
      return NextResponse.json({ error: 'RUT requerido' }, { status: 400 });
    }

    let espacioIdNormalizado: number | null = null;
    if (espacio_id !== undefined && espacio_id !== null && espacio_id !== '') {
      const parsedEspacioId = Number(espacio_id);
      if (!Number.isInteger(parsedEspacioId) || parsedEspacioId <= 0) {
        return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
      }
      espacioIdNormalizado = parsedEspacioId;
    }
    let espacioNombreNormalizado =
      typeof espacio_nombre === 'string' ? espacio_nombre.trim() : '';

    const espacioSolicitado = espacioIdNormalizado !== null
      ? await obtenerEspacioPorId(espacioIdNormalizado)
      : espacioNombreNormalizado
        ? (await listarEspacios()).find(
            (item) => item.nombre.localeCompare(espacioNombreNormalizado, 'es', { sensitivity: 'base' }) === 0
          ) ?? null
        : null;
    if (
      ((espacioIdNormalizado !== null || espacioNombreNormalizado) && !espacioSolicitado) ||
      (espacioSolicitado && (espacioSolicitado.activo !== 1 || espacioSolicitado.estado_operativo !== 'operativo'))
    ) {
      const estado = !espacioSolicitado
          ? 'ya no existe'
          : espacioSolicitado.activo !== 1
            ? 'está inactivo'
            : espacioSolicitado.estado_operativo === 'en_mantenimiento'
              ? 'está en mantenimiento'
              : 'está fuera de servicio';
      const motivo = espacioSolicitado?.motivo_estado.trim();
      return NextResponse.json(
        {
          error: `${espacioSolicitado?.nombre ?? 'La sala seleccionada'} ${estado} y no acepta ingresos.${motivo ? ` Motivo: ${motivo}` : ''}`,
        },
        { status: 409 }
      );
    }

    if (espacioSolicitado) {
      espacioIdNormalizado = espacioSolicitado.id;
      espacioNombreNormalizado = espacioSolicitado.nombre;
    }

    const validacion = validarRut(rut);
    if (!validacion.valido || !validacion.rutLimpio) {
      return NextResponse.json({ error: validacion.mensaje }, { status: 400 });
    }

    const rutLimpio = validacion.rutLimpio;
    const horaInicioSolicitada =
      typeof horaInicio === 'string' && /^\d{2}:\d{2}$/.test(horaInicio) ? horaInicio : null;
    const evaluacion = await resolverTurnoActualChile(horaInicioSolicitada);

    if (!evaluacion.turnoSolicitadoPermitido) {
      return NextResponse.json(
        {
          error:
            evaluacion.siguienteTurno?.horaInicio === horaInicioSolicitada
              ? `El siguiente turno estará disponible desde las ${evaluacion.siguienteTurno.habilitadoDesde}.`
              : evaluacion.siguienteTurno
                ? `Solo puedes seleccionar el siguiente turno (${evaluacion.siguienteTurno.horaInicio}) para registrar por adelantado.`
                : 'No hay otro turno disponible hoy.',
        },
        { status: 409 }
      );
    }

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
          error: `El ingreso para el turno ${turno.horaInicio}–${turno.horaFin} cerró a las ${evaluacion.horaLimiteIngreso} (15 minutos después del inicio del turno).`,
        },
        { status: 409 }
      );
    }

    // Cargar asistencias del turno (todas las salas) para validar capacidad y doble presencia
    const capacidadEfectiva =
      espacioSolicitado && espacioSolicitado.capacidad_default > 0
        ? espacioSolicitado.capacidad_default
        : turno.capacidadMax;
    const asistenciasTurno = await obtenerAsistenciasPorTurno(turno.id);
    const presentesActuales =
      espacioIdNormalizado !== null
        ? asistenciasTurno.filter(
            (a) => a.estado === 'presente' && a.espacio_id === espacioIdNormalizado
          ).length
        : asistenciasTurno.filter((a) => a.estado === 'presente').length;

    if (presentesActuales >= capacidadEfectiva) {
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

      let sexoNormalizado: 'H' | 'M' | null = null;
      if (sexo !== undefined && sexo !== null && sexo !== '') {
        if (sexo !== 'H' && sexo !== 'M') {
          return NextResponse.json(
            { error: "sexo inválido. Valores permitidos: 'H', 'M' o null" },
            { status: 400 }
          );
        }
        sexoNormalizado = sexo;
      }

      alumno = await crearAlumno(rutLimpio, nombre.trim(), edadNum, sexoNormalizado);
    }

    // Semáforo rojo (suspendido): el alumno no puede ingresar mientras la suspensión esté vigente.
    if (accesoBloqueadoPorSemaforo(alumno, evaluacion.fechaChile)) {
      return NextResponse.json(
        {
          error: `${alumno.nombre} está suspendido y no puede acceder a la sala${
            alumno.suspendidoHasta ? ` hasta el ${alumno.suspendidoHasta}` : ''
          }.`,
        },
        { status: 403 }
      );
    }

    // Evitar doble presencia simultánea en el mismo turno vigente (sin salida registrada)
    // Regla operativa: si faltan <= 15 min para el fin del turno (inicio de la siguiente clase)
    // y el alumno cambia a OTRA sala, se cierra automáticamente su sala anterior y se permite el ingreso.
    const turnoVigente =
      turno.fecha === evaluacion.fechaChile &&
      turno.horaFin > evaluacion.horaActualChile;
    const asistenciaActiva = turnoVigente
      ? asistenciasTurno.find(
          (a) =>
            a.alumnoId === alumno!.id &&
            a.estado === 'presente' &&
            (!a.salida || a.salida.trim() === '')
        )
      : undefined;
    if (asistenciaActiva) {
      const existingSpace =
        asistenciaActiva.espacio_nombre?.trim() ||
        (asistenciaActiva.espacio_id
          ? `espacio #${asistenciaActiva.espacio_id}`
          : 'Sala de Máquinas');
      const mismaSala =
        espacioIdNormalizado !== null &&
        asistenciaActiva.espacio_id !== null &&
        asistenciaActiva.espacio_id === espacioIdNormalizado;
      const minutosRestantesTurno =
        minutosDesdeHHMM(turno.horaFin) - minutosDesdeHHMM(evaluacion.horaActualChile);

      if (!mismaSala && minutosRestantesTurno >= 0 && minutosRestantesTurno <= 15) {
        await actualizarAsistencia(asistenciaActiva.id, {
          salida: evaluacion.horaActualChile,
        });
      } else if (mismaSala) {
        return NextResponse.json(
          {
            error: `El alumno ya está presente en ${existingSpace}.`,
          },
          { status: 409 }
        );
      } else {
        const faltanParaVentana = Math.max(1, minutosRestantesTurno - 15);
        return NextResponse.json(
          {
            error: `El alumno ya está presente en ${existingSpace}. Podrá inscribirse en otra sala desde 15 minutos antes del siguiente turno (en ${faltanParaVentana} min) o registrando salida.`,
          },
          { status: 409 }
        );
      }
    }

    // Registrar asistencia
    const asistencia = await registrarAsistencia(
      alumno.id,
      turno.id,
      new Date().toISOString(),
      {
        espacio_id: espacioIdNormalizado,
        espacio_nombre: espacioNombreNormalizado,
      }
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
          maximo: capacidadEfectiva,
          estado: nuevoPresente >= capacidadEfectiva ? 'lleno' : 'abierto',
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
