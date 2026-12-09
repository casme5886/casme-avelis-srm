import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Joriy build belgisi — eski sahifa yangi versiya chiqqanini shu orqali biladi */
export function GET() {
  return NextResponse.json({ build: process.env.NEXT_PUBLIC_BUILD_ID ?? '' }, { headers: { 'cache-control': 'no-store' } });
}
