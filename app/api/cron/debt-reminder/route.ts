import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { customerDebtListTemplate } from '@/lib/telegram/templates';
import { listActiveTenants } from '@/lib/tenant/server';

/** Kunlik: qarzdor mijozlar ro'yxati menejerlarga — har bir mijoz (tenant) alohida. */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (!process.env.CRON_SECRET || authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  for (const t of await listActiveTenants()) {
    const supabase = createAdminClient(t.id);
    const { data, error } = await supabase
      .from('customers')
      .select('full_name, phone, total_debt')
      .eq('tenant_id', t.id)
      .gt('total_debt', 0)
      .order('total_debt', { ascending: false })
      .limit(20);
    if (error) {
      console.error('[cron debt]', t.slug, error.message);
      continue;
    }
    const debtors = data ?? [];
    if (debtors.length > 0) {
      await safeNotify(() =>
        notifyManagers(
          customerDebtListTemplate(
            debtors.map((c) => ({ fullName: c.full_name, phone: c.phone, totalDebt: Number(c.total_debt) }))
          ),
          { relatedType: 'overdue_debt', tenantId: t.id }
        )
      );
    }
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
