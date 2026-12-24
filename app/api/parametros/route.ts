import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { actualizarParametros, listarParametros } from '@/lib/parametros';

const ALLOWED_KEYS = [
  'capacidad_maxima',
  'hora_apertura',
  'hora_cierre',
  'duracion_turno_min',
] as const;

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol === 'usuario') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador o digitador' },
        { status: 403 }
      );
    }

    const allParametros = await listarParametros();
    const parametros =
      sessionUser.rol === 'administrador'
        ? allParametros
        : allParametros.filter((p) => {
            const clave = p.clave.toLowerCase();
            return !clave.includes('correo') && !clave.includes('email');
          });
    const valores: Record<string, string> = {};
    for (const p of parametros) {
      valores[p.clave] = p.valor;
    }

    return NextResponse.json(
      { success: true, parametros, valores },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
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
    const source: Record<string, unknown> =
      body && typeof body.parametros === 'object' && body.parametros !== null && !Array.isArray(body.parametros)
        ? body.parametros
        : body && typeof body === 'object'
        ? body
        : {};

    const updates: Record<string, string> = {};

    for (const key of ALLOWED_KEYS) {
      if (source[key] === undefined) continue;
      const rawVal = String(source[key]).trim();

      if (key === 'capacidad_maxima') {
        const num = Number(rawVal);
        if (!Number.isInteger(num) || num < 1 || num > 500) {
          return NextResponse.json(
            { error: 'capacidad_maxima debe ser un número entero entre 1 y 500' },
            { status: 400 }
          );
        }
        updates[key] = String(num);
      } else if (key === 'duracion_turno_min') {
        const num = Number(rawVal);
        if (!Number.isInteger(num) || num < 15 || num > 240) {
          return NextResponse.json(
            { error: 'duracion_turno_min debe ser un número entero entre 15 y 240' },
            { status: 400 }
          );
        }
        updates[key] = String(num);
      } else if (key === 'hora_apertura' || key === 'hora_cierre') {
        if (!TIME_RE.test(rawVal)) {
          return NextResponse.json(
            { error: `${key} debe tener formato HH:MM (ej: 07:00)` },
            { status: 400 }
          );
        }
        updates[key] = rawVal;
      }
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: 'No se proporcionaron parámetros válidos para actualizar' },
        { status: 400 }
      );
    }

    const parametros = await actualizarParametros(updates);
    const valores: Record<string, string> = {};
    for (const p of parametros) {
      valores[p.clave] = p.valor;
    }

    return NextResponse.json(
      {
        success: true,
        parametros,
        valores,
        message: 'Parámetros actualizados correctamente',
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
