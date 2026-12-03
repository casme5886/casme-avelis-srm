import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { deleteFromR2 } from '@/lib/utils/r2-client';

/**
 * `storage_cleanup_queue`dagi (016-patch) "pending" yozuvlarni qayta
 * ishlaydi — har biriga tegishli Storage fayllarini haqiqatan o'chiradi.
 * Service-role client — bu yerda ASOSLANGAN (cron, foydalanuvchi
 * sessiyasi yo'q).
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data: pending, error } = await supabase
    .from('storage_cleanup_queue')
    .select('*')
    .eq('status', 'pending')
    .limit(100);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  let cleaned = 0;
  let failed = 0;

  for (const item of pending ?? []) {
    const { error: removeError } = await deleteFromR2(item.storage_paths);

    await supabase
      .from('storage_cleanup_queue')
      .update({
        status: removeError ? 'failed' : 'done',
        attempted_at: new Date().toISOString(),
      })
      .eq('id', item.id);

    removeError ? failed++ : cleaned++;
  }

  return NextResponse.json({ success: true, cleaned, failed });
}
