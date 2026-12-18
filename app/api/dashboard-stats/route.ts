import { NextRequest, NextResponse } from 'next/server';
import { sql } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync } from '@/lib/db';
import { listarEspacios } from '@/lib/espacios';

function formatDateYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getChileNow(): Date {
  try {
    const str = new Date().toLocaleString('en-US', { timeZone: 'America/Santiago' });
    return new Date(str);
  } catch {
    return new Date();
  }
}

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const now = getChileNow();
    const todayStr = formatDateYYYYMMDD(now);
    const currentHour = now.getHours();
    const currentMin = now.getMinutes();

    // Turno actual (bloques horarios de 1 hora entre 07:00 y 22:00)
    const inServiceHours = currentHour >= 7 && currentHour < 22;
    const turnoActual = inServiceHours
      ? `${String(currentHour).padStart(2, '0')}:00 - ${String(currentHour + 1).padStart(2, '0')}:00`
      : 'Fuera de horario';
    const minutosRestantes = inServiceHours ? Math.max(0, 60 - currentMin) : 0;
    const proximoTurno =
      currentHour < 7
        ? '07:00 - 08:00'
        : currentHour < 21
          ? `${String(currentHour + 1).padStart(2, '0')}:00 - ${String(currentHour + 2).padStart(2, '0')}:00`
          : '07:00 - 08:00 (mañana)';

    const espaciosActivosList = await listarEspacios({ soloActivos: true });
    const espaciosActivos = espaciosActivosList.length;

    let totalAlumnos = 0;
    let ingresosHoy = 0;
    let ingresosSemana = 0;
    let ocupacionActual = 0;

    // Últimos 7 días
    const last7Dates: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      last7Dates.push(formatDateYYYYMMDD(d));
    }
    const dayCounts = new Map<string, number>(last7Dates.map((d) => [d, 0]));

    // Últimas 4 semanas
    const weekBuckets = [
      { semana: 'Hace 3 sem.', inicio: '', fin: '', total: 0 },
      { semana: 'Hace 2 sem.', inicio: '', fin: '', total: 0 },
      { semana: 'Sem. pasada', inicio: '', fin: '', total: 0 },
      { semana: 'Esta semana', inicio: '', fin: '', total: 0 },
    ];
    for (let w = 0; w < 4; w++) {
      const endOffset = (3 - w) * 7;
      const startOffset = endOffset + 6;
      const startD = new Date(now);
      startD.setDate(now.getDate() - startOffset);
      const endD = new Date(now);
      endD.setDate(now.getDate() - endOffset);
      weekBuckets[w].inicio = formatDateYYYYMMDD(startD);
      weekBuckets[w].fin = formatDateYYYYMMDD(endD);
    }
    const endExclusive = new Date(now);
    endExclusive.setDate(now.getDate() + 1);
    const endExclusiveStr = formatDateYYYYMMDD(endExclusive);
    const currentBlockStart = `${String(currentHour).padStart(2, '0')}:00`;

    try {
      const db = await getDbAsync();
      const [alumnosCount, recentAttendance] = await Promise.all([
        db.get<{ total: number }>(sql`
          SELECT COUNT(*) AS total
          FROM alumnos
          WHERE estado IS NULL OR estado <> 'inactivo'
        `),
        db.all<{ fecha: string; ingresos: number; ocupacion: number }>(sql`
          SELECT fecha,
            SUM(CASE WHEN COALESCE(estado, '') NOT IN ('ausente', 'error') THEN 1 ELSE 0 END) AS ingresos,
            SUM(CASE WHEN fecha = ${todayStr} AND horaInicio = ${currentBlockStart} AND estado = 'presente' THEN 1 ELSE 0 END) AS ocupacion
          FROM (
            SELECT t.fecha AS fecha, a.estado AS estado, t.horaInicio AS horaInicio
            FROM turnos t
            INNER JOIN asistencias a ON a.turnoId = t.id
            WHERE t.fecha >= ${weekBuckets[0].inicio} AND t.fecha <= ${todayStr}
            UNION ALL
            SELECT SUBSTR(a.entrada, 1, 10) AS fecha, a.estado AS estado, t.horaInicio AS horaInicio
            FROM asistencias a
            LEFT JOIN turnos t ON t.id = a.turnoId
            WHERE (t.fecha IS NULL OR t.fecha = '')
              AND a.entrada >= ${weekBuckets[0].inicio}
              AND a.entrada < ${endExclusiveStr}
          )
          GROUP BY fecha
        `),
      ]);

      totalAlumnos = Number(alumnosCount?.total ?? 0);
      const weekStartStr = last7Dates[0];
      for (const row of recentAttendance) {
        const fecha = row.fecha;
        const ingresos = Number(row.ingresos ?? 0);
        if (fecha === todayStr) {
          ingresosHoy = ingresos;
          ocupacionActual = inServiceHours ? Number(row.ocupacion ?? 0) : 0;
        }

        if (fecha >= weekStartStr && fecha <= todayStr) {
          ingresosSemana += ingresos;
        }

        if (dayCounts.has(fecha)) {
          dayCounts.set(fecha, ingresos);
        }

        for (const wb of weekBuckets) {
          if (fecha >= wb.inicio && fecha <= wb.fin) {
            wb.total += ingresos;
          }
        }
      }
    } catch (dbErr) {
      console.error('dashboard-stats DB fallback:', dbErr);
    }

    const ingresosPorDia = last7Dates.map((fecha) => ({
      fecha,
      total: dayCounts.get(fecha) ?? 0,
    }));

    const ingresosPorSemana = weekBuckets.map((wb) => ({
      semana: wb.semana,
      inicio: wb.inicio,
      fin: wb.fin,
      total: wb.total,
    }));

    return NextResponse.json(
      {
        success: true,
        totalAlumnos,
        ingresosHoy,
        ingresosSemana,
        ocupacionActual,
        espaciosActivos,
        ingresosPorDia,
        ingresosPorSemana,
        turnoActual,
        minutosRestantes,
        proximoTurno,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
