import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  crearDiaEspecial,
  JORNADAS_DIA_ESPECIAL,
  listarDiasEspeciales,
  obtenerDiaEspecialHoy,
  TIPOS_DIA_ESPECIAL,
  type JornadaDiaEspecial,
  type TipoDiaEspecial,
} from '@/lib/dias-especiales';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const fecha = req.nextUrl.searchParams.get('fecha') || undefined;
    const diasEspeciales = await listarDiasEspeciales();
    const hoy = await obtenerDiaEspecialHoy(fecha);

    return NextResponse.json(
      { success: true, diasEspeciales, hoy },
      { status: 200 }
    );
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
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const body = await req.json();
    const fecha = typeof body?.fecha === 'string' ? body.fecha.trim() : '';
    const tipo = typeof body?.tipo === 'string' ? body.tipo.trim() : '';
    const rawJornada = body?.jornada;
    const motivo = typeof body?.motivo === 'string' ? body.motivo.trim() : '';

    if (!DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }

    if (!TIPOS_DIA_ESPECIAL.includes(tipo as TipoDiaEspecial)) {
      return NextResponse.json(
        { error: 'tipo inválido (use mantenimiento, cerrado, feriado o actividad)' },
        { status: 400 }
      );
    }

    let jornada: JornadaDiaEspecial = 'dia_completo';
    if (rawJornada !== undefined && rawJornada !== null && rawJornada !== '') {
      if (
        typeof rawJornada !== 'string' ||
        !JORNADAS_DIA_ESPECIAL.includes(rawJornada.trim() as JornadaDiaEspecial)
      ) {
        return NextResponse.json(
          { error: 'jornada inválida (use dia_completo, manana o tarde)' },
          { status: 400 }
        );
      }
      jornada = rawJornada.trim() as JornadaDiaEspecial;
    }

    if (!motivo || motivo.length > 250) {
      return NextResponse.json(
        { error: 'motivo es obligatorio (máximo 250 caracteres)' },
        { status: 400 }
      );
    }

    const created = await crearDiaEspecial({
      fecha,
      tipo: tipo as TipoDiaEspecial,
      jornada,
      motivo,
    });

    return NextResponse.json(
      {
        success: true,
        diaEspecial: created,
        message: 'Día especial registrado correctamente',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
