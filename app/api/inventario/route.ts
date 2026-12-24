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
import { obtenerFechaHoraChile } from '@/lib/chile-time';

const CATEGORIAS_INVENTARIO = [
  'balones',
  'redes',
  'equipamiento',
  'ropa',
  'accesorios',
  'limpieza',
  'otro',
] as const;

const ESTADOS_CALIDAD = [
  'excelente',
  'bueno',
  'regular',
  'critico',
] as const;

const TIPOS_MOVIMIENTO = [
  'ingreso_nuevo',
  'entrega_prestamo',
  'devolucion',
  'danado',
  'perdido',
  'baja',
] as const;

type CategoriaInventario = (typeof CATEGORIAS_INVENTARIO)[number];
type EstadoCalidad = (typeof ESTADOS_CALIDAD)[number];
type TipoMovimiento = (typeof TIPOS_MOVIMIENTO)[number];
type EstadoPrestamo = 'activo' | 'devuelto' | 'cerrado';

const CATEGORIA_CODIGO_MAP: Record<CategoriaInventario, string> = {
  balones: 'BAL',
  redes: 'RED',
  equipamiento: 'EQP',
  ropa: 'ROP',
  accesorios: 'ACC',
  limpieza: 'LIM',
  otro: 'OTR',
};

interface InventarioItemRow {
  id: number;
  codigo: string;
  nombre: string;
  categoria: CategoriaInventario;
  centro_costo_codigo: string;
  stock_total: number;
  stock_disponible: number;
  stock_en_uso: number;
  stock_danado: number;
  stock_perdido: number;
  stock_baja: number;
  estado_calidad: EstadoCalidad;
  ubicacion_base: string;
  notas: string;
  created_at: string | null;
  updated_at: string | null;
}

interface InventarioMovimientoRow {
  id: number;
  item_id: number;
  item_nombre: string;
  tipo: TipoMovimiento;
  cantidad: number;
  espacio_destino: string;
  responsable_nombre: string;
  responsable_cargo: string;
  autorizado_por: string;
  estado_prestamo: EstadoPrestamo;
  motivo: string;
  fecha: string;
  created_at: string | null;
}

interface InventarioResumen {
  total_unidades: number;
  disponibles: number;
  en_uso: number;
  danados: number;
  perdidos: number;
  bajas: number;
  prestamos_activos: number;
}

interface InventarioMemoryStore {
  nextItemId: number;
  nextMovimientoId: number;
  items: InventarioItemRow[];
  movimientos: InventarioMovimientoRow[];
}

const SELECT_ITEM_FIELDS =
  'id, codigo, nombre, categoria, centro_costo_codigo, stock_total, stock_disponible, stock_en_uso, stock_danado, stock_perdido, stock_baja, estado_calidad, ubicacion_base, notas, created_at, updated_at';

const SELECT_MOVIMIENTO_FIELDS =
  'id, item_id, item_nombre, tipo, cantidad, espacio_destino, responsable_nombre, responsable_cargo, autorizado_por, estado_prestamo, motivo, fecha, created_at';

const globalForInventario = globalThis as unknown as {
  __tonwaInventarioMemoryStore?: InventarioMemoryStore;
  __tonwaInventarioCentroCostoEnsured?: boolean;
};

