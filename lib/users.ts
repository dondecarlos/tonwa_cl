import { eq, desc } from 'drizzle-orm';
import { getDb, type DB } from './db';
import { usuarios } from './schema';
import { sha256Hex, type UserRole } from './auth';

export interface UsuarioRecord {
  id: number;
  usuario: string;
  nombre: string;
  password_hash: string;
  rol: UserRole;
  activo: number;
  created_at: string | null;
}

export type PublicUsuario = Omit<UsuarioRecord, 'password_hash'>;

async function getD1(): Promise<DB | null> {
  try {
    const cfModuleName = 'cloudflare:workers';
    const cf = (await import(/* @vite-ignore */ cfModuleName)) as {
      env?: Record<string, unknown>;
    };
    if (cf?.env?.DB) {
      return getDb(cf.env as Parameters<typeof getDb>[0]);
    }
  } catch {
    // Fallback a memoria en entornos sin runtime Cloudflare Workers
  }
  return null;
}

interface UsersMemoryStore {
  usuarios: UsuarioRecord[];
  nextId: number;
}

const globalForUsers = globalThis as unknown as { __tonwaUsersMemoryStore?: UsersMemoryStore };

function getMemoryUsers(): UsersMemoryStore {
  if (!globalForUsers.__tonwaUsersMemoryStore) {
    const now = new Date().toISOString();
    const isDev = process.env.NODE_ENV === 'development';
    globalForUsers.__tonwaUsersMemoryStore = {
      usuarios: isDev
        ? [
            {
              id: 1,
              usuario: 'digitador',
              nombre: 'Digitador Sala',
              password_hash: '',
              rol: 'digitador',
              activo: 0,
              created_at: now,
            },
            {
              id: 2,
              usuario: 'usuario',
              nombre: 'Usuario Consulta',
              password_hash: '',
              rol: 'usuario',
              activo: 0,
              created_at: now,
            },
          ]
        : [],
      nextId: isDev ? 3 : 1,
    };
  }
  return globalForUsers.__tonwaUsersMemoryStore;
}

export async function buscarUsuarioPorUsername(username: string): Promise<UsuarioRecord | null> {
  const clean = username.trim().toLowerCase();
  const db = await getD1();
  if (db) {
    const rows = await db
      .select()
      .from(usuarios)
      .where(eq(usuarios.usuario, clean))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      usuario: row.usuario,
      nombre: row.nombre,
      password_hash: row.password_hash,
      rol: row.rol as UserRole,
      activo: row.activo ?? 1,
      created_at: row.created_at ?? null,
    };
  }

  const store = getMemoryUsers();
  return store.usuarios.find((u) => u.usuario.toLowerCase() === clean) ?? null;
}

export async function listarUsuarios(): Promise<PublicUsuario[]> {
  const db = await getD1();
  if (db) {
    const rows = await db
      .select({
        id: usuarios.id,
        usuario: usuarios.usuario,
        nombre: usuarios.nombre,
        rol: usuarios.rol,
        activo: usuarios.activo,
        created_at: usuarios.created_at,
      })
      .from(usuarios)
      .orderBy(desc(usuarios.id));

    return rows.map((row) => ({
      id: row.id,
      usuario: row.usuario,
      nombre: row.nombre,
      rol: row.rol as UserRole,
      activo: row.activo ?? 1,
      created_at: row.created_at ?? null,
    }));
  }

  const store = getMemoryUsers();
  return [...store.usuarios]
    .sort((a, b) => b.id - a.id)
    .map(({ password_hash: _ph, ...rest }) => rest);
}

export async function crearUsuario(data: {
  usuario: string;
  nombre: string;
  password_hash: string;
  rol: UserRole;
}): Promise<PublicUsuario> {
  const cleanUser = data.usuario.trim().toLowerCase();
  const cleanName = data.nombre.trim();

  const db = await getD1();
  if (db) {
    const inserted = await db
      .insert(usuarios)
      .values({
        usuario: cleanUser,
        nombre: cleanName,
        password_hash: data.password_hash,
        rol: data.rol,
        activo: 1,
      })
      .returning({
        id: usuarios.id,
        usuario: usuarios.usuario,
        nombre: usuarios.nombre,
        rol: usuarios.rol,
        activo: usuarios.activo,
        created_at: usuarios.created_at,
      });

    const row = inserted[0];
    return {
      id: row.id,
      usuario: row.usuario,
      nombre: row.nombre,
      rol: row.rol as UserRole,
      activo: row.activo ?? 1,
      created_at: row.created_at ?? null,
    };
  }

  const store = getMemoryUsers();
  if (store.usuarios.some((u) => u.usuario.toLowerCase() === cleanUser)) {
    throw new Error('UNIQUE constraint failed: usuarios.usuario');
  }
  const record: UsuarioRecord = {
    id: store.nextId++,
    usuario: cleanUser,
    nombre: cleanName,
    password_hash: data.password_hash,
    rol: data.rol,
    activo: 1,
    created_at: new Date().toISOString(),
  };
  store.usuarios.push(record);
  const { password_hash: _ph, ...pub } = record;
  return pub;
}

