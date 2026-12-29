import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync, schema } from '@/lib/db';
import {
  ensureAlumnosSemaforoColumns,
  ensureAlumnosSexoColumn,
  ensureAsistenciasEspacioColumns,
  normalizarNivelAlerta,
  normalizarSexo,
} from '@/lib/db-local';
import { limpiarRut } from '@/lib/rut';

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

function parsePageSize(raw: string | null): number {
  if (!raw) return 10;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 10;
  return Math.min(50, Math.max(1, parsed));
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ rut: string }> }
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

    const { rut } = await params;
    let decodedRut: string;
    try {
      decodedRut = decodeURIComponent(rut);
    } catch {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    const rutLimpio = limpiarRut(decodedRut);
    if (!rutLimpio) {
      return NextResponse.json({ error: 'RUT inválido' }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const page = parsePositiveInt(searchParams.get('page'), 1);
    const pageSize = parsePageSize(searchParams.get('pageSize'));

    const db = await getDbAsync();
    await Promise.all([
      ensureAlumnosSexoColumn(db),
      ensureAlumnosSemaforoColumns(db),
      ensureAsistenciasEspacioColumns(db),
    ]);

    const alumnoRows = await db
      .select({
        id: schema.alumnos.id,
        rut: schema.alumnos.rut,
        nombre: schema.alumnos.nombre,
        edad: schema.alumnos.edad,
        sexo: schema.alumnos.sexo,
        estado: schema.alumnos.estado,
        nivelAlerta: schema.alumnos.nivelAlerta,
        suspendidoHasta: schema.alumnos.suspendidoHasta,
        observaciones: schema.alumnos.observaciones,
      })
      .from(schema.alumnos)
      .where(eq(schema.alumnos.rut, rutLimpio))
      .limit(1);

    const alumnoRow = alumnoRows[0];
    if (!alumnoRow) {
      return NextResponse.json({ error: 'Alumno no encontrado' }, { status: 404 });
    }

    const asistenciasRows = await db
      .select({
        id: schema.asistencias.id,
        turnoId: schema.asistencias.turnoId,
        fecha: schema.turnos.fecha,
        horaInicio: schema.turnos.horaInicio,
        horaFin: schema.turnos.horaFin,
        entrada: schema.asistencias.entrada,
        salida: schema.asistencias.salida,
        estado: schema.asistencias.estado,
        notas: schema.asistencias.notas,
        espacioId: schema.asistencias.espacio_id,
        espacioNombre: schema.asistencias.espacio_nombre,
      })
      .from(schema.asistencias)
      .innerJoin(schema.turnos, eq(schema.asistencias.turnoId, schema.turnos.id))
      .where(eq(schema.asistencias.alumnoId, alumnoRow.id))
      .orderBy(desc(schema.turnos.fecha), desc(schema.asistencias.id));

    const totalVisitas = asistenciasRows.length;
    const salaCounts = new Map<string, number>();

    for (const row of asistenciasRows) {
      const sala = row.espacioNombre?.trim();
      if (sala) {
        salaCounts.set(sala, (salaCounts.get(sala) ?? 0) + 1);
      }
    }

    const salasDistintas = salaCounts.size;
    let salaFavorita: string | null = null;
    let maxVisitasSala = 0;
    for (const [sala, count] of salaCounts.entries()) {
      if (count > maxVisitasSala) {
        maxVisitasSala = count;
        salaFavorita = sala;
      }
    }

    const ultimaVisita = totalVisitas > 0 ? asistenciasRows[0].fecha : null;
    const primeraVisita = totalVisitas > 0 ? asistenciasRows[totalVisitas - 1].fecha : null;

    const totalHistorial = totalVisitas;
    const totalPages = Math.max(1, Math.ceil(totalHistorial / pageSize));
    const offset = (page - 1) * pageSize;
    const historial = asistenciasRows.slice(offset, offset + pageSize).map((row) => ({
      id: row.id,
      turnoId: row.turnoId,
      fecha: row.fecha,
      horaInicio: row.horaInicio,
      horaFin: row.horaFin,
      entrada: row.entrada ?? null,
      salida: row.salida ?? null,
      estado: row.estado ?? 'presente',
      notas: row.notas ?? null,
      espacioId: row.espacioId ?? null,
      espacioNombre: row.espacioNombre?.trim() ? row.espacioNombre.trim() : null,
    }));

    return NextResponse.json(
      {
        success: true,
        alumno: {
          id: alumnoRow.id,
          rut: alumnoRow.rut,
          nombre: alumnoRow.nombre,
          edad: alumnoRow.edad,
          sexo: normalizarSexo(alumnoRow.sexo),
          estado: alumnoRow.estado ?? 'activo',
          nivel_alerta: normalizarNivelAlerta(alumnoRow.nivelAlerta),
          suspendido_hasta: alumnoRow.suspendidoHasta ?? null,
          observaciones: alumnoRow.observaciones ?? null,
        },
        resumen: {
          totalVisitas,
          salasDistintas,
          primeraVisita,
          ultimaVisita,
          salaFavorita,
        },
        page,
        pageSize,
        totalPages,
        totalHistorial,
        historial,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error en GET /api/registros/[rut]/historial:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
