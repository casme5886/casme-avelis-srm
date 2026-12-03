import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Server tirikligini tekshirish (Coolify health check, Cloudflare Worker). */
export function GET() {
  return NextResponse.json({ ok: true, at: new Date().toISOString() }, { headers: { 'cache-control': 'no-store' } });
}
