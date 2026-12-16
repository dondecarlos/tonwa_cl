import { asc, eq, sql } from 'drizzle-orm';
import { getDb, type DB } from './db';
import { rolesPermisos } from './schema';
import type { UserRole } from './auth';

export const MODULOS_SISTEMA = [
  'dashboard_general',
  'actividad_hoy',
  'asistencia',
  'mantenedor_ingresos',
  'mantenedor_registros',
  'cupos',
  'salas_en_vivo',
  'resumen_asistencia_hoy',
  'responsables',
  'turnos_laborales',
  'calendario_personal',
  'mantenimiento',
  'calendario_mantenimiento',
  'inventario',
  'inventario_prestamos',
  'inventario_trazabilidad',
  'calendario_inventario',
  'tickets_general',
  'tickets_inventario',
  'tickets_aseo',
  'tickets_seguridad',
  'tickets_mantenimiento',
  'tickets_profesores',
  'tickets_administrativo',
  'tickets_comunicados',
  'tickets_objetos_perdidos',
  'espacios',
  'reservas',
  'calendario',
  'monitoreo',
  'kpis',
  'reportes',
  'bitacora',
  'usuarios',
  'roles_permisos',
  'parametros',
  'correo',
] as const;

export type ModuloSistema = (typeof MODULOS_SISTEMA)[number];

export const PROTECTED_ADMIN_MODULES: readonly ModuloSistema[] = [
  'roles_permisos',
  'usuarios',
] as const;

export interface RolPermisoRecord {
  id: number;
  rol: UserRole;
  modulo: string;
  puede_ver: number;
  puede_editar: number;
  updated_at: string | null;
}

export interface RolPermisoInput {
  rol: UserRole;
  modulo: ModuloSistema;
  puede_ver: number;
  puede_editar: number;
}

const DEFAULT_ROLES_PERMISOS: Omit<RolPermisoRecord, 'id' | 'updated_at'>[] = [
  // administrador
  ...MODULOS_SISTEMA.map((modulo) => ({
    rol: 'administrador' as UserRole,
    modulo,
    puede_ver: 1,
    puede_editar: 1,
  })),
  // digitador
  { rol: 'digitador', modulo: 'dashboard_general', puede_ver: 1, puede_editar: 0 },
  { rol: 'digitador', modulo: 'actividad_hoy', puede_ver: 1, puede_editar: 0 },
  { rol: 'digitador', modulo: 'asistencia', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'mantenedor_ingresos', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'mantenedor_registros', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'cupos', puede_ver: 1, puede_editar: 0 },
  { rol: 'digitador', modulo: 'salas_en_vivo', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'resumen_asistencia_hoy', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'responsables', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'turnos_laborales', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'calendario_personal', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'mantenimiento', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'calendario_mantenimiento', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'inventario', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'inventario_prestamos', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'inventario_trazabilidad', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'calendario_inventario', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_general', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_inventario', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_aseo', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_seguridad', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_mantenimiento', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_profesores', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_administrativo', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_comunicados', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'tickets_objetos_perdidos', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'espacios', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'reservas', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'calendario', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'monitoreo', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'kpis', puede_ver: 1, puede_editar: 0 },
  { rol: 'digitador', modulo: 'reportes', puede_ver: 1, puede_editar: 0 },
  { rol: 'digitador', modulo: 'bitacora', puede_ver: 1, puede_editar: 1 },
  { rol: 'digitador', modulo: 'usuarios', puede_ver: 0, puede_editar: 0 },
  { rol: 'digitador', modulo: 'roles_permisos', puede_ver: 0, puede_editar: 0 },
  { rol: 'digitador', modulo: 'parametros', puede_ver: 0, puede_editar: 0 },
  { rol: 'digitador', modulo: 'correo', puede_ver: 1, puede_editar: 0 },
  // usuario
  { rol: 'usuario', modulo: 'dashboard_general', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'actividad_hoy', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'asistencia', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'mantenedor_ingresos', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'mantenedor_registros', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'cupos', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'salas_en_vivo', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'resumen_asistencia_hoy', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'responsables', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'turnos_laborales', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'calendario_personal', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'mantenimiento', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'calendario_mantenimiento', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'inventario', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'inventario_prestamos', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'inventario_trazabilidad', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'calendario_inventario', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_general', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_inventario', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_aseo', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_seguridad', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_mantenimiento', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_profesores', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_administrativo', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_comunicados', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'tickets_objetos_perdidos', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'espacios', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'reservas', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'calendario', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'monitoreo', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'kpis', puede_ver: 1, puede_editar: 0 },
  { rol: 'usuario', modulo: 'reportes', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'bitacora', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'usuarios', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'roles_permisos', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'parametros', puede_ver: 0, puede_editar: 0 },
  { rol: 'usuario', modulo: 'correo', puede_ver: 0, puede_editar: 0 },
];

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

