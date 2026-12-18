import { NextRequest, NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import type { AuthUser } from '@/lib/auth';

type SessionUser = Pick<AuthUser, 'usuario' | 'rol'> &
  Partial<Pick<AuthUser, 'nombre'>> & { username: string };
type HeaderSessionUser = Pick<AuthUser, 'usuario' | 'rol'> &
  Partial<Pick<AuthUser, 'nombre'>> & { username?: string };

function isSessionUser(value: unknown): value is HeaderSessionUser {
  return (
    typeof value === 'object' &&
    value !== null &&
    'usuario' in value &&
    typeof value.usuario === 'string' &&
    'rol' in value &&
    typeof value.rol === 'string'
  );
}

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

  // Si es un Request / NextRequest, valida la cookie auth-token (con fallback a header x-user)
  if ('headers' in userOrReq) {
    const cookieUser = await getSessionUserFromRequest(userOrReq);
    if (cookieUser) {
      user = { ...cookieUser, username: cookieUser.usuario };
    } else {
      const userHeader = userOrReq.headers.get('x-user');
      if (!userHeader) {
        throw new AppError('AUTH_REQUIRED', 401, 'Session required');
      }
      try {
        const headerUser: unknown = JSON.parse(userHeader);
        if (!isSessionUser(headerUser)) throw new Error('Invalid session');
        user = { ...headerUser, username: headerUser.username ?? headerUser.usuario };
      } catch {
        throw new AppError('AUTH_REQUIRED', 401, 'Invalid session');
      }
    }
  } else {
    user = userOrReq;
  }

  if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(user.rol)) {
    throw new AppError('FORBIDDEN', 403, `Role ${user.rol} not authorized`);
  }

  return user;
}

export function withApi<Context = undefined>(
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
