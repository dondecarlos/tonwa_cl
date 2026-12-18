import { NextRequest, NextResponse } from 'next/server';

const rateLimitMap = new Map<string, { count: number; reset: number }>();

type RouteHandler<Context = unknown> = (
  req: NextRequest,
  context?: Context
) => Response | Promise<Response>;

export function apiRateLimiter(limit: number | string = 100, windowMs: number = 60000) {
  return <Context>(handler: RouteHandler<Context>) => {
    return async (req: NextRequest, context?: Context): Promise<Response> => {
      const ip = req.headers.get('x-forwarded-for') || 'unknown';
      const now = Date.now();
      const record = rateLimitMap.get(ip);

      if (!record || now > record.reset) {
        rateLimitMap.set(ip, { count: 1, reset: now + windowMs });
      } else if (record.count >= Number(limit)) {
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
