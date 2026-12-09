import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi, ValidationError } from '@/lib/api-errors';
import { apiRateLimiter } from '@/middleware/rate-limit';
import { isValidRole } from '@/lib/auth';
import { registrarAuditoria } from '@/lib/espacios';
import {
  actualizarRolesPermisos,
  listarRolesPermisos,
  MODULOS_SISTEMA,
  type ModuloSistema,
  type RolPermisoInput,
} from '@/lib/roles-permisos';

function parsePermisoFlag(value: unknown, field: string): number {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === 1 || value === '1') return 1;
  if (value === 0 || value === '0') return 0;
  throw new ValidationError(`${field} debe ser booleano o 0/1`);
}

export const GET = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req);
  await apiRateLimiter(sessionUser.usuario);

  const permisos =
    sessionUser.rol === 'administrador'
      ? await listarRolesPermisos()
      : await listarRolesPermisos(sessionUser.rol);

  return NextResponse.json(
    {
      success: true,
      permisos,
      role: sessionUser.rol,
    },
    { status: 200 }
  );
});

export const PUT = withApi(async (req: NextRequest) => {
  const sessionUser = await requireSession(req, ['administrador']);
  await apiRateLimiter(sessionUser.usuario);

  const body = await req.json();
  const rawPermisos = body?.permisos;

  if (!Array.isArray(rawPermisos) || rawPermisos.length === 0) {
    throw new ValidationError('permisos debe ser un arreglo no vacío');
  }

  const parsed: RolPermisoInput[] = rawPermisos.map((entry: unknown, idx: number) => {
    if (!entry || typeof entry !== 'object') {
      throw new ValidationError(`permisos[${idx}] debe ser un objeto válido`);
    }
    const item = entry as Record<string, unknown>;
    const rol = typeof item.rol === 'string' ? item.rol.trim() : '';
    const modulo = typeof item.modulo === 'string' ? item.modulo.trim() : '';

    if (!isValidRole(rol)) {
      throw new ValidationError(
        `permisos[${idx}].rol inválido (${rol || 'vacío'})`
      );
    }

    if (!MODULOS_SISTEMA.includes(modulo as ModuloSistema)) {
      throw new ValidationError(
        `permisos[${idx}].modulo inválido (${modulo || 'vacío'})`
      );
    }

    const puede_ver = parsePermisoFlag(item.puede_ver, `permisos[${idx}].puede_ver`);
    const puede_editar = parsePermisoFlag(
      item.puede_editar,
      `permisos[${idx}].puede_editar`
    );

    return {
      rol,
      modulo: modulo as ModuloSistema,
      puede_ver,
      puede_editar,
    };
  });

  const permisos = await actualizarRolesPermisos(parsed);

  await registrarAuditoria({
    usuario: sessionUser.usuario,
    rol: sessionUser.rol,
    accion: 'ACTUALIZAR_ROLES_PERMISOS',
    entidad: 'roles_permisos',
    detalle: `Actualización de ${parsed.length} permisos en matriz RBAC`,
  });

  return NextResponse.json(
    {
      success: true,
      permisos,
      role: sessionUser.rol,
      message: 'Permisos actualizados correctamente',
    },
    { status: 200 }
  );
});
