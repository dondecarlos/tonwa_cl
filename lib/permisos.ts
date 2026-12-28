import type { UserRole } from '@/lib/auth';

export type NavSection =
  | 'dashboard_general'
  | 'actividad_hoy'
  | 'asistencia'
  | 'mantenedor_ingresos'
  | 'mantenedor_registros'
  | 'cupos'
  | 'salas_en_vivo'
  | 'resumen_asistencia_hoy'
  | 'responsables'
  | 'turnos_laborales'
  | 'calendario_personal'
  | 'mantenimiento'
  | 'calendario_mantenimiento'
  | 'inventario'
  | 'inventario_prestamos'
  | 'inventario_trazabilidad'
  | 'calendario_inventario'
  | 'tickets_general'
  | 'tickets_inventario'
  | 'tickets_aseo'
  | 'tickets_seguridad'
  | 'tickets_mantenimiento'
  | 'tickets_profesores'
  | 'tickets_administrativo'
  | 'tickets_comunicados'
  | 'tickets_objetos_perdidos'
  | 'espacios'
  | 'espacios_nuevo'
  | 'reservas'
  | 'calendario'
  | 'monitoreo'
  | 'kpis'
  | 'reportes'
  | 'bitacora'
  | 'usuarios'
  | 'roles_permisos'
  | 'parametros'
  | 'correo'
  | 'guia_uso';

export type NavGroupId =
  | 'monitoreo_reportes'
  | 'control_asistencia'
  | 'reservas_salas'
  | 'personal'
  | 'inventario_mod'
  | 'mantenimiento_mod'
  | 'ticketera_mod'
  | 'administracion';

export interface PermisoModulo {
  puede_ver: boolean;
  puede_editar: boolean;
}

export type PermisosPorModulo = Record<string, PermisoModulo>;
export type MatrizPermisos = Record<UserRole, Record<NavSection, PermisoModulo>>;

export interface NavItemConfig {
  id: NavSection;
  label: string;
}

export interface NavGroupConfig {
  id: NavGroupId;
  label: string;
  items: NavItemConfig[];
}

export const NAV_GROUPS: NavGroupConfig[] = [
  {
    id: 'control_asistencia',
    label: 'Control de Asistencia',
    items: [
      { id: 'asistencia', label: 'Control de Asistencia' },
      { id: 'mantenedor_ingresos', label: 'Mantenedor de Ingresos' },
      { id: 'mantenedor_registros', label: 'Mantenedor de Registros' },
      { id: 'salas_en_vivo', label: 'Salas Activas Ahora' },
      { id: 'resumen_asistencia_hoy', label: 'Total Público Hoy' },
    ],
  },
  {
    id: 'reservas_salas',
    label: 'Espacios y Reservas',
    items: [
      { id: 'espacios_nuevo', label: 'Crear Espacio' },
      { id: 'espacios', label: 'Listado de Espacios' },
      { id: 'reservas', label: 'Reservar Espacios' },
      { id: 'calendario', label: 'Calendario de Espacios' },
    ],
  },
  {
    id: 'personal',
    label: 'Módulo Personal',
    items: [
      { id: 'responsables', label: 'Mantenedor de Personal' },
      { id: 'turnos_laborales', label: 'Turnos Laborales' },
      { id: 'calendario_personal', label: 'Calendario de Personal' },
    ],
  },
  {
    id: 'inventario_mod',
    label: 'Módulo Inventario',
    items: [
      { id: 'inventario', label: 'Catálogo y Stock' },
      { id: 'inventario_prestamos', label: 'En Préstamo / Ubicación' },
      { id: 'inventario_trazabilidad', label: 'Trazabilidad' },
      { id: 'calendario_inventario', label: 'Calendario de Inventario' },
    ],
  },
  {
    id: 'mantenimiento_mod',
    label: 'Módulo Mantenimiento',
    items: [
      { id: 'mantenimiento', label: 'Mantenimiento Técnico' },
      { id: 'calendario_mantenimiento', label: 'Calendario de Mantenimiento' },
    ],
  },
  {
    id: 'ticketera_mod',
    label: 'Módulo Ticketera',
    items: [
      { id: 'tickets_general', label: 'Bandeja General' },
      { id: 'tickets_inventario', label: 'Insumos' },
      { id: 'tickets_aseo', label: 'Aseo' },
      { id: 'tickets_seguridad', label: 'Seguridad' },
      { id: 'tickets_mantenimiento', label: 'Mantenimiento' },
      { id: 'tickets_profesores', label: 'Profesores' },
      { id: 'tickets_administrativo', label: 'Administración' },
      { id: 'tickets_comunicados', label: 'Comunicados' },
      { id: 'tickets_objetos_perdidos', label: 'Objetos Perdidos' },
    ],
  },
  {
    id: 'monitoreo_reportes',
    label: 'Dashboards y Monitoreo',
    items: [
      { id: 'dashboard_general', label: 'Dashboard General' },
      { id: 'actividad_hoy', label: 'Actividad de Hoy' },
      { id: 'monitoreo', label: 'Monitoreo Diario' },
      { id: 'kpis', label: 'Resumen KPIs' },
      { id: 'reportes', label: 'Reportes y Trazabilidad' },
      { id: 'bitacora', label: 'Bitácora e Incidentes' },
    ],
  },
  {
    id: 'administracion',
    label: 'Administración',
    items: [
      { id: 'usuarios', label: 'Usuarios y Perfiles' },
      { id: 'roles_permisos', label: 'Roles y Permisos' },
      { id: 'parametros', label: 'Parámetros' },
      { id: 'correo', label: 'Correo (carlos@tonwa.cl)' },
      { id: 'guia_uso', label: 'Guía de Uso' },
    ],
  },
];

