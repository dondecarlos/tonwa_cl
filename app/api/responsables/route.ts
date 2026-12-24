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

const TIPOS_RESPONSABLE_BASE = [
  'trabajador',
  'profesor',
  'encargado_area',
  'club',
  'particular',
] as const;

type TipoResponsable = string;

export interface ResponsableRow {
  id: number;
  nombre: string;
  tipo: TipoResponsable;
  rut: string;
  telefono: string;
  correo: string;
  especialidades: string;
  activo: number;
  created_at: string | null;
}

interface ResponsablesMemoryStore {
  nextId: number;
  items: ResponsableRow[];
}

const globalForResponsables = globalThis as unknown as {
  __tonwaResponsablesMemoryStore?: ResponsablesMemoryStore;
};

function getMemoryStore(): ResponsablesMemoryStore {
  if (!globalForResponsables.__tonwaResponsablesMemoryStore) {
    globalForResponsables.__tonwaResponsablesMemoryStore = {
      nextId: 1,
      items: [],
    };
  }
  return globalForResponsables.__tonwaResponsablesMemoryStore;
}

export function buscarResponsableMemoria(id: number): ResponsableRow | null {
  return getMemoryStore().items.find((item) => item.id === id) ?? null;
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

function parseNombre(value: unknown): string {
  const nombre = typeof value === 'string' ? value.trim() : '';
  if (!nombre || nombre.length > 150) {
    throw new ValidationError('nombre es obligatorio (máximo 150 caracteres)');
  }
  return nombre;
}

let responsablesSchemaChecked = false;

async function ensureCustomTiposSchema(db: D1Database): Promise<void> {
  if (responsablesSchemaChecked) return;
  const row = await db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'responsables'")
    .first<{ sql?: string }>();
  const ddl = row?.sql ?? '';
  if (ddl && /CHECK\s*\(/i.test(ddl)) {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS responsables_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        tipo TEXT NOT NULL,
        rut TEXT NOT NULL DEFAULT '',
        telefono TEXT NOT NULL DEFAULT '',
        correo TEXT NOT NULL DEFAULT '',
        especialidades TEXT NOT NULL DEFAULT '',
        activo INTEGER NOT NULL DEFAULT 1,
        created_at TEXT DEFAULT CURRENT_TIMESTAMP
      )`),
      db.prepare(
        'INSERT INTO responsables_new (id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at) SELECT id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at FROM responsables'
      ),
      db.prepare('DROP TABLE responsables'),
      db.prepare('ALTER TABLE responsables_new RENAME TO responsables'),
      db.prepare(
        'CREATE INDEX IF NOT EXISTS idx_responsables_internos_activos ON responsables(activo, tipo, nombre)'
      ),
    ]);
  }
  responsablesSchemaChecked = true;
}

function parseTipo(value: unknown): TipoResponsable {
  const raw = typeof value === 'string' ? value.trim() : '';
  const tipo = raw.replace(/\s+/g, ' ').toLowerCase();
  if (!tipo || tipo.length < 2 || tipo.length > 40) {
    throw new ValidationError(
      'tipo inválido (debe tener entre 2 y 40 caracteres)'
    );
  }
  if (!/^[a-z0-9áéíóúüñ][a-z0-9áéíóúüñ _-]*[a-z0-9áéíóúüñ]$/.test(tipo)) {
    throw new ValidationError(
      'tipo inválido (usa letras, números, espacios, guiones o guión bajo)'
    );
  }
  if ((TIPOS_RESPONSABLE_BASE as readonly string[]).includes(tipo)) {
    return tipo;
  }
  return tipo;
}

function parseOptionalText(value: unknown, field: string, maxLen = 300): string {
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

function parseActivo(value: unknown, defaultValue: 0 | 1 = 1): 0 | 1 {
  if (value === undefined) return defaultValue;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === 1 || value === '1' || value === 'true') return 1;
  if (value === 0 || value === '0' || value === 'false') return 0;
  throw new ValidationError('activo debe ser booleano o 0/1');
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const db = await getD1Binding();
  if (!db) {
    const responsables = [...getMemoryStore().items].sort(
      (a, b) => b.activo - a.activo || a.nombre.localeCompare(b.nombre)
    );
    return NextResponse.json({ success: true, responsables }, { status: 200 });
  }

  const { results } = await db
    .prepare(
      'SELECT id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at FROM responsables ORDER BY activo DESC, nombre ASC'
    )
    .all<ResponsableRow>();

  return NextResponse.json(
    { success: true, responsables: results ?? [] },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const nombre = parseNombre(body.nombre);
  const tipo = parseTipo(body.tipo);
  const rut = parseOptionalText(body.rut, 'rut', 30);
  const telefono = parseOptionalText(body.telefono, 'telefono', 40);
  const correo = parseOptionalText(body.correo, 'correo', 150);
  const especialidades = parseOptionalText(body.especialidades, 'especialidades', 500);
  const activo = parseActivo(body.activo, 1);

  const db = await getD1Binding();
  let created: ResponsableRow | null = null;

  if (db) {
    await ensureCustomTiposSchema(db);
    created = await db
      .prepare(
        'INSERT INTO responsables (nombre, tipo, rut, telefono, correo, especialidades, activo) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at'
      )
      .bind(nombre, tipo, rut, telefono, correo, especialidades, activo)
      .first<ResponsableRow>();
  } else {
    const store = getMemoryStore();
    created = {
      id: store.nextId++,
      nombre,
      tipo,
      rut,
      telefono,
      correo,
      especialidades,
      activo,
      created_at: new Date().toISOString(),
    };
    store.items.push(created);
  }

  if (created) {
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: 'responsables',
      detalle: `Responsable #${created.id} "${created.nombre}" (${created.tipo})`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      responsable: created,
      message: 'Responsable creado correctamente',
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
  let updated: ResponsableRow | null = null;

  if (db) {
    await ensureCustomTiposSchema(db);
    const existing = await db
      .prepare(
        'SELECT id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at FROM responsables WHERE id = ?'
      )
      .bind(id)
      .first<ResponsableRow>();

    if (!existing) {
      throw new NotFoundError('Responsable no encontrado');
    }

    const nombre =
      body.nombre !== undefined ? parseNombre(body.nombre) : existing.nombre;
    const tipo =
      body.tipo !== undefined ? parseTipo(body.tipo) : existing.tipo;
    const rut =
      body.rut !== undefined ? parseOptionalText(body.rut, 'rut', 30) : existing.rut;
    const telefono =
      body.telefono !== undefined
        ? parseOptionalText(body.telefono, 'telefono', 40)
        : existing.telefono;
    const correo =
      body.correo !== undefined
        ? parseOptionalText(body.correo, 'correo', 150)
        : existing.correo;
    const especialidades =
      body.especialidades !== undefined
        ? parseOptionalText(body.especialidades, 'especialidades', 500)
        : existing.especialidades;
    const activo =
      body.activo !== undefined
        ? parseActivo(body.activo, existing.activo ? 1 : 0)
        : existing.activo;

    updated = await db
      .prepare(
        'UPDATE responsables SET nombre = ?, tipo = ?, rut = ?, telefono = ?, correo = ?, especialidades = ?, activo = ? WHERE id = ? RETURNING id, nombre, tipo, rut, telefono, correo, especialidades, activo, created_at'
      )
      .bind(nombre, tipo, rut, telefono, correo, especialidades, activo, id)
      .first<ResponsableRow>();
  } else {
    const store = getMemoryStore();
    const idx = store.items.findIndex((r) => r.id === id);
    if (idx === -1) {
      throw new NotFoundError('Responsable no encontrado');
    }
    const existing = store.items[idx];
    const nextRow: ResponsableRow = {
      ...existing,
      nombre: body.nombre !== undefined ? parseNombre(body.nombre) : existing.nombre,
      tipo: body.tipo !== undefined ? parseTipo(body.tipo) : existing.tipo,
      rut: body.rut !== undefined ? parseOptionalText(body.rut, 'rut', 30) : existing.rut,
      telefono:
        body.telefono !== undefined
          ? parseOptionalText(body.telefono, 'telefono', 40)
          : existing.telefono,
      correo:
        body.correo !== undefined
          ? parseOptionalText(body.correo, 'correo', 150)
          : existing.correo,
      especialidades:
        body.especialidades !== undefined
          ? parseOptionalText(body.especialidades, 'especialidades', 500)
          : existing.especialidades,
      activo:
        body.activo !== undefined
          ? parseActivo(body.activo, existing.activo ? 1 : 0)
          : existing.activo,
    };
    store.items[idx] = nextRow;
    updated = nextRow;
  }

  if (!updated) {
    throw new NotFoundError('Responsable no encontrado');
  }

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR',
    entidad: 'responsables',
    detalle: `Responsable #${updated.id} "${updated.nombre}" (${updated.tipo}, activo=${updated.activo}) actualizado`,
  });

  return NextResponse.json(
    {
      success: true,
      responsable: updated,
      message: 'Responsable actualizado correctamente',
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
    await ensureCustomTiposSchema(db);
    const existing = await db
      .prepare('SELECT id, nombre, tipo FROM responsables WHERE id = ?')
      .bind(id)
      .first<Pick<ResponsableRow, 'id' | 'nombre' | 'tipo'>>();

    if (!existing) {
      throw new NotFoundError('Responsable no encontrado');
    }

    const res = await db
      .prepare('DELETE FROM responsables WHERE id = ?')
      .bind(id)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      throw new NotFoundError('Responsable no encontrado');
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'responsables',
      detalle: `Responsable #${existing.id} "${existing.nombre}" (${existing.tipo}) eliminado`,
    });
  } else {
    const store = getMemoryStore();
    const existing = store.items.find((r) => r.id === id);
    if (!existing) {
      throw new NotFoundError('Responsable no encontrado');
    }
    store.items = store.items.filter((r) => r.id !== id);

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'responsables',
      detalle: `Responsable #${existing.id} "${existing.nombre}" (${existing.tipo}) eliminado`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      id,
      message: 'Responsable eliminado correctamente',
    },
    { status: 200 }
  );
});
