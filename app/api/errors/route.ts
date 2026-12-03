import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';

/** Brauzerdagi xatolarni (Error Boundary) jurnalga yozadi — bosh admin panelida ko'rinadi. */
export async function POST(req: Request) {
  try {
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const u = await getCurrentUser().catch(() => null);
    // Faqat tizimga kirgan foydalanuvchilardan — begonalar jurnalni to'ldira olmasin.
    if (!u) return NextResponse.json({ ok: true });
    const s = (v: unknown, n: number) => (typeof v === 'string' ? v.slice(0, n) : null);
    await createAdminClient()
      .from('app_errors')
      .insert({
        tenant_id: u?.tenantId ?? null,
        user_id: u?.id ?? null,
        path: s(b.path, 300),
        message: s(b.message, 1000),
        digest: s(b.digest, 100),
        stack: s(b.stack, 4000),
        user_agent: s(req.headers.get('user-agent'), 300),
      } as any);
  } catch {
    /* e'tiborsiz */
  }
  return NextResponse.json({ ok: true });
}