export const ALL_MODULES: NavSection[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));

export const SECTION_TITLES: Record<NavSection, string> = {
  dashboard_general: 'Dashboard General',
  actividad_hoy: 'Actividad de Hoy por Horario',
  asistencia: 'Control de Asistencia',
  mantenedor_ingresos: 'Mantenedor de Ingresos',
  mantenedor_registros: 'Mantenedor de Registros',
  cupos: 'Cupos en Curso',
  salas_en_vivo: 'Salas Activas Ahora',
  resumen_asistencia_hoy: 'Total Público Hoy',
  responsables: 'Mantenedor General de Personal',
  turnos_laborales: 'Turnos Laborales',
  calendario_personal: 'Calendario de Personal',
  mantenimiento: 'Mantenimiento Técnico',
  calendario_mantenimiento: 'Calendario de Mantenimiento',
  inventario: 'Catálogo y Stock',
  inventario_prestamos: 'En Préstamo / Ubicación',
  inventario_trazabilidad: 'Trazabilidad de Inventario',
  calendario_inventario: 'Calendario de Inventario',
  tickets_general: 'Bandeja General',
  tickets_inventario: 'Solicitudes de Insumos',
  tickets_aseo: 'Solicitudes de Aseo',
  tickets_seguridad: 'Solicitudes de Seguridad',
  tickets_mantenimiento: 'Solicitudes de Mantenimiento',
  tickets_profesores: 'Solicitudes de Profesores',
  tickets_administrativo: 'Equipo Administrativo',
  tickets_comunicados: 'Comunicados y Reuniones',
  tickets_objetos_perdidos: 'Objetos Perdidos',
  espacios: 'Listado de Espacios',
  espacios_nuevo: 'Crear Espacio',
  reservas: 'Reservar Espacios',
  calendario: 'Calendario de Espacios',
  monitoreo: 'Monitoreo Diario',
  kpis: 'Resumen KPIs',
  reportes: 'Reportes y Trazabilidad',
  bitacora: 'Bitácora e Incidentes',
  usuarios: 'Usuarios y Perfiles',
  roles_permisos: 'Roles y Permisos',
  parametros: 'Parámetros',
  correo: 'Correo (carlos@tonwa.cl)',
  guia_uso: 'Guía de Uso del Sistema',
};

export const LOCKED_ADMIN_MODULES = new Set<NavSection>(['usuarios', 'roles_permisos']);

export function isLockedAdminPermission(rol: UserRole, modulo: NavSection): boolean {
  return rol === 'administrador' && LOCKED_ADMIN_MODULES.has(modulo);
}

