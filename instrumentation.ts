export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  // Server ishga tushganda baza o'zgarishlarini qo'llash (xato bo'lsa ilova baribir ishlayveradi).
  try {
    const { runMigrations } = await import('./lib/db/run-migrations');
    const r = await runMigrations();
    if (r.applied.length) console.log('[migrations] yangi:', r.applied.join(', '));
  } catch (e) {
    console.error('[migrations] xato:', e instanceof Error ? e.message : e);
  }
  // Kunlik vazifalar (cron) va kuzatuv.
  try {
    const { startScheduler } = await import('./lib/scheduler');
    startScheduler();
  } catch (e) {
    console.error('[scheduler] xato:', e instanceof Error ? e.message : e);
  }
}
