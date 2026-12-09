import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { actualizarAsistencia, eliminarAsistencia } from '@/lib/db-local';

const ESTADOS_VALIDOS = new Set(['presente', 'ausente', 'retirado', 'cancelado']);

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const asistenciaId = parseInt(id, 10);

    if (!id || Number.isNaN(asistenciaId) || asistenciaId <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const { entrada, salida, notas, estado, nombre, edad } = body ?? {};

    if (estado !== undefined && !ESTADOS_VALIDOS.has(estado)) {
      return NextResponse.json(
        { error: 'Estado inválido. Valores permitidos: presente, ausente, retirado, cancelado' },
        { status: 400 }
      );
    }

    let nombreTrimmed: string | undefined;
    if (nombre !== undefined) {
      if (typeof nombre !== 'string' || !nombre.trim()) {
        return NextResponse.json(
          { error: 'Nombre inválido. Debe ser un texto no vacío' },
          { status: 400 }
        );
      }
      nombreTrimmed = nombre.trim();
    }

    let edadNum: number | undefined;
    if (edad !== undefined) {
      const parsedEdad =
        typeof edad === 'number'
          ? edad
          : typeof edad === 'string' && edad.trim() !== ''
          ? Number(edad)
          : NaN;
      if (!Number.isInteger(parsedEdad) || parsedEdad <= 15 || parsedEdad > 120) {
        return NextResponse.json(
          { error: 'Edad inválida (debe ser un entero mayor a 15 años)' },
          { status: 400 }
        );
      }
      edadNum = parsedEdad;
    }

    const payload: {
      entrada?: string | null;
      salida?: string | null;
      notas?: string | null;
      estado?: string;
      nombre?: string;
      edad?: number;
    } = {};

    if (entrada !== undefined) payload.entrada = entrada || null;
    if (salida !== undefined) payload.salida = salida || null;
    if (notas !== undefined) payload.notas = typeof notas === 'string' ? notas.trim() || null : null;
    if (estado !== undefined) payload.estado = estado;
    if (nombreTrimmed !== undefined) payload.nombre = nombreTrimmed;
    if (edadNum !== undefined) payload.edad = edadNum;

    if (Object.keys(payload).length === 0) {
      return NextResponse.json(
        { error: 'Debe proporcionar al menos un campo para actualizar (nombre, edad, entrada, salida, notas, estado)' },
        { status: 400 }
      );
    }

    const actualizada = await actualizarAsistencia(asistenciaId, payload);

    if (!actualizada) {
      return NextResponse.json({ error: 'Asistencia no encontrada' }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        asistencia: actualizada,
        message: 'Asistencia actualizada correctamente',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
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

    const { id } = await params;
    const asistenciaId = parseInt(id, 10);

    if (!id || Number.isNaN(asistenciaId) || asistenciaId <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const deleted = await eliminarAsistencia(asistenciaId);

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
