import { NextRequest, NextResponse } from 'next/server';
import { validarRut, formatearRut } from '@/lib/rut';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { rut } = body;

    if (!rut) {
      return NextResponse.json({ error: 'RUT requerido' }, { status: 400 });
    }

    const validacion = validarRut(rut);

    if (!validacion.valido) {
      return NextResponse.json(
        { valido: false, mensaje: validacion.mensaje },
        { status: 400 }
      );
    }

    // TODO: Buscar en DB si alumno existe
    // Por ahora retornar mock
    const rutFormateado = formatearRut(validacion.rutLimpio!);

    return NextResponse.json(
      {
        valido: true,
        rutFormateado,
        existente: false, // Cambiar cuando conectar DB
        alumno: null,
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