const DEFAULT_MATRIX: MatrizPermisos = {
  usuario: {
    dashboard_general: { puede_ver: true, puede_editar: false },
    actividad_hoy: { puede_ver: true, puede_editar: false },
    asistencia: { puede_ver: false, puede_editar: false },
    mantenedor_ingresos: { puede_ver: false, puede_editar: false },
    mantenedor_registros: { puede_ver: false, puede_editar: false },
    cupos: { puede_ver: true, puede_editar: false },
    salas_en_vivo: { puede_ver: true, puede_editar: false },
    resumen_asistencia_hoy: { puede_ver: true, puede_editar: false },
    responsables: { puede_ver: false, puede_editar: false },
    turnos_laborales: { puede_ver: false, puede_editar: false },
    calendario_personal: { puede_ver: false, puede_editar: false },
    mantenimiento: { puede_ver: false, puede_editar: false },
    calendario_mantenimiento: { puede_ver: false, puede_editar: false },
    inventario: { puede_ver: false, puede_editar: false },
    inventario_prestamos: { puede_ver: false, puede_editar: false },
    inventario_trazabilidad: { puede_ver: false, puede_editar: false },
    calendario_inventario: { puede_ver: false, puede_editar: false },
    tickets_general: { puede_ver: false, puede_editar: false },
    tickets_inventario: { puede_ver: true, puede_editar: false },
    tickets_aseo: { puede_ver: false, puede_editar: false },
    tickets_seguridad: { puede_ver: false, puede_editar: false },
    tickets_mantenimiento: { puede_ver: false, puede_editar: false },
    tickets_profesores: { puede_ver: true, puede_editar: false },
    tickets_administrativo: { puede_ver: false, puede_editar: false },
    tickets_comunicados: { puede_ver: true, puede_editar: false },
    tickets_objetos_perdidos: { puede_ver: true, puede_editar: false },
    espacios: { puede_ver: false, puede_editar: false },
    espacios_nuevo: { puede_ver: false, puede_editar: false },
    reservas: { puede_ver: true, puede_editar: false },
    calendario: { puede_ver: true, puede_editar: false },
    monitoreo: { puede_ver: false, puede_editar: false },
    kpis: { puede_ver: true, puede_editar: false },
    reportes: { puede_ver: false, puede_editar: false },
    bitacora: { puede_ver: false, puede_editar: false },
    usuarios: { puede_ver: false, puede_editar: false },
    roles_permisos: { puede_ver: false, puede_editar: false },
    parametros: { puede_ver: false, puede_editar: false },
    correo: { puede_ver: false, puede_editar: false },
    guia_uso: { puede_ver: true, puede_editar: false },
  },
  digitador: {
    dashboard_general: { puede_ver: true, puede_editar: false },
    actividad_hoy: { puede_ver: true, puede_editar: false },
    asistencia: { puede_ver: true, puede_editar: true },
    mantenedor_ingresos: { puede_ver: true, puede_editar: true },
    mantenedor_registros: { puede_ver: true, puede_editar: true },
    cupos: { puede_ver: true, puede_editar: false },
    salas_en_vivo: { puede_ver: true, puede_editar: true },
    resumen_asistencia_hoy: { puede_ver: true, puede_editar: true },
    responsables: { puede_ver: true, puede_editar: true },
    turnos_laborales: { puede_ver: true, puede_editar: true },
    calendario_personal: { puede_ver: true, puede_editar: true },
    mantenimiento: { puede_ver: true, puede_editar: true },
    calendario_mantenimiento: { puede_ver: true, puede_editar: true },
    inventario: { puede_ver: true, puede_editar: true },
    inventario_prestamos: { puede_ver: true, puede_editar: true },
    inventario_trazabilidad: { puede_ver: true, puede_editar: true },
    calendario_inventario: { puede_ver: true, puede_editar: true },
    tickets_general: { puede_ver: true, puede_editar: true },
    tickets_inventario: { puede_ver: true, puede_editar: true },
    tickets_aseo: { puede_ver: true, puede_editar: true },
    tickets_seguridad: { puede_ver: true, puede_editar: true },
    tickets_mantenimiento: { puede_ver: true, puede_editar: true },
    tickets_profesores: { puede_ver: true, puede_editar: true },
    tickets_administrativo: { puede_ver: true, puede_editar: true },
    tickets_comunicados: { puede_ver: true, puede_editar: true },
    tickets_objetos_perdidos: { puede_ver: true, puede_editar: true },
    espacios: { puede_ver: true, puede_editar: true },
    espacios_nuevo: { puede_ver: true, puede_editar: true },
    reservas: { puede_ver: true, puede_editar: true },
    calendario: { puede_ver: true, puede_editar: true },
    monitoreo: { puede_ver: true, puede_editar: true },
    kpis: { puede_ver: true, puede_editar: false },
    reportes: { puede_ver: true, puede_editar: false },
    bitacora: { puede_ver: true, puede_editar: true },
    usuarios: { puede_ver: false, puede_editar: false },
    roles_permisos: { puede_ver: false, puede_editar: false },
    parametros: { puede_ver: false, puede_editar: false },
    correo: { puede_ver: true, puede_editar: false },
    guia_uso: { puede_ver: true, puede_editar: false },
  },
  administrador: {
    dashboard_general: { puede_ver: true, puede_editar: true },
    actividad_hoy: { puede_ver: true, puede_editar: true },
    asistencia: { puede_ver: true, puede_editar: true },
    mantenedor_ingresos: { puede_ver: true, puede_editar: true },
    mantenedor_registros: { puede_ver: true, puede_editar: true },
    cupos: { puede_ver: true, puede_editar: true },
    salas_en_vivo: { puede_ver: true, puede_editar: true },
    resumen_asistencia_hoy: { puede_ver: true, puede_editar: true },
    responsables: { puede_ver: true, puede_editar: true },
    turnos_laborales: { puede_ver: true, puede_editar: true },
    calendario_personal: { puede_ver: true, puede_editar: true },
    mantenimiento: { puede_ver: true, puede_editar: true },
    calendario_mantenimiento: { puede_ver: true, puede_editar: true },
    inventario: { puede_ver: true, puede_editar: true },
    inventario_prestamos: { puede_ver: true, puede_editar: true },
    inventario_trazabilidad: { puede_ver: true, puede_editar: true },
    calendario_inventario: { puede_ver: true, puede_editar: true },
    tickets_general: { puede_ver: true, puede_editar: true },
    tickets_inventario: { puede_ver: true, puede_editar: true },
    tickets_aseo: { puede_ver: true, puede_editar: true },
    tickets_seguridad: { puede_ver: true, puede_editar: true },
    tickets_mantenimiento: { puede_ver: true, puede_editar: true },
    tickets_profesores: { puede_ver: true, puede_editar: true },
    tickets_administrativo: { puede_ver: true, puede_editar: true },
    tickets_comunicados: { puede_ver: true, puede_editar: true },
    tickets_objetos_perdidos: { puede_ver: true, puede_editar: true },
    espacios: { puede_ver: true, puede_editar: true },
    espacios_nuevo: { puede_ver: true, puede_editar: true },
    reservas: { puede_ver: true, puede_editar: true },
    calendario: { puede_ver: true, puede_editar: true },
    monitoreo: { puede_ver: true, puede_editar: true },
    kpis: { puede_ver: true, puede_editar: true },
    reportes: { puede_ver: true, puede_editar: true },
    bitacora: { puede_ver: true, puede_editar: true },
    usuarios: { puede_ver: true, puede_editar: true },
    roles_permisos: { puede_ver: true, puede_editar: true },
    parametros: { puede_ver: true, puede_editar: true },
    correo: { puede_ver: true, puede_editar: true },
    guia_uso: { puede_ver: true, puede_editar: false },
  },
};

