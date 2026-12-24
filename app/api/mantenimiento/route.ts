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

const CATEGORIAS_MANTENIMIENTO = [
  'infraestructura',
  'servicios_basicos',
  'equipamiento',
  'seguridad',
  'limpieza',
  'otro',
] as const;

const PRIORIDADES_MANTENIMIENTO = [
  'baja',
  'media',
  'alta',
  'critica',
] as const;

const ESTADOS_MANTENIMIENTO = [
  'pendiente',
  'en_proceso',
  'resuelto',
] as const;

type CategoriaMantenimiento = (typeof CATEGORIAS_MANTENIMIENTO)[number];
type PrioridadMantenimiento = (typeof PRIORIDADES_MANTENIMIENTO)[number];
type EstadoMantenimiento = (typeof ESTADOS_MANTENIMIENTO)[number];

interface MantenimientoRow {
  id: number;
  espacio_nombre: string;
  titulo: string;
  categoria: CategoriaMantenimiento;
  prioridad: PrioridadMantenimiento;
  estado: EstadoMantenimiento;
  reportado_por: string;
  asignado_a: string;
  descripcion: string;
  notas_resolucion: string;
  incidente_id: number | null;
  created_at: string | null;
  updated_at: string | null;
}

interface MantenimientoMemoryStore {
  nextId: number;
  items: MantenimientoRow[];
}

const ESTADO_ORDER: Record<EstadoMantenimiento, number> = {
  pendiente: 1,
  en_proceso: 2,
  resuelto: 3,
};

const SELECT_MANTENIMIENTO_FIELDS =
  'id, espacio_nombre, titulo, categoria, prioridad, estado, reportado_por, asignado_a, descripcion, notas_resolucion, incidente_id, created_at, updated_at';

const globalForMantenimiento = globalThis as unknown as {
  __tonwaMantenimientoMemoryStore?: MantenimientoMemoryStore;
};

function getMemoryStore(): MantenimientoMemoryStore {
  if (!globalForMantenimiento.__tonwaMantenimientoMemoryStore) {
    const now = new Date().toISOString();
    globalForMantenimiento.__tonwaMantenimientoMemoryStore = {
      nextId: 4,
      items: [
        {
          id: 1,
          espacio_nombre: 'Cancha Multiuso / Básquetbol',
          titulo: 'Red de aro de básquetbol rota',
          categoria: 'equipamiento',
          prioridad: 'alta',
          estado: 'pendiente',
          reportado_por: 'Sistema',
          asignado_a: 'Encargado de Mantención',
          descripcion:
            'Se detectó rotura en la red del aro norte durante la jornada deportiva; requiere reemplazo.',
          notas_resolucion: '',
          incidente_id: null,
          created_at: now,
          updated_at: now,
        },
        {
          id: 2,
          espacio_nombre: 'Sanitarios / Camarines',
          titulo: 'Reposición de papel higiénico y jabón',
          categoria: 'limpieza',
          prioridad: 'media',
          estado: 'en_proceso',
          reportado_por: 'Sistema',
          asignado_a: 'Personal de Aseo',
          descripcion:
            'Dispensadores de camarines con bajo stock tras alta asistencia de talleres.',
          notas_resolucion: '',
          incidente_id: null,
          created_at: now,
          updated_at: now,
        },
        {
          id: 3,
          espacio_nombre: 'Sala de Máquinas',
          titulo: 'Revisión de polea en máquina dorsal',
          categoria: 'infraestructura',
          prioridad: 'media',
          estado: 'pendiente',
          reportado_por: 'Sistema',
          asignado_a: 'Técnico de Equipamiento',
          descripcion:
            'Polea superior presenta ruido y roce leve en el cable; revisar tensión y lubricación.',
          notas_resolucion: '',
          incidente_id: null,
          created_at: now,
          updated_at: now,
        },
      ],
    };
  }
  return globalForMantenimiento.__tonwaMantenimientoMemoryStore;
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

function parsePositiveId(value: unknown, field = 'id'): number {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`${field} debe ser un entero positivo`);
  }
  return parsed;
}

function parseRequiredText(value: unknown, field: string, maxLen: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLen) {
    throw new ValidationError(`${field} es obligatorio (máximo ${maxLen} caracteres)`);
  }
  return text;
}

