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
