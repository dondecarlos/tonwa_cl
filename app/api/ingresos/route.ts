import { NextRequest, NextResponse } from 'next/server';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { obtenerFechaChileHoy } from '@/lib/chile-time';
import { getDbAsync, schema } from '@/lib/db';
import {
  ensureAsistenciasEspacioColumns,
  finalizarAsistenciasVencidasChile,
} from '@/lib/db-local';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ESTADOS_VALIDOS = new Set([
  'todos',
  'presente',
  'retirado',
  'ausente',
  'cancelado',
]);
const MAX_RESULTADOS = 300;

export async function GET(req: NextRequest) {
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

    const { searchParams } = new URL(req.url);

    const rawFecha = searchParams.get('fecha')?.trim() ?? '';
    const fechaFiltro = rawFecha === '' ? obtenerFechaChileHoy() : rawFecha;
    if (fechaFiltro !== 'todas' && !DATE_RE.test(fechaFiltro)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD o "todas"' },
        { status: 400 }
      );
    }

    await finalizarAsistenciasVencidasChile(fechaFiltro === 'todas' ? undefined : fechaFiltro);

    const rawEspacioId = searchParams.get('espacioId');
    let espacioIdFiltro: number | null = null;
    if (rawEspacioId !== null && rawEspacioId.trim() !== '') {
      const parsedEspacioId = Number(rawEspacioId);
      if (!Number.isInteger(parsedEspacioId) || parsedEspacioId <= 0) {
        return NextResponse.json({ error: 'espacioId inválido' }, { status: 400 });
      }
      espacioIdFiltro = parsedEspacioId;
    }

    const rawEstado = searchParams.get('estado')?.trim().toLowerCase() ?? '';
    const estadoFiltro = rawEstado === '' ? 'todos' : rawEstado;
    if (!ESTADOS_VALIDOS.has(estadoFiltro)) {
      return NextResponse.json(
        {
          error:
            'estado inválido. Valores permitidos: todos, presente, retirado, ausente, cancelado',
        },
        { status: 400 }
      );
    }

    const q = searchParams.get('q')?.trim().toLowerCase() ?? '';

    const db = await getDbAsync();
    await ensureAsistenciasEspacioColumns(db);

    const conditions: SQL[] = [];
    if (fechaFiltro !== 'todas') {
      conditions.push(eq(schema.turnos.fecha, fechaFiltro));
    }
    if (espacioIdFiltro !== null) {
      conditions.push(eq(schema.asistencias.espacio_id, espacioIdFiltro));
    }
    if (estadoFiltro !== 'todos') {
      conditions.push(eq(schema.asistencias.estado, estadoFiltro));
    }

    const baseQuery = db
      .select({
        id: schema.asistencias.id,
        alumnoId: schema.asistencias.alumnoId,
        turnoId: schema.asistencias.turnoId,
        rut: schema.alumnos.rut,
        nombre: schema.alumnos.nombre,
        edad: schema.alumnos.edad,
        espacioId: schema.asistencias.espacio_id,
        espacioNombre: schema.asistencias.espacio_nombre,
        fecha: schema.turnos.fecha,
        horaInicio: schema.turnos.horaInicio,
        horaFin: schema.turnos.horaFin,
        entrada: schema.asistencias.entrada,
        salida: schema.asistencias.salida,
        estado: schema.asistencias.estado,
        notas: schema.asistencias.notas,
      })
      .from(schema.asistencias)
      .innerJoin(schema.alumnos, eq(schema.asistencias.alumnoId, schema.alumnos.id))
      .innerJoin(schema.turnos, eq(schema.asistencias.turnoId, schema.turnos.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.turnos.fecha), desc(schema.asistencias.id));

    const rows = q ? await baseQuery : await baseQuery.limit(MAX_RESULTADOS + 1);

    const mapped = rows.map((row) => ({
      id: row.id,
      alumnoId: row.alumnoId,
      turnoId: row.turnoId,
      rut: row.rut,
      nombre: row.nombre,
      edad: row.edad,
      espacioId: row.espacioId ?? null,
      espacioNombre: row.espacioNombre ?? '',
      fecha: row.fecha,
      horaInicio: row.horaInicio,
      horaFin: row.horaFin,
      entrada: row.entrada ?? null,
      salida: row.salida ?? null,
      estado: row.estado ?? 'presente',
      notas: row.notas ?? null,
    }));

    const qRut = q.replace(/[.\-\s]/g, '');
    const filtered = q
      ? mapped.filter((item) => {
          const itemRutClean = item.rut.toLowerCase().replace(/[.\-\s]/g, '');
          return (
            item.rut.toLowerCase().includes(q) ||
            (qRut.length > 0 && itemRutClean.includes(qRut)) ||
            item.nombre.toLowerCase().includes(q) ||
            item.espacioNombre.toLowerCase().includes(q)
          );
        })
      : mapped;

    const truncated = filtered.length > MAX_RESULTADOS;
    const ingresos = truncated ? filtered.slice(0, MAX_RESULTADOS) : filtered;

    return NextResponse.json(
      {
        success: true,
        fechaFiltro,
        total: ingresos.length,
        truncated,
        ingresos,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error en GET /api/ingresos:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
