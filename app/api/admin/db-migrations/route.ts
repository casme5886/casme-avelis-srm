import { NextResponse } from 'next/server';
import { requireSuperAccess } from '@/lib/superadmin/guard';
import { runMigrations } from '@/lib/db/run-migrations';

export const dynamic = 'force-dynamic';

/** Faqat bosh admin: baza o'zgarishlarini qo'lda ishga tushirish / holatini ko'rish. */
export async function POST() {
  // Faqat asosiy bosh admin (yordamchi adminlar emas) + Telegram 2FA.
  const user = await requireSuperAccess().catch(() => null);
  if (!user || user.superPerms != null) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    return NextResponse.json(await runMigrations());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
