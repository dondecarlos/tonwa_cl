import { NextRequest, NextResponse } from 'next/server';

const rateLimitMap = new Map<string, { count: number; reset: number }>();

export function apiRateLimiter(limit: number = 100, windowMs: number = 60000) {
  return (handler: Function) => {
    return async (req: NextRequest, context?: any) => {
      const ip = req.headers.get('x-forwarded-for') || 'unknown';
      const now = Date.now();
      const record = rateLimitMap.get(ip);

      if (!record || now > record.reset) {
        rateLimitMap.set(ip, { count: 1, reset: now + windowMs });
      } else if (record.count >= limit) {
        return NextResponse.json(
          { error: 'RATE_LIMIT_EXCEEDED' },
          { status: 429 }
        );
      } else {
        record.count++;
      }

      return handler(req, context);
    };
  };
}
