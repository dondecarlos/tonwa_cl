import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/espacios';
import { actualizarTurnoLaboral } from '@/lib/plan-maestro';

const ACCIONES_VALIDAS = ['entregar', 'recibir', 'cerrar', 'resolver_pendiente'] as const;
type AccionTurno = (typeof ACCIONES_VALIDAS)[number];

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const rawAccion =
      typeof body?.accion === 'string' && body.accion.trim()
        ? body.accion.trim()
        : undefined;

    if (rawAccion && !ACCIONES_VALIDAS.includes(rawAccion as AccionTurno)) {
      return NextResponse.json(
        { error: 'accion inválida (use entregar, recibir, cerrar o resolver_pendiente)' },
        { status: 400 }
      );
    }

    const pendiente_id =
      body?.pendiente_id !== undefined ? Number(body.pendiente_id) : undefined;
    if (rawAccion === 'resolver_pendiente' && (!Number.isInteger(pendiente_id) || (pendiente_id ?? 0) <= 0)) {
      return NextResponse.json(
        { error: 'pendiente_id es obligatorio para resolver_pendiente' },
        { status: 400 }
      );
    }

    const trabajador_entrante =
      body?.trabajador_entrante !== undefined
        ? typeof body.trabajador_entrante === 'string'
          ? body.trabajador_entrante.trim() || null
          : null
        : rawAccion === 'recibir'
          ? sessionUser.nombre || sessionUser.usuario
          : undefined;

    const observaciones =
      body?.observaciones !== undefined
        ? typeof body.observaciones === 'string'
          ? body.observaciones.trim() || null
          : null
        : undefined;

    const result = await actualizarTurnoLaboral(id, {
      accion: rawAccion as AccionTurno | undefined,
      trabajador_entrante,
      observaciones,
      pendiente_id,
      resuelto_por: sessionUser.nombre || sessionUser.usuario,
    });

    if (!result.turno) {
      return NextResponse.json({ error: 'Turno laboral no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: (rawAccion || 'ACTUALIZAR').toUpperCase(),
      entidad: rawAccion === 'resolver_pendiente' ? 'pendientes_turno' : 'turnos_laborales',
      detalle:
        rawAccion === 'resolver_pendiente'
          ? `Pendiente #${pendiente_id} resuelto en turno laboral #${id}`
          : `Turno laboral #${id} actualizado (estado: ${result.turno.estado})`,
    });

    return NextResponse.json(
      {
        success: true,
        turno: result.turno,
        pendiente: result.pendiente ?? undefined,
        message: 'Turno laboral actualizado correctamente',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
