import { NextRequest, NextResponse } from 'next/server';
import { eq, inArray, sql } from 'drizzle-orm';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getDbAsync, schema, type DB } from '@/lib/db';
import {
  ensureAlumnosSemaforoColumns,
  ensureAlumnosSexoColumn,
  ensureAsistenciasEspacioColumns,
  normalizarNivelAlerta,
  normalizarSexo,
} from '@/lib/db-local';

const ESTADOS_VALIDOS = new Set(['todos', 'activo', 'inactivo']);
const SORT_BY_VALIDOS = new Set<SortBy>([
  'relevancia',
  'ultimoIngreso',
  'nombre',
  'rut',
  'edad',
  'visitas',
  'estado',
]);

// Cloudflare D1 limita a 100 parámetros enlazados por consulta SQL
const D1_IN_CHUNK_SIZE = 50;

type SortBy =
  | 'relevancia'
  | 'ultimoIngreso'
  | 'nombre'
  | 'rut'
  | 'edad'
  | 'visitas'
  | 'estado';
type SortDir = 'asc' | 'desc';
type SearchEngine = 'fts5' | 'fuzzy' | 'indexed';

interface SearchToken {
  text: string;
  clean: string;
  rut: string;
}

interface AlumnoMetrics {
  totalVisitas: number;
  ultimoIngresoFecha: string | null;
  ultimoIngresoHora: string | null;
  ultimoEspacioNombre: string | null;
}

interface AlumnoBaseRow {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  sexo: string | null;
  estado: string | null;
  nivel_alerta?: string | null;
  suspendido_hasta?: string | null;
  observaciones?: string | null;
}

interface FtsAlumnoRow extends AlumnoBaseRow {
  fts_score: number;
}

interface JoinedAlumnoRow extends AlumnoBaseRow {
  totalVisitas: number;
  ultimoIngresoHora: string | null;
  ultimoEspacioNombre: string | null;
  ultimoIngresoFecha: string | null;
}

interface RegistroCandidate {
  id: number;
  rut: string;
  nombre: string;
  edad: number;
  sexo: 'H' | 'M' | null;
  estado: string;
  nivel_alerta?: string | null;
  suspendido_hasta?: string | null;
  observaciones?: string | null;
  totalVisitas: number;
  ultimoIngresoFecha: string | null;
  ultimoIngresoHora: string | null;
  ultimoEspacioNombre: string | null;
  relevanceScore: number;
}

function normalizeText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeRut(str: string): string {
  return str.toLowerCase().replace(/[^0-9k]/g, '');
}

function parsePositiveInt(raw: string | null, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : fallback;
}

function parsePageSize(raw: string | null): number {
  if (!raw) return 50;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 50;
  return Math.min(100, Math.max(10, parsed));
}

function buildFtsQuery(tokens: SearchToken[]): string {
  const clauses: string[] = [];

  for (const token of tokens) {
    if (!token.clean) continue;

    if (/[.-]/.test(token.text) && /\d/.test(token.text)) {
      const rutClean = token.text.replace(/[^\p{L}\p{N}]/gu, '');
      const rutHyphen = token.text
        .replace(/\./g, '')
        .replace(/[^\p{L}\p{N}-]/gu, '')
        .replace(/^-+|-+$/g, '');

      if (rutClean && rutHyphen && rutClean !== rutHyphen) {
        clauses.push(`("${rutClean}"* OR "${rutHyphen}"*)`);
        continue;
      }
    }

    clauses.push(`"${token.clean}"*`);
  }

  if (clauses.length === 0) return '';
  // FTS5 requiere AND explícito cuando se combinan cláusulas entre paréntesis con otros términos
  return clauses.some((c) => c.startsWith('('))
    ? clauses.join(' AND ')
    : clauses.join(' ');
}

function damerauLevenshteinAtMostOne(a: string, b: string): number {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 1) return 2;

  if (m === n) {
    let i = 0;
    while (i < m && a[i] === b[i]) i++;
    if (i === m) return 0;

    // Sustitución de 1 carácter
    let matchSub = true;
    for (let k = i + 1; k < m; k++) {
      if (a[k] !== b[k]) {
        matchSub = false;
        break;
      }
    }
    if (matchSub) return 1;

    // Transposición adyacente
    if (i + 1 < m && a[i] === b[i + 1] && a[i + 1] === b[i]) {
      for (let k = i + 2; k < m; k++) {
        if (a[k] !== b[k]) return 2;
      }
      return 1;
    }

    return 2;
  }

  // Longitud difiere exactamente en 1 (inserción o eliminación)
  const longer = m > n ? a : b;
  const shorter = m > n ? b : a;
  let i = 0;
  while (i < shorter.length && longer[i] === shorter[i]) i++;
  for (let k = i; k < shorter.length; k++) {
    if (longer[k + 1] !== shorter[k]) return 2;
  }
  return 1;
}

