import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { expiringBatchTemplate } from '@/lib/telegram/templates';
import { listActiveTenants } from '@/lib/tenant/server';

/** Kunlik: muddati tugayotgan partiyalar — har bir mijoz alohida. */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  for (const t of await listActiveTenants()) {
    const supabase = createAdminClient(t.id);
    const { error } = await supabase.rpc('check_expiring_batches');
    if (error) {
      console.error('[cron expiring]', t.slug, error.message);
      continue;
    }
    const { data: batches } = await supabase
      .from('stock_batches')
      .select('*, products(sku, name_i18n)')
      .eq('tenant_id', t.id)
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
          { relatedType: 'expiring_batch', tenantId: t.id }
        )
      );
    }
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
