import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyAdmins } from '@/lib/telegram/notify';
import { dailySalesReportTemplate } from '@/lib/telegram/templates';
import { listActiveTenants } from '@/lib/tenant/server';

/** Kunlik savdo hisoboti adminlarga — har bir mijoz alohida. */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const today = new Date().toISOString().slice(0, 10);
  for (const t of await listActiveTenants()) {
    // Kunlik hisobot — tarif moduli (Biznes/Pro yoki qo'shimcha).
    if (t.modules?.daily_reports === false) continue;
    const supabase = createAdminClient(t.id);
    const { data, error } = await supabase
      .from('v_order_profit')
      .select('revenue, profit, channel')
      .eq('tenant_id', t.id)
      .gte('created_at', today);
    if (error) {
      console.error('[cron daily]', t.slug, error.message);
      continue;
    }
    const rows = data ?? [];
    const totalRevenue = rows.reduce((s, r) => s + Number(r.revenue), 0);
    const totalProfit = rows.reduce((s, r) => s + Number(r.profit), 0);
    const byChannel: Record<string, number> = {};
    rows.forEach((r) => {
      byChannel[r.channel] = (byChannel[r.channel] ?? 0) + Number(r.revenue);
    });
    await safeNotify(() =>
      notifyAdmins(
        dailySalesReportTemplate({ date: today, totalRevenue, totalProfit, orderCount: rows.length, byChannel }),
        { relatedType: 'daily_report', tenantId: t.id }
      )
    );
  }

  return NextResponse.json({ success: true, sentAt: new Date().toISOString() });
}
