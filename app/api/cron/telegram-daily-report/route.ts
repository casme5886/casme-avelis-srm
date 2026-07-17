import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyAdmins } from '@/lib/telegram/notify';
import { dailySalesReportTemplate } from '@/lib/telegram/templates';

/**
 * Kunlik savdo hisoboti — kun oxirida (masalan 23:00) ishga tushiriladi.
 *
 * ⚠️ YANGI BIZNES LOGIKA YO'Q: bu yerdagi so'rov `lib/telegram/
 * commands.ts`dagi `/today_sales` bot buyrug'i bilan VA
 * `reports.ts`dagi `getDashboardSummaryAction`ning "bugungi savdo"
 * qismi bilan **BIR XIL** — `v_order_profit` view, "bugun" filtri.
 * Faqat qabul qiluvchi rol farq qiladi (bu yerda — admin).
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();
  const today = new Date().toISOString().slice(0, 10);

  const { data, error } = await supabase
    .from('v_order_profit')
    .select('revenue, profit, channel')
    .gte('created_at', today);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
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
      dailySalesReportTemplate({
        date: today,
        totalRevenue,
        totalProfit,
        orderCount: rows.length,
        byChannel,
      }),
      { relatedType: 'daily_report' }
    )
  );

  return NextResponse.json({ success: true, sentAt: new Date().toISOString() });
}
