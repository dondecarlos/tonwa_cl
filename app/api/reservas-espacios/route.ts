import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  crearReservaEspacio,
  ESTADOS_RESERVA_ESPACIO,
  listarReservasEspacios,
  registrarAuditoria,
  ReservaSolapadaError,
  type EstadoReservaEspacio,
} from '@/lib/espacios';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const rawEspacioId = req.nextUrl.searchParams.get('espacioId');
    const fecha = req.nextUrl.searchParams.get('fecha') || undefined;
    const estado = req.nextUrl.searchParams.get('estado') || undefined;
    const espacioId = rawEspacioId ? parseInt(rawEspacioId, 10) : undefined;

    const reservas = await listarReservasEspacios({
      espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : undefined,
      fecha,
      estado,
    });

    return NextResponse.json({ success: true, reservas }, { status: 200 });
  } catch (error) {
    if (error instanceof ReservaSolapadaError) {
      return NextResponse.json(
        { error: error.message, conflicto: error.conflicto },
        { status: 409 }
      );
    }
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

    const body = await req.json();
    const espacio_id = Number(body?.espacio_id);
    const fecha = typeof body?.fecha === 'string' ? body.fecha.trim() : '';
    const hora_inicio =
      typeof body?.hora_inicio === 'string' ? body.hora_inicio.trim() : '';
    const hora_fin = typeof body?.hora_fin === 'string' ? body.hora_fin.trim() : '';
    const solicitante =
      typeof body?.solicitante === 'string' ? body.solicitante.trim() : '';
    const rut = typeof body?.rut === 'string' ? body.rut.trim() || null : null;
    const tipo_uso =
      typeof body?.tipo_uso === 'string' && body.tipo_uso.trim()
        ? body.tipo_uso.trim()
        : 'entrenamiento';
    const rawEstado =
      typeof body?.estado === 'string' && body.estado.trim()
        ? body.estado.trim()
        : 'confirmada';
    const notas = typeof body?.notas === 'string' ? body.notas.trim() || null : null;

    if (!Number.isInteger(espacio_id) || espacio_id <= 0) {
      return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
    }
    if (!DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }
    if (!TIME_RE.test(hora_inicio) || !TIME_RE.test(hora_fin) || hora_inicio >= hora_fin) {
      return NextResponse.json(
        { error: 'hora_inicio y hora_fin deben tener formato HH:mm con inicio < fin' },
        { status: 400 }
      );
    }
    if (!solicitante || solicitante.length > 150) {
      return NextResponse.json(
        { error: 'solicitante es obligatorio (máximo 150 caracteres)' },
        { status: 400 }
      );
    }
    if (!ESTADOS_RESERVA_ESPACIO.includes(rawEstado as EstadoReservaEspacio)) {
      return NextResponse.json(
        { error: 'estado inválido (use confirmada, pendiente o cancelada)' },
        { status: 400 }
      );
    }

    const created = await crearReservaEspacio({
      espacio_id,
      fecha,
      hora_inicio,
      hora_fin,
      solicitante,
      rut,
      tipo_uso,
      estado: rawEstado as EstadoReservaEspacio,
      notas,
    });

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'reservas_espacios',
      detalle: `Reserva #${created.id} en espacio #${created.espacio_id} (${created.fecha} ${created.hora_inicio}-${created.hora_fin}) para "${created.solicitante}"`,
    });

    return NextResponse.json(
      { success: true, reserva: created, message: 'Reserva de espacio creada correctamente' },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ReservaSolapadaError) {
      return NextResponse.json(
        { error: error.message, conflicto: error.conflicto },
        { status: 409 }
      );
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