function computeRelevanceScore(
  nombreNorm: string,
  nameWords: string[],
  rutLower: string,
  rutNorm: string,
  qLower: string,
  qNorm: string,
  qRut: string,
  tokens: SearchToken[]
): number {
  let score = 0;

  if (qRut !== '' && (rutLower === qLower || rutNorm === qRut)) {
    score += 1000;
  } else if (
    qRut !== '' &&
    (rutLower.startsWith(qLower) || rutNorm.startsWith(qRut))
  ) {
    score += 500;
  }

  if (qNorm !== '' && nombreNorm.startsWith(qNorm)) {
    score += 300;
  }

  for (const token of tokens) {
    if (nameWords.some((word) => word.startsWith(token.text))) {
      score += 50;
    }
    if (
      nombreNorm.includes(token.text) ||
      (token.rut !== '' && rutNorm.includes(token.rut)) ||
      rutLower.includes(token.text)
    ) {
      score += 10;
    }
  }

  return score;
}

function compareUltimoIngreso(
  a: Pick<RegistroCandidate, 'ultimoIngresoFecha' | 'ultimoIngresoHora'>,
  b: Pick<RegistroCandidate, 'ultimoIngresoFecha' | 'ultimoIngresoHora'>,
  dir: number
): number {
  const fechaA = a.ultimoIngresoFecha ?? '';
  const fechaB = b.ultimoIngresoFecha ?? '';
  if (fechaA && !fechaB) return -1;
  if (!fechaA && fechaB) return 1;
  if (fechaA !== fechaB) {
    return dir * fechaA.localeCompare(fechaB);
  }

  const horaA = a.ultimoIngresoHora ?? '';
  const horaB = b.ultimoIngresoHora ?? '';
  if (horaA !== horaB) {
    return dir * horaA.localeCompare(horaB);
  }

  return 0;
}

function sortRegistros(
  items: RegistroCandidate[],
  sortBy: SortBy,
  sortDir: SortDir
): void {
  const dir = sortDir === 'asc' ? 1 : -1;

  items.sort((a, b) => {
    let cmp = 0;

    switch (sortBy) {
      case 'relevancia': {
        if (a.relevanceScore !== b.relevanceScore) {
          return dir * (a.relevanceScore - b.relevanceScore);
        }
        cmp = compareUltimoIngreso(a, b, -1);
        break;
      }
      case 'ultimoIngreso': {
        cmp = compareUltimoIngreso(a, b, dir);
        break;
      }
      case 'nombre': {
        cmp = dir * a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
        break;
      }
      case 'rut': {
        cmp =
          dir *
          a.rut.localeCompare(b.rut, 'es', {
            numeric: true,
            sensitivity: 'base',
          });
        break;
      }
      case 'edad': {
        cmp = dir * (a.edad - b.edad);
        break;
      }
      case 'visitas': {
        cmp = dir * (a.totalVisitas - b.totalVisitas);
        break;
      }
      case 'estado': {
        cmp = dir * a.estado.localeCompare(b.estado, 'es', { sensitivity: 'base' });
        break;
      }
    }

    if (cmp !== 0) return cmp;
    const nameCmp = a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });
}

function sortAlumnoRowsByColumn(
  rows: FtsAlumnoRow[],
  sortBy: 'relevancia' | 'nombre' | 'rut' | 'edad' | 'estado',
  sortDir: SortDir
): void {
  if (sortBy === 'relevancia') {
    // SQL ya viene ordenado por fts_score ASC (menor BM25 = mayor relevancia)
    if (sortDir === 'asc') {
      rows.reverse();
    }
    return;
  }

  const dir = sortDir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    let cmp = 0;
    switch (sortBy) {
      case 'nombre':
        cmp = dir * a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
        break;
      case 'rut':
        cmp =
          dir *
          a.rut.localeCompare(b.rut, 'es', {
            numeric: true,
            sensitivity: 'base',
          });
        break;
      case 'edad':
        cmp = dir * (a.edad - b.edad);
        break;
      case 'estado':
        cmp =
          dir *
          (a.estado ?? 'activo').localeCompare(b.estado ?? 'activo', 'es', {
            sensitivity: 'base',
          });
        break;
    }

    if (cmp !== 0) return cmp;
    const nameCmp = a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;
    return a.id - b.id;
  });
}

