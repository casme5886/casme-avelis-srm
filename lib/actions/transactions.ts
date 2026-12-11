'use server';

import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';
import { formatZodError } from '@/lib/utils/zod-error';
import { getWarehouseIdsForBranch, safeInList } from '@/lib/utils/branch-scope';

// =====================================================================
// TRANZAKSIYALAR (Billz uslubidagi "Транзакции" bo'limi)
// RISK: 🟢 Past — faqat o'qish.
//
// Sanalar do'kon vaqti (Asia/Tashkent, UTC+5) bo'yicha olinadi: "28.11"
// deganda 28-noyabr 00:00 dan 23:59 gacha (Toshkent vaqti) tushunilad.
// =====================================================================

const TZ_OFFSET = process.env.STORE_TZ_OFFSET || '+05:00';
const dayStart = (d: string) => `${d}T00:00:00${TZ_OFFSET}`;
const dayEnd = (d: string) => `${d}T23:59:59.999${TZ_OFFSET}`;

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const filtersSchema = z.object({
  from: dateKey,
  to: dateKey,
  // Bir nechta qiymat vergul bilan: "a,b,c"
  warehouseId: z.string().max(2000).regex(/^[0-9a-f,-]+$/i).optional(),
  paymentType: z.string().max(1000).optional(),
  cashierId: z.string().max(2000).regex(/^[0-9a-f,-]+$/i).optional(),
  amountMin: z.number().nonnegative().optional(),
  amountMax: z.number().nonnegative().optional(),
  /** Faqat onlayn sotuvlar (bot / sayt / API orqali) */
  online: z.boolean().optional(),
});

export type TransactionFilters = z.input<typeof filtersSchema>;

export type TransactionRow = {
  id: string;
  order_number: string | null;
  channel: string;
  status: string;
  total_amount: number;
  created_at: string;
  items: number;
  warehouse: string | null;
  cashier: string | null;
  customer: string | null;
  customer_phone: string | null;
  payment_types: string[];
};

const MAX_ROWS = 1000;

export async function listTransactionsAction(input: TransactionFilters): Promise<{
  rows: TransactionRow[];
  truncated: boolean;
}> {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'omborchi', 'operator']);
  const parsed = filtersSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const f = parsed.data;

  const supabase = await createClient();
  const scoped = user.branchId !== null ? await getWarehouseIdsForBranch(supabase, user.branchId) : null;

  const payments = f.paymentType ? 'payments!inner(payment_type)' : 'payments(payment_type)';
  let q = supabase
    .from('orders')
    .select(
      `id, order_number, channel, status, total_amount, created_at,
       warehouses(name),
       cashier:profiles!orders_cashier_id_fkey(full_name),
       customers(full_name, phone),
       order_items(quantity),
       ${payments}`
    )
    .neq('status', 'cancelled')
    .gte('created_at', dayStart(f.from))
    .lte('created_at', dayEnd(f.to))
    .order('created_at', { ascending: false })
    .limit(MAX_ROWS + 1);

  const list = (v?: string) => (v ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  if (f.warehouseId) q = q.in('warehouse_id', list(f.warehouseId));
  if (f.cashierId) q = q.in('cashier_id', list(f.cashierId));
  if (f.paymentType) q = q.in('payments.payment_type', list(f.paymentType));
  if (f.amountMin !== undefined) q = q.gte('total_amount', f.amountMin);
  if (f.amountMax !== undefined) q = q.lte('total_amount', f.amountMax);
  if (f.online) q = q.eq('channel', 'api');
  if (scoped) q = q.in('warehouse_id', safeInList(scoped));

  const { data, error } = await q;
  if (error) throw new Error(error.message);

  const orders = (data ?? []) as any[];
  const rows: TransactionRow[] = orders.slice(0, MAX_ROWS).map((o) => ({
    id: o.id,
    order_number: o.order_number,
    channel: o.channel,
    status: o.status,
    total_amount: Number(o.total_amount),
    created_at: o.created_at,
    items: (o.order_items ?? []).reduce((s: number, i: any) => s + Number(i.quantity), 0),
    warehouse: o.warehouses?.name ?? null,
    cashier: o.cashier?.full_name ?? null,
    customer: o.customers?.full_name ?? null,
    customer_phone: o.customers?.phone ?? null,
    payment_types: Array.from(new Set((o.payments ?? []).map((p: any) => p.payment_type))),
  }));

  return { rows, truncated: orders.length > MAX_ROWS };
}

export type TransactionStats = {
  transactions: number;
  items: number;
  returns: number;
  returnsAmount: number;
  total: number;
  byPayment: { code: string; amount: number }[];
  debt: number;
  bonusEarned: number;
  bonusSpent: number;
  debtRepaid: number;
};

