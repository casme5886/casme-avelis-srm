import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { runMigrations } from '@/lib/db/run-migrations';

export const dynamic = 'force-dynamic';

/** Faqat bosh admin: baza o'zgarishlarini qo'lda ishga tushirish / holatini ko'rish. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user || user.role !== 'admin' || user.branchId) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    return NextResponse.json(await runMigrations());
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
