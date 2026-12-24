import { NextRequest, NextResponse } from 'next/server';
import type { D1Database } from '@cloudflare/workers-types';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  requireSession,
  withApi,
} from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { registrarAuditoria } from '@/lib/espacios';
import { obtenerFechaHoraChile } from '@/lib/chile-time';

type ConfigTipo = 'centro_costo' | 'categoria';

interface InventarioConfigRow {
  id: number;
  codigo: string;
  nombre: string;
  activo: number;
  created_at: string;
  updated_at: string;
}

interface InventarioConfigMemoryStore {
  nextCentroId: number;
  nextCategoriaId: number;
  centros_costo: InventarioConfigRow[];
  categorias: InventarioConfigRow[];
}

const SEED_CENTROS_COSTO: ReadonlyArray<{ codigo: string; nombre: string }> = [
  { codigo: 'BOD', nombre: 'Bodega Central' },
  { codigo: 'GYM', nombre: 'Sala de Máquinas' },
  { codigo: 'CAN', nombre: 'Cancha Multipropósito' },
  { codigo: 'ESG', nombre: 'Sala de Esgrima' },
  { codigo: 'ADM', nombre: 'Administración' },
];

const SEED_CATEGORIAS: ReadonlyArray<{ codigo: string; nombre: string }> = [
  { codigo: 'BAL', nombre: 'Balones' },
  { codigo: 'RED', nombre: 'Redes y Mallas' },
  { codigo: 'EQP', nombre: 'Equipamiento Deportivo' },
  { codigo: 'ROP', nombre: 'Indumentaria / Petos' },
  { codigo: 'ACC', nombre: 'Accesorios y Conos' },
  { codigo: 'LIM', nombre: 'Limpieza' },
  { codigo: 'OTR', nombre: 'Otro' },
];

const globalForConfig = globalThis as unknown as {
  __tonwaInventarioConfigMemoryStore?: InventarioConfigMemoryStore;
  __tonwaInventarioConfigD1Ensured?: boolean;
};

function getMemoryStore(): InventarioConfigMemoryStore {
  if (!globalForConfig.__tonwaInventarioConfigMemoryStore) {
    const now = obtenerFechaHoraChile().timestamp;
    globalForConfig.__tonwaInventarioConfigMemoryStore = {
      nextCentroId: SEED_CENTROS_COSTO.length + 1,
      nextCategoriaId: SEED_CATEGORIAS.length + 1,
      centros_costo: SEED_CENTROS_COSTO.map((seed, index) => ({
        id: index + 1,
        codigo: seed.codigo,
        nombre: seed.nombre,
        activo: 1,
        created_at: now,
        updated_at: now,
      })),
      categorias: SEED_CATEGORIAS.map((seed, index) => ({
        id: index + 1,
        codigo: seed.codigo,
        nombre: seed.nombre,
        activo: 1,
        created_at: now,
        updated_at: now,
      })),
    };
  }
  return globalForConfig.__tonwaInventarioConfigMemoryStore;
}

async function getD1Binding(): Promise<D1Database | null> {
  try {
    // @ts-expect-error cloudflare:workers is provided at runtime by Cloudflare Workers
    const cfMod = await import('cloudflare:workers');
    const env = (cfMod as { env?: { DB?: D1Database } }).env;
    return env?.DB ?? null;
  } catch {
    return null;
  }
}