interface RolesPermisosMemoryStore {
  permisos: RolPermisoRecord[];
  nextId: number;
}

const globalForRolesPermisos = globalThis as unknown as {
  __tonwaRolesPermisosMemoryStore?: RolesPermisosMemoryStore;
};

function getMemoryStore(): RolesPermisosMemoryStore {
  if (!globalForRolesPermisos.__tonwaRolesPermisosMemoryStore) {
    const now = new Date().toISOString();
    globalForRolesPermisos.__tonwaRolesPermisosMemoryStore = {
      permisos: DEFAULT_ROLES_PERMISOS.map((item, idx) => ({
        id: idx + 1,
        rol: item.rol,
        modulo: item.modulo,
        puede_ver: item.puede_ver,
        puede_editar: item.puede_editar,
        updated_at: now,
      })),
      nextId: DEFAULT_ROLES_PERMISOS.length + 1,
    };
  }
  return globalForRolesPermisos.__tonwaRolesPermisosMemoryStore;
}

function normalizeProtectedItem(item: RolPermisoInput): RolPermisoInput {
  if (
    item.rol === 'administrador' &&
    PROTECTED_ADMIN_MODULES.includes(item.modulo)
  ) {
    return {
      ...item,
      puede_ver: 1,
      puede_editar: 1,
    };
  }
  return item;
}

export async function listarRolesPermisos(rolFilter?: UserRole): Promise<RolPermisoRecord[]> {
  const db = await getD1();
  if (db) {
    const query = rolFilter
      ? db
          .select()
          .from(rolesPermisos)
          .where(eq(rolesPermisos.rol, rolFilter))
          .orderBy(asc(rolesPermisos.id))
      : db.select().from(rolesPermisos).orderBy(asc(rolesPermisos.id));

    const rows = await query;
    return rows.map((r) => ({
      id: r.id,
      rol: r.rol as UserRole,
      modulo: r.modulo,
      puede_ver: r.puede_ver,
      puede_editar: r.puede_editar,
      updated_at: r.updated_at ?? null,
    }));
  }

  const all = getMemoryStore().permisos;
  return rolFilter ? all.filter((p) => p.rol === rolFilter) : [...all];
}

export async function actualizarRolesPermisos(
  items: RolPermisoInput[]
): Promise<RolPermisoRecord[]> {
  const normalized = items.map(normalizeProtectedItem);

  const db = await getD1();
  if (db) {
    for (const item of normalized) {
      await db
        .insert(rolesPermisos)
        .values({
          rol: item.rol,
          modulo: item.modulo,
          puede_ver: item.puede_ver,
          puede_editar: item.puede_editar,
        })
        .onConflictDoUpdate({
          target: [rolesPermisos.rol, rolesPermisos.modulo],
          set: {
            puede_ver: sql`excluded.puede_ver`,
            puede_editar: sql`excluded.puede_editar`,
            updated_at: sql`CURRENT_TIMESTAMP`,
          },
        });
    }
    return listarRolesPermisos();
  }

  const store = getMemoryStore();
  const now = new Date().toISOString();
  for (const item of normalized) {
    const existing = store.permisos.find(
      (p) => p.rol === item.rol && p.modulo === item.modulo
    );
    if (existing) {
      existing.puede_ver = item.puede_ver;
      existing.puede_editar = item.puede_editar;
      existing.updated_at = now;
    } else {
      store.permisos.push({
        id: store.nextId++,
        rol: item.rol,
        modulo: item.modulo,
        puede_ver: item.puede_ver,
        puede_editar: item.puede_editar,
        updated_at: now,
      });
    }
  }
  return [...store.permisos];
}
