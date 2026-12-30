import { NextRequest, NextResponse } from 'next/server';
import { withApi, requireSession, ValidationError } from '@/lib/api-errors';
import { registrarEntrada, registrarSalida, listarAsistencia, obtenerStats } from '@/lib/asistencia';
import { buscarAlumnoPorRut } from '@/lib/db-local';
import { obtenerFechaChileHoy } from '@/lib/chile-time';
import { accesoBloqueadoPorSemaforo } from '@/lib/semaforo-acceso';

export const GET = withApi(async (req: NextRequest) => {
  await requireSession(req, ['administrador', 'digitador']);

  const { searchParams } = new URL(req.url);
  const espacio_id = searchParams.get('espacio_id') || undefined;

  const registros = await listarAsistencia(espacio_id || undefined);
  const stats = await obtenerStats();

  return NextResponse.json(
    {
      success: true,
      registros,
      stats,
    },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  await requireSession(req, ['administrador', 'digitador']);

  const body = await req.json();
  const { accion, espacio_id, persona_nombre, rut } = body;

  if (accion === 'entrada') {
    if (!espacio_id || !persona_nombre || !rut) {
      throw new ValidationError('Faltan campos: espacio_id, persona_nombre, rut');
    }
    const alumno = await buscarAlumnoPorRut(rut);
    if (alumno && accesoBloqueadoPorSemaforo(alumno, obtenerFechaChileHoy())) {
      return NextResponse.json(
        { error: `${alumno.nombre} está suspendido y no puede acceder a la sala.` },
        { status: 403 }
      );
    }
    const registro = await registrarEntrada({ espacio_id, persona_nombre, rut });
    return NextResponse.json({ success: true, registro }, { status: 201 });
  } else if (accion === 'salida') {
    if (!body.id) {
      throw new ValidationError('Falta id para registrar salida');
    }
    const registro = await registrarSalida(body.id);
    return NextResponse.json({ success: true, registro }, { status: 200 });
  } else {
    throw new ValidationError('accion inválida: "entrada" o "salida"');
  }
});