async function ensureConfigTables(db: D1Database): Promise<void> {
  if (globalForConfig.__tonwaInventarioConfigD1Ensured) {
    return;
  }

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS inventario_centros_costo (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        codigo TEXT NOT NULL UNIQUE,
        nombre TEXT NOT NULL,
        activo INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS inventario_categorias (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        codigo TEXT NOT NULL UNIQUE,
        nombre TEXT NOT NULL,
        activo INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`
    )
    .run();

  for (const seed of SEED_CENTROS_COSTO) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO inventario_centros_costo (codigo, nombre) VALUES (?, ?)'
      )
      .bind(seed.codigo, seed.nombre)
      .run();
  }

  for (const seed of SEED_CATEGORIAS) {
    await db
      .prepare(
        'INSERT OR IGNORE INTO inventario_categorias (codigo, nombre) VALUES (?, ?)'
      )
      .bind(seed.codigo, seed.nombre)
      .run();
  }

  globalForConfig.__tonwaInventarioConfigD1Ensured = true;
}

function getTableName(tipo: ConfigTipo): 'inventario_centros_costo' | 'inventario_categorias' {
  return tipo === 'centro_costo' ? 'inventario_centros_costo' : 'inventario_categorias';
}

function getTipoLabel(tipo: ConfigTipo): string {
  return tipo === 'centro_costo' ? 'Centro de costo' : 'Categoría';
}

function parseTipo(value: unknown): ConfigTipo {
  const tipo = typeof value === 'string' ? value.trim() : '';
  if (tipo !== 'centro_costo' && tipo !== 'categoria') {
    throw new ValidationError("tipo inválido (use 'centro_costo' o 'categoria')");
  }
  return tipo;
}

function parseCodigo(value: unknown): string {
  const codigo = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[A-Z0-9]{2,6}$/.test(codigo)) {
    throw new ValidationError(
      'codigo debe tener entre 2 y 6 caracteres alfanuméricos en mayúsculas'
    );
  }
  return codigo;
}

function parseNombre(value: unknown): string {
  const nombre = typeof value === 'string' ? value.trim() : '';
  if (nombre.length < 2 || nombre.length > 80) {
    throw new ValidationError('nombre debe tener entre 2 y 80 caracteres');
  }
  return nombre;
}

function parsePositiveId(value: unknown): number {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError('id debe ser un entero positivo');
  }
  return parsed;
}

function parseActivo(value: unknown, defaultValue: 0 | 1 = 1): 0 | 1 {
  if (value === undefined || value === null) return defaultValue;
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
    const store = getMemoryStore();
    return NextResponse.json(
      {
        success: true,
        centros_costo: [...store.centros_costo].sort((a, b) => a.id - b.id),
        categorias: [...store.categorias].sort((a, b) => a.id - b.id),
      },
      { status: 200 }
    );
  }

  await ensureConfigTables(db);

  const [centrosRes, categoriasRes] = await Promise.all([
    db
      .prepare(
        'SELECT id, codigo, nombre, activo, created_at, updated_at FROM inventario_centros_costo ORDER BY id ASC'
      )
      .all<InventarioConfigRow>(),
    db
      .prepare(
        'SELECT id, codigo, nombre, activo, created_at, updated_at FROM inventario_categorias ORDER BY id ASC'
      )
      .all<InventarioConfigRow>(),
  ]);

  return NextResponse.json(
    {
      success: true,
      centros_costo: centrosRes.results ?? [],
      categorias: categoriasRes.results ?? [],
    },
    { status: 200 }
  );
});

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tipo = parseTipo(body.tipo);
  const codigo = parseCodigo(body.codigo);
  const nombre = parseNombre(body.nombre);
  const tableName = getTableName(tipo);
  const label = getTipoLabel(tipo);
  const now = obtenerFechaHoraChile().timestamp;

  const db = await getD1Binding();
  let created: InventarioConfigRow | null = null;

  if (db) {
    await ensureConfigTables(db);

    const dup = await db
      .prepare(`SELECT id FROM ${tableName} WHERE codigo = ?`)
      .bind(codigo)
      .first<{ id: number }>();

    if (dup) {
      throw new ConflictError(`${label} con código "${codigo}" ya existe`);
    }

    created = await db
      .prepare(
        `INSERT INTO ${tableName} (codigo, nombre, activo, created_at, updated_at)
         VALUES (?, ?, 1, ?, ?)
         RETURNING id, codigo, nombre, activo, created_at, updated_at`
      )
      .bind(codigo, nombre, now, now)
      .first<InventarioConfigRow>();
  } else {
    const store = getMemoryStore();
    const list = tipo === 'centro_costo' ? store.centros_costo : store.categorias;
    if (list.some((item) => item.codigo === codigo)) {
      throw new ConflictError(`${label} con código "${codigo}" ya existe`);
    }

    const nextId =
      tipo === 'centro_costo' ? store.nextCentroId++ : store.nextCategoriaId++;

    created = {
      id: nextId,
      codigo,
      nombre,
      activo: 1,
      created_at: now,
      updated_at: now,
    };
    list.push(created);
  }

  if (created) {
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'CREAR',
      entidad: tableName,
      detalle: `${label} #${created.id} [${created.codigo}] "${created.nombre}" creado`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      tipo,
      item: created,
      message: `${label} creado correctamente`,
    },
    { status: 201 }
  );
});

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const tipo = parseTipo(body.tipo);
  const id = parsePositiveId(body.id);

  if (body.nombre === undefined && body.activo === undefined) {
    throw new ValidationError('Debe enviar nombre o activo para actualizar');
  }

  const tableName = getTableName(tipo);
  const label = getTipoLabel(tipo);
  const now = obtenerFechaHoraChile().timestamp;

  const db = await getD1Binding();
  let existing: InventarioConfigRow | null = null;
  let updated: InventarioConfigRow | null = null;

  if (db) {
    await ensureConfigTables(db);

    existing = await db
      .prepare(
        `SELECT id, codigo, nombre, activo, created_at, updated_at FROM ${tableName} WHERE id = ?`
      )
      .bind(id)
      .first<InventarioConfigRow>();

    if (!existing) {
      throw new NotFoundError(`${label} no encontrado`);
    }

    const nextNombre =
      body.nombre !== undefined ? parseNombre(body.nombre) : existing.nombre;
    const nextActivo =
      body.activo !== undefined
        ? parseActivo(body.activo)
        : (existing.activo ? 1 : 0);

    updated = await db
      .prepare(
        `UPDATE ${tableName}
         SET nombre = ?, activo = ?, updated_at = ?
         WHERE id = ?
         RETURNING id, codigo, nombre, activo, created_at, updated_at`
      )
      .bind(nextNombre, nextActivo, now, id)
      .first<InventarioConfigRow>();
  } else {
    const store = getMemoryStore();
    const list = tipo === 'centro_costo' ? store.centros_costo : store.categorias;
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new NotFoundError(`${label} no encontrado`);
    }

    existing = list[idx];
    const nextNombre =
      body.nombre !== undefined ? parseNombre(body.nombre) : existing.nombre;
    const nextActivo =
      body.activo !== undefined
        ? parseActivo(body.activo)
        : (existing.activo ? 1 : 0);

    updated = {
      ...existing,
      nombre: nextNombre,
      activo: nextActivo,
      updated_at: now,
    };
    list[idx] = updated;
  }

  if (!updated || !existing) {
    throw new NotFoundError(`${label} no encontrado`);
  }

  const cambios: string[] = [];
  if (existing.nombre !== updated.nombre) {
    cambios.push(`nombre: "${existing.nombre}" -> "${updated.nombre}"`);
  }
  if (existing.activo !== updated.activo) {
    cambios.push(`activo: ${existing.activo} -> ${updated.activo}`);
  }
  const detalleCambios =
    cambios.length > 0
      ? cambios.join(' · ')
      : `nombre: "${existing.nombre}" -> "${updated.nombre}"`;

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR',
    entidad: tableName,
    detalle: `${label} #${updated.id} [${updated.codigo}] actualizado (${detalleCambios})`,
  });

  return NextResponse.json(
    {
      success: true,
      tipo,
      item: updated,
      message: `${label} actualizado correctamente`,
    },
    { status: 200 }
  );
});
