import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import type { D1Database } from '@cloudflare/workers-types';
import * as schema from './schema';

export type DB = DrizzleD1Database<typeof schema>;

export interface CloudflareEnv {
  DB?: D1Database;
  [key: string]: unknown;
}

function extractD1Binding(
  envOrDb?: CloudflareEnv | D1Database | null
): D1Database | undefined {
  if (!envOrDb) return undefined;
  if ('prepare' in envOrDb && typeof envOrDb.prepare === 'function') {
    return envOrDb as D1Database;
  }
  return (envOrDb as CloudflareEnv).DB;
}

/**
 * Synchronous Drizzle D1 helper for Cloudflare Workers routes where `env`
 * (or `env.DB`) is already available.
 */
export function getDb(envOrDb?: CloudflareEnv | D1Database): DB {
  const binding =
    extractD1Binding(envOrDb) ??
    extractD1Binding((globalThis as Record<string, unknown>).__env__ as CloudflareEnv | undefined) ??
    extractD1Binding((globalThis as Record<string, unknown>).DB as D1Database | undefined);

  if (!binding) {
    throw new Error(
      'Cloudflare D1 binding "DB" not found. Pass `env` to getDb(env) or use getDbAsync().'
    );
  }

  return drizzle(binding, { schema });
}

/**
 * Async Drizzle helper compatible with Cloudflare Workers (`cloudflare:workers` env.DB)
 * and local Node dev fallback via `@libsql/client` (without `better-sqlite3`).
 */
export async function getDbAsync(
  envOrDb?: CloudflareEnv | D1Database
): Promise<DB> {
  const direct = extractD1Binding(envOrDb);
  if (direct) {
    return drizzle(direct, { schema });
  }

  // Try Cloudflare Workers runtime env (`cloudflare:workers`)
  try {
    const cfWorkersModule = 'cloudflare:workers';
    const mod = (await import(/* @vite-ignore */ cfWorkersModule)) as {
      env?: CloudflareEnv;
    };
    const cfBinding = extractD1Binding(mod?.env);
    if (cfBinding) {
      return drizzle(cfBinding, { schema });
    }
  } catch {
    // Not running inside Cloudflare Workers runtime; fall through to local dev fallback.
  }

  // Check globalThis fallback (e.g. injected in tests or custom runtime)
  const globalBinding =
    extractD1Binding((globalThis as Record<string, unknown>).__env__ as CloudflareEnv | undefined) ??
    extractD1Binding((globalThis as Record<string, unknown>).DB as D1Database | undefined);
  if (globalBinding) {
    return drizzle(globalBinding, { schema });
  }

  // Local dev fallback using @libsql/client (zero better-sqlite3 dependency)
  const [{ createClient }, { drizzle: drizzleLibsql }] = await Promise.all([
    import('@libsql/client'),
    import('drizzle-orm/libsql'),
  ]);
  const url = process.env.DATABASE_URL || 'file:tonwa.db';
  const client = createClient({ url });
  return drizzleLibsql(client, { schema }) as unknown as DB;
}

export { schema };
export { alumnos, turnos, asistencias, usuarios } from './schema';
