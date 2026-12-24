import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi } from '@/lib/api-errors';
import { validarRut, formatearRut } from '@/lib/rut';
import { buscarAlumnoPorRut } from '@/lib/db-local';

export const POST = withApi(async (req: NextRequest) => {
  await requireSession(req, ['administrador', 'digitador']);

  try {
    const body = await req.json();
    const { rut } = body ?? {};

    if (!rut || typeof rut !== 'string') {
      return NextResponse.json(
        { valid: false, valido: false, message: 'RUT requerido', mensaje: 'RUT requerido' },
        { status: 400 }
      );
    }

    const validacion = validarRut(rut);

    if (!validacion.valido || !validacion.rutLimpio) {
      return NextResponse.json(
        {
          valid: false,
          valido: false,
          message: validacion.mensaje,
          mensaje: validacion.mensaje,
        },
        { status: 400 }
      );
    }

    const rutFormateado = formatearRut(validacion.rutLimpio);
    const alumno = await buscarAlumnoPorRut(validacion.rutLimpio);

    return NextResponse.json(
      {
        valid: true,
        valido: true,
        message: 'RUT válido',
        mensaje: 'RUT válido',
        rutLimpio: validacion.rutLimpio,
        rutFormateado,
        existente: Boolean(alumno),
        alumno,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
});
