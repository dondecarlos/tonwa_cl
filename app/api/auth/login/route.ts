import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, password } = body;

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email y password requeridos' },
        { status: 400 }
      );
    }

    // TODO: Buscar usuario en DB
    // TODO: Comparar password con bcrypt
    // TODO: Generar JWT token
    // TODO: Retornar token + usuario

    return NextResponse.json(
      {
        message: 'Login exitoso (TODO: implementar DB)',
        token: 'jwt-token-aqui',
        user: { email, rol: 'usuario' },
      },
      { status: 200 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
