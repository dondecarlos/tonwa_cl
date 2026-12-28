import { NextRequest, NextResponse } from 'next/server';
import { APP_VERSION } from '@/lib/version';

export async function GET(req: NextRequest) {
  const host = req.headers.get('host') ?? '';
  const isLocal =
    host.startsWith('localhost') ||
    host.startsWith('127.0.0.1') ||
    host.startsWith('0.0.0.0');

  return NextResponse.json(
    {
      version: APP_VERSION,
      env: isLocal ? 'local' : 'web',
      host,
    },
    { status: 200 }
  );
}