function normalizeMetricsFields(
  totalVisitas: number,
  entrada: string | null,
  fecha: string | null,
  espacioNombre: string | null
): AlumnoMetrics {
  const entradaRaw = entrada?.trim() ? entrada.trim() : null;
  const fechaRaw =
    fecha ??
    (entradaRaw && /^\d{4}-\d{2}-\d{2}/.test(entradaRaw)
      ? entradaRaw.slice(0, 10)
      : null);
  const espacioRaw = espacioNombre?.trim() ? espacioNombre.trim() : null;

  return {
    totalVisitas: Number(totalVisitas ?? 0),
    ultimoIngresoFecha: fechaRaw,
    ultimoIngresoHora: entradaRaw,
    ultimoEspacioNombre: espacioRaw,
  };
}

function chunkIds(ids: number[], size = D1_IN_CHUNK_SIZE): number[][] {
  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
}

async function fetchMetricsForAlumnoIds(
  db: DB,
  alumnoIds: number[]
): Promise<Map<number, AlumnoMetrics>> {
  const metricsByAlumno = new Map<number, AlumnoMetrics>();
  if (alumnoIds.length === 0) return metricsByAlumno;

  const chunks = chunkIds(alumnoIds);
  const chunkResults = await Promise.all(
    chunks.map((idsChunk) => {
      const agg = db
        .select({
          alumnoId: schema.asistencias.alumnoId,
          totalVisitas: sql<number>`count(*)`.as('totalVisitas'),
          maxId: sql<number>`max(${schema.asistencias.id})`.as('maxId'),
        })
        .from(schema.asistencias)
        .where(inArray(schema.asistencias.alumnoId, idsChunk))
        .groupBy(schema.asistencias.alumnoId)
        .as('agg');

      return db
        .select({
          alumnoId: agg.alumnoId,
          totalVisitas: agg.totalVisitas,
          entrada: schema.asistencias.entrada,
          espacioNombre: schema.asistencias.espacio_nombre,
          fecha: schema.turnos.fecha,
        })
        .from(agg)
        .innerJoin(schema.asistencias, eq(schema.asistencias.id, agg.maxId))
        .leftJoin(schema.turnos, eq(schema.asistencias.turnoId, schema.turnos.id));
    })
  );

  for (const rows of chunkResults) {
    for (const row of rows) {
      metricsByAlumno.set(
        row.alumnoId,
        normalizeMetricsFields(
          row.totalVisitas,
          row.entrada,
          row.fecha,
          row.espacioNombre
        )
      );
    }
  }

  return metricsByAlumno;
}

async function countVisitasForAlumnoIds(
  db: DB,
  alumnoIds: number[]
): Promise<number> {
  if (alumnoIds.length === 0) return 0;

  const chunks = chunkIds(alumnoIds);
  const counts = await Promise.all(
    chunks.map((idsChunk) =>
      db
        .select({ total: sql<number>`count(*)` })
        .from(schema.asistencias)
        .where(inArray(schema.asistencias.alumnoId, idsChunk))
    )
  );

  return counts.reduce((acc, rows) => acc + Number(rows[0]?.total ?? 0), 0);
}

function formatRegistroResponse(
  row: AlumnoBaseRow,
  metrics?: AlumnoMetrics
) {
  return {
    id: row.id,
    rut: row.rut,
    nombre: row.nombre,
    edad: row.edad,
    sexo: normalizarSexo(row.sexo),
    estado: row.estado ?? 'activo',
    nivel_alerta: normalizarNivelAlerta(row.nivel_alerta),
    suspendido_hasta: row.suspendido_hasta ?? null,
    observaciones: row.observaciones ?? null,
    totalVisitas: metrics?.totalVisitas ?? 0,
    ultimoIngresoFecha: metrics?.ultimoIngresoFecha ?? null,
    ultimoIngresoHora: metrics?.ultimoIngresoHora ?? null,
    ultimoEspacioNombre: metrics?.ultimoEspacioNombre ?? null,
  };
}

function formatJoinedRowResponse(row: JoinedAlumnoRow) {
  const metrics = normalizeMetricsFields(
    row.totalVisitas,
    row.ultimoIngresoHora,
    row.ultimoIngresoFecha,
    row.ultimoEspacioNombre
  );
  return formatRegistroResponse(row, metrics);
}

