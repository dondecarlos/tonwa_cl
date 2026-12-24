import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync } from '@/lib/db';
import { listarReservasEspacios, obtenerEspacioPorId } from '@/lib/espacios';

type TipoReporte = 'clase' | 'semanal' | 'mensual' | 'rango';

function formatDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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

    const rawTipo = req.nextUrl.searchParams.get('tipo') || 'semanal';
    const tipo: TipoReporte =
      rawTipo === 'clase' ||
      rawTipo === 'semanal' ||
      rawTipo === 'mensual' ||
      rawTipo === 'rango'
        ? rawTipo
        : 'semanal';

    const now = new Date();
    const defaultHasta = formatDate(now);
    const defaultDesdeDate = new Date(now);
    if (tipo === 'clase') {
      defaultDesdeDate.setDate(now.getDate());
    } else if (tipo === 'semanal') {
      defaultDesdeDate.setDate(now.getDate() - 6);
    } else {
      defaultDesdeDate.setDate(now.getDate() - 29);
    }

    const desde = req.nextUrl.searchParams.get('desde') || formatDate(defaultDesdeDate);
    const hasta = req.nextUrl.searchParams.get('hasta') || defaultHasta;
    const rawEspacioId = req.nextUrl.searchParams.get('espacioId');
    const espacioId = rawEspacioId ? parseInt(rawEspacioId, 10) : undefined;

    const espacio =
      espacioId && !Number.isNaN(espacioId) ? await obtenerEspacioPorId(espacioId) : null;

    interface ReportRow {
      fecha: string;
      bloque: string;
      espacio: string;
      alumno_o_solicitante: string;
      rut: string;
      estado: string;
      origen: 'asistencia' | 'reserva_espacio';
    }

    const rows: ReportRow[] = [];

    try {
      if (!espacio || espacio.tipo !== 'cancha_voleibol') {
        const db = await getDbAsync();
        const asistenciaRows = await db.all<{
          fecha: string;
          turnoId: number | null;
          horaInicio: string | null;
          horaFin: string | null;
          alumnoId: number;
          nombre: string | null;
          rut: string | null;
          estado: string | null;
        }>(sql`
          SELECT asistencia.id, asistencia.fecha, asistencia.turnoId, asistencia.horaInicio, asistencia.horaFin,
            asistencia.alumnoId, alumnos.nombre, alumnos.rut, asistencia.estado
          FROM (
            SELECT a.id AS id, t.fecha AS fecha, t.id AS turnoId, t.horaInicio AS horaInicio,
              t.horaFin AS horaFin, a.alumnoId AS alumnoId, a.estado AS estado
            FROM turnos t
            INNER JOIN asistencias a ON a.turnoId = t.id
            WHERE t.fecha >= ${desde} AND t.fecha <= ${hasta}
            UNION ALL
            SELECT a.id AS id, SUBSTR(a.entrada, 1, 10) AS fecha, t.id AS turnoId,
              t.horaInicio AS horaInicio, t.horaFin AS horaFin,
              a.alumnoId AS alumnoId, a.estado AS estado
            FROM asistencias a
            LEFT JOIN turnos t ON t.id = a.turnoId
            WHERE (t.fecha IS NULL OR t.fecha = '')
              AND a.entrada >= ${desde}
              AND a.entrada < ${`${hasta}z`}
          ) AS asistencia
          LEFT JOIN alumnos ON alumnos.id = asistencia.alumnoId
          ORDER BY asistencia.id ASC
        `);

        for (const asistencia of asistenciaRows) {
          rows.push({
            fecha: asistencia.fecha,
            bloque:
              asistencia.turnoId !== null
                ? `${asistencia.horaInicio} - ${asistencia.horaFin}`
                : '-',
            espacio: espacio?.nombre || 'Sala de Máquinas',
            alumno_o_solicitante: asistencia.nombre || `Alumno #${asistencia.alumnoId}`,
            rut: asistencia.rut || '-',
            estado: asistencia.estado || 'presente',
            origen: 'asistencia',
          });
        }
      }
    } catch (dbErr) {
      console.error('reportes DB fallback:', dbErr);
    }

    const reservas = await listarReservasEspacios({
      espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : undefined,
    });
    for (const r of reservas) {
      if (r.fecha < desde || r.fecha > hasta) continue;
      rows.push({
        fecha: r.fecha,
        bloque: `${r.hora_inicio} - ${r.hora_fin}`,
        espacio: r.espacio_nombre || `Espacio #${r.espacio_id}`,
        alumno_o_solicitante: r.solicitante,
        rut: r.rut || '-',
        estado: r.estado,
        origen: 'reserva_espacio',
      });
    }

    rows.sort((a, b) =>
      b.fecha !== a.fecha ? b.fecha.localeCompare(a.fecha) : a.bloque.localeCompare(b.bloque)
    );

    const totalAsistencias = rows.filter((r) => r.origen === 'asistencia').length;
    const totalReservas = rows.filter((r) => r.origen === 'reserva_espacio').length;
    const diasUnicos = new Set(rows.map((r) => r.fecha)).size;

    return NextResponse.json(
      {
        success: true,
        filtros: {
          tipo,
          desde,
          hasta,
          espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : null,
        },
        rows,
        summary: {
          totalRegistros: rows.length,
          totalAsistencias,
          totalReservas,
          diasConActividad: diasUnicos,
          promedioDiario: diasUnicos > 0 ? Number((rows.length / diasUnicos).toFixed(1)) : 0,
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
