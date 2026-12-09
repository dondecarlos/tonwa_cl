import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  actualizarDiaEspecial,
  eliminarDiaEspecial,
  JORNADAS_DIA_ESPECIAL,
  TIPOS_DIA_ESPECIAL,
  type JornadaDiaEspecial,
  type TipoDiaEspecial,
} from '@/lib/dias-especiales';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const updates: {
      fecha?: string;
      tipo?: TipoDiaEspecial;
      jornada?: JornadaDiaEspecial;
      motivo?: string;
    } = {};

    if (body?.fecha !== undefined) {
      const fecha = typeof body.fecha === 'string' ? body.fecha.trim() : '';
      if (!DATE_RE.test(fecha)) {
        return NextResponse.json(
          { error: 'fecha debe tener formato YYYY-MM-DD' },
          { status: 400 }
        );
      }
      updates.fecha = fecha;
    }

    if (body?.tipo !== undefined) {
      const tipo = typeof body.tipo === 'string' ? body.tipo.trim() : '';
      if (!TIPOS_DIA_ESPECIAL.includes(tipo as TipoDiaEspecial)) {
        return NextResponse.json(
          { error: 'tipo inválido (use mantenimiento, cerrado, feriado o actividad)' },
          { status: 400 }
        );
      }
      updates.tipo = tipo as TipoDiaEspecial;
    }

    if (body?.jornada !== undefined) {
      const jornada = typeof body.jornada === 'string' ? body.jornada.trim() : '';
      if (!JORNADAS_DIA_ESPECIAL.includes(jornada as JornadaDiaEspecial)) {
        return NextResponse.json(
          { error: 'jornada inválida (use dia_completo, manana o tarde)' },
          { status: 400 }
        );
      }
      updates.jornada = jornada as JornadaDiaEspecial;
    }

    if (body?.motivo !== undefined) {
      const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';
      if (!motivo || motivo.length > 250) {
        return NextResponse.json(
          { error: 'motivo es obligatorio (máximo 250 caracteres)' },
          { status: 400 }
        );
      }
      updates.motivo = motivo;
    }

    const updated = await actualizarDiaEspecial(id, updates);
    if (!updated) {
      return NextResponse.json(
        { error: 'Día especial no encontrado' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        diaEspecial: updated,
        message: 'Día especial actualizado correctamente',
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
  context: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const deleted = await eliminarDiaEspecial(id);
    if (!deleted) {
      return NextResponse.json(
        { error: 'Día especial no encontrado' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, message: 'Día especial eliminado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