export async function getTransactionStatsAction(input: { from: string; to: string }): Promise<TransactionStats> {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'omborchi', 'operator']);
  const parsed = z.object({ from: dateKey, to: dateKey }).safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { from, to } = parsed.data;

  const supabase = await createClient();
  const scoped = user.branchId !== null ? await getWarehouseIdsForBranch(supabase, user.branchId) : null;
  const start = dayStart(from);
  const end = dayEnd(to);

  let ordersQ = supabase
    .from('orders')
    .select('id, total_amount, debt_amount, order_items(quantity)')
    .neq('status', 'cancelled')
    .gte('created_at', start)
    .lte('created_at', end);
  if (scoped) ordersQ = ordersQ.in('warehouse_id', safeInList(scoped));

  let returnsQ = supabase.from('returns').select('refund_amount').gte('created_at', start).lte('created_at', end);
  if (scoped) returnsQ = returnsQ.in('warehouse_id', safeInList(scoped));

  const [ordersRes, returnsRes, bonusRes, debtPayRes] = await Promise.all([
    ordersQ,
    returnsQ,
    supabase.from('customer_bonus_history').select('type, amount').gte('created_at', start).lte('created_at', end),
    supabase.from('debt_payments').select('amount').gte('created_at', start).lte('created_at', end),
  ]);
  if (ordersRes.error) throw new Error(ordersRes.error.message);

  const orders = (ordersRes.data ?? []) as any[];
  const orderIds = orders.map((o) => o.id);

  // To'lovlar shu davrdagi buyurtmalarga tegishlilari bo'yicha (filial cheklovi ham shu orqali).
  const byPaymentMap = new Map<string, number>();
  if (orderIds.length > 0) {
    const { data: pays } = await supabase
      .from('payments')
      .select('payment_type, amount')
      .in('order_id', safeInList(orderIds));
    (pays ?? []).forEach((p: any) => {
      byPaymentMap.set(p.payment_type, (byPaymentMap.get(p.payment_type) ?? 0) + Number(p.amount));
    });
  }

  const sum = (arr: any[] | null | undefined, k: string) => (arr ?? []).reduce((s, r) => s + Number(r[k] ?? 0), 0);
  const bonus = (bonusRes.data ?? []) as any[];

  return {
    transactions: orders.length,
    items: orders.reduce(
      (s, o) => s + (o.order_items ?? []).reduce((s2: number, i: any) => s2 + Number(i.quantity), 0),
      0
    ),
    returns: (returnsRes.data ?? []).length,
    returnsAmount: sum(returnsRes.data, 'refund_amount'),
    total: sum(orders, 'total_amount'),
    byPayment: Array.from(byPaymentMap.entries())
      .map(([code, amount]) => ({ code, amount }))
      .sort((a, b) => b.amount - a.amount),
    debt: sum(orders, 'debt_amount'),
    bonusEarned: bonus.filter((b) => b.type === 'earn' || b.type === 'cashback').reduce((s, b) => s + Number(b.amount), 0),
    bonusSpent: bonus.filter((b) => b.type === 'redeem').reduce((s, b) => s + Math.abs(Number(b.amount)), 0),
    debtRepaid: sum(debtPayRes.data, 'amount'),
  };
}

/** Filtr oynasi uchun tanlov ro'yxatlari: do'konlar (omborlar), to'lov turlari, sotuvchilar. */
export async function getTransactionFilterOptionsAction() {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'omborchi', 'operator']);
  const supabase = await createClient();
  const scoped = user.branchId !== null ? await getWarehouseIdsForBranch(supabase, user.branchId) : null;

  let whQ = supabase.from('warehouses').select('id, name').eq('is_active', true).order('name');
  if (scoped) whQ = whQ.in('id', safeInList(scoped));
  let sellersQ = supabase
    .from('profiles')
    .select('id, full_name')
    .in('role', ['admin', 'menejer', 'kassir'])
    .eq('is_active', true)
    .order('full_name');
  if (user.branchId) sellersQ = sellersQ.eq('branch_id', user.branchId);

  const [wh, pm, sellers] = await Promise.all([
    whQ,
    supabase.from('payment_methods').select('code, display_name').order('sort_order'),
    sellersQ,
  ]);

  return {
    warehouses: (wh.data ?? []) as { id: string; name: string }[],
    paymentMethods: (pm.data ?? []) as { code: string; display_name: string }[],
    sellers: (sellers.data ?? []) as { id: string; full_name: string }[],
  };
}
