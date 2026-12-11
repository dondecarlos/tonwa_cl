import { NextResponse } from 'next/server';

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

export function requireSession(user: any) {
  if (!user) {
    throw new AppError('AUTH_REQUIRED', 401, 'Session required');
  }
  return user;
}

export function withApi(handler: Function) {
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
