import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

// Cloudflare D1 binding — será inyectado en runtime
export function getDb(env: { DB: any }) {
  return drizzle(env.DB, { schema });
}

export type DB = ReturnType<typeof getDb>;
