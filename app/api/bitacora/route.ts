import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/espacios';
import {
  CATEGORIAS_BITACORA,
  listarBitacora,
  PRIORIDADES_OPERATIVAS,
  registrarBitacora,
  TIPOS_REGISTRO_BITACORA,
  type CategoriaBitacora,
  type PrioridadOperativa,
  type TipoRegistroBitacora,
} from '@/lib/plan-maestro';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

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

    const fecha = req.nextUrl.searchParams.get('fecha')?.trim() || undefined;
    const estado = req.nextUrl.searchParams.get('estado')?.trim() || undefined;
    const categoria = req.nextUrl.searchParams.get('categoria')?.trim() || undefined;
    const tipoRegistro = req.nextUrl.searchParams.get('tipoRegistro')?.trim() || undefined;
    const rawEspacioId = req.nextUrl.searchParams.get('espacioId');
    const espacioId = rawEspacioId ? parseInt(rawEspacioId, 10) : undefined;

    if (fecha && !DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }

    const registros = await listarBitacora({
      fecha,
      estado,
      categoria,
      tipoRegistro,
      espacioId: espacioId && !Number.isNaN(espacioId) ? espacioId : undefined,
    });

    return NextResponse.json({ success: true, registros }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const rawTipo =
      typeof body?.tipo_registro === 'string' && body.tipo_registro.trim()
        ? body.tipo_registro.trim()
        : 'incidente';
    if (!TIPOS_REGISTRO_BITACORA.includes(rawTipo as TipoRegistroBitacora)) {
      return NextResponse.json(
        { error: 'tipo_registro inválido (use incidente o cierre_sin_novedades)' },
        { status: 400 }
      );
    }

    const tipo_registro = rawTipo as TipoRegistroBitacora;
    const fecha =
      typeof body?.fecha === 'string' && body.fecha.trim()
        ? body.fecha.trim()
        : undefined;
    const hora =
      typeof body?.hora === 'string' && body.hora.trim()
        ? body.hora.trim()
        : undefined;

    if (fecha && !DATE_RE.test(fecha)) {
      return NextResponse.json(
        { error: 'fecha debe tener formato YYYY-MM-DD' },
        { status: 400 }
      );
    }
    if (hora && !TIME_RE.test(hora)) {
      return NextResponse.json(
        { error: 'hora debe tener formato HH:mm' },
        { status: 400 }
      );
    }

    const espacio_id =
      body?.espacio_id !== undefined && body?.espacio_id !== null && body?.espacio_id !== ''
        ? Number(body.espacio_id)
        : null;
    if (espacio_id !== null && (!Number.isInteger(espacio_id) || espacio_id <= 0)) {
      return NextResponse.json({ error: 'espacio_id inválido' }, { status: 400 });
    }

    const rawCategoria =
      typeof body?.categoria === 'string' && body.categoria.trim()
        ? body.categoria.trim()
        : tipo_registro === 'cierre_sin_novedades'
          ? 'cierre'
          : 'operacional';
    if (!CATEGORIAS_BITACORA.includes(rawCategoria as CategoriaBitacora)) {
      return NextResponse.json({ error: 'categoria inválida' }, { status: 400 });
    }

    const rawPrioridad =
      typeof body?.prioridad === 'string' && body.prioridad.trim()
        ? body.prioridad.trim()
        : tipo_registro === 'cierre_sin_novedades'
          ? 'baja'
          : 'media';
    if (!PRIORIDADES_OPERATIVAS.includes(rawPrioridad as PrioridadOperativa)) {
      return NextResponse.json(
        { error: 'prioridad inválida (use baja, media, alta o critica)' },
        { status: 400 }
      );
    }

    const descripcion =
      typeof body?.descripcion === 'string' && body.descripcion.trim()
        ? body.descripcion.trim()
        : tipo_registro === 'cierre_sin_novedades'
          ? 'Cierre diario sin novedades operacionales.'
          : '';
    if (!descripcion || descripcion.length > 1000) {
      return NextResponse.json(
        { error: 'descripcion es obligatoria (máximo 1000 caracteres)' },
        { status: 400 }
      );
    }

    const responsable_actividad =
      typeof body?.responsable_actividad === 'string' && body.responsable_actividad.trim()
        ? body.responsable_actividad.trim()
        : null;
    const acciones =
      typeof body?.acciones === 'string' && body.acciones.trim()
        ? body.acciones.trim()
        : null;
    const responsable_solucion =
      typeof body?.responsable_solucion === 'string' && body.responsable_solucion.trim()
        ? body.responsable_solucion.trim()
        : null;

    const registro = await registrarBitacora({
      fecha,
      hora,
      espacio_id,
      responsable_actividad,
      registrado_por: sessionUser.nombre || sessionUser.usuario,
      categoria: rawCategoria as CategoriaBitacora,
      descripcion,
      prioridad: rawPrioridad as PrioridadOperativa,
      acciones,
      responsable_solucion,
      tipo_registro,
    });

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion:
        tipo_registro === 'cierre_sin_novedades'
          ? 'CIERRE_SIN_NOVEDADES'
          : 'REGISTRAR_INCIDENTE',
      entidad: 'bitacora_incidentes',
      detalle: `Bitácora #${registro.id} (${registro.tipo_registro}, ${registro.categoria}): ${registro.descripcion.slice(0, 120)}`,
    });

    return NextResponse.json(
      { success: true, registro, message: 'Registro guardado en bitácora' },
      { status: 201 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
