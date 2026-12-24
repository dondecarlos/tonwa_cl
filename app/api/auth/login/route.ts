import { NextRequest, NextResponse } from 'next/server';
import {
  AUTH_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  createSessionToken,
  normalizeRole,
  verifyAdminCredentials,
  verifyPasswordHash,
  type AuthUser,
} from '@/lib/auth';
import { buscarUsuarioPorUsername } from '@/lib/users';
import { contarIntento, olvidarIntentos } from '@/middleware/rate-limit';

const VENTANA_MS = 15 * 60_000;
const MAX_POR_CUENTA = 5;
const MAX_POR_IP = 50;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { usuario, password } = body ?? {};

    if (typeof usuario !== 'string' || typeof password !== 'string' || !usuario.trim() || !password) {
      return NextResponse.json(
        { error: 'Usuario y contraseña requeridos' },
        { status: 400 }
      );
    }

    // Se cuenta antes de comprobar la contraseña, para que las peticiones en paralelo no pasen.
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || 'unknown';
    const claveCuenta = `login:${ip}:${usuario.trim().toLowerCase()}`;
    if (
      (await contarIntento(`login:${ip}`, VENTANA_MS)) > MAX_POR_IP ||
      (await contarIntento(claveCuenta, VENTANA_MS)) > MAX_POR_CUENTA
    ) {
      return NextResponse.json(
        { error: 'Demasiados intentos. Espera unos minutos.' },
        { status: 429 }
      );
    }

    let authenticatedUser: AuthUser | null = null;

    // 1. Verificar credenciales de administrador desde variables de entorno
    const adminResult = await verifyAdminCredentials(usuario, password);
    if (adminResult.ok && adminResult.user) {
      authenticatedUser = adminResult.user;
    } else {
      // 2. Verificar en tabla usuarios de D1
      const dbUser = await buscarUsuarioPorUsername(usuario);
      if (dbUser && dbUser.activo === 1) {
        const validPass = await verifyPasswordHash(password, dbUser.password_hash);
        const normalized = normalizeRole(dbUser.rol);
        if (validPass && normalized) {
          authenticatedUser = {
            usuario: dbUser.usuario,
            nombre: dbUser.nombre,
            rol: normalized,
          };
        }
      }
    }

    if (!authenticatedUser) {
      return NextResponse.json(
        { error: 'Credenciales inválidas' },
        { status: 401 }
      );
    }

    await olvidarIntentos(claveCuenta);

    const token = await createSessionToken(authenticatedUser);

    const response = NextResponse.json(
      {
        success: true,
        message: 'Login exitoso',
        user: authenticatedUser,
      },
      { status: 200 }
    );

    response.cookies.set(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: SESSION_DURATION_SECONDS,
    });

    return response;
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
