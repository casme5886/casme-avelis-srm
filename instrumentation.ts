export async function register() {
  // Faqat Node.js serverida (Edge'da emas) — Next.js tavsiya qilgan shakl.
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    // Server ishga tushganda baza o'zgarishlarini qo'llash (xato bo'lsa ilova baribir ishlayveradi).
    try {
      const { runMigrations } = await import('./lib/db/run-migrations');
      const r = await runMigrations();
      if (r.applied.length) console.log('[migrations] yangi:', r.applied.join(', '));
    } catch (e) {
      console.error('[migrations] xato:', e instanceof Error ? e.message : e);
    }
    // Favqulodda: bosh admin parolini tiklash (SUPERADMIN_RESET_PASSWORD).
    try {
      const { applySuperadminPasswordReset } = await import('./lib/auth/superadmin-reset');
      await applySuperadminPasswordReset();
    } catch (e) {
      console.error('[superadmin] xato:', e instanceof Error ? e.message : e);
    }
    // Kunlik vazifalar (cron) va kuzatuv.
    try {
      const { startScheduler } = await import('./lib/scheduler');
      startScheduler();
    } catch (e) {
      console.error('[scheduler] xato:', e instanceof Error ? e.message : e);
    }
  }
}

// 🛠 Server xatolarini ham jurnalga yozish (Merko IT agenti shu yerdan o'qiydi).
// Bir xil xato daqiqasiga bir martadan ko'p yozilmaydi.
const seenErr = new Map<string, number>();
export async function onRequestError(err: unknown, request: { path: string; method: string; headers: Record<string, string | string[] | undefined> }, context: { routerKind: string; routePath: string; routeType: string }) {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    const e = err as { message?: string; stack?: string; digest?: string };
    const message = String(e?.message ?? err).slice(0, 1000);
    const path = String(context?.routePath || request?.path || '').slice(0, 300);
    const key = path + '|' + message.slice(0, 200);
    const now = Date.now();
    if ((seenErr.get(key) ?? 0) > now - 60_000) return;
    seenErr.set(key, now);
    if (seenErr.size > 500) seenErr.clear();
    const { createAdminClient } = await import('./lib/supabase/admin');
    await createAdminClient().from('app_errors').insert({
      path: `[server ${context?.routeType ?? ''}] ${request?.method ?? ''} ${path}`.slice(0, 300),
      message, digest: e?.digest ?? null, stack: String(e?.stack ?? '').slice(0, 4000), user_agent: 'server',
    } as any);
  } catch { /* jurnal yozilmasa ham ilova ishlayveradi */ }
}