function buildSqlOrderBy(sortBy: SortBy, sortDir: SortDir) {
  const dirSql = sortDir === 'asc' ? sql.raw('ASC') : sql.raw('DESC');

  switch (sortBy) {
    case 'nombre':
      return sql`a.nombre COLLATE NOCASE ${dirSql}, a.id ASC`;
    case 'rut':
      return sql`a.rut COLLATE NOCASE ${dirSql}, a.id ASC`;
    case 'edad':
      return sql`a.edad ${dirSql}, a.nombre COLLATE NOCASE ASC, a.id ASC`;
    case 'estado':
      return sql`a.estado COLLATE NOCASE ${dirSql}, a.nombre COLLATE NOCASE ASC, a.id ASC`;
    case 'visitas':
      return sql`COALESCE(agg.totalVisitas, 0) ${dirSql}, a.nombre COLLATE NOCASE ASC, a.id ASC`;
    case 'ultimoIngreso':
    default:
      return sql`
        CASE
          WHEN COALESCE(
            t.fecha,
            CASE
              WHEN last_a.entrada GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'
                THEN SUBSTR(last_a.entrada, 1, 10)
              ELSE NULL
            END
          ) IS NOT NULL THEN 0
          ELSE 1
        END ASC,
        COALESCE(
          t.fecha,
          CASE
            WHEN last_a.entrada GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'
              THEN SUBSTR(last_a.entrada, 1, 10)
            ELSE ''
          END
        ) ${dirSql},
        COALESCE(last_a.entrada, '') ${dirSql},
        a.nombre COLLATE NOCASE ASC,
        a.id ASC
      `;
  }
}

async function handleEmptyQuery(
  db: DB,
  estadoFiltro: string,
  sortBy: SortBy,
  sortDir: SortDir,
  pageSize: number,
  offset: number
) {
  const whereAlumnosSql =
    estadoFiltro !== 'todos'
      ? sql`WHERE a.estado = ${estadoFiltro}`
      : sql``;

  const totalAlumnosPromise =
    estadoFiltro !== 'todos'
      ? db.get<{ total: number }>(
          sql`SELECT COUNT(*) AS total FROM alumnos WHERE estado = ${estadoFiltro}`
        )
      : db.get<{ total: number }>(sql`SELECT COUNT(*) AS total FROM alumnos`);

  const totalVisitasPromise =
    estadoFiltro !== 'todos'
      ? db.get<{ total: number }>(sql`
          SELECT COUNT(*) AS total
          FROM asistencias
          INNER JOIN alumnos ON alumnos.id = asistencias.alumnoId
          WHERE alumnos.estado = ${estadoFiltro}
        `)
      : db.get<{ total: number }>(sql`SELECT COUNT(*) AS total FROM asistencias`);

  const isSimpleColumnSort =
    sortBy === 'nombre' ||
    sortBy === 'rut' ||
    sortBy === 'edad' ||
    sortBy === 'estado';

  if (isSimpleColumnSort) {
    const orderBySql = buildSqlOrderBy(sortBy, sortDir);
    const [totalAlumnosRow, totalVisitasRow, pageRows] = await Promise.all([
      totalAlumnosPromise,
      totalVisitasPromise,
      db.all<AlumnoBaseRow>(sql`
        SELECT a.id, a.rut, a.nombre, a.edad, a.sexo, a.estado,
               a.nivel_alerta, a.suspendido_hasta, a.observaciones
        FROM alumnos a
        ${whereAlumnosSql}
        ORDER BY ${orderBySql}
        LIMIT ${pageSize} OFFSET ${offset}
      `),
    ]);

    const pageIds = pageRows.map((row) => row.id);
    const metricsByAlumno = await fetchMetricsForAlumnoIds(db, pageIds);

    const totalFiltered = Number(totalAlumnosRow?.total ?? 0);
    return {
      totalFiltered,
      totalPersonas: totalFiltered,
      totalVisitasAcumuladas: Number(totalVisitasRow?.total ?? 0),
      searchEngine: 'indexed' as SearchEngine,
      registros: pageRows.map((row) =>
        formatRegistroResponse(row, metricsByAlumno.get(row.id))
      ),
    };
  }

  const orderBySql = buildSqlOrderBy(sortBy, sortDir);
  const [totalAlumnosRow, totalVisitasRow, joinedRows] = await Promise.all([
    totalAlumnosPromise,
    totalVisitasPromise,
    db.all<JoinedAlumnoRow>(sql`
      SELECT
        a.id,
        a.rut,
        a.nombre,
        a.edad,
        a.sexo,
        a.estado,
        a.nivel_alerta,
        a.suspendido_hasta,
        a.observaciones,
        COALESCE(agg.totalVisitas, 0) AS totalVisitas,
        last_a.entrada AS ultimoIngresoHora,
        last_a.espacio_nombre AS ultimoEspacioNombre,
        COALESCE(
          t.fecha,
          CASE
            WHEN last_a.entrada GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'
              THEN SUBSTR(last_a.entrada, 1, 10)
            ELSE NULL
          END
        ) AS ultimoIngresoFecha
      FROM alumnos a
      LEFT JOIN (
        SELECT alumnoId, COUNT(*) AS totalVisitas, MAX(id) AS maxId
        FROM asistencias
        GROUP BY alumnoId
      ) agg ON agg.alumnoId = a.id
      LEFT JOIN asistencias last_a ON last_a.id = agg.maxId
      LEFT JOIN turnos t ON t.id = last_a.turnoId
      ${whereAlumnosSql}
      ORDER BY ${orderBySql}
      LIMIT ${pageSize} OFFSET ${offset}
    `),
  ]);

  const totalFiltered = Number(totalAlumnosRow?.total ?? 0);
  return {
    totalFiltered,
    totalPersonas: totalFiltered,
    totalVisitasAcumuladas: Number(totalVisitasRow?.total ?? 0),
    searchEngine: 'indexed' as SearchEngine,
    registros: joinedRows.map(formatJoinedRowResponse),
  };
}

