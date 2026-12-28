import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import {
  crearEspacio,
  existeTipoEspacioPersonalizado,
  listarEspacios,
  parseEspacioExtraPayload,
  registrarAuditoria,
  TIPOS_ESPACIO,
  type TipoEspacio,
} from '@/lib/espacios';

export async function GET(req: NextRequest) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const soloActivos = req.nextUrl.searchParams.get('activos') === 'true';
    const espacios = await listarEspacios({ soloActivos });

    return NextResponse.json({ success: true, espacios }, { status: 200 });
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
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const body = (await req.json()) as Record<string, unknown>;
    const nombre = typeof body?.nombre === 'string' ? body.nombre.trim() : '';
    const tipo = typeof body?.tipo === 'string' ? body.tipo.trim() : '';
    const tipoPersonalizadoId = body?.tipo_personalizado_id == null
      ? null
      : Number(body.tipo_personalizado_id);
    const capacidad =
      body?.capacidad_default !== undefined ? Number(body.capacidad_default) : 25;
    const activo = body?.activo !== undefined ? (body.activo ? 1 : 0) : 1;

    if (!nombre || nombre.length > 120) {
      return NextResponse.json(
        { error: 'nombre es obligatorio (máximo 120 caracteres)' },
        { status: 400 }
      );
    }

    if (!TIPOS_ESPACIO.includes(tipo as TipoEspacio)) {
      return NextResponse.json(
        { error: 'tipo inválido (use gimnasio, sala_maquinas, cancha_voleibol u otro)' },
        { status: 400 }
      );
    }

    if (tipoPersonalizadoId !== null) {
      if (!Number.isInteger(tipoPersonalizadoId) || tipoPersonalizadoId <= 0 || tipo !== 'otro') {
        return NextResponse.json(
          { error: 'tipo_personalizado_id debe ser válido y usarse con tipo otro' },
          { status: 400 }
        );
      }
      if (!(await existeTipoEspacioPersonalizado(tipoPersonalizadoId))) {
        return NextResponse.json({ error: 'Tipo de espacio personalizado no encontrado' }, { status: 400 });
      }
    }

    if (!Number.isInteger(capacidad) || capacidad < 1 || capacidad > 500) {
      return NextResponse.json(
        { error: 'capacidad_default debe ser un entero entre 1 y 500' },
        { status: 400 }
      );
    }

    const extraParsed = parseEspacioExtraPayload(body ?? {}, 'create');
    if ('error' in extraParsed) {
      return NextResponse.json({ error: extraParsed.error }, { status: 400 });
    }

    const created = await crearEspacio({
      nombre,
      tipo: tipo as TipoEspacio,
      tipo_personalizado_id: tipoPersonalizadoId,
      capacidad_default: capacidad,
      activo,
      ...extraParsed.data,
    });

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'espacios',
      detalle: `Espacio #${created.id} "${created.nombre}" (${created.tipo}, cap. ${created.capacidad_default}, ${created.nivel_piso}, ${created.estado_operativo})`,
    });

    return NextResponse.json(
      { success: true, espacio: created, message: 'Espacio creado correctamente' },
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes('UNIQUE')) {
      return NextResponse.json(
        { error: 'Ya existe un espacio con ese nombre' },
        { status: 409 }
      );
    }
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
