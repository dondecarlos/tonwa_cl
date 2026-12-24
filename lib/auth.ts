// Autenticación RBAC usando variables de entorno (admin) + D1 (usuarios) y tokens firmados con Web Crypto API (Edge/Workers compatible)

export type UserRole = 'usuario' | 'digitador' | 'administrador';

export interface AuthUser {
  usuario: string;
  nombre: string;
  rol: UserRole;
}

interface TokenPayload {
  usuario: string;
  nombre?: string;
  rol: string;
  exp: number;
}

export const AUTH_COOKIE_NAME = 'auth-token';
export const SESSION_DURATION_SECONDS = 8 * 60 * 60; // 8 horas (RF-1)

export function normalizeRole(rol: unknown): UserRole | null {
  if (rol === 'admin' || rol === 'administrador') return 'administrador';
  if (rol === 'digitador') return 'digitador';
  if (rol === 'usuario') return 'usuario';
  return null;
}

export function isValidRole(rol: unknown): rol is UserRole {
  return rol === 'usuario' || rol === 'digitador' || rol === 'administrador';
}

async function getRuntimeEnv(): Promise<Record<string, string | undefined>> {
  try {
    // En Cloudflare Workers / Vinext
    const cfModuleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ cfModuleName)) as {
      env?: Record<string, string | undefined>;
    };
    if (cf && cf.env) {
      return cf.env;
    }
  } catch {
    // Fallback a process.env en Node.js
  }
  return typeof process !== 'undefined' && process.env ? process.env : {};
}

export async function getAdminCredentials(): Promise<{
  user: string | undefined;
  password: string | undefined;
  secret: string;
}> {
  const env = await getRuntimeEnv();
  const user = env.ADMIN_USER || process.env?.ADMIN_USER;
  const password = env.ADMIN_PASSWORD || process.env?.ADMIN_PASSWORD;
  if (!env.AUTH_SECRET && !process.env?.AUTH_SECRET && !password && process.env.NODE_ENV === 'production') {
    // Sin esto los tokens se firmarían con un texto público.
    throw new Error('Falta AUTH_SECRET o ADMIN_PASSWORD');
  }
  const secret =
    env.AUTH_SECRET ||
    process.env?.AUTH_SECRET ||
    (password ? `tonwa-session-${password}` : 'tonwa-dev-secret-change-in-prod');

  return { user, password, secret };
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function verifyPasswordHash(password: string, storedHash: string): Promise<boolean> {
  const expected = storedHash.startsWith('sha256:')
    ? storedHash.slice('sha256:'.length).toLowerCase()
    : storedHash.toLowerCase();
  const actual = await sha256Hex(password);
  return constantTimeEqual(actual, expected);
}

export async function verifyAdminCredentials(
  usuario: string,
  password: string
): Promise<{ ok: boolean; configured: boolean; user?: AuthUser }> {
  const creds = await getAdminCredentials();

  if (!creds.user || !creds.password) {
    return { ok: false, configured: false };
  }

  const userMatch = constantTimeEqual(usuario.trim(), creds.user.trim());
  let passwordMatch = false;

  if (creds.password.startsWith('sha256:')) {
    const expectedHash = creds.password.slice('sha256:'.length).toLowerCase();
    const actualHash = await sha256Hex(password);
    passwordMatch = constantTimeEqual(actualHash, expectedHash);
  } else {
    passwordMatch = constantTimeEqual(password, creds.password);
  }

  if (userMatch && passwordMatch) {
    return {
      ok: true,
      configured: true,
      user: {
        usuario: creds.user,
        nombre: 'Administrador',
        rol: 'administrador',
      },
    };
  }

  return { ok: false, configured: true };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function signHmac(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data));
  return toBase64Url(new Uint8Array(sig));
}

export async function createSessionToken(user: AuthUser): Promise<string> {
  const { secret } = await getAdminCredentials();
  const payload: TokenPayload = {
    usuario: user.usuario,
    nombre: user.nombre,
    rol: user.rol,
    exp: Math.floor(Date.now() / 1000) + SESSION_DURATION_SECONDS,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await signHmac(encodedPayload, secret);
  return `${encodedPayload}.${signature}`;
}

export async function verifySessionToken(token: string | undefined): Promise<AuthUser | null> {
  if (!token || !token.includes('.')) return null;

  try {
    const [encodedPayload, signature] = token.split('.');
    if (!encodedPayload || !signature) return null;

    const { secret } = await getAdminCredentials();
    const expectedSig = await signHmac(encodedPayload, secret);
    if (!constantTimeEqual(signature, expectedSig)) {
      return null;
    }

    const decoded = new TextDecoder().decode(fromBase64Url(encodedPayload));
    const payload = JSON.parse(decoded) as TokenPayload;

    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    const rol = normalizeRole(payload.rol);
    if (!rol || !payload.usuario) {
      return null;
    }

    return {
      usuario: payload.usuario,
      nombre: payload.nombre || payload.usuario,
      rol,
    };
  } catch {
    return null;
  }
}

export async function getSessionUserFromRequest(req: {
  cookies: { get(name: string): { value: string } | undefined };
}): Promise<AuthUser | null> {
  const token = req.cookies.get(AUTH_COOKIE_NAME)?.value;
  const sesion = await verifySessionToken(token);
  if (!sesion) return null;

  // El administrador de entorno no está en la tabla usuarios.
  const { user: admin } = await getAdminCredentials();
  if (sesion.rol === 'administrador' && admin && sesion.usuario === admin) return sesion;

  // El estado y el rol vigentes mandan sobre los que se firmaron en el token.
  const { buscarUsuarioPorUsername } = await import('./users');
  const actual = await buscarUsuarioPorUsername(sesion.usuario);
  const rol = actual && actual.activo === 1 ? normalizeRole(actual.rol) : null;
  return rol ? { ...sesion, rol } : null;
}
