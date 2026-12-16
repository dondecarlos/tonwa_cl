import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync, alumnos, turnos, asistencias } from '@/lib/db';
import { ensureAsistenciasEspacioColumns } from '@/lib/db-local';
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
      const db = await getDbAsync();
      await ensureAsistenciasEspacioColumns(db);
      const [allAlumnos, allTurnos, allAsistencias] = await Promise.all([
        db.select().from(alumnos),
        db.select().from(turnos),
        db.select().from(asistencias),
      ]);

      const alumnoMap = new Map(allAlumnos.map((a) => [a.id, a]));
      const turnoMap = new Map(allTurnos.map((t) => [t.id, t]));

      for (const asis of allAsistencias) {
        const t = turnoMap.get(asis.turnoId);
        const fecha = t?.fecha || (asis.entrada ? asis.entrada.slice(0, 10) : '');
        if (!fecha || fecha < desde || fecha > hasta) continue;
        // Si se filtró por un espacio distinto a sala de máquinas / gimnasio, omitimos asistencias genéricas
        if (espacio && espacio.tipo === 'cancha_voleibol') continue;

        const al = alumnoMap.get(asis.alumnoId);
        rows.push({
          fecha,
          bloque: t ? `${t.horaInicio} - ${t.horaFin}` : '-',
          espacio: espacio?.nombre || 'Sala de Máquinas',
          alumno_o_solicitante: al?.nombre || `Alumno #${asis.alumnoId}`,
          rut: al?.rut || '-',
          estado: asis.estado || 'presente',
          origen: 'asistencia',
        });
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