async function runFuzzyOrLocalFallback(
  db: DB,
  estadoFiltro: string,
  qLower: string,
  qNorm: string,
  qRut: string,
  tokens: SearchToken[],
  sortBy: SortBy,
  sortDir: SortDir,
  pageSize: number,
  offset: number,
  ftsAvailable: boolean
) {
  const alumnosRows = await db
    .select({
      id: schema.alumnos.id,
      rut: schema.alumnos.rut,
      nombre: schema.alumnos.nombre,
      edad: schema.alumnos.edad,
      sexo: schema.alumnos.sexo,
      estado: schema.alumnos.estado,
      nivel_alerta: schema.alumnos.nivelAlerta,
      suspendido_hasta: schema.alumnos.suspendidoHasta,
      observaciones: schema.alumnos.observaciones,
    })
    .from(schema.alumnos)
    .where(
      estadoFiltro !== 'todos'
        ? eq(schema.alumnos.estado, estadoFiltro)
        : undefined
    );

  const candidates: Array<{ row: AlumnoBaseRow; relevanceScore: number }> = [];
  let usedFuzzy = false;

  for (const alumno of alumnosRows) {
    const nombreNorm = normalizeText(alumno.nombre);
    const nameWords = nombreNorm ? nombreNorm.split(' ') : [];
    const rutLower = alumno.rut.toLowerCase();
    const rutNorm = normalizeRut(alumno.rut);

    let matchesAll = true;
    let fuzzyBonus = 0;
    let rowUsedFuzzy = false;

    for (const token of tokens) {
      const exactMatch =
        nombreNorm.includes(token.text) ||
        (token.rut !== '' && rutNorm.includes(token.rut)) ||
        rutLower.includes(token.text);

      if (exactMatch) continue;

      if (token.clean.length >= 4) {
        const fuzzyWordMatch = nameWords.some(
          (word) =>
            word.length >= 3 &&
            damerauLevenshteinAtMostOne(token.clean, word) <= 1
        );
        const fuzzyRutMatch =
          token.rut.length >= 4 &&
          damerauLevenshteinAtMostOne(token.rut, rutNorm) <= 1;

        if (fuzzyWordMatch || fuzzyRutMatch) {
          rowUsedFuzzy = true;
          fuzzyBonus += 25;
          continue;
        }
      }

      matchesAll = false;
      break;
    }

    if (!matchesAll) continue;
    if (rowUsedFuzzy) usedFuzzy = true;

    const baseScore = computeRelevanceScore(
      nombreNorm,
      nameWords,
      rutLower,
      rutNorm,
      qLower,
      qNorm,
      qRut,
      tokens
    );

    candidates.push({
      row: alumno,
      relevanceScore: baseScore + fuzzyBonus,
    });
  }

  const totalFiltered = candidates.length;
  const totalPersonas = totalFiltered;
  const searchEngine: SearchEngine =
    ftsAvailable || usedFuzzy ? 'fuzzy' : 'indexed';

  if (totalFiltered === 0) {
    return {
      totalFiltered: 0,
      totalPersonas: 0,
      totalVisitasAcumuladas: 0,
      searchEngine,
      registros: [],
    };
  }

  const needsMetricsBeforeSort =
    sortBy === 'ultimoIngreso' || sortBy === 'visitas';

  if (needsMetricsBeforeSort) {
    const matchedIds = candidates.map((c) => c.row.id);
    const metricsByAlumno = await fetchMetricsForAlumnoIds(db, matchedIds);
    let totalVisitasAcumuladas = 0;

    const matched: RegistroCandidate[] = candidates.map((c) => {
      const metrics = metricsByAlumno.get(c.row.id);
      const totalVisitas = metrics?.totalVisitas ?? 0;
      totalVisitasAcumuladas += totalVisitas;
      return {
        id: c.row.id,
        rut: c.row.rut,
        nombre: c.row.nombre,
        edad: c.row.edad,
        sexo: normalizarSexo(c.row.sexo),
        estado: c.row.estado ?? 'activo',
        nivel_alerta: c.row.nivel_alerta ?? null,
        suspendido_hasta: c.row.suspendido_hasta ?? null,
        observaciones: c.row.observaciones ?? null,
        totalVisitas,
        ultimoIngresoFecha: metrics?.ultimoIngresoFecha ?? null,
        ultimoIngresoHora: metrics?.ultimoIngresoHora ?? null,
        ultimoEspacioNombre: metrics?.ultimoEspacioNombre ?? null,
        relevanceScore: c.relevanceScore,
      };
    });

    sortRegistros(matched, sortBy, sortDir);

    return {
      totalFiltered,
      totalPersonas,
      totalVisitasAcumuladas,
      searchEngine,
      registros: matched
        .slice(offset, offset + pageSize)
        .map((item) => formatRegistroResponse(item, item)),
    };
  }

  // Ordenar candidatos sin métricas y consultar asistencias solo para la página actual
  const sortable: RegistroCandidate[] = candidates.map((c) => ({
    id: c.row.id,
    rut: c.row.rut,
    nombre: c.row.nombre,
    edad: c.row.edad,
    sexo: normalizarSexo(c.row.sexo),
    estado: c.row.estado ?? 'activo',
    nivel_alerta: c.row.nivel_alerta ?? null,
    suspendido_hasta: c.row.suspendido_hasta ?? null,
    observaciones: c.row.observaciones ?? null,
    totalVisitas: 0,
    ultimoIngresoFecha: null,
    ultimoIngresoHora: null,
    ultimoEspacioNombre: null,
    relevanceScore: c.relevanceScore,
  }));
  sortRegistros(sortable, sortBy, sortDir);

  const pageSlice = sortable.slice(offset, offset + pageSize);
  const pageIds = pageSlice.map((item) => item.id);
  const allMatchedIds = candidates.map((c) => c.row.id);

  const [metricsByAlumno, totalVisitasAcumuladas] = await Promise.all([
    fetchMetricsForAlumnoIds(db, pageIds),
    countVisitasForAlumnoIds(db, allMatchedIds),
  ]);

  return {
    totalFiltered,
    totalPersonas,
    totalVisitasAcumuladas,
    searchEngine,
    registros: pageSlice.map((item) =>
      formatRegistroResponse(item, metricsByAlumno.get(item.id))
    ),
  };
}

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

    const { searchParams } = new URL(req.url);
    const rawEstado = searchParams.get('estado')?.trim().toLowerCase() ?? '';
    const estadoFiltro = rawEstado === '' ? 'todos' : rawEstado;
    if (!ESTADOS_VALIDOS.has(estadoFiltro)) {
      return NextResponse.json(
        { error: 'estado inválido. Valores permitidos: todos, activo, inactivo' },
        { status: 400 }
      );
    }

    const qRaw = searchParams.get('q')?.trim() ?? '';
    const qLower = qRaw.toLowerCase();
    const qNorm = normalizeText(qRaw);
    const qRut = normalizeRut(qRaw);
    const tokens: SearchToken[] = qNorm
      ? qNorm
          .split(' ')
          .filter(Boolean)
          .map((text) => ({
            text,
            clean: text.replace(/[^\p{L}\p{N}]/gu, ''),
            rut: normalizeRut(text),
          }))
      : [];
    const hasQuery = tokens.length > 0;

    const page = parsePositiveInt(searchParams.get('page'), 1);
    const pageSize = parsePageSize(searchParams.get('pageSize'));

    const rawSortBy = searchParams.get('sortBy')?.trim() ?? '';
    const requestedSortBy = SORT_BY_VALIDOS.has(rawSortBy as SortBy)
      ? (rawSortBy as SortBy)
      : null;
    const sortBy: SortBy =
      requestedSortBy ?? (hasQuery ? 'relevancia' : 'ultimoIngreso');
    const effectiveSortBy: SortBy =
      sortBy === 'relevancia' && !hasQuery ? 'ultimoIngreso' : sortBy;

    const rawSortDir = searchParams.get('sortDir')?.trim().toLowerCase() ?? '';
    const sortDir: SortDir = rawSortDir === 'asc' ? 'asc' : 'desc';
    const offset = (page - 1) * pageSize;

    const db = await getDbAsync();
    await Promise.all([
      ensureAsistenciasEspacioColumns(db),
      ensureAlumnosSexoColumn(db),
      ensureAlumnosSemaforoColumns(db),
    ]);

    if (!hasQuery) {
      const result = await handleEmptyQuery(
        db,
        estadoFiltro,
        effectiveSortBy,
        sortDir,
        pageSize,
        offset
      );
      const totalPages = Math.max(1, Math.ceil(result.totalFiltered / pageSize));

      return NextResponse.json(
        {
          success: true,
          page,
          pageSize,
          totalPages,
          ...result,
        },
        { status: 200 }
      );
    }

    const ftsQuery = buildFtsQuery(tokens);
    let ftsRows: FtsAlumnoRow[] = [];
    let ftsAvailable = true;

    if (ftsQuery !== '') {
      try {
        ftsRows =
          estadoFiltro !== 'todos'
            ? await db.all<FtsAlumnoRow>(sql`
                SELECT a.id, a.rut, a.nombre, a.edad, a.sexo, a.estado,
                       a.nivel_alerta, a.suspendido_hasta, a.observaciones,
                       bm25(alumnos_fts, 10.0, 10.0, 2.0) AS fts_score
                FROM alumnos_fts
                JOIN alumnos a ON a.id = alumnos_fts.rowid
                WHERE alumnos_fts MATCH ${ftsQuery}
                  AND a.estado = ${estadoFiltro}
                ORDER BY fts_score ASC
              `)
            : await db.all<FtsAlumnoRow>(sql`
                SELECT a.id, a.rut, a.nombre, a.edad, a.sexo, a.estado,
                       a.nivel_alerta, a.suspendido_hasta, a.observaciones,
                       bm25(alumnos_fts, 10.0, 10.0, 2.0) AS fts_score
                FROM alumnos_fts
                JOIN alumnos a ON a.id = alumnos_fts.rowid
                WHERE alumnos_fts MATCH ${ftsQuery}
                ORDER BY fts_score ASC
              `);
      } catch {
        // Entorno local sin tabla virtual alumnos_fts: cae al fallback en memoria
        ftsAvailable = false;
      }
    }

    if (ftsAvailable && ftsRows.length > 0) {
      const totalFiltered = ftsRows.length;
      const totalPersonas = totalFiltered;

      const totalVisitasPromise =
        estadoFiltro !== 'todos'
          ? db.get<{ total: number }>(sql`
              SELECT COUNT(*) AS total
              FROM asistencias
              WHERE alumnoId IN (
                SELECT alumnos_fts.rowid
                FROM alumnos_fts
                JOIN alumnos a ON a.id = alumnos_fts.rowid
                WHERE alumnos_fts MATCH ${ftsQuery}
                  AND a.estado = ${estadoFiltro}
              )
            `)
          : db.get<{ total: number }>(sql`
              SELECT COUNT(*) AS total
              FROM asistencias
              WHERE alumnoId IN (
                SELECT rowid
                FROM alumnos_fts
                WHERE alumnos_fts MATCH ${ftsQuery}
              )
            `);

      const needsMetricsBeforeSort =
        effectiveSortBy === 'ultimoIngreso' || effectiveSortBy === 'visitas';

      if (needsMetricsBeforeSort && ftsRows.length > 100) {
        const orderBySql = buildSqlOrderBy(effectiveSortBy, sortDir);
        const estadoWhereSql =
          estadoFiltro !== 'todos'
            ? sql`AND a.estado = ${estadoFiltro}`
            : sql``;

        const [totalVisitasRow, joinedRows] = await Promise.all([
          totalVisitasPromise,
          db.all<JoinedAlumnoRow>(sql`
            SELECT
              a.id,
              a.rut,
              a.nombre,
              a.edad,
              a.sexo,
              a.estado,
              a.nivel_alerta,
              a.suspendido_hasta,
              a.observaciones,
              COALESCE(agg.totalVisitas, 0) AS totalVisitas,
              last_a.entrada AS ultimoIngresoHora,
              last_a.espacio_nombre AS ultimoEspacioNombre,
              COALESCE(
                t.fecha,
                CASE
                  WHEN last_a.entrada GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]*'
                    THEN SUBSTR(last_a.entrada, 1, 10)
                  ELSE NULL
                END
              ) AS ultimoIngresoFecha
            FROM alumnos_fts
            JOIN alumnos a ON a.id = alumnos_fts.rowid
            LEFT JOIN (
              SELECT alumnoId, COUNT(*) AS totalVisitas, MAX(id) AS maxId
              FROM asistencias
              GROUP BY alumnoId
            ) agg ON agg.alumnoId = a.id
            LEFT JOIN asistencias last_a ON last_a.id = agg.maxId
            LEFT JOIN turnos t ON t.id = last_a.turnoId
            WHERE alumnos_fts MATCH ${ftsQuery}
            ${estadoWhereSql}
            ORDER BY ${orderBySql}
            LIMIT ${pageSize} OFFSET ${offset}
          `),
        ]);

        const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
        return NextResponse.json(
          {
            success: true,
            page,
            pageSize,
            totalPages,
            totalFiltered,
            totalPersonas,
            totalVisitasAcumuladas: Number(totalVisitasRow?.total ?? 0),
            searchEngine: 'fts5' as SearchEngine,
            registros: joinedRows.map(formatJoinedRowResponse),
          },
          { status: 200 }
        );
      }

      if (needsMetricsBeforeSort) {
        const matchedIds = ftsRows.map((row) => row.id);
        const [totalVisitasRow, metricsByAlumno] = await Promise.all([
          totalVisitasPromise,
          fetchMetricsForAlumnoIds(db, matchedIds),
        ]);

        const matched: RegistroCandidate[] = ftsRows.map((row) => {
          const metrics = metricsByAlumno.get(row.id);
          return {
            id: row.id,
            rut: row.rut,
            nombre: row.nombre,
            edad: row.edad,
            sexo: normalizarSexo(row.sexo),
            estado: row.estado ?? 'activo',
            nivel_alerta: row.nivel_alerta ?? null,
            suspendido_hasta: row.suspendido_hasta ?? null,
            observaciones: row.observaciones ?? null,
            totalVisitas: metrics?.totalVisitas ?? 0,
            ultimoIngresoFecha: metrics?.ultimoIngresoFecha ?? null,
            ultimoIngresoHora: metrics?.ultimoIngresoHora ?? null,
            ultimoEspacioNombre: metrics?.ultimoEspacioNombre ?? null,
            relevanceScore: -Number(row.fts_score ?? 0),
          };
        });

        sortRegistros(matched, effectiveSortBy, sortDir);

        const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
        return NextResponse.json(
          {
            success: true,
            page,
            pageSize,
            totalPages,
            totalFiltered,
            totalPersonas,
            totalVisitasAcumuladas: Number(totalVisitasRow?.total ?? 0),
            searchEngine: 'fts5' as SearchEngine,
            registros: matched
              .slice(offset, offset + pageSize)
              .map((item) => formatRegistroResponse(item, item)),
          },
          { status: 200 }
        );
      }

      sortAlumnoRowsByColumn(
        ftsRows,
        effectiveSortBy as 'relevancia' | 'nombre' | 'rut' | 'edad' | 'estado',
        sortDir
      );
      const pageRows = ftsRows.slice(offset, offset + pageSize);
      const pageIds = pageRows.map((row) => row.id);

      const [totalVisitasRow, metricsByAlumno] = await Promise.all([
        totalVisitasPromise,
        fetchMetricsForAlumnoIds(db, pageIds),
      ]);

      const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
      return NextResponse.json(
        {
          success: true,
          page,
          pageSize,
          totalPages,
          totalFiltered,
          totalPersonas,
          totalVisitasAcumuladas: Number(totalVisitasRow?.total ?? 0),
          searchEngine: 'fts5' as SearchEngine,
          registros: pageRows.map((row) =>
            formatRegistroResponse(row, metricsByAlumno.get(row.id))
          ),
        },
        { status: 200 }
      );
    }

    // FTS5 devolvió 0 filas o no existe en entorno local: ejecutar fuzzy fallback (Damerau-Levenshtein <= 1)
    const shouldRunFallback =
      !ftsAvailable ||
      tokens.some((token) => token.clean.length >= 4 || token.rut.length >= 4);

    if (!shouldRunFallback) {
      return NextResponse.json(
        {
          success: true,
          page,
          pageSize,
          totalPages: 1,
          totalFiltered: 0,
          totalPersonas: 0,
          totalVisitasAcumuladas: 0,
          searchEngine: 'fts5' as SearchEngine,
          registros: [],
        },
        { status: 200 }
      );
    }

    const fallbackResult = await runFuzzyOrLocalFallback(
      db,
      estadoFiltro,
      qLower,
      qNorm,
      qRut,
      tokens,
      effectiveSortBy,
      sortDir,
      pageSize,
      offset,
      ftsAvailable
    );
    const totalPages = Math.max(
      1,
      Math.ceil(fallbackResult.totalFiltered / pageSize)
    );

    return NextResponse.json(
      {
        success: true,
        page,
        pageSize,
        totalPages,
        ...fallbackResult,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error en GET /api/registros:', error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
