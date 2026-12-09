import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest, isValidRole, sha256Hex } from '@/lib/auth';
import { crearUsuario, listarUsuarios } from '@/lib/users';

export async function GET(req: NextRequest) {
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

    const usuarios = await listarUsuarios();
    return NextResponse.json({ success: true, usuarios }, { status: 200 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const { usuario, nombre, password, rol } = body ?? {};

    if (typeof usuario !== 'string' || usuario.trim().length < 3) {
      return NextResponse.json(
        { error: 'El usuario debe tener al menos 3 caracteres' },
        { status: 400 }
      );
    }

    if (typeof nombre !== 'string' || !nombre.trim()) {
      return NextResponse.json(
        { error: 'El nombre es requerido' },
        { status: 400 }
      );
    }

    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { error: 'La contraseña debe tener al menos 6 caracteres' },
        { status: 400 }
      );
    }

    if (!isValidRole(rol)) {
      return NextResponse.json(
        { error: 'Rol inválido. Valores permitidos: usuario, digitador, administrador' },
        { status: 400 }
      );
    }

    const password_hash = await sha256Hex(password);

    try {
      const nuevo = await crearUsuario({
        usuario: usuario.trim(),
        nombre: nombre.trim(),
        password_hash,
        rol,
      });

      return NextResponse.json(
        {
          success: true,
          usuario: nuevo,
          message: 'Usuario creado correctamente',
        },
        { status: 201 }
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('UNIQUE') || msg.includes('unique')) {
        return NextResponse.json(
          { error: 'El nombre de usuario ya existe' },
          { status: 409 }
        );
      }
      throw err;
    }
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
