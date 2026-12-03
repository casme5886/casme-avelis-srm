import 'server-only';
import { NextResponse } from 'next/server';

/**
 * "Merko Kassa" (Android) ilovasi uchun API yordamchilari.
 * Ilova brauzer kabi cookie bilan ishlaydi: /api/kassa/login javobidagi
 * Set-Cookie saqlanadi va keyingi so'rovlarda Cookie sarlavhasida yuboriladi.
 * Shuning uchun mavjud server logikasi (RLS, rollar, RPC) o'zgarishsiz ishlaydi.
 */
export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, error: message }, { status });
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    const status = /ruxsat|auth|login|sessiya/i.test(m) ? 401 : 400;
    console.error('[kassa api]', m);
    return fail(m, status);
  }
}
