import { AppError } from '@/lib/api-errors';

const contadores = new Map<string, { count: number; reset: number }>();

// shortcut: memoria por isolate; para un límite global usar D1 (como el login) o un binding de Rate Limiting.
function contarEnMemoria(clave: string, ventanaMs: number): number {
  const ahora = Date.now();
  const registro = contadores.get(clave);
  if (!registro || ahora > registro.reset) {
    contadores.set(clave, { count: 1, reset: ahora + ventanaMs });
    return 1;
  }
  return ++registro.count;
}

/** Límite por usuario para las rutas con sesión. Lanza 429; requiere withApi. */
export function apiRateLimiter(clave: string, limite = 300, ventanaMs = 60_000): void {
  if (contarEnMemoria(`api:${clave}`, ventanaMs) > limite) {
    throw new AppError('RATE_LIMIT_EXCEEDED', 429, 'Demasiadas solicitudes');
  }
}

interface D1Minimo {
  prepare(sql: string): {
    bind(...valores: unknown[]): { first<T>(): Promise<T | null>; run(): Promise<unknown> };
  };
}

async function getD1(): Promise<D1Minimo | null> {
  try {
    const cfModuleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ cfModuleName)) as { env?: { DB?: D1Minimo } };
    return cf.env?.DB ?? null;
  } catch {
    return null;
  }
}

/** Cuenta un intento en D1 (global). Sin D1 o sin la tabla, cuenta en memoria. */
export async function contarIntento(clave: string, ventanaMs: number): Promise<number> {
  const db = await getD1();
  if (db) {
    try {
      const ahora = Date.now();
      const fila = await db
        .prepare(
          `INSERT INTO intentos_login (clave, cuenta, expira) VALUES (?1, 1, ?2)
           ON CONFLICT(clave) DO UPDATE SET
             cuenta = CASE WHEN expira < ?3 THEN 1 ELSE cuenta + 1 END,
             expira = CASE WHEN expira < ?3 THEN ?2 ELSE expira END
           RETURNING cuenta`
        )
        .bind(clave, ahora + ventanaMs, ahora)
        .first<{ cuenta: number }>();
      if (fila) return fila.cuenta;
    } catch (error) {
      console.error('Límite de intentos en D1 no disponible', error);
    }
  }
  return contarEnMemoria(clave, ventanaMs);
}

export async function olvidarIntentos(clave: string): Promise<void> {
  contadores.delete(clave);
  const db = await getD1();
  try {
    await db?.prepare('DELETE FROM intentos_login WHERE clave = ?1').bind(clave).run();
  } catch (error) {
    console.error('No se pudo limpiar el límite de intentos', error);
  }
}
