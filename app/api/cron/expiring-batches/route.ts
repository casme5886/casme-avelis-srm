import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { expiringBatchTemplate } from '@/lib/telegram/templates';

/** low-stock/route.ts bilan bir xil naqsh — check_expiring_batches() RPC. */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase.rpc('check_expiring_batches');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // ✅ TELEGRAM BILDIRISHNOMA — bot /expiring buyrug'i bilan BIR XIL
  // so'rov (30 kunlik ostona). safeNotify() — asosiy cron javobini
  // Telegram xatosidan himoyalaydi.
  const { data: batches } = await supabase
    .from('stock_batches')
    .select('*, products(sku, name_i18n)')
    .not('expiration_date', 'is', null)
    .lte('expiration_date', new Date(Date.now() + 30 * 86400000).toISOString())
    .gt('remaining_quantity', 0)
    .order('expiration_date', { ascending: true });

  if (batches && batches.length > 0) {
    await safeNotify(() =>
      notifyManagers(
        expiringBatchTemplate(
          batches.map((row: any) => ({
            name: row.products?.name_i18n?.uz ?? row.products?.sku,
            sku: row.products?.sku,
            quantity: row.remaining_quantity,
            expirationDate: row.expiration_date,
          }))
        ),
        { relatedType: 'expiring_batch' }
      )
    );
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
