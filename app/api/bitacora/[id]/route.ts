import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/espacios';
import {
  actualizarBitacora,
  CATEGORIAS_BITACORA,
  ESTADOS_BITACORA,
  PRIORIDADES_OPERATIVAS,
  type CategoriaBitacora,
  type EstadoBitacora,
  type PrioridadOperativa,
} from '@/lib/plan-maestro';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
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

    const { id: rawId } = await context.params;
    const id = parseInt(rawId, 10);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const updates: {
      estado?: EstadoBitacora;
      acciones?: string | null;
      responsable_solucion?: string | null;
      prioridad?: PrioridadOperativa;
      descripcion?: string;
      categoria?: CategoriaBitacora;
      resuelto_at?: string | null;
    } = {};

    if (body?.estado !== undefined) {
      const estado = typeof body.estado === 'string' ? body.estado.trim() : '';
      if (!ESTADOS_BITACORA.includes(estado as EstadoBitacora)) {
        return NextResponse.json(
          { error: 'estado inválido (use abierto, en_proceso, resuelto o cerrado)' },
          { status: 400 }
        );
      }
      updates.estado = estado as EstadoBitacora;
    }

    if (body?.prioridad !== undefined) {
      const prioridad = typeof body.prioridad === 'string' ? body.prioridad.trim() : '';
      if (!PRIORIDADES_OPERATIVAS.includes(prioridad as PrioridadOperativa)) {
        return NextResponse.json(
          { error: 'prioridad inválida (use baja, media, alta o critica)' },
          { status: 400 }
        );
      }
      updates.prioridad = prioridad as PrioridadOperativa;
    }

    if (body?.categoria !== undefined) {
      const categoria = typeof body.categoria === 'string' ? body.categoria.trim() : '';
      if (!CATEGORIAS_BITACORA.includes(categoria as CategoriaBitacora)) {
        return NextResponse.json({ error: 'categoria inválida' }, { status: 400 });
      }
      updates.categoria = categoria as CategoriaBitacora;
    }

    if (body?.descripcion !== undefined) {
      const descripcion = typeof body.descripcion === 'string' ? body.descripcion.trim() : '';
      if (!descripcion || descripcion.length > 1000) {
        return NextResponse.json(
          { error: 'descripcion debe tener entre 1 y 1000 caracteres' },
          { status: 400 }
        );
      }
      updates.descripcion = descripcion;
    }

    if (body?.acciones !== undefined) {
      updates.acciones =
        typeof body.acciones === 'string' ? body.acciones.trim() || null : null;
    }

    if (body?.responsable_solucion !== undefined) {
      updates.responsable_solucion =
        typeof body.responsable_solucion === 'string'
          ? body.responsable_solucion.trim() || null
          : null;
    }

    if (body?.resuelto_at !== undefined) {
      updates.resuelto_at =
        typeof body.resuelto_at === 'string' ? body.resuelto_at.trim() || null : null;
    }

    const updated = await actualizarBitacora(id, updates);
    if (!updated) {
      return NextResponse.json({ error: 'Registro de bitácora no encontrado' }, { status: 404 });
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ACTUALIZAR_BITACORA',
      entidad: 'bitacora_incidentes',
      detalle: `Bitácora #${updated.id} actualizada (estado: ${updated.estado})`,
    });

    return NextResponse.json(
      { success: true, registro: updated, message: 'Registro de bitácora actualizado' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
