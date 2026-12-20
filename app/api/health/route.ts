import { NextResponse, type NextRequest } from 'next/server';
import { serverSupabaseUrl } from '@/lib/supabase/config';

export const dynamic = 'force-dynamic';

/**
 * Server tirikligini tekshirish (Coolify health check, Cloudflare Worker).
 * ?db=1 — tezlik tashxisi: server bazaga ichki manzil orqali ulanyaptimi va bitta so'rov qancha vaqt oladi.
 * Hech qanday maxfiy ma'lumot qaytarmaydi.
 */
export async function GET(req: NextRequest) {
  const body: Record<string, unknown> = { ok: true, at: new Date().toISOString() };
  if (req.nextUrl.searchParams.get('db')) {
    const base = serverSupabaseUrl().replace(/\/$/, '');
    body.internal = !!process.env.SUPABASE_INTERNAL_URL;
    const times: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = Date.now();
      try {
        await fetch(`${base}/auth/v1/health`, {
          headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
          cache: 'no-store',
        }).then((r) => r.text());
      } catch {
        times.push(-1);
        continue;
      }
      times.push(Date.now() - t0);
    }
    body.dbMs = times;
  }
  return NextResponse.json(body, { headers: { 'cache-control': 'no-store' } });
}
