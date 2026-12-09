import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    ADMIN_USER: process.env.ADMIN_USER || 'NOT_SET',
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD ? '***set***' : 'NOT_SET',
    NODE_ENV: process.env.NODE_ENV,
  });
}
