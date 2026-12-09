import { NextRequest, NextResponse } from 'next/server';
import { and, asc, eq, like, lte, ne } from 'drizzle-orm';
import { requireSession, withApi } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { horaAMinutos, obtenerFechaHoraChile } from '@/lib/chile-time';
import { getDbAsync } from '@/lib/db';
import { obtenerConfigHorarios } from '@/lib/parametros';
import {
  alumnos,
  asistencias,
  espacios,
  parametros,
  profesoresHorarios,
  reservasEspacios,
  turnos,
} from '@/lib/schema';

type EstadoActividad = 'en_curso' | 'finalizado' | 'sin_asistencia';

interface BloqueMaquina {
  hora_inicio: string;
  hora_fin: string;
  participantes: number;
  capacidad: number;
  porcentaje: number;
  estado: EstadoActividad;
}

interface ActividadEspacioCard {
  id: string;
  origen: 'reserva' | 'clase';
  espacio_nombre: string;
  espacio_tipo: string;
  titulo: string;
  responsable: string;
  hora_inicio: string;
  hora_fin: string;
  participantes: number;
  capacidad: number;
  estado: EstadoActividad;
}

const TIME_HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const ESTADOS_NO_ASISTENCIA = new Set(['ausente', 'error', 'cancelado']);

function getIsoWeekdayFromDateStr(fecha: string): number {
  const [y, m, d] = fecha.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return 1;
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Dom..6=Sab
  return day === 0 ? 7 : day;
}

