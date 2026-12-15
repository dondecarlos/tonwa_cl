import { NextResponse } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';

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
  userOrReq: any,
  requiredRoles?: string[]
) {
  let user = userOrReq;

  // Si es un Request / NextRequest, valida la cookie auth-token (con fallback a header x-user)
  if (userOrReq && typeof userOrReq.headers === 'object') {
    const cookieUser = await getSessionUserFromRequest(userOrReq);
    if (cookieUser) {
      user = { ...cookieUser, username: cookieUser.usuario };
    } else {
      const userHeader = userOrReq.headers.get?.('x-user') ||
                         userOrReq.headers['x-user'];
      if (!userHeader) {
        throw new AppError('AUTH_REQUIRED', 401, 'Session required');
      }
      try {
        user = typeof userHeader === 'string' ? JSON.parse(userHeader) : userHeader;
      } catch {
        throw new AppError('AUTH_REQUIRED', 401, 'Invalid session');
      }
    }
  }

  if (!user) {
    throw new AppError('AUTH_REQUIRED', 401, 'Session required');
  }

  if (requiredRoles && requiredRoles.length > 0 && !requiredRoles.includes(user.rol)) {
    throw new AppError('FORBIDDEN', 403, `Role ${user.rol} not authorized`);
  }

  return user;
}

export function withApi(handler: (req: any, context?: any) => Promise<any>) {
  return async (req: Request, context?: any) => {
    try {
      return await handler(req, context);
    } catch (err: any) {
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