export function getDefaultPermisosMatriz(): MatrizPermisos {
  return {
    usuario: { ...DEFAULT_MATRIX.usuario },
    digitador: { ...DEFAULT_MATRIX.digitador },
    administrador: { ...DEFAULT_MATRIX.administrador },
  };
}

export function getDefaultPermisosPorRol(rol: UserRole): PermisosPorModulo {
  const matriz = getDefaultPermisosMatriz();
  return { ...(matriz[rol] ?? matriz.usuario) };
}

function normalizeModuleKey(rawModulo: string): NavSection | null {
  const clean = rawModulo.trim().toLowerCase();
  if (clean === 'resumen') return 'kpis';
  if ((ALL_MODULES as string[]).includes(clean)) {
    return clean as NavSection;
  }
  return null;
}

function toBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'number') return val !== 0;
  if (typeof val === 'string') return val === 'true' || val === '1';
  return false;
}

function enforceLockedAdminRules(matriz: MatrizPermisos): MatrizPermisos {
  for (const mod of LOCKED_ADMIN_MODULES) {
    matriz.administrador[mod] = { puede_ver: true, puede_editar: true };
  }
  return matriz;
}

function applyRoleMap(
  target: Record<NavSection, PermisoModulo>,
  source: Record<string, unknown>
): void {
  for (const [key, val] of Object.entries(source)) {
    const mod = normalizeModuleKey(key);
    if (!mod || !val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    const puedeVer = toBool(entry.puede_ver ?? entry.ver ?? entry.view);
    const puedeEditar = toBool(entry.puede_editar ?? entry.editar ?? entry.edit);
    target[mod] = {
      puede_ver: puedeVer || puedeEditar,
      puede_editar: puedeEditar,
    };
  }
}

export function normalizePermisosResponse(
  raw: unknown,
  currentRol: UserRole
): { matriz: MatrizPermisos; rolPermisos: PermisosPorModulo } {
  const matriz = getDefaultPermisosMatriz();
  if (!raw || typeof raw !== 'object') {
    return {
      matriz: enforceLockedAdminRules(matriz),
      rolPermisos: { ...matriz[currentRol] },
    };
  }

  const obj = raw as Record<string, unknown>;
  const payload = obj.permisos ?? obj.matrix ?? obj.roles ?? obj.data ?? obj;

  if (Array.isArray(payload)) {
    for (const row of payload) {
      if (!row || typeof row !== 'object') continue;
      const r = row as Record<string, unknown>;
      const rolRaw = String(r.rol ?? r.role ?? '').trim().toLowerCase() as UserRole;
      const mod = normalizeModuleKey(String(r.modulo ?? r.module ?? r.id ?? ''));
      if (!mod) continue;
      if (rolRaw === 'usuario' || rolRaw === 'digitador' || rolRaw === 'administrador') {
        const puedeVer = toBool(r.puede_ver ?? r.ver ?? r.view);
        const puedeEditar = toBool(r.puede_editar ?? r.editar ?? r.edit);
        matriz[rolRaw][mod] = {
          puede_ver: puedeVer || puedeEditar,
          puede_editar: puedeEditar,
        };
      }
    }
  } else if (payload && typeof payload === 'object') {
    const map = payload as Record<string, unknown>;
    const hasRoleKeys =
      'usuario' in map || 'digitador' in map || 'administrador' in map;

    if (hasRoleKeys) {
      (['usuario', 'digitador', 'administrador'] as UserRole[]).forEach((r) => {
        const roleObj = map[r];
        if (roleObj && typeof roleObj === 'object' && !Array.isArray(roleObj)) {
          applyRoleMap(matriz[r], roleObj as Record<string, unknown>);
        }
      });
    } else {
      applyRoleMap(matriz[currentRol], map);
    }
  }

  if (obj.misPermisos && typeof obj.misPermisos === 'object' && !Array.isArray(obj.misPermisos)) {
    applyRoleMap(matriz[currentRol], obj.misPermisos as Record<string, unknown>);
  }

  enforceLockedAdminRules(matriz);
  return {
    matriz,
    rolPermisos: { ...matriz[currentRol] },
  };
}

export interface SerializedRolPermiso {
  rol: UserRole;
  modulo: NavSection;
  puede_ver: number;
  puede_editar: number;
}

export function serializeMatrizToArray(matriz: MatrizPermisos): SerializedRolPermiso[] {
  const safe = enforceLockedAdminRules({
    usuario: { ...matriz.usuario },
    digitador: { ...matriz.digitador },
    administrador: { ...matriz.administrador },
  });
  const roles: UserRole[] = ['usuario', 'digitador', 'administrador'];
  const result: SerializedRolPermiso[] = [];
  for (const rol of roles) {
    for (const modulo of ALL_MODULES) {
      const p = safe[rol][modulo] ?? { puede_ver: false, puede_editar: false };
      result.push({
        rol,
        modulo,
        puede_ver: p.puede_ver ? 1 : 0,
        puede_editar: p.puede_editar ? 1 : 0,
      });
    }
  }
  return result;
}
