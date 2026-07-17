'use server';

import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import {
  listAccountingPeriodsAction as _listAccountingPeriodsAction,
  openAccountingPeriodAction as _openAccountingPeriodAction,
  closeAccountingPeriodAction as _closeAccountingPeriodAction,
  reopenAccountingPeriodAction as _reopenAccountingPeriodAction,
  checkDateLockStatusAction as _checkDateLockStatusAction,
} from './admin';

// Period CRUD allaqachon admin.ts'da yozilgan (require_admin() bilan
// DB darajasida ham himoyalangan) — DRY tamoyiliga ko'ra shu yerdan
// ANIQ async wrapper orqali qayta eksport qilinadi, "accounting"
// nomlash makonida. ("use server" faylida `export {x} from 'y'`
// re-export sintaksisi Next.js build vaqtida rad etiladi.)
export async function listAccountingPeriodsAction(
  ...args: Parameters<typeof _listAccountingPeriodsAction>
) {
  return _listAccountingPeriodsAction(...args);
}
export async function openAccountingPeriodAction(
  ...args: Parameters<typeof _openAccountingPeriodAction>
) {
  return _openAccountingPeriodAction(...args);
}
export async function closeAccountingPeriodAction(
  ...args: Parameters<typeof _closeAccountingPeriodAction>
) {
  return _closeAccountingPeriodAction(...args);
}
export async function reopenAccountingPeriodAction(
  ...args: Parameters<typeof _reopenAccountingPeriodAction>
) {
  return _reopenAccountingPeriodAction(...args);
}
export async function checkDateLockStatusAction(
  ...args: Parameters<typeof _checkDateLockStatusAction>
) {
  return _checkDateLockStatusAction(...args);
}

// =====================================================================
// PERIOD TARIXI (batafsil — kim ochgan/yopgan/qayta ochgan)
// RISK: 🟢 Past — FAQAT O'QISH.
// =====================================================================

export async function getPeriodHistoryAction(periodId: string) {
  await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(periodId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('accounting_periods')
    .select(
      '*, closed_by_profile:profiles!accounting_periods_closed_by_fkey(full_name), reopened_by_profile:profiles!accounting_periods_reopened_by_fkey(full_name)'
    )
    .eq('id', periodId)
    .single();

  if (error) throw new Error('Davr topilmadi');
  return data;
}

/**
 * accounting_periods bilan bog'liq audit_logs yozuvlarini ko'rsatish —
 * "kim, qachon, nima uchun" savoliga to'liq javob (reopen sababi
 * shu yerda ham ko'rinadi).
 */
export async function getPeriodAuditTrailAction(periodId: string) {
  await requireRole(['admin', 'menejer']);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('audit_logs')
    .select('*, profiles(full_name)')
    .eq('table_name', 'accounting_periods')
    .eq('record_id', periodId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// ACCOUNTING DASHBOARD — DAVR BO'YICHA XULOSA
// RISK: 🟢 Past — FAQAT O'QISH, mavjud view'lardan (v_order_profit,
// v_cash_flow_daily) agregatsiya qiladi, yangi yozuv yaratmaydi.
// =====================================================================

const dashboardSchema = z.object({
  periodStart: z.string().date(),
  periodEnd: z.string().date(),
});

export async function getAccountingDashboardAction(input: z.input<typeof dashboardSchema>) {
  await requireRole(['admin', 'menejer']);

  const parsed = dashboardSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { periodStart, periodEnd } = parsed.data;

  const supabase = await createClient();

  const [profitResult, cashFlowResult, expensesResult] = await Promise.all([
    supabase
      .from('v_order_profit')
      .select('revenue, cost, profit, channel')
      .gte('created_at', periodStart)
      .lte('created_at', periodEnd),
    supabase
      .from('v_cash_flow_daily')
      .select('*')
      .gte('day', periodStart)
      .lte('day', periodEnd),
    supabase
      .from('expenses')
      .select('amount, expense_categories(name)')
      .gte('expense_date', periodStart)
      .lte('expense_date', periodEnd),
  ]);

  if (profitResult.error) throw new Error(profitResult.error.message);
  if (cashFlowResult.error) throw new Error(cashFlowResult.error.message);
  if (expensesResult.error) throw new Error(expensesResult.error.message);

  const totalRevenue = profitResult.data.reduce((s, r) => s + Number(r.revenue), 0);
  const totalCost = profitResult.data.reduce((s, r) => s + Number(r.cost), 0);
  const totalProfit = profitResult.data.reduce((s, r) => s + Number(r.profit), 0);
  const totalExpenses = expensesResult.data.reduce((s, e) => s + Number(e.amount), 0);
  const netCashFlow = cashFlowResult.data.reduce((s, c) => s + Number(c.net_cash_flow), 0);

  const profitByChannel: Record<string, number> = {};
  profitResult.data.forEach((r) => {
    profitByChannel[r.channel] = (profitByChannel[r.channel] ?? 0) + Number(r.profit);
  });

  return {
    totalRevenue,
    totalCost,
    grossProfit: totalProfit,
    totalExpenses,
    netProfit: totalProfit - totalExpenses,
    netCashFlow,
    profitByChannel,
  };
}

/**
 * ⚠️ TALAB TASDIG'I ("read-only closed period"): bu action shunchaki
 * `orders`/`payments`/`expenses`'dan O'QIYDI — hech narsa yozmaydi.
 * Agar davr yopilgan bo'lsa ham, hisobot chiqarish (o'qish) hech qanday
 * cheklovga uchramaydi — faqat YOZISH (`guard_closed_period_write`
 * trigger, 006-modul) bloklanadi. Bu — to'g'ri xulq: yopilgan davr
 * hisobotini istalgan vaqt ko'rish mumkin, faqat o'zgartirib bo'lmaydi.
 */
export async function isDateInClosedPeriodAction(dateISO: string) {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from('accounting_periods')
    .select('id, period_start, period_end')
    .eq('status', 'closed')
    .lte('period_start', dateISO)
    .gte('period_end', dateISO)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return !!data;
}
