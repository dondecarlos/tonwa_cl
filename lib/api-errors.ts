import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import type { AuthUser } from '@/lib/auth';

type SessionUser = Pick<AuthUser, 'usuario' | 'rol'> &
  Partial<Pick<AuthUser, 'nombre'>> & { username: string };
export class AppError extends Error {
  constructor(
    public code: string,
    public status: number,
    public detail?: string
  ) {
    super(code);
  }
}

export class ValidationError extends AppError {
  constructor(detail?: string) {
    super('VALIDATION_ERROR', 400, detail);
  }
}

export class NotFoundError extends AppError {
  constructor(detail?: string) {
    super('NOT_FOUND', 404, detail);
  }
}

export class ConflictError extends AppError {
  constructor(detail?: string) {
    super('CONFLICT', 409, detail);
  }
}

export async function requireSession(
  userOrReq: NextRequest | SessionUser,
  requiredRoles?: string[]
): Promise<SessionUser> {
  let user: SessionUser;

  // La única credencial aceptada es la cookie auth-token firmada.
  if ('headers' in userOrReq) {
    const cookieUser = await getSessionUserFromRequest(userOrReq);
    if (!cookieUser) {
      throw new AppError('AUTH_REQUIRED', 401, 'Session required');
    }
    user = { ...cookieUser, username: cookieUser.usuario };
  } else {
    user = userOrReq;
  }

  if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(user.rol)) {
    throw new AppError('FORBIDDEN', 403, `Role ${user.rol} not authorized`);
  }

  return user;
}

export function withApi<Context = unknown>(
  handler: (req: NextRequest, context: Context) => Promise<Response>
) {
  return async (req: NextRequest, context: Context): Promise<Response> => {
    try {
      return await handler(req, context);
    } catch (err: unknown) {
      if (err instanceof AppError) {
        return NextResponse.json(
          { error: err.code, detail: err.detail },
          { status: err.status }
        );
      }
      console.error(err);
      return NextResponse.json(
        { error: 'INTERNAL_ERROR' },
        { status: 500 }
      );
    }
  };
}