function getMemoryStore(): InventarioMemoryStore {
  if (!globalForInventario.__tonwaInventarioMemoryStore) {
    const now = obtenerFechaHoraChile().timestamp;
    globalForInventario.__tonwaInventarioMemoryStore = {
      nextItemId: 5,
      nextMovimientoId: 1,
      items: [
        {
          id: 1,
          codigo: 'INV-001',
          nombre: 'Balones de Vóleibol',
          categoria: 'balones',
          centro_costo_codigo: 'BOD',
          stock_total: 10,
          stock_disponible: 0,
          stock_en_uso: 6,
          stock_danado: 2,
          stock_perdido: 2,
          stock_baja: 0,
          estado_calidad: 'regular',
          ubicacion_base: 'Sala 1 (4), Sala 2 (1), Sala 3 (1)',
          notas:
            'Dotación inicial distribuida en salas; 2 unidades dañadas en revisión y 2 extraviadas.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 2,
          codigo: 'INV-002',
          nombre: 'Redes de Arco de Fútbol',
          categoria: 'redes',
          centro_costo_codigo: 'BOD',
          stock_total: 4,
          stock_disponible: 1,
          stock_en_uso: 2,
          stock_danado: 1,
          stock_perdido: 0,
          stock_baja: 0,
          estado_calidad: 'regular',
          ubicacion_base: 'Cancha Principal',
          notas:
            '2 redes instaladas en cancha, 1 de repuesto en bodega y 1 con rotura parcial.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 3,
          codigo: 'INV-003',
          nombre: 'Petos Deportivos (Ropa)',
          categoria: 'ropa',
          centro_costo_codigo: 'BOD',
          stock_total: 30,
          stock_disponible: 26,
          stock_en_uso: 4,
          stock_danado: 0,
          stock_perdido: 0,
          stock_baja: 0,
          estado_calidad: 'bueno',
          ubicacion_base: 'Bodega Principal',
          notas: 'Set de petos reversibles para talleres formativos y partidos.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 4,
          codigo: 'INV-004',
          nombre: 'Balones de Básquetbol',
          categoria: 'balones',
          centro_costo_codigo: 'BOD',
          stock_total: 8,
          stock_disponible: 6,
          stock_en_uso: 2,
          stock_danado: 0,
          stock_perdido: 0,
          stock_baja: 0,
          estado_calidad: 'excelente',
          ubicacion_base: 'Bodega Principal',
          notas:
            'Balones oficiales en óptimo estado para entrenamiento y competencias.',
          created_at: now,
          updated_at: now,
        },
      ],
      movimientos: [],
    };
  }
  return globalForInventario.__tonwaInventarioMemoryStore;
}

async function ensureCentroCostoColumn(db: D1Database): Promise<void> {
  if (globalForInventario.__tonwaInventarioCentroCostoEnsured) {
    return;
  }
  try {
    await db
      .prepare(
        "ALTER TABLE inventario_items ADD COLUMN centro_costo_codigo TEXT NOT NULL DEFAULT 'BOD'"
      )
      .run();
  } catch {
    // La columna ya existe en la tabla
  }
  globalForInventario.__tonwaInventarioCentroCostoEnsured = true;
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

function parsePositiveInt(value: unknown, field = 'id'): number {
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new ValidationError(`${field} debe ser un entero positivo`);
  }
  return parsed;
}

function parseNonNegativeInt(
  value: unknown,
  field: string,
  defaultValue: number
): number {
  if (value === undefined || value === null || value === '') {
    return defaultValue;
  }
  const parsed = typeof value === 'string' ? Number(value.trim()) : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new ValidationError(`${field} debe ser un entero mayor o igual a 0`);
  }
  return parsed;
}

function parseRequiredText(value: unknown, field: string, maxLen: number): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > maxLen) {
    throw new ValidationError(
      `${field} es obligatorio (máximo ${maxLen} caracteres)`
    );
  }
  return text;
}

