import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/espacios';
import {
  abrirTurnoLaboral,
  crearPendienteTurno,
  listarTurnosLaborales,
  PRIORIDADES_OPERATIVAS,
  type PrioridadOperativa,
} from '@/lib/plan-maestro';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const fecha = req.nextUrl.searchParams.get('fecha')?.trim() || undefined;
    const estado = req.nextUrl.searchParams.get('estado')?.trim() || undefined;
    if (fecha && !DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }

    const turnos = await listarTurnosLaborales({ fecha, estado });
    return NextResponse.json({ success: true, turnos }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador o digitador' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const tipo = typeof body?.tipo === 'string' ? body.tipo.trim() : 'turno';

    // Agregar pendiente a un turno existente
    if (tipo === 'pendiente' || body?.turno_laboral_id !== undefined) {
      const turno_laboral_id = Number(body?.turno_laboral_id);
      const descripcion =
        typeof body?.descripcion === 'string' ? body.descripcion.trim() : '';
      const rawPrioridad =
        typeof body?.prioridad === 'string' && body.prioridad.trim()
          ? body.prioridad.trim()
          : 'media';
      const espacio_id =
        body?.espacio_id !== undefined && body?.espacio_id !== null && body?.espacio_id !== ''
          ? Number(body.espacio_id)
          : null;

      if (!Number.isInteger(turno_laboral_id) || turno_laboral_id <= 0) {
        return NextResponse.json(
          { error: 'turno_laboral_id inválido' },
          { status: 400 }
        );
      }
      if (!descripcion || descripcion.length > 500) {
        return NextResponse.json(
          { error: 'descripcion es obligatoria (máximo 500 caracteres)' },
          { status: 400 }
        );
      }
      if (!PRIORIDADES_OPERATIVAS.includes(rawPrioridad as PrioridadOperativa)) {
        return NextResponse.json(
          { error: 'prioridad inválida (use baja, media, alta o critica)' },
          { status: 400 }
        );
      }
      if (espacio_id !== null && (!Number.isInteger(espacio_id) || espacio_id <= 0)) {
        return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
      }

      const pendiente = await crearPendienteTurno({
        turno_laboral_id,
        espacio_id,
        descripcion,
        prioridad: rawPrioridad as PrioridadOperativa,
        creado_por: sessionUser.nombre || sessionUser.usuario,
      });

      await registrarAuditoria({
        usuario: sessionUser.usuario,
        rol: sessionUser.rol,
        accion: 'CREAR_PENDIENTE',
        entidad: 'pendientes_turno',
        detalle: `Pendiente #${pendiente.id} en turno laboral #${turno_laboral_id}: ${descripcion.slice(0, 120)}`,
      });

      return NextResponse.json(
        { success: true, pendiente, message: 'Pendiente registrado correctamente' },
        { status: 201 }
      );
    }

    // Abrir un nuevo turno laboral
    const fecha =
      typeof body?.fecha === 'string' && body.fecha.trim()
        ? body.fecha.trim()
        : undefined;
    const hora_apertura =
      typeof body?.hora_apertura === 'string' && body.hora_apertura.trim()
        ? body.hora_apertura.trim()
        : undefined;
    const trabajador_saliente =
      typeof body?.trabajador_saliente === 'string' && body.trabajador_saliente.trim()
        ? body.trabajador_saliente.trim()
        : sessionUser.nombre || sessionUser.usuario;
    const trabajador_entrante =
      typeof body?.trabajador_entrante === 'string' && body.trabajador_entrante.trim()
        ? body.trabajador_entrante.trim()
        : null;
    const observaciones =
      typeof body?.observaciones === 'string' && body.observaciones.trim()
        ? body.observaciones.trim()
        : null;

    if (fecha && !DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }
    if (hora_apertura && !TIME_RE.test(hora_apertura)) {
      return NextResponse.json(
        { error: 'hora_apertura debe tener formato HH:mm' },
        { status: 400 }
      );
    }

    const turno = await abrirTurnoLaboral({
      fecha,
      trabajador_saliente,
      trabajador_entrante,
      hora_apertura,
      observaciones,
    });

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ABRIR_TURNO',
      entidad: 'turnos_laborales',
      detalle: `Turno laboral #${turno.id} abierto (${turno.fecha} ${turno.hora_apertura}) por ${turno.trabajador_saliente}`,
    });

    return NextResponse.json(
      { success: true, turno, message: 'Turno laboral abierto correctamente' },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
