import { NextRequest, NextResponse } from 'next/server';
import { requireSession, withApi } from '@/lib/api-errors';

export const GET = withApi(async (req: NextRequest) => {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  await requireSession(req, ['administrador']);
  return NextResponse.json({
    ADMIN_USER: process.env.ADMIN_USER ? '***set***' : 'NOT_SET',
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ? '***set***' : 'NOT_SET',
    NODE_ENV: process.env.NODE_ENV,
  });
});