function parseOptionalText(
  value: unknown,
  field: string,
  maxLen: number,
  defaultValue = ''
): string {
  if (value === undefined || value === null) return defaultValue;
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} debe ser texto`);
  }
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    throw new ValidationError(
      `${field} supera el máximo de ${maxLen} caracteres`
    );
  }
  return trimmed || defaultValue;
}

function parseEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string
): T {
  const parsed = typeof value === 'string' ? value.trim() : '';
  if (!allowed.includes(parsed as T)) {
    throw new ValidationError(`${field} inválido (use ${allowed.join(', ')})`);
  }
  return parsed as T;
}

function parseCodigoCorto(
  value: unknown,
  field: string,
  defaultValue?: string
): string {
  if (value === undefined || value === null) {
    if (defaultValue !== undefined) return defaultValue;
    throw new ValidationError(`${field} es obligatorio`);
  }
  if (typeof value !== 'string') {
    throw new ValidationError(`${field} debe ser texto`);
  }
  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    if (defaultValue !== undefined) return defaultValue;
    throw new ValidationError(`${field} es obligatorio`);
  }
  if (!/^[A-Z0-9]{2,6}$/.test(normalized)) {
    throw new ValidationError(
      `${field} debe tener entre 2 y 6 caracteres alfanuméricos`
    );
  }
  return normalized;
}

function resolveCodigoAuto(_prefix: string, existingCodes: string[]): string {
  const existingSet = new Set(existingCodes.map((c) => c.toUpperCase()));
  let maxSeq = 0;
  for (const code of existingSet) {
    const match = code.match(/^INV-(\d+)$/);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxSeq) maxSeq = n;
    }
  }
  let seq = maxSeq + 1;
  let candidate = `INV-${String(seq).padStart(5, '0')}`;
  while (existingSet.has(candidate)) {
    seq += 1;
    candidate = `INV-${String(seq).padStart(5, '0')}`;
  }
  return candidate;
}

function calcularStocksMovimiento(
  item: InventarioItemRow,
  tipo: TipoMovimiento,
  cantidad: number
): Pick<
  InventarioItemRow,
  | 'stock_total'
  | 'stock_disponible'
  | 'stock_en_uso'
  | 'stock_danado'
  | 'stock_perdido'
  | 'stock_baja'
> {
  const base = {
    stock_total: item.stock_total,
    stock_disponible: item.stock_disponible,
    stock_en_uso: item.stock_en_uso,
    stock_danado: item.stock_danado,
    stock_perdido: item.stock_perdido,
    stock_baja: item.stock_baja,
  };

  switch (tipo) {
    case 'ingreso_nuevo':
      base.stock_total += cantidad;
      base.stock_disponible += cantidad;
      return base;
    case 'entrega_prestamo':
      base.stock_disponible = Math.max(0, base.stock_disponible - cantidad);
      base.stock_en_uso += cantidad;
      return base;
    case 'devolucion':
      base.stock_en_uso = Math.max(0, base.stock_en_uso - cantidad);
      base.stock_disponible += cantidad;
      return base;
    case 'danado':
      base.stock_disponible = Math.max(0, base.stock_disponible - cantidad);
      base.stock_danado += cantidad;
      return base;
    case 'perdido':
      base.stock_disponible = Math.max(0, base.stock_disponible - cantidad);
      base.stock_perdido += cantidad;
      return base;
    case 'baja': {
      const descuentoDanado = Math.min(base.stock_danado, cantidad);
      const restoDisponible = cantidad - descuentoDanado;
      base.stock_danado -= descuentoDanado;
      base.stock_disponible = Math.max(0, base.stock_disponible - restoDisponible);
      base.stock_baja += cantidad;
      base.stock_total = Math.max(0, base.stock_total - cantidad);
      return base;
    }
  }
}

function buildResumen(
  items: InventarioItemRow[],
  movimientos: InventarioMovimientoRow[]
): InventarioResumen {
  const resumen: InventarioResumen = {
    total_unidades: 0,
    disponibles: 0,
    en_uso: 0,
    danados: 0,
    perdidos: 0,
    bajas: 0,
    prestamos_activos: 0,
  };

  for (const item of items) {
    resumen.total_unidades += item.stock_total;
    resumen.disponibles += item.stock_disponible;
    resumen.en_uso += item.stock_en_uso;
    resumen.danados += item.stock_danado;
    resumen.perdidos += item.stock_perdido;
    resumen.bajas += item.stock_baja;
  }

  for (const mov of movimientos) {
    if (mov.estado_prestamo === 'activo') {
      resumen.prestamos_activos += 1;
    }
  }

  return resumen;
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const db = await getD1Binding();
  if (!db) {
    const store = getMemoryStore();
    const items = [...store.items].sort((a, b) => a.id - b.id);
    const movimientos = [...store.movimientos].sort((a, b) => b.id - a.id);
    return NextResponse.json(
      {
        success: true,
        items,
        movimientos,
        resumen: buildResumen(items, movimientos),
      },
      { status: 200 }
    );
  }

  await ensureCentroCostoColumn(db);

  const [itemsRes, movsRes] = await Promise.all([
    db
      .prepare(`SELECT ${SELECT_ITEM_FIELDS} FROM inventario_items ORDER BY id ASC`)
      .all<InventarioItemRow>(),
    db
      .prepare(
        `SELECT ${SELECT_MOVIMIENTO_FIELDS} FROM inventario_movimientos ORDER BY id DESC`
      )
      .all<InventarioMovimientoRow>(),
  ]);

  const items = itemsRes.results ?? [];
  const movimientos = movsRes.results ?? [];

  return NextResponse.json(
    {
      success: true,
      items,
      movimientos,
      resumen: buildResumen(items, movimientos),
    },
    { status: 200 }
  );
});

async function handleRegistrarMovimiento(
  body: Record<string, unknown>,
  sessionUser: { usuario: string; rol: string; nombre?: string },
  db: D1Database | null
) {
  const itemId = parsePositiveInt(body.item_id, 'item_id');
  const tipo = parseEnum(body.tipo, TIPOS_MOVIMIENTO, 'tipo');
  const cantidad =
    body.cantidad !== undefined && body.cantidad !== null && body.cantidad !== ''
      ? parsePositiveInt(body.cantidad, 'cantidad')
      : 1;
  const espacioDestino = parseOptionalText(
    body.espacio_destino,
    'espacio_destino',
    150
  );
  const responsableNombre = parseOptionalText(
    body.responsable_nombre,
    'responsable_nombre',
    150
  );
  const responsableCargo = parseOptionalText(
    body.responsable_cargo,
    'responsable_cargo',
    100
  );
  const autorizadoPor = parseOptionalText(
    body.autorizado_por,
    'autorizado_por',
    150,
    sessionUser.nombre || sessionUser.usuario
  );
  const motivo = parseOptionalText(body.motivo, 'motivo', 500);
  const movimientoOrigenId =
    body.movimiento_origen_id !== undefined &&
    body.movimiento_origen_id !== null &&
    body.movimiento_origen_id !== ''
      ? parsePositiveInt(body.movimiento_origen_id, 'movimiento_origen_id')
      : null;

  const chileNow = obtenerFechaHoraChile();
  const fecha = parseOptionalText(body.fecha, 'fecha', 32, chileNow.timestamp);
  const estadoPrestamo: EstadoPrestamo =
    tipo === 'entrega_prestamo' ? 'activo' : 'cerrado';

  let updatedItem: InventarioItemRow | null = null;
  let createdMovimiento: InventarioMovimientoRow | null = null;

  if (db) {
    await ensureCentroCostoColumn(db);

    const existing = await db
      .prepare(`SELECT ${SELECT_ITEM_FIELDS} FROM inventario_items WHERE id = ?`)
      .bind(itemId)
      .first<InventarioItemRow>();

    if (!existing) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    const nextStocks = calcularStocksMovimiento(existing, tipo, cantidad);

    updatedItem = await db
      .prepare(
        `UPDATE inventario_items
         SET stock_total = ?, stock_disponible = ?, stock_en_uso = ?, stock_danado = ?, stock_perdido = ?, stock_baja = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?
         RETURNING ${SELECT_ITEM_FIELDS}`
      )
      .bind(
        nextStocks.stock_total,
        nextStocks.stock_disponible,
        nextStocks.stock_en_uso,
        nextStocks.stock_danado,
        nextStocks.stock_perdido,
        nextStocks.stock_baja,
        itemId
      )
      .first<InventarioItemRow>();

    createdMovimiento = await db
      .prepare(
        `INSERT INTO inventario_movimientos (
           item_id, item_nombre, tipo, cantidad, espacio_destino,
           responsable_nombre, responsable_cargo, autorizado_por,
           estado_prestamo, motivo, fecha
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING ${SELECT_MOVIMIENTO_FIELDS}`
      )
      .bind(
        itemId,
        existing.nombre,
        tipo,
        cantidad,
        espacioDestino,
        responsableNombre,
        responsableCargo,
        autorizadoPor,
        estadoPrestamo,
        motivo,
        fecha
      )
      .first<InventarioMovimientoRow>();

    if (tipo === 'devolucion' && movimientoOrigenId !== null) {
      await db
        .prepare(
          `UPDATE inventario_movimientos
           SET estado_prestamo = 'devuelto'
           WHERE id = ? AND item_id = ? AND estado_prestamo = 'activo'`
        )
        .bind(movimientoOrigenId, itemId)
        .run();
    }
  } else {
    const store = getMemoryStore();
    const idx = store.items.findIndex((item) => item.id === itemId);
    if (idx === -1) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    const existing = store.items[idx];
    const nextStocks = calcularStocksMovimiento(existing, tipo, cantidad);
    const now = chileNow.timestamp;

    updatedItem = {
      ...existing,
      ...nextStocks,
      updated_at: now,
    };
    store.items[idx] = updatedItem;

    createdMovimiento = {
      id: store.nextMovimientoId++,
      item_id: itemId,
      item_nombre: existing.nombre,
      tipo,
      cantidad,
      espacio_destino: espacioDestino,
      responsable_nombre: responsableNombre,
      responsable_cargo: responsableCargo,
      autorizado_por: autorizadoPor,
      estado_prestamo: estadoPrestamo,
      motivo,
      fecha,
      created_at: now,
    };
    store.movimientos.push(createdMovimiento);

    if (tipo === 'devolucion' && movimientoOrigenId !== null) {
      const origen = store.movimientos.find(
        (m) =>
          m.id === movimientoOrigenId &&
          m.item_id === itemId &&
          m.estado_prestamo === 'activo'
      );
      if (origen) {
        origen.estado_prestamo = 'devuelto';
      }
    }
  }

  if (createdMovimiento) {
    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'MOVIMIENTO_INVENTARIO',
      entidad: 'inventario_movimientos',
      detalle: `Movimiento #${createdMovimiento.id} (${tipo}, cant=${cantidad}) sobre "${createdMovimiento.item_nombre}"${responsableNombre ? ` · Resp: ${responsableNombre}` : ''}`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      movimiento: createdMovimiento,
      item: updatedItem,
      message: 'Movimiento de inventario registrado correctamente',
    },
    { status: 201 }
  );
}

