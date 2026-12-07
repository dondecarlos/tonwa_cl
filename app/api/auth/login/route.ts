import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { usuario, password } = body;

    // Credenciales hardcoded para demo
    if (usuario === 'admin' && password === 'admin') {
      const token = Buffer.from('admin-token-' + Date.now()).toString('base64');

      const response = NextResponse.json(
        {
          success: true,
          message: 'Login exitoso',
          token,
          user: { usuario: 'admin', rol: 'admin' },
        },
        { status: 200 }
      );

      // Set cookie segura
      response.cookies.set('auth-token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 86400, // 24h
      });

      return response;
    }

    return NextResponse.json(
      { error: 'Usuario o contraseña incorrectos' },
      { status: 401 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
}
