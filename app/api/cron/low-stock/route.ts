import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { lowStockTemplate } from '@/lib/telegram/templates';
import { listActiveTenants } from '@/lib/tenant/server';

/** Kunlik: kam qoldiqli mahsulotlar — har bir mijoz alohida. */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  for (const t of await listActiveTenants()) {
    const supabase = createAdminClient(t.id);
    const { error } = await supabase.rpc('check_low_stock');
    if (error) {
      console.error('[cron low-stock]', t.slug, error.message);
      continue;
    }
    const { data: items } = await supabase.from('v_low_stock').select('*').eq('tenant_id', t.id);
    if (items && items.length > 0) {
      await safeNotify(() =>
        notifyManagers(
          lowStockTemplate(
            items.map((row: any) => ({
              name: row.name_i18n?.uz ?? row.sku,
              sku: row.sku,
              quantity: row.total_quantity,
              minQuantity: row.min_quantity,
            }))
          ),
          { relatedType: 'low_stock', tenantId: t.id }
        )
      );
    }
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