function parseOptionalText(value: unknown, field: string, maxLen: number): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} debe ser texto`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(`${field} supera el máximo de ${maxLen} caracteres`);
  }
  return trimmed;
}

function parseCategoria(value: unknown): CategoriaMantenimiento {
  const categoria = typeof value === 'string' ? value.trim() : '';
  if (!CATEGORIAS_MANTENIMIENTO.includes(categoria as CategoriaMantenimiento)) {
    throw new ValidationError(
      `categoria inválida (use ${CATEGORIAS_MANTENIMIENTO.join(', ')})`
    );
  }
  return categoria as CategoriaMantenimiento;
}

function parsePrioridad(value: unknown): PrioridadMantenimiento {
  const prioridad = typeof value === 'string' ? value.trim() : '';
  if (!PRIORIDADES_MANTENIMIENTO.includes(prioridad as PrioridadMantenimiento)) {
    throw new ValidationError(
      `prioridad inválida (use ${PRIORIDADES_MANTENIMIENTO.join(', ')})`
    );
  }
  return prioridad as PrioridadMantenimiento;
}

function parseEstado(value: unknown): EstadoMantenimiento {
  const estado = typeof value === 'string' ? value.trim() : '';
  if (!ESTADOS_MANTENIMIENTO.includes(estado as EstadoMantenimiento)) {
    throw new ValidationError(
      `estado inválido (use ${ESTADOS_MANTENIMIENTO.join(', ')})`
    );
  }
  return estado as EstadoMantenimiento;
}

function parseOptionalIncidenteId(value: unknown): number | null {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  return parsePositiveId(value, 'incidente_id');
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const db = await getD1Binding();
  if (!db) {
    const tickets = [...getMemoryStore().items].sort(
      (a, b) => ESTADO_ORDER[a.estado] - ESTADO_ORDER[b.estado] || b.id - a.id
    );
    return NextResponse.json({ success: true, tickets }, { status: 200 });
  }

  const { results } = await db
    .prepare(
      `SELECT ${SELECT_MANTENIMIENTO_FIELDS} FROM mantenimientos ORDER BY CASE estado WHEN 'pendiente' THEN 1 WHEN 'en_proceso' THEN 2 ELSE 3 END, id DESC`
    )
    .all<MantenimientoRow>();

  return NextResponse.json(
    { success: true, tickets: results ?? [] },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const espacioNombre = parseRequiredText(body.espacio_nombre, 'espacio_nombre', 150);
  const titulo = parseRequiredText(body.titulo, 'titulo', 200);
  const categoria = parseCategoria(body.categoria);
  const prioridad = parsePrioridad(body.prioridad);
  const asignadoA = parseOptionalText(body.asignado_a, 'asignado_a', 150);
  const descripcion = parseOptionalText(body.descripcion, 'descripcion', 1000);
  const incidenteId = parseOptionalIncidenteId(body.incidente_id);
  const reportadoPor = sessionUser.nombre || sessionUser.usuario;

  const db = await getD1Binding();
  let created: MantenimientoRow | null = null;

  if (db) {
    created = await db
      .prepare(
        `INSERT INTO mantenimientos (espacio_nombre, titulo, categoria, prioridad, estado, reportado_por, asignado_a, descripcion, incidente_id) VALUES (?, ?, ?, ?, 'pendiente', ?, ?, ?, ?) RETURNING ${SELECT_MANTENIMIENTO_FIELDS}`
      )
      .bind(
        espacioNombre,
        titulo,
        categoria,
        prioridad,
        reportadoPor,
        asignadoA,
        descripcion,
        incidenteId
      )
      .first<MantenimientoRow>();
  } else {
    const store = getMemoryStore();
    const now = new Date().toISOString();
    created = {
      id: store.nextId++,
      espacio_nombre: espacioNombre,
      titulo,
      categoria,
      prioridad,
      estado: 'pendiente',
      reportado_por: reportadoPor,
      asignado_a: asignadoA,
      descripcion,
      notas_resolucion: '',
      incidente_id: incidenteId,
      created_at: now,
      updated_at: now,
    };
    store.items.push(created);
  }

  if (created) {
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'mantenimientos',
      detalle: `Ticket #${created.id} "${created.titulo}" en ${created.espacio_nombre} (${created.categoria}, prioridad=${created.prioridad})`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      ticket: created,
      message: 'Ticket de mantenimiento creado correctamente',
    },
    { status: 201 }
  );
});

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = parsePositiveId(body.id);

  const db = await getD1Binding();
  let updated: MantenimientoRow | null = null;

  if (db) {
    const existing = await db
      .prepare(`SELECT ${SELECT_MANTENIMIENTO_FIELDS} FROM mantenimientos WHERE id = ?`)
      .bind(id)
      .first<MantenimientoRow>();

    if (!existing) {
      throw new NotFoundError('Ticket de mantenimiento no encontrado');
    }

    const estado =
      body.estado !== undefined ? parseEstado(body.estado) : existing.estado;
    const prioridad =
      body.prioridad !== undefined ? parsePrioridad(body.prioridad) : existing.prioridad;
    const asignadoA =
      body.asignado_a !== undefined
        ? parseOptionalText(body.asignado_a, 'asignado_a', 150)
        : existing.asignado_a;
    const notasResolucion =
      body.notas_resolucion !== undefined
        ? parseOptionalText(body.notas_resolucion, 'notas_resolucion', 1000)
        : existing.notas_resolucion;

    updated = await db
      .prepare(
        `UPDATE mantenimientos SET estado = ?, prioridad = ?, asignado_a = ?, notas_resolucion = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING ${SELECT_MANTENIMIENTO_FIELDS}`
      )
      .bind(estado, prioridad, asignadoA, notasResolucion, id)
      .first<MantenimientoRow>();
  } else {
    const store = getMemoryStore();
    const idx = store.items.findIndex((t) => t.id === id);
    if (idx === -1) {
      throw new NotFoundError('Ticket de mantenimiento no encontrado');
    }

    const existing = store.items[idx];
    const nextRow: MantenimientoRow = {
      ...existing,
      estado: body.estado !== undefined ? parseEstado(body.estado) : existing.estado,
      prioridad:
        body.prioridad !== undefined ? parsePrioridad(body.prioridad) : existing.prioridad,
      asignado_a:
        body.asignado_a !== undefined
          ? parseOptionalText(body.asignado_a, 'asignado_a', 150)
          : existing.asignado_a,
      notas_resolucion:
        body.notas_resolucion !== undefined
          ? parseOptionalText(body.notas_resolucion, 'notas_resolucion', 1000)
          : existing.notas_resolucion,
      updated_at: new Date().toISOString(),
    };
    store.items[idx] = nextRow;
    updated = nextRow;
  }

  if (!updated) {
    throw new NotFoundError('Ticket de mantenimiento no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR',
    entidad: 'mantenimientos',
    detalle: `Ticket #${updated.id} "${updated.titulo}" actualizado (estado=${updated.estado}, prioridad=${updated.prioridad})`,
  });

  return NextResponse.json(
    {
      success: true,
      ticket: updated,
      message: 'Ticket de mantenimiento actualizado correctamente',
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
  if (db) {
    const existing = await db
      .prepare('SELECT id, titulo, espacio_nombre FROM mantenimientos WHERE id = ?')
      .bind(id)
      .first<Pick<MantenimientoRow, 'id' | 'titulo' | 'espacio_nombre'>>();

    if (!existing) {
      throw new NotFoundError('Ticket de mantenimiento no encontrado');
    }

    const res = await db
      .prepare('DELETE FROM mantenimientos WHERE id = ?')
      .bind(id)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      throw new NotFoundError('Ticket de mantenimiento no encontrado');
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'mantenimientos',
      detalle: `Ticket #${existing.id} "${existing.titulo}" (${existing.espacio_nombre}) eliminado`,
    });
  } else {
    const store = getMemoryStore();
    const existing = store.items.find((t) => t.id === id);
    if (!existing) {
      throw new NotFoundError('Ticket de mantenimiento no encontrado');
    }
    store.items = store.items.filter((t) => t.id !== id);

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'mantenimientos',
      detalle: `Ticket #${existing.id} "${existing.titulo}" (${existing.espacio_nombre}) eliminado`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      id,
      message: 'Ticket de mantenimiento eliminado correctamente',
    },
    { status: 200 }
  );
});
