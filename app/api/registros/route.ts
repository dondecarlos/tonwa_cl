import { NextRequest, NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync, schema } from '@/lib/db';
import { ensureAsistenciasEspacioColumns } from '@/lib/db-local';

const ESTADOS_VALIDOS = new Set(['todos', 'activo', 'inactivo']);

interface UltimoIngresoMetrics {
  totalVisitas: number;
  ultimoIngresoFecha: string | null;
  ultimoIngresoHora: string | null;
  ultimoEspacioNombre: string | null;
  ultimoEntradaKey: string;
  ultimoAsistenciaId: number;
}

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawEstado = searchParams.get('estado')?.trim().toLowerCase() ?? '';
    const estadoFiltro = rawEstado === '' ? 'todos' : rawEstado;
    if (!ESTADOS_VALIDOS.has(estadoFiltro)) {
      return NextResponse.json(
        { error: 'estado inválido. Valores permitidos: todos, activo, inactivo' },
        { status: 400 }
      );
    }

    const q = searchParams.get('q')?.trim() ?? '';

    const db = await getDbAsync();
    await ensureAsistenciasEspacioColumns(db);

    const [alumnosRows, asistenciasRows] = await Promise.all([
      db
        .select({
          id: schema.alumnos.id,
          rut: schema.alumnos.rut,
          nombre: schema.alumnos.nombre,
          edad: schema.alumnos.edad,
          estado: schema.alumnos.estado,
        })
        .from(schema.alumnos)
        .where(estadoFiltro !== 'todos' ? eq(schema.alumnos.estado, estadoFiltro) : undefined),
      db
        .select({
          id: schema.asistencias.id,
          alumnoId: schema.asistencias.alumnoId,
          entrada: schema.asistencias.entrada,
          espacioNombre: schema.asistencias.espacio_nombre,
          fecha: schema.turnos.fecha,
        })
        .from(schema.asistencias)
        .leftJoin(schema.turnos, eq(schema.asistencias.turnoId, schema.turnos.id))
        .orderBy(
          desc(schema.turnos.fecha),
          desc(schema.asistencias.entrada),
          desc(schema.asistencias.id)
        ),
    ]);

    const metricsByAlumno = new Map<number, UltimoIngresoMetrics>();

    for (const row of asistenciasRows) {
      const fechaRaw =
        row.fecha ??
        (row.entrada && /^\d{4}-\d{2}-\d{2}/.test(row.entrada.trim())
          ? row.entrada.trim().slice(0, 10)
          : null);
      const entradaRaw = row.entrada?.trim() ? row.entrada.trim() : null;
      const espacioRaw = row.espacioNombre?.trim() ? row.espacioNombre.trim() : null;

      const fechaKey = fechaRaw ?? '';
      const entradaKey = entradaRaw ?? '';

      const existing = metricsByAlumno.get(row.alumnoId);
      if (!existing) {
        metricsByAlumno.set(row.alumnoId, {
          totalVisitas: 1,
          ultimoIngresoFecha: fechaRaw,
          ultimoIngresoHora: entradaRaw,
          ultimoEspacioNombre: espacioRaw,
          ultimoEntradaKey: entradaKey,
          ultimoAsistenciaId: row.id,
        });
        continue;
      }

      existing.totalVisitas += 1;

      const currentFechaKey = existing.ultimoIngresoFecha ?? '';
      const isNewer =
        fechaKey > currentFechaKey ||
        (fechaKey === currentFechaKey &&
          (entradaKey > existing.ultimoEntradaKey ||
            (entradaKey === existing.ultimoEntradaKey && row.id > existing.ultimoAsistenciaId)));

      if (isNewer) {
        existing.ultimoIngresoFecha = fechaRaw;
        existing.ultimoIngresoHora = entradaRaw;
        existing.ultimoEspacioNombre = espacioRaw;
        existing.ultimoEntradaKey = entradaKey;
        existing.ultimoAsistenciaId = row.id;
      }
    }

    const qLower = q.toLowerCase();
    const qRut = qLower.replace(/\./g, '').replace(/\s+/g, '');

    const filteredAlumnos = qLower
      ? alumnosRows.filter(
          (alumno) =>
            alumno.rut.toLowerCase().includes(qLower) ||
            (qRut !== '' && alumno.rut.toLowerCase().includes(qRut)) ||
            alumno.nombre.toLowerCase().includes(qLower)
        )
      : alumnosRows;

    const registros = filteredAlumnos.map((alumno) => {
      const metrics = metricsByAlumno.get(alumno.id);
      return {
        id: alumno.id,
        rut: alumno.rut,
        nombre: alumno.nombre,
        edad: alumno.edad,
        estado: alumno.estado ?? 'activo',
        totalVisitas: metrics?.totalVisitas ?? 0,
        ultimoIngresoFecha: metrics?.ultimoIngresoFecha ?? null,
        ultimoIngresoHora: metrics?.ultimoIngresoHora ?? null,
        ultimoEspacioNombre: metrics?.ultimoEspacioNombre ?? null,
      };
    });

    registros.sort((a, b) => {
      const fechaA = a.ultimoIngresoFecha ?? '';
      const fechaB = b.ultimoIngresoFecha ?? '';
      if (fechaA !== fechaB) {
        return fechaB.localeCompare(fechaA);
      }
      return a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
    });

    const totalPersonas = registros.length;
    const totalVisitasAcumuladas = registros.reduce((sum, item) => sum + item.totalVisitas, 0);

    return NextResponse.json(
      {
        success: true,
        totalPersonas,
        totalVisitasAcumuladas,
        registros,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error en GET /api/registros:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