export const POST = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const db = await getD1Binding();

  if (body.accion === 'movimiento') {
    return handleRegistrarMovimiento(body, sessionUser, db);
  }

  const rawCodigo = parseOptionalText(body.codigo, 'codigo', 50);
  const nombre = parseRequiredText(body.nombre, 'nombre', 150);
  const categoria = parseEnum(
    body.categoria,
    CATEGORIAS_INVENTARIO,
    'categoria'
  );
  const centroCostoCodigo = parseCodigoCorto(
    body.centro_costo_codigo,
    'centro_costo_codigo',
    'BOD'
  );
  const categoriaCodigo = parseCodigoCorto(
    body.categoria_codigo,
    'categoria_codigo',
    CATEGORIA_CODIGO_MAP[categoria] ?? categoria.slice(0, 3).toUpperCase()
  );
  const shouldAutoGenerateCodigo =
    !rawCodigo || rawCodigo.toUpperCase() === 'AUTO';
  const autoPrefix = `INV-${centroCostoCodigo}-${categoriaCodigo}-`;

  const stockTotal = parseNonNegativeInt(body.stock_total, 'stock_total', 0);
  const stockDisponible = parseNonNegativeInt(
    body.stock_disponible,
    'stock_disponible',
    stockTotal
  );
  const stockEnUso = parseNonNegativeInt(body.stock_en_uso, 'stock_en_uso', 0);
  const stockDanado = parseNonNegativeInt(body.stock_danado, 'stock_danado', 0);
  const stockPerdido = parseNonNegativeInt(
    body.stock_perdido,
    'stock_perdido',
    0
  );
  const stockBaja = parseNonNegativeInt(body.stock_baja, 'stock_baja', 0);
  const estadoCalidad: EstadoCalidad =
    body.estado_calidad !== undefined && body.estado_calidad !== ''
      ? parseEnum(body.estado_calidad, ESTADOS_CALIDAD, 'estado_calidad')
      : 'bueno';
  const ubicacionBase = parseOptionalText(
    body.ubicacion_base,
    'ubicacion_base',
    150,
    'Bodega Principal'
  );
  const notas = parseOptionalText(body.notas, 'notas', 1000);

  let codigo = rawCodigo;
  let created: InventarioItemRow | null = null;

  if (db) {
    await ensureCentroCostoColumn(db);

    if (shouldAutoGenerateCodigo) {
      const existingPrefixRes = await db
        .prepare('SELECT codigo FROM inventario_items WHERE codigo LIKE ?')
        .bind(`${autoPrefix}%`)
        .all<{ codigo: string }>();
      const existingCodes = (existingPrefixRes.results ?? []).map(
        (row) => row.codigo
      );
      codigo = resolveCodigoAuto(autoPrefix, existingCodes);
    }

    created = await db
      .prepare(
        `INSERT INTO inventario_items (
           codigo, nombre, categoria, centro_costo_codigo, stock_total, stock_disponible,
           stock_en_uso, stock_danado, stock_perdido, stock_baja,
           estado_calidad, ubicacion_base, notas
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         RETURNING ${SELECT_ITEM_FIELDS}`
      )
      .bind(
        codigo,
        nombre,
        categoria,
        centroCostoCodigo,
        stockTotal,
        stockDisponible,
        stockEnUso,
        stockDanado,
        stockPerdido,
        stockBaja,
        estadoCalidad,
        ubicacionBase,
        notas
      )
      .first<InventarioItemRow>();
  } else {
    const store = getMemoryStore();
    if (shouldAutoGenerateCodigo) {
      const existingCodes = store.items
        .filter((item) => item.codigo.startsWith(autoPrefix))
        .map((item) => item.codigo);
      codigo = resolveCodigoAuto(autoPrefix, existingCodes);
    }

    const now = obtenerFechaHoraChile().timestamp;
    created = {
      id: store.nextItemId++,
      codigo,
      nombre,
      categoria,
      centro_costo_codigo: centroCostoCodigo,
      stock_total: stockTotal,
      stock_disponible: stockDisponible,
      stock_en_uso: stockEnUso,
      stock_danado: stockDanado,
      stock_perdido: stockPerdido,
      stock_baja: stockBaja,
      estado_calidad: estadoCalidad,
      ubicacion_base: ubicacionBase,
      notas,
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
      entidad: 'inventario_items',
      detalle: `Insumo #${created.id} "${created.nombre}" (${created.categoria}, stock=${created.stock_total})`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      item: created,
      message: 'Insumo de inventario creado correctamente',
    },
    { status: 201 }
  );
});

