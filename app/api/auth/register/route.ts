import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi } from '@/lib/api-errors';

export const POST = withApi(async (req: NextRequest) => {
  await requireSession(req, ['administrador']);

  try {
    const body = await req.json();
    const { email, password, nombre } = body;

    if (!email || !password || !nombre) {
      return NextResponse.json(
        { error: 'Email, password y nombre requeridos' },
        { status: 400 }
      );
    }

    // TODO: Hash password con bcrypt
    // TODO: Insertar en DB (usuarios)
    // TODO: Generar JWT token
    // TODO: Retornar token + usuario

    return NextResponse.json(
      {
        message: 'Registro exitoso (TODO: implementar DB)',
        user: { email, nombre, rol: 'usuario' },
      },
      { status: 201 }
    );
  } catch (error) {
    return NextResponse.json({ error: 'Error en servidor' }, { status: 500 });
  }
});
