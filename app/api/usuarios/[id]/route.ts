import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest, isValidRole } from '@/lib/auth';
import { actualizarUsuario, eliminarUsuario } from '@/lib/users';

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const userId = parseInt(id, 10);

    if (!id || Number.isNaN(userId) || userId <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const body = await req.json();
    const { nombre, rol, activo, password } = body ?? {};

    if (nombre !== undefined && (typeof nombre !== 'string' || !nombre.trim())) {
      return NextResponse.json({ error: 'El nombre no puede estar vacío' }, { status: 400 });
    }

    if (rol !== undefined && !isValidRole(rol)) {
      return NextResponse.json(
        { error: 'Rol inválido. Valores permitidos: usuario, digitador, administrador' },
        { status: 400 }
      );
    }

    if (
      activo !== undefined &&
      typeof activo !== 'boolean' &&
      activo !== 0 &&
      activo !== 1
    ) {
      return NextResponse.json({ error: 'Estado activo inválido' }, { status: 400 });
    }

    if (password !== undefined && password !== '') {
      if (typeof password !== 'string' || password.length < 6) {
        return NextResponse.json(
          { error: 'La contraseña debe tener al menos 6 caracteres' },
          { status: 400 }
        );
      }
    }

    const updated = await actualizarUsuario(userId, {
      nombre: nombre !== undefined ? nombre.trim() : undefined,
      rol,
      activo,
      password: typeof password === 'string' && password.length > 0 ? password : undefined,
    });

    if (!updated) {
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    return NextResponse.json(
      { success: true, usuario: updated, message: 'Usuario actualizado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const sessionUser = await getSessionUserFromRequest(req);
    if (!sessionUser) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (sessionUser.rol !== 'administrador') {
      return NextResponse.json(
        { error: 'Acceso denegado: se requiere rol administrador' },
        { status: 403 }
      );
    }

    const { id } = await params;
    const userId = parseInt(id, 10);

    if (!id || Number.isNaN(userId) || userId <= 0) {
      return NextResponse.json({ error: 'ID inválido' }, { status: 400 });
    }

    const deleted = await eliminarUsuario(userId);
    if (!deleted) {
      return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 });
    }

    return NextResponse.json(
      { success: true, message: 'Usuario eliminado correctamente' },
      { status: 200 }
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
