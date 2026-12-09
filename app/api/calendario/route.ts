import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  crearHorario,
  listarHorarios,
  registrarAuditoria,
} from '@/lib/espacios';

const TIME_RE = /^\d{2}:\d{2}$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const rawEspacioId = req.nextUrl.searchParams.get('espacioId');
    const rawDia = req.nextUrl.searchParams.get('diaSemana');
    const espacioId = rawEspacioId ? parseInt(rawEspacioId, 10) : undefined;
    const diaSemana = rawDia ? parseInt(rawDia, 10) : undefined;

    const horarios = await listarHorarios({
      espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : undefined,
      diaSemana: diaSemana && !Number.isNaN(diaSemana) ? diaSemana : undefined,
    });

    return NextResponse.json({ success: true, horarios }, { status: 200 });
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
    const espacio_id = Number(body?.espacio_id);
    const profesor_nombre =
      typeof body?.profesor_nombre === 'string' ? body.profesor_nombre.trim() : '';
    const dia_semana = Number(body?.dia_semana);
    const hora_inicio =
      typeof body?.hora_inicio === 'string' ? body.hora_inicio.trim() : '';
    const hora_fin = typeof body?.hora_fin === 'string' ? body.hora_fin.trim() : '';
    const capacidad_clase =
      body?.capacidad_clase !== undefined ? Number(body.capacidad_clase) : 25;
    const activo = body?.activo !== undefined ? (body.activo ? 1 : 0) : 1;

    if (!Number.isInteger(espacio_id) || espacio_id <= 0) {
      return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
    }
    if (!profesor_nombre || profesor_nombre.length > 120) {
      return NextResponse.json(
        { error: 'profesor_nombre es obligatorio (máximo 120 caracteres)' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(dia_semana) || dia_semana < 1 || dia_semana > 7) {
      return NextResponse.json(
        { error: 'dia_semana debe ser un entero entre 1 y 7' },
        { status: 400 }
      );
    }
    if (!TIME_RE.test(hora_inicio) || !TIME_RE.test(hora_fin) || hora_inicio >= hora_fin) {
      return NextResponse.json(
        { error: 'hora_inicio y hora_fin deben tener formato HH:mm con inicio < fin' },
        { status: 400 }
      );
    }
    if (!Number.isInteger(capacidad_clase) || capacidad_clase < 1 || capacidad_clase > 500) {
      return NextResponse.json(
        { error: 'capacidad_clase debe ser un entero entre 1 y 500' },
        { status: 400 }
      );
    }

    const created = await crearHorario({
      espacio_id,
      profesor_nombre,
      dia_semana,
      hora_inicio,
      hora_fin,
      capacidad_clase,
      activo,
    });

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'calendario',
      detalle: `Horario #${created.id}: ${created.profesor_nombre} (espacio #${created.espacio_id}, día ${created.dia_semana}, ${created.hora_inicio}-${created.hora_fin})`,
    });

    return NextResponse.json(
      { success: true, horario: created, message: 'Horario registrado correctamente' },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
