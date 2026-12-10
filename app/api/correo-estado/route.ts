import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi, ValidationError } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarAuditoria } from '@/lib/espacios';
import {
  actualizarParametros,
  listarParametrosPorPrefijo,
  type ParametroRecord,
} from '@/lib/parametros';

const ALERT_KEYS = [
  'correo_alerta_aforo',
  'correo_alerta_incidentes',
  'correo_resumen_diario',
] as const;

const ALIAS_TO_KEY: Record<string, (typeof ALERT_KEYS)[number]> = {
  aforo: 'correo_alerta_aforo',
  incidentes: 'correo_alerta_incidentes',
  resumen_diario: 'correo_resumen_diario',
};

function parseAlertFlag(value: unknown, key: string): '1' | '0' {
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (value === 1 || value === '1' || value === 'true') return '1';
  if (value === 0 || value === '0' || value === 'false') return '0';
  throw new ValidationError(`${key} debe ser booleano o '0'/'1'`);
}

function buildCorreoEstado(rows: ParametroRecord[]) {
  const map = new Map(rows.map((r) => [r.clave, r.valor]));
  const isEnabled = (key: string, fallback = '1') => {
    const val = (map.get(key) ?? fallback).trim().toLowerCase();
    return val === '1' || val === 'true';
  };

  return {
    correo_sistema: map.get('correo_sistema') ?? 'carlos@tonwa.cl',
    correo_destino: map.get('correo_destino') ?? 'cdiaz.sentra@gmail.com',
    proveedor: 'Cloudflare Email Routing',
    estado: 'activo',
    alertas: {
      aforo: isEnabled('correo_alerta_aforo', '1'),
      incidentes: isEnabled('correo_alerta_incidentes', '1'),
      resumen_diario: isEnabled('correo_resumen_diario', '1'),
    },
  };
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);

  const rows = await listarParametrosPorPrefijo('correo_');
  const estadoCorreo = buildCorreoEstado(rows);

  return NextResponse.json(
    {
      success: true,
      ...estadoCorreo,
    },
    { status: 200 }
  );
});

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = await req.json();
  const root: Record<string, unknown> =
    body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const nestedParametros: Record<string, unknown> =
    root.parametros && typeof root.parametros === 'object' && !Array.isArray(root.parametros)
      ? (root.parametros as Record<string, unknown>)
      : {};
  const nestedAlertas: Record<string, unknown> =
    root.alertas && typeof root.alertas === 'object' && !Array.isArray(root.alertas)
      ? (root.alertas as Record<string, unknown>)
      : {};

  const updates: Record<string, string> = {};

  for (const key of ALERT_KEYS) {
    const raw =
      root[key] !== undefined ? root[key] : nestedParametros[key];
    if (raw !== undefined) {
      updates[key] = parseAlertFlag(raw, key);
    }
  }

  for (const [alias, key] of Object.entries(ALIAS_TO_KEY)) {
    if (nestedAlertas[alias] !== undefined && updates[key] === undefined) {
      updates[key] = parseAlertFlag(nestedAlertas[alias], alias);
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new ValidationError(
      'Debe proporcionar al menos una alerta válida (correo_alerta_aforo, correo_alerta_incidentes, correo_resumen_diario)'
    );
  }

  await actualizarParametros(updates);
  const rows = await listarParametrosPorPrefijo('correo_');
  const estadoCorreo = buildCorreoEstado(rows);

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR_CORREO_ALERTAS',
    entidad: 'parametros',
    detalle: `Alertas de correo actualizadas: ${Object.entries(updates)
      .map(([k, v]) => `${k}=${v}`)
      .join(', ')}`,
  });

  return NextResponse.json(
    {
      success: true,
      ...estadoCorreo,
      message: 'Configuración de alertas de correo actualizada',
    },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const rows = await listarParametrosPorPrefijo('correo_');
  const estadoCorreo = buildCorreoEstado(rows);

  const from = estadoCorreo.correo_sistema || 'carlos@tonwa.cl';
  const to = estadoCorreo.correo_destino || 'cdiaz.sentra@gmail.com';
  const asunto =
    typeof body.asunto === 'string' && body.asunto.trim()
      ? body.asunto.trim()
      : 'Prueba de correo saliente — Tonwa Gym (gym.tonwa.cl)';
  const mensaje =
    typeof body.mensaje === 'string' && body.mensaje.trim()
      ? body.mensaje.trim()
      : `Hola Carlos,\n\nEste es un correo real enviado desde Tonwa Gym (https://gym.tonwa.cl/) usando ${from} vía Cloudflare Email Routing.\n\nEnviado por: ${sessionUser.nombre} (@${sessionUser.usuario})\nFecha UTC: ${new Date().toISOString()}\n\nSaludos,\nTonwa Gym`;

  const cfWorkersSpec = 'cloudflare:workers';
  const cfEmailSpec = 'cloudflare:email';

  let sendEmailBinding: { send: (msg: unknown) => Promise<void> } | null = null;
  try {
    const cfMod = (await import(/* @vite-ignore */ cfWorkersSpec)) as {
      env?: { SEND_EMAIL?: { send: (msg: unknown) => Promise<void> } };
    };
    sendEmailBinding = cfMod?.env?.SEND_EMAIL ?? null;
  } catch {
    sendEmailBinding = null;
  }

  if (!sendEmailBinding) {
    return NextResponse.json(
      {
        success: false,
        error:
          'El binding SEND_EMAIL solo está disponible en Cloudflare Workers (producción gym.tonwa.cl).',
      },
      { status: 503 }
    );
  }

  const emailMod = (await import(/* @vite-ignore */ cfEmailSpec)) as {
    EmailMessage: new (from: string, to: string, raw: string) => unknown;
  };

  const messageId = `<tonwa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@tonwa.cl>`;
  const rawMime = [
    `From: Tonwa Gym <${from}>`,
    `To: ${to}`,
    `Subject: ${asunto}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: ${messageId}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset=utf-8`,
    ``,
    mensaje,
  ].join('\r\n');

  const emailMessage = new emailMod.EmailMessage(from, to, rawMime);
  await sendEmailBinding.send(emailMessage);

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ENVIAR_CORREO_PRUEBA',
    entidad: 'correo',
    detalle: `Correo enviado desde ${from} hacia ${to} (${asunto})`,
  });

  return NextResponse.json(
    {
      success: true,
      from,
      to,
      asunto,
      message: `Correo enviado correctamente desde ${from} hacia ${to}`,
    },
    { status: 200 }
  );
});
