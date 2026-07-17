import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { customerDebtListTemplate } from '@/lib/telegram/templates';

/**
 * Qarzdor mijozlar eslatmasi — kunlik ishga tushiriladi.
 *
 * ⚠️ YANGI BIZNES LOGIKA YO'Q: `lib/telegram/commands.ts`dagi
 * `/debts` bot buyrug'i bilan **BIR XIL** so'rov (`customers.
 * total_debt > 0`, kamayish tartibida). Sxemada qarzning "muddati"
 * (due_date) kuzatilmagani sababli — xuddi /debts buyrug'ida bo'lgani
 * kabi, "kechikkan kunlar" emas, joriy qarz ro'yxati yuboriladi
 * (`customerDebtListTemplate`, `debtReminderTemplate` EMAS — u
 * `daysOverdue` maydonini talab qiladi, bu ma'lumot mavjud emas).
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from('customers')
    .select('full_name, phone, total_debt')
    .gt('total_debt', 0)
    .order('total_debt', { ascending: false })
    .limit(20);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const debtors = data ?? [];

  if (debtors.length > 0) {
    await safeNotify(() =>
      notifyManagers(
        customerDebtListTemplate(
          debtors.map((c) => ({
            fullName: c.full_name,
            phone: c.phone,
            totalDebt: Number(c.total_debt),
          }))
        ),
        { relatedType: 'overdue_debt' }
      )
    );
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