export async function actualizarUsuario(
  id: number,
  data: {
    nombre?: string;
    rol?: UserRole;
    activo?: number | boolean;
    password?: string;
  },
  env?: Record<string, unknown>
): Promise<PublicUsuario | null> {
  const passwordHash =
    typeof data.password === 'string' && data.password.length > 0
      ? await sha256Hex(data.password)
      : undefined;

  const activoNum =
    data.activo === undefined
      ? undefined
      : typeof data.activo === 'boolean'
      ? data.activo
        ? 1
        : 0
      : data.activo
      ? 1
      : 0;

  const db = env?.DB
    ? getDb(env as Parameters<typeof getDb>[0])
    : await getD1();

  if (db) {
    const updateFields: Partial<{
      nombre: string;
      rol: string;
      activo: number;
      password_hash: string;
    }> = {};

    if (data.nombre !== undefined) updateFields.nombre = data.nombre.trim();
    if (data.rol !== undefined) updateFields.rol = data.rol;
    if (activoNum !== undefined) updateFields.activo = activoNum;
    if (passwordHash !== undefined) updateFields.password_hash = passwordHash;

    if (Object.keys(updateFields).length === 0) {
      const existing = await db
        .select({
          id: usuarios.id,
          usuario: usuarios.usuario,
          nombre: usuarios.nombre,
          rol: usuarios.rol,
          activo: usuarios.activo,
          created_at: usuarios.created_at,
        })
        .from(usuarios)
        .where(eq(usuarios.id, id))
        .limit(1);
      const row = existing[0];
      if (!row) return null;
      return {
        id: row.id,
        usuario: row.usuario,
        nombre: row.nombre,
        rol: row.rol as UserRole,
        activo: row.activo ?? 1,
        created_at: row.created_at ?? null,
      };
    }

    const updated = await db
      .update(usuarios)
      .set(updateFields)
      .where(eq(usuarios.id, id))
      .returning({
        id: usuarios.id,
        usuario: usuarios.usuario,
        nombre: usuarios.nombre,
        rol: usuarios.rol,
        activo: usuarios.activo,
        created_at: usuarios.created_at,
      });

    const row = updated[0];
    if (!row) return null;
    return {
      id: row.id,
      usuario: row.usuario,
      nombre: row.nombre,
      rol: row.rol as UserRole,
      activo: row.activo ?? 1,
      created_at: row.created_at ?? null,
    };
  }

  const store = getMemoryUsers();
  const idx = store.usuarios.findIndex((u) => u.id === id);
  if (idx === -1) return null;

  const current = store.usuarios[idx];
  const updatedRecord: UsuarioRecord = {
    ...current,
    nombre: data.nombre !== undefined ? data.nombre.trim() : current.nombre,
    rol: data.rol !== undefined ? data.rol : current.rol,
    activo: activoNum !== undefined ? activoNum : current.activo,
    password_hash: passwordHash !== undefined ? passwordHash : current.password_hash,
  };
  store.usuarios[idx] = updatedRecord;
  const { password_hash: _ph, ...pub } = updatedRecord;
  return pub;
}

export async function eliminarUsuario(id: number): Promise<boolean> {
  const db = await getD1();
  if (db) {
    const deleted = await db
      .delete(usuarios)
      .where(eq(usuarios.id, id))
      .returning({ id: usuarios.id });
    return deleted.length > 0;
  }

  const store = getMemoryUsers();
  const idx = store.usuarios.findIndex((u) => u.id === id);
  if (idx === -1) return false;
  store.usuarios.splice(idx, 1);
  return true;
}