function mergeItemUpdate(
  existing: InventarioItemRow,
  body: Record<string, unknown>
): Omit<InventarioItemRow, 'id' | 'created_at' | 'updated_at'> {
  return {
    codigo:
      body.codigo !== undefined
        ? parseOptionalText(body.codigo, 'codigo', 50)
        : existing.codigo,
    nombre:
      body.nombre !== undefined
        ? parseRequiredText(body.nombre, 'nombre', 150)
        : existing.nombre,
    categoria:
      body.categoria !== undefined
        ? parseEnum(body.categoria, CATEGORIAS_INVENTARIO, 'categoria')
        : existing.categoria,
    centro_costo_codigo:
      body.centro_costo_codigo !== undefined
        ? parseCodigoCorto(
            body.centro_costo_codigo,
            'centro_costo_codigo',
            existing.centro_costo_codigo || 'BOD'
          )
        : existing.centro_costo_codigo || 'BOD',
    stock_total:
      body.stock_total !== undefined
        ? parseNonNegativeInt(
            body.stock_total,
            'stock_total',
            existing.stock_total
          )
        : existing.stock_total,
    stock_disponible:
      body.stock_disponible !== undefined
        ? parseNonNegativeInt(
            body.stock_disponible,
            'stock_disponible',
            existing.stock_disponible
          )
        : existing.stock_disponible,
    stock_en_uso:
      body.stock_en_uso !== undefined
        ? parseNonNegativeInt(
            body.stock_en_uso,
            'stock_en_uso',
            existing.stock_en_uso
          )
        : existing.stock_en_uso,
    stock_danado:
      body.stock_danado !== undefined
        ? parseNonNegativeInt(
            body.stock_danado,
            'stock_danado',
            existing.stock_danado
          )
        : existing.stock_danado,
    stock_perdido:
      body.stock_perdido !== undefined
        ? parseNonNegativeInt(
            body.stock_perdido,
            'stock_perdido',
            existing.stock_perdido
          )
        : existing.stock_perdido,
    stock_baja:
      body.stock_baja !== undefined
        ? parseNonNegativeInt(
            body.stock_baja,
            'stock_baja',
            existing.stock_baja
          )
        : existing.stock_baja,
    estado_calidad:
      body.estado_calidad !== undefined
        ? parseEnum(body.estado_calidad, ESTADOS_CALIDAD, 'estado_calidad')
        : existing.estado_calidad,
    ubicacion_base:
      body.ubicacion_base !== undefined
        ? parseOptionalText(
            body.ubicacion_base,
            'ubicacion_base',
            150,
            'Bodega Principal'
          )
        : existing.ubicacion_base,
    notas:
      body.notas !== undefined
        ? parseOptionalText(body.notas, 'notas', 1000)
        : existing.notas,
  };
}

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador', 'digitador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const id = parsePositiveInt(body.id);

  const db = await getD1Binding();
  let previousNombre = '';
  let updated: InventarioItemRow | null = null;

  if (db) {
    await ensureCentroCostoColumn(db);

    const existing = await db
      .prepare(`SELECT ${SELECT_ITEM_FIELDS} FROM inventario_items WHERE id = ?`)
      .bind(id)
      .first<InventarioItemRow>();

    if (!existing) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    previousNombre = existing.nombre;
    const next = mergeItemUpdate(existing, body);
    updated = await db
      .prepare(
        `UPDATE inventario_items
         SET codigo = ?, nombre = ?, categoria = ?, centro_costo_codigo = ?, stock_total = ?, stock_disponible = ?,
             stock_en_uso = ?, stock_danado = ?, stock_perdido = ?, stock_baja = ?,
             estado_calidad = ?, ubicacion_base = ?, notas = ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?
         RETURNING ${SELECT_ITEM_FIELDS}`
      )
      .bind(
        next.codigo,
        next.nombre,
        next.categoria,
        next.centro_costo_codigo,
        next.stock_total,
        next.stock_disponible,
        next.stock_en_uso,
        next.stock_danado,
        next.stock_perdido,
        next.stock_baja,
        next.estado_calidad,
        next.ubicacion_base,
        next.notas,
        id
      )
      .first<InventarioItemRow>();
  } else {
    const store = getMemoryStore();
    const idx = store.items.findIndex((item) => item.id === id);
    if (idx === -1) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    const existing = store.items[idx];
    previousNombre = existing.nombre;
    const next = mergeItemUpdate(existing, body);
    const nextRow: InventarioItemRow = {
      ...existing,
      ...next,
      updated_at: obtenerFechaHoraChile().timestamp,
    };
    store.items[idx] = nextRow;
    updated = nextRow;
  }

  if (!updated) {
    throw new NotFoundError('Insumo de inventario no encontrado');
  }

  const nombreCambio =
    previousNombre !== updated.nombre
      ? ` · nombre: "${previousNombre}" -> "${updated.nombre}"`
      : '';

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR',
    entidad: 'inventario_items',
    detalle: `Insumo #${updated.id} "${updated.nombre}" actualizado${nombreCambio} (total=${updated.stock_total}, disp=${updated.stock_disponible}, calidad=${updated.estado_calidad})`,
  });

  return NextResponse.json(
    {
      success: true,
      item: updated,
      message: 'Insumo de inventario actualizado correctamente',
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
  const id = parsePositiveInt(rawId);

  const db = await getD1Binding();
  if (db) {
    const existing = await db
      .prepare('SELECT id, codigo, nombre FROM inventario_items WHERE id = ?')
      .bind(id)
      .first<Pick<InventarioItemRow, 'id' | 'codigo' | 'nombre'>>();

    if (!existing) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    const res = await db
      .prepare('DELETE FROM inventario_items WHERE id = ?')
      .bind(id)
      .run();

    if ((res.meta?.changes ?? 0) === 0) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'inventario_items',
      detalle: `Insumo #${existing.id} "${existing.nombre}" (${existing.codigo || 'sin código'}) eliminado`,
    });
  } else {
    const store = getMemoryStore();
    const existing = store.items.find((item) => item.id === id);
    if (!existing) {
      throw new NotFoundError('Insumo de inventario no encontrado');
    }
    store.items = store.items.filter((item) => item.id !== id);

    await registrarAuditoria({
      usuario: sessionUser.usuario,
      rol: sessionUser.rol,
      accion: 'ELIMINAR',
      entidad: 'inventario_items',
      detalle: `Insumo #${existing.id} "${existing.nombre}" (${existing.codigo || 'sin código'}) eliminado`,
    });
  }

  return NextResponse.json(
    {
      success: true,
      id,
      message: 'Insumo de inventario eliminado correctamente',
    },
    { status: 200 }
  );
});