function formatTipoUso(tipoUso: string): string {
  const clean = (tipoUso || 'reserva').replace(/_/g, ' ').trim();
  if (!clean) return 'Reserva';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);

  // 1. Fecha, hora y día de la semana (1=Lunes..7=Domingo) en America/Santiago
  const chile = obtenerFechaHoraChile();
  const fechaHoy = chile.fecha;
  const horaActual = chile.hora;
  const horaNumerica = Math.floor(chile.minutosDelDia / 60);
  const diaSemanaHoy = getIsoWeekdayFromDateStr(fechaHoy);

  // 2. Parámetros horarios y capacidad default
  const configHorarios = await obtenerConfigHorarios();
  let horaApertura = configHorarios.horaApertura || '07:00';
  let horaCierre = configHorarios.horaCierre || '22:00';
  let capacidadDefault = configHorarios.capacidadMaxima || 25;

  let db: Awaited<ReturnType<typeof getDbAsync>> | null = null;
  try {
    db = await getDbAsync();
  } catch {
    db = null;
  }

  const paramRows = db
    ? await db.select().from(parametros).catch(() => [])
    : [];
  if (paramRows.length > 0) {
    const paramMap = new Map(paramRows.map((p) => [p.clave, p.valor]));

    const rawApertura = (paramMap.get('hora_apertura') ?? '').trim();
    if (TIME_HHMM_RE.test(rawApertura)) {
      horaApertura = rawApertura;
    }

    const rawCierre = (paramMap.get('hora_cierre') ?? '').trim();
    if (TIME_HHMM_RE.test(rawCierre)) {
      horaCierre = rawCierre;
    }

    const rawCap =
      paramMap.get('capacidad_default') ?? paramMap.get('capacidad_maxima') ?? '';
    const parsedCap = parseInt(rawCap, 10);
    if (Number.isInteger(parsedCap) && parsedCap > 0) {
      capacidadDefault = parsedCap;
    }
  }

  // 3. Bloques de Sala de Máquinas + actividad de Canchas y Salas en paralelo
  const [turnosAsistenciasRows, reservasRows, clasesRows] = db
    ? await Promise.all([
    db
      .select({
        horaInicio: turnos.horaInicio,
        capacidadMax: turnos.capacidadMax,
        asistenciaId: asistencias.id,
        asistenciaEstado: asistencias.estado,
      })
      .from(turnos)
      .leftJoin(asistencias, eq(asistencias.turnoId, turnos.id))
      .where(eq(turnos.fecha, fechaHoy))
      .catch(() => []),
    db
      .select({
        id: reservasEspacios.id,
        horaInicio: reservasEspacios.hora_inicio,
        horaFin: reservasEspacios.hora_fin,
        solicitante: reservasEspacios.solicitante,
        tipoUso: reservasEspacios.tipo_uso,
        estado: reservasEspacios.estado,
        espacioNombre: espacios.nombre,
        espacioTipo: espacios.tipo,
        espacioCapacidad: espacios.capacidad_default,
      })
      .from(reservasEspacios)
      .innerJoin(espacios, eq(reservasEspacios.espacio_id, espacios.id))
      .where(
        and(
          eq(reservasEspacios.fecha, fechaHoy),
          ne(reservasEspacios.estado, 'cancelada'),
          lte(reservasEspacios.hora_inicio, horaActual)
        )
      )
      .orderBy(asc(reservasEspacios.hora_inicio))
      .catch(() => []),
    db
      .select({
        id: profesoresHorarios.id,
        profesorNombre: profesoresHorarios.profesor_nombre,
        horaInicio: profesoresHorarios.hora_inicio,
        horaFin: profesoresHorarios.hora_fin,
        capacidadClase: profesoresHorarios.capacidad_clase,
        espacioNombre: espacios.nombre,
        espacioTipo: espacios.tipo,
      })
      .from(profesoresHorarios)
      .innerJoin(espacios, eq(profesoresHorarios.espacio_id, espacios.id))
      .where(
        and(
          eq(profesoresHorarios.dia_semana, diaSemanaHoy),
          eq(profesoresHorarios.activo, 1),
          lte(profesoresHorarios.hora_inicio, horaActual)
        )
      )
      .orderBy(asc(profesoresHorarios.hora_inicio))
      .catch(() => []),
  ])
    : [[], [], []];

  // Agregar participantes y capacidad_max por horaInicio
  const bloqueStatsMap = new Map<
    string,
    { participantes: number; capacidadMax: number }
  >();
  for (const row of turnosAsistenciasRows) {
    const entry = bloqueStatsMap.get(row.horaInicio) ?? {
      participantes: 0,
      capacidadMax: row.capacidadMax ?? capacidadDefault,
    };
    if (row.capacidadMax && row.capacidadMax > 0) {
      entry.capacidadMax = row.capacidadMax;
    }
    if (
      row.asistenciaId !== null &&
      !ESTADOS_NO_ASISTENCIA.has(row.asistenciaEstado ?? 'presente')
    ) {
      entry.participantes += 1;
    }
    bloqueStatsMap.set(row.horaInicio, entry);
  }

  const aperturaHora = Math.floor(horaAMinutos(horaApertura) / 60);
  const maxStartHora = Math.floor((horaAMinutos(horaCierre) - 60) / 60);
  const ultimoInicio = Math.min(horaNumerica, maxStartHora);

  const bloquesMaquinas: BloqueMaquina[] = [];
  for (let h = aperturaHora; h <= ultimoInicio; h++) {
    const horaInicio = `${String(h).padStart(2, '0')}:00`;
    const horaFin = `${String(h + 1).padStart(2, '0')}:00`;
    const esHoraActual = h === horaNumerica;
    const stats = bloqueStatsMap.get(horaInicio);
    const participantes = stats?.participantes ?? 0;
    const capacidad =
      stats && stats.capacidadMax > 0 ? stats.capacidadMax : capacidadDefault;
    const porcentaje =
      participantes > 0 && capacidad > 0
        ? Math.min(100, Math.round((participantes / capacidad) * 100))
        : 0;
    const estado: EstadoActividad = esHoraActual
      ? 'en_curso'
      : participantes > 0
        ? 'finalizado'
        : 'sin_asistencia';

    bloquesMaquinas.push({
      hora_inicio: horaInicio,
      hora_fin: horaFin,
      participantes,
      capacidad,
      porcentaje,
      estado,
    });
  }

  // 4. Lista unificada de actividad en Canchas y Salas
  const actividadEspacios: ActividadEspacioCard[] = [
    ...reservasRows.map((r) => {
      const enCurso = r.horaInicio <= horaActual && horaActual < r.horaFin;
      const estado: EstadoActividad = enCurso
        ? 'en_curso'
        : r.estado === 'pendiente'
          ? 'sin_asistencia'
          : 'finalizado';

      return {
        id: `reserva-${r.id}`,
        origen: 'reserva' as const,
        espacio_nombre: r.espacioNombre,
        espacio_tipo: r.espacioTipo,
        titulo: formatTipoUso(r.tipoUso),
        responsable: r.solicitante,
        hora_inicio: r.horaInicio,
        hora_fin: r.horaFin,
        participantes: 0,
        capacidad: r.espacioCapacidad,
        estado,
      };
    }),
    ...clasesRows.map((c) => {
      const enCurso = c.horaInicio <= horaActual && horaActual < c.horaFin;
      const estado: EstadoActividad = enCurso ? 'en_curso' : 'finalizado';

      return {
        id: `clase-${c.id}`,
        origen: 'clase' as const,
        espacio_nombre: c.espacioNombre,
        espacio_tipo: c.espacioTipo,
        titulo: `Clase — ${c.espacioNombre}`,
        responsable: c.profesorNombre,
        hora_inicio: c.horaInicio,
        hora_fin: c.horaFin,
        participantes: 0,
        capacidad: c.capacidadClase,
        estado,
      };
    }),
  ].sort(
    (a, b) =>
      a.hora_inicio.localeCompare(b.hora_inicio) ||
      a.hora_fin.localeCompare(b.hora_fin) ||
      a.espacio_nombre.localeCompare(b.espacio_nombre)
  );

  // 5. Nuevos alumnos registrados hoy + Resumen General
  const nuevosAlumnosRows = db
    ? await db
        .select({ id: alumnos.id })
        .from(alumnos)
        .where(like(alumnos.createdAt, `${fechaHoy}%`))
        .catch(() => [])
    : [];
  const nuevosRegistrosHoy = nuevosAlumnosRows.length;

  const bloquesConPublico = bloquesMaquinas.filter(
    (b) => b.participantes > 0
  ).length;
  const bloquesSinPublico = bloquesMaquinas.length - bloquesConPublico;
  const totalParticipantesMaquinas = bloquesMaquinas.reduce(
    (sum, b) => sum + b.participantes,
    0
  );

  const esCancha = (a: ActividadEspacioCard) =>
    a.espacio_tipo.toLowerCase().includes('cancha') ||
    a.espacio_nombre.toLowerCase().includes('cancha') ||
    a.espacio_nombre.toLowerCase().includes('vól') ||
    a.espacio_nombre.toLowerCase().includes('vol');

  const actividadesCanchas = actividadEspacios.filter(esCancha);
  const actividadesOtrasSalas = actividadEspacios.filter((a) => !esCancha(a));

  const totalCanchasHoy = actividadesCanchas.reduce(
    (sum, a) => sum + (a.participantes > 0 ? a.participantes : a.capacidad),
    0
  );
  const totalOtrasSalasHoy = actividadesOtrasSalas.reduce(
    (sum, a) => sum + (a.participantes > 0 ? a.participantes : a.capacidad),
    0
  );
  const totalGeneralHoy =
    totalParticipantesMaquinas + totalCanchasHoy + totalOtrasSalasHoy;

  return NextResponse.json(
    {
      success: true,
      fecha: fechaHoy,
      hora_chile: horaActual,
      hora_apertura: horaApertura,
      resumen: {
        total_general_hoy: totalGeneralHoy,
        total_maquinas_hoy: totalParticipantesMaquinas,
        total_canchas_hoy: totalCanchasHoy,
        canchas_bloques_hoy: actividadesCanchas.length,
        total_otras_salas_hoy: totalOtrasSalasHoy,
        otras_salas_bloques_hoy: actividadesOtrasSalas.length,
        nuevos_registros_hoy: nuevosRegistrosHoy,
        total_bloques_maquinas: bloquesMaquinas.length,
        bloques_con_publico: bloquesConPublico,
        bloques_sin_publico: bloquesSinPublico,
        total_participantes_maquinas: totalParticipantesMaquinas,
        total_actividad_espacios: actividadEspacios.length,
      },
      bloques_maquinas: bloquesMaquinas,
      actividad_espacios: actividadEspacios,
    },
    { status: 200 }
  );
});
