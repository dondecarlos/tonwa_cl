import { NextRequest, NextResponse } from 'next/server';
import { limpiarRut } from '@/lib/rut';
import { buscarAlumnoPorRut } from '@/lib/db-local';

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ rut: string }> }
) {
  try {
    const { rut } = await params;
    const rutLimpio = limpiarRut(decodeURIComponent(rut));
    const alumno = await buscarAlumnoPorRut(rutLimpio);

    if (!alumno) {
      return NextResponse.json({ error: 'Alumno no encontrado' }, { status: 404 });
    }

    return NextResponse.json({ success: true, alumno }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
