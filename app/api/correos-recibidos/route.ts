import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  NotFoundError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarAuditoria } from '@/lib/espacios';

interface CorreoRecibidoRow {
  id: number;
  remitente: string;
  destinatario: string;
  asunto: string;
  cuerpo: string;
  leido: number;
  recibido_at: string | null;
}

async function getD1Binding(): Promise<D1Database | null> {
  const cfWorkersSpec = 'cloudflare:workers';
  try {
    const cfMod = (await import(/* @vite-ignore */ cfWorkersSpec)) as {
      env?: { DB?: D1Database };
    };
    return cfMod?.env?.DB ?? null;
  } catch {
    return null;
  }
}

function parsePositiveId(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError('id debe ser un entero positivo');
  }
  return parsed;
}

function parseLeido(value: unknown): 0 | 1 {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === 1 || value === '1' || value === 'true') return 1;
  if (value === 0 || value === '0' || value === 'false') return 0;
  throw new ValidationError('leido debe ser booleano o 0/1');
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const db = await getD1Binding();
  if (!db) {
    return NextResponse.json(
      {
        success: true,
        correos: [],
        sin_leer: 0,
      },
      { status: 200 }
    );
  }

  const [{ results }, countRow] = await Promise.all([
    db
      .prepare(
        'SELECT id, remitente, destinatario, asunto, cuerpo, leido, recibido_at FROM correos_recibidos ORDER BY id DESC LIMIT 50'
      )
      .all<CorreoRecibidoRow>(),
    db
      .prepare('SELECT COUNT(*) AS count FROM correos_recibidos WHERE leido = 0')
      .first<{ count: number }>(),
  ]);

  const correos = results ?? [];
  const sinLeer = Number(
    countRow?.count ?? correos.filter((c) => Number(c.leido) === 0).length
  );

  return NextResponse.json(
    {
      success: true,
      correos,
      sin_leer: sinLeer,
    },
    { status: 200 }
  );
});

export const PATCH = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = parsePositiveId(body.id);
  const leido = parseLeido(body.leido);

  const db = await getD1Binding();
  if (!db) {
    return NextResponse.json(
      {
        success: false,
        error: 'El binding DB solo está disponible en Cloudflare Workers.',
      },
      { status: 503 }
    );
  }

  const res = await db
    .prepare('UPDATE correos_recibidos SET leido = ? WHERE id = ?')
    .bind(leido, id)
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    throw new NotFoundError('Correo no encontrado');
  }

  return NextResponse.json(
    {
      success: true,
      id,
      leido,
    },
    { status: 200 }
  );
});

export const DELETE = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador']);
  await apiRateLimiter(sessionUser.usuario);

  const queryId = new URL(req.url).searchParams.get('id');
  let rawId: unknown = queryId;
  if (rawId === null || rawId === '') {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    rawId = body.id;
  }
  const id = parsePositiveId(rawId);

  const db = await getD1Binding();
  if (!db) {
    return NextResponse.json(
      {
        success: false,
        error: 'El binding DB solo está disponible en Cloudflare Workers.',
      },
      { status: 503 }
    );
  }

  const res = await db
    .prepare('DELETE FROM correos_recibidos WHERE id = ?')
    .bind(id)
    .run();

  if ((res.meta?.changes ?? 0) === 0) {
    throw new NotFoundError('Correo no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ELIMINAR_CORREO_RECIBIDO',
    entidad: 'correos_recibidos',
    detalle: `Correo recibido #${id} eliminado de la bandeja`,
  });

  return NextResponse.json(
    {
      success: true,
      id,
      message: 'Correo eliminado',
    },
    { status: 200 }
  );
});
