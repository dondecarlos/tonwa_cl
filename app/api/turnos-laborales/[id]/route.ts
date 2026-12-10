import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi, ValidationError, NotFoundError } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarAuditoria } from '@/lib/espacios';
import {
  actualizarTurnoLaboral,
  eliminarTurnoLaboral,
  ESTADOS_PENDIENTE_TURNO,
  ESTADOS_TURNO_LABORAL,
  type EstadoPendienteTurno,
  type EstadoTurnoLaboral,
} from '@/lib/plan-maestro';

const ACCIONES_VALIDAS = ['entregar', 'recibir', 'cerrar', 'resolver_pendiente'] as const;
type AccionTurno = (typeof ACCIONES_VALIDAS)[number];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export const PUT = withApi(async (
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);
  if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
    return NextResponse.json(
      { error: 'Acceso denegado: se requiere rol administrador o digitador' },
      { status: 403 }
    );
  }

  const { id: rawId } = await context.params;
  const id = parseInt(rawId, 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ValidationError('ID inválido');
  }

  const body = await req.json();
  const isPendienteUpdate = body?.tipo === 'pendiente';
  const rawAccion =
    typeof body?.accion === 'string' && body.accion.trim()
      ? body.accion.trim()
      : undefined;

  if (rawAccion && !ACCIONES_VALIDAS.includes(rawAccion as AccionTurno)) {
    throw new ValidationError('accion inválida (use entregar, recibir, cerrar o resolver_pendiente)');
  }

  const pendiente_id =
    body?.pendiente_id !== undefined ? Number(body.pendiente_id) : undefined;
  if (rawAccion === 'resolver_pendiente' && (!Number.isInteger(pendiente_id) || (pendiente_id ?? 0) <= 0)) {
    throw new ValidationError('pendiente_id es obligatorio para resolver_pendiente');
  }

  let pendiente_estado: EstadoPendienteTurno | undefined;
  if (isPendienteUpdate && body?.estado !== undefined) {
    const pe = typeof body.estado === 'string' ? body.estado.trim() : '';
    if (!ESTADOS_PENDIENTE_TURNO.includes(pe as EstadoPendienteTurno)) {
      throw new ValidationError('estado de pendiente inválido');
    }
    pendiente_estado = pe as EstadoPendienteTurno;
  }

  let fecha: string | undefined;
  if (body?.fecha !== undefined) {
    const f = typeof body.fecha === 'string' ? body.fecha.trim() : '';
    if (!DATE_RE.test(f)) {
      throw new ValidationError('fecha debe tener formato YYYY-MM-DD');
    }
    fecha = f;
  }

  let hora_apertura: string | undefined;
  if (body?.hora_apertura !== undefined) {
    const h = typeof body.hora_apertura === 'string' ? body.hora_apertura.trim() : '';
    if (!TIME_RE.test(h)) {
      throw new ValidationError('hora_apertura debe tener formato HH:mm');
    }
    hora_apertura = h;
  }

  let hora_entrega: string | null | undefined;
  if (body?.hora_entrega !== undefined) {
    if (body.hora_entrega === null || body.hora_entrega === '') {
      hora_entrega = null;
    } else {
      const h = typeof body.hora_entrega === 'string' ? body.hora_entrega.trim() : '';
      if (!TIME_RE.test(h)) {
        throw new ValidationError('hora_entrega debe tener formato HH:mm');
      }
      hora_entrega = h;
    }
  }

  let trabajador_saliente: string | undefined;
  if (body?.trabajador_saliente !== undefined) {
    const ts =
      typeof body.trabajador_saliente === 'string'
        ? body.trabajador_saliente.trim()
        : '';
    if (!ts || ts.length > 120) {
      throw new ValidationError('trabajador_saliente es obligatorio (máximo 120 caracteres)');
    }
    trabajador_saliente = ts;
  }

  const trabajador_entrante =
    body?.trabajador_entrante !== undefined
      ? typeof body.trabajador_entrante === 'string'
        ? body.trabajador_entrante.trim() || null
        : null
      : rawAccion === 'recibir'
        ? sessionUser.nombre || sessionUser.usuario
        : undefined;

  const observaciones =
    body?.observaciones !== undefined
      ? typeof body.observaciones === 'string'
        ? body.observaciones.trim() || null
        : null
      : undefined;

  let estado: EstadoTurnoLaboral | undefined;
  if (!isPendienteUpdate && !rawAccion && body?.estado !== undefined) {
    const est = typeof body.estado === 'string' ? body.estado.trim() : '';
    if (!ESTADOS_TURNO_LABORAL.includes(est as EstadoTurnoLaboral)) {
      throw new ValidationError('estado de turno inválido');
    }
    estado = est as EstadoTurnoLaboral;
  }

  const result = await actualizarTurnoLaboral(id, {
    accion: rawAccion as AccionTurno | undefined,
    fecha,
    hora_apertura,
    hora_entrega,
    trabajador_saliente,
    trabajador_entrante,
    observaciones,
    estado,
    pendiente_id,
    pendiente_estado,
    resuelto_por: sessionUser.nombre || sessionUser.usuario,
  });

  if (!result.turno) {
    throw new NotFoundError('Turno laboral no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: (rawAccion || 'ACTUALIZAR').toUpperCase(),
    entidad:
      rawAccion === 'resolver_pendiente' || isPendienteUpdate
        ? 'pendientes_turno'
        : 'turnos_laborales',
    detalle:
      rawAccion === 'resolver_pendiente' || isPendienteUpdate
        ? `Pendiente #${pendiente_id} actualizado en turno laboral #${id}`
        : `Turno laboral #${id} actualizado (${result.turno.fecha} ${result.turno.hora_apertura}, estado: ${result.turno.estado})`,
  });

  return NextResponse.json(
    {
      success: true,
      turno: result.turno,
      pendiente: result.pendiente ?? undefined,
      message: 'Turno laboral actualizado correctamente',
    },
    { status: 200 }
  );
});

export const PATCH = PUT;

export const DELETE = withApi(async (
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);
  if (sessionUser.rol !== 'administrador' && sessionUser.rol !== 'digitador') {
    return NextResponse.json(
      { error: 'Acceso denegado: se requiere rol administrador o digitador' },
      { status: 403 }
    );
  }

  const { id: rawId } = await context.params;
  const id = parseInt(rawId, 10);
  if (!Number.isInteger(id) || id <= 0) {
    throw new ValidationError('ID inválido');
  }

  const deleted = await eliminarTurnoLaboral(id);
  if (!deleted) {
    throw new NotFoundError('Turno laboral no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ELIMINAR_TURNO',
    entidad: 'turnos_laborales',
    detalle: `Turno laboral #${id} eliminado`,
  });

  return NextResponse.json(
    { success: true, message: 'Turno laboral eliminado correctamente' },
    { status: 200 }
  );
});
