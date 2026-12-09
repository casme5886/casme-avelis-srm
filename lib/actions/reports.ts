'use server';

import { tokenOrFilters } from '@/lib/search';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole } from '@/lib/auth/require-role';
import { getWarehouseIdsForBranch, getTillIdsForBranch, assertOwnWarehouse, safeInList } from '@/lib/utils/branch-scope';

const dateRangeSchema = z.object({
  fromDate: z.string().date(),
  toDate: z.string().date(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(200).default(50),
});

/** ✅ BUG FIX: `toDate` ("2026-07-13") TIMESTAMP ustunlarga (created_at,
 * started_at, paid_at) solishtirilganda, sana-string avtomatik shu
 * kunning 00:00:00'siga aylanadi — natijada O'SHA KUNNING o'zidagi
 * yozuvlar (masalan "bugungi sotuvlar") filtrdan chetda qolib ketardi.
 * Bu funksiya kunning OXIRIGA (23:59:59.999) kengaytiradi. FAQAT
 * TIMESTAMP ustunlar uchun ishlatiladi — DATE ustunlar (masalan
 * `expenses.expense_date`) uchun kerak emas. */
function endOfDay(dateStr: string): string {
  return `${dateStr}T23:59:59.999`;
}

// =====================================================================
// DASHBOARD — bugungi/oylik savdo, foyda, xarajat, cash flow, top
// mahsulot/mijoz, kam qoldiq, supplier performance
// RISK: 🟢 Past — barchasi FAQAT O'QISH, mavjud view'lardan.
// =====================================================================
export async function getDashboardSummaryAction() {
  // Bosh sahifa barcha xodimlarga ochiq; foyda faqat tan narxni ko'rishga ruxsati borlarga.
  const viewer = await requireRole(['admin', 'menejer', 'kassir', 'omborchi', 'operator']);

  const supabase = await createClient();

  const today = new Date().toISOString().slice(0, 10);
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1)
    .toISOString()
    .slice(0, 10);

  const [todaySales, monthSales, lowStock, topProducts, topCustomers, supplierPerf] =
    await Promise.all([
      supabase.from('v_order_profit').select('revenue, profit, created_at').gte('created_at', today),
      supabase.from('v_order_profit').select('revenue, profit, channel').gte('created_at', monthStart),
      supabase.from('v_low_stock').select('*').limit(5),
      supabase
        .from('order_items')
        .select('product_id, quantity, products(name_i18n, sku)')
        .order('quantity', { ascending: false })
        .limit(5),
      supabase
        .from('orders')
        .select('customer_id, total_amount, customers(full_name)')
        .eq('status', 'completed')
        .gte('created_at', monthStart)
        .order('total_amount', { ascending: false })
        .limit(5),
      supabase.from('v_supplier_performance').select('*').order('on_time_percent', { ascending: false }).limit(5),
    ]);

  // ✅ YANGI: 5 ta qo'shimcha ma'lumot — mavjud so'rovlarga tegilmagan,
  // faqat qo'shimcha parallel so'rovlar.
  const [
    customerDebtRes,
    openShiftsRes,
    discrepancyShiftsRes,
    pendingOrdersRes,
    monthPaymentsRes,
    empPerfRes,
    todayOrdersDetailRes,
    todayReturnsRes,
    todayPaymentsRes,
  ] = await Promise.all([
      supabase.from('debts').select('amount, paid_amount').eq('direction', 'bizga_qarz').eq('status', 'open'),
      supabase.from('shifts').select('id', { count: 'exact', head: true }).eq('status', 'open'),
      supabase
        .from('shifts')
        .select('id, cash_difference, ended_at, profiles(full_name), tills(name)')
        .eq('status', 'closed')
        .not('cash_difference', 'eq', 0)
        .order('ended_at', { ascending: false })
        .limit(5),
      supabase.from('orders').select('id', { count: 'exact', head: true }).in('status', ['new', 'processing']),
      supabase.from('payments').select('payment_type, amount').gte('paid_at', monthStart),
      supabase.rpc('get_employee_performance_report', {
        p_from_date: monthStart,
        p_to_date: today,
        p_limit: 5,
        p_offset: 0,
      }),
      // ✅ YANGI: mobil Bosh sahifa (Billz uslubi) uchun — bugungi
      // buyurtmalar soni + sotilgan mahsulot birliklari soni.
      supabase.from('orders').select('id, order_items(quantity)').gte('created_at', today),
      // ✅ YANGI: bugungi qaytarishlar soni ("Tranzaksiyalar" kartasi).
      supabase.from('returns').select('id', { count: 'exact', head: true }).gte('created_at', today),
      // ✅ YANGI: bugungi to'lov turlari bo'yicha taqsimot ("Platejlar"
      // kartasi) — mavjud `monthPaymentsRes` oylik, bu esa faqat bugun.
      supabase.from('payments').select('payment_type, amount').gte('paid_at', today),
    ]);

  const totalCustomerDebt = (customerDebtRes.data ?? []).reduce(
    (s, d) => s + (Number(d.amount) - Number(d.paid_amount)),
    0
  );

  const paymentBreakdown: Record<string, number> = {};
  (monthPaymentsRes.data ?? []).forEach((p: any) => {
    paymentBreakdown[p.payment_type] = (paymentBreakdown[p.payment_type] ?? 0) + Number(p.amount);
  });

  const employeeKpi = (empPerfRes.data ?? [])
    .map((row: any) => {
      const commissionPercent = Number(row.commission_percent ?? 0);
      const totalSales = Number(row.total_sales);
      return {
        name: row.full_name,
        totalSales,
        bonus: Math.round(totalSales * (commissionPercent / 100) * 100) / 100,
      };
    })
    .sort((a: any, b: any) => b.bonus - a.bonus)
    .slice(0, 3);

  const todayRevenue = (todaySales.data ?? []).reduce((s, r) => s + Number(r.revenue), 0);
  const todayProfit = (todaySales.data ?? []).reduce((s, r) => s + Number(r.profit), 0);
  const monthRevenue = (monthSales.data ?? []).reduce((s, r) => s + Number(r.revenue), 0);
  const monthProfit = (monthSales.data ?? []).reduce((s, r) => s + Number(r.profit), 0);

  const monthByChannel: Record<string, number> = {};
  (monthSales.data ?? []).forEach((r) => {
    monthByChannel[r.channel] = (monthByChannel[r.channel] ?? 0) + Number(r.revenue);
  });

  // ✅ YANGI: mobil Bosh sahifa (Billz uslubi) uchun qo'shimcha hisoblar —
  // bugungi soatlik savdo grafigi, to'lov taqsimoti va tranzaksiya sonlari.
  const todayPaymentBreakdown: Record<string, number> = {};
  (todayPaymentsRes.data ?? []).forEach((p: any) => {
    todayPaymentBreakdown[p.payment_type] = (todayPaymentBreakdown[p.payment_type] ?? 0) + Number(p.amount);
  });

  const todayOrdersCount = (todayOrdersDetailRes.data ?? []).length;
  const todayItemsCount = (todayOrdersDetailRes.data ?? []).reduce(
    (s: number, o: any) => s + (o.order_items ?? []).reduce((s2: number, oi: any) => s2 + Number(oi.quantity), 0),
    0
  );
  const todayReturnsCount = todayReturnsRes.count ?? 0;

  const HOUR_BUCKET_SIZE = 3;
  const hourlySales = Array.from({ length: 24 / HOUR_BUCKET_SIZE }, (_, i) => ({
    label: `${i * HOUR_BUCKET_SIZE}:00`,
    revenue: 0,
  }));
  (todaySales.data ?? []).forEach((r: any) => {
    if (!r.created_at) return;
    const bucketIndex = Math.floor(new Date(r.created_at).getUTCHours() / HOUR_BUCKET_SIZE);
    hourlySales[bucketIndex].revenue += Number(r.revenue);
  });
  hourlySales.forEach((b) => {
    b.revenue = Math.round(b.revenue);
  });

  return {
    todayRevenue,
    todayProfit: viewer.canSeeCost ? todayProfit : 0,
    monthRevenue,
    monthProfit: viewer.canSeeCost ? monthProfit : 0,
    monthByChannel,
    lowStock: lowStock.data ?? [],
    topProducts: topProducts.data ?? [],
    topCustomers: topCustomers.data ?? [],
    supplierPerformance: supplierPerf.data ?? [],
    totalCustomerDebt,
    openShiftsCount: openShiftsRes.count ?? 0,
    discrepancyShifts: discrepancyShiftsRes.data ?? [],
    pendingOrdersCount: pendingOrdersRes.count ?? 0,
    paymentBreakdown,
    employeeKpi,
    todayPaymentBreakdown,
    todayOrdersCount,
    todayItemsCount,
    todayReturnsCount,
    hourlySales,
  };
}

const rangeStatsSchema = z
  .object({ fromDate: z.string().date(), toDate: z.string().date() })
  .refine((v) => v.fromDate <= v.toDate, { message: 'fromDate toDate dan katta bo\'lishi mumkin emas' });

/** ✅ YANGI: mobil Bosh sahifadagi sana pilli — foydalanuvchi kalendardan
 * ISTALGAN kun YOKI kunlar oralig'ini tanlaganda, o'sha davrning
 * savdo/to'lov/tranzaksiya statistikasini alohida, YENGIL so'rov bilan
 * qaytaradi (butun `getDashboardSummaryAction`ni qayta yugurtirmasdan —
 * oylik hisoblar o'zgarmaydi, faqat shu davr uchun kerakli qism).
 * Bir kunlik oraliqda (fromDate === toDate) grafik SOATLIK (3 soatlik
 * bo'laklarda), bir necha kunlik oraliqda esa KUNLIK bo'laklarda
 * ko'rsatiladi — ikkalasi ham `chartData: {label, revenue}[]` shaklida. */
export async function getDashboardRangeStatsAction(fromDate: string, toDate: string) {
  const viewer = await requireRole(['admin', 'menejer', 'kassir', 'omborchi', 'operator']);

  const parsed = rangeStatsSchema.safeParse({ fromDate, toDate });
  if (!parsed.success) throw formatZodError(parsed.error);
  const { fromDate: from, toDate: to } = parsed.data;
  const isSingleDay = from === to;

  // Do'kon vaqti (Toshkent, UTC+5) bo'yicha kun chegaralari.
  const TZ = '+05:00';
  const TZ_MS = 5 * 3600 * 1000;
  const start = `${from}T00:00:00${TZ}`;
  const end = `${to}T23:59:59.999${TZ}`;
  const localKey = (iso: string) => new Date(new Date(iso).getTime() + TZ_MS).toISOString();

  const supabase = await createClient();

  const [salesRes, ordersDetailRes, returnsRes, paymentsRes] = await Promise.all([
    supabase.from('v_order_profit').select('revenue, profit, created_at').gte('created_at', start).lte('created_at', end),
    supabase
      .from('orders')
      .select(
        'id, total_amount, cashier:profiles!orders_cashier_id_fkey(full_name), ' +
          'order_items(quantity, subtotal, cost_price, product_id, products(name_i18n))'
      )
      .neq('status', 'cancelled')
      .gte('created_at', start)
      .lte('created_at', end),
    supabase.from('returns').select('id', { count: 'exact', head: true }).gte('created_at', start).lte('created_at', end),
    supabase.from('payments').select('payment_type, amount').gte('paid_at', start).lte('paid_at', end),
  ]);

  const revenue = (salesRes.data ?? []).reduce((s, r) => s + Number(r.revenue), 0);

  const paymentBreakdown: Record<string, number> = {};
  (paymentsRes.data ?? []).forEach((p: any) => {
    paymentBreakdown[p.payment_type] = (paymentBreakdown[p.payment_type] ?? 0) + Number(p.amount);
  });

  const orders = (ordersDetailRes.data ?? []) as any[];
  const ordersCount = orders.length;
  let itemsCount = 0;
  const sellers = new Map<string, { name: string; amount: number; count: number }>();
  const productsMap = new Map<string, { name: string; revenue: number; profit: number; qty: number }>();
  orders.forEach((o) => {
    const sellerName = o.cashier?.full_name ?? '—';
    const sv = sellers.get(sellerName) ?? { name: sellerName, amount: 0, count: 0 };
    sv.amount += Number(o.total_amount);
    sv.count += 1;
    sellers.set(sellerName, sv);
    // Umumiy chegirma mahsulotlarga narxiga qarab taqsimlanadi — mahsulot tushumi ham chekdagi haqiqiy summa
    const itemsSum = (o.order_items ?? []).reduce((a: number, it: any) => a + Number(it.subtotal), 0);
    const k = itemsSum > 0 ? Math.min(Number(o.total_amount) / itemsSum, 1) : 1;
    (o.order_items ?? []).forEach((it: any) => {
      const q = Number(it.quantity);
      itemsCount += q;
      const pv = productsMap.get(it.product_id) ?? {
        name: it.products?.name_i18n?.uz ?? it.products?.name_i18n?.ru ?? '—',
        revenue: 0,
        profit: 0,
        qty: 0,
      };
      pv.revenue += Number(it.subtotal) * k;
      pv.profit += Number(it.subtotal) * k - Number(it.cost_price) * q;
      pv.qty += q;
      productsMap.set(it.product_id, pv);
    });
  });
  const round = (n: number) => Math.round(n);
  const topSellers = Array.from(sellers.values())
    .map((v) => ({ ...v, amount: round(v.amount) }))
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 10);
  const topProducts = Array.from(productsMap.values())
    .map((v) => ({ ...v, revenue: round(v.revenue), profit: viewer.canSeeCost ? round(v.profit) : 0 }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 30);
  const returnsCount = returnsRes.count ?? 0;

  let chartData: { label: string; revenue: number; date?: string }[];

  if (isSingleDay) {
    const HOUR_BUCKET_SIZE = 3;
    const buckets = Array.from({ length: 24 / HOUR_BUCKET_SIZE }, (_, i) => ({
      label: `${i * HOUR_BUCKET_SIZE}:00`,
      revenue: 0,
    }));
    (salesRes.data ?? []).forEach((r: any) => {
      if (!r.created_at) return;
      const hour = Number(localKey(r.created_at).slice(11, 13));
      buckets[Math.floor(hour / HOUR_BUCKET_SIZE)].revenue += Number(r.revenue);
    });
    chartData = buckets;
  } else {
    // Oraliqdagi HAR bir kun (savdosi bo'lmasa ham 0 bilan) ko'rinsin.
    const dayMap = new Map<string, number>();
    const cursor = new Date(`${from}T00:00:00.000Z`);
    const endDate = new Date(`${to}T00:00:00.000Z`);
    while (cursor <= endDate) {
      dayMap.set(cursor.toISOString().slice(0, 10), 0);
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    (salesRes.data ?? []).forEach((r: any) => {
      if (!r.created_at) return;
      const key = localKey(r.created_at).slice(0, 10);
      dayMap.set(key, (dayMap.get(key) ?? 0) + Number(r.revenue));
    });
    chartData = Array.from(dayMap.entries()).map(([day, rev]) => ({
      label: `${day.slice(8, 10)}.${day.slice(5, 7)}`,
      date: day,
      revenue: Math.round(rev),
    }));
  }

  chartData.forEach((b) => {
    b.revenue = Math.round(b.revenue);
  });

  return {
    revenue,
    paymentBreakdown,
    ordersCount,
    itemsCount,
    returnsCount,
    chartData,
    isSingleDay,
    topSellers,
    topProducts,
  };
}

// =====================================================================
// 1. SALES REPORT
// =====================================================================
const salesReportSchema = dateRangeSchema.extend({
  channel: z.enum(['offline', 'api']).optional(),
  // ✅ YANGI: to'lov turi bo'yicha filtrlash uchun.
  paymentType: z.string().optional(),
});

export async function getSalesReportAction(input: z.input<typeof salesReportSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = salesReportSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();
  const scopedWarehouseIds = user.branchId !== null ? await getWarehouseIdsForBranch(supabase, user.branchId) : null;

  // ✅ YANGI: agar to'lov turi bo'yicha filtr berilgan bo'lsa, `payments`
  // jadvaliga ICHKI (inner) qo'shiladi — faqat shu turdagi to'lovi bor
  // orderlar qaytariladi. PostgREST'ning "embedded resource filter"
  // sintaksisi ishlatilgan (`.eq('payments.payment_type', ...)`).
  // Har doim: mijoz nomi, to'lov turi(lari), va mahsulotlar ro'yxati
  // (hover uchun) ham qo'shildi.
  const baseFields =
    'id, order_number, channel, status, total_amount, payment_status, created_at, ' +
    'cashier:profiles!orders_cashier_id_fkey(full_name), customers(full_name), ' +
    'order_items(quantity, products(name_i18n))';
  const selectCols = d.paymentType
    ? `${baseFields}, payments!inner(payment_type)`
    : `${baseFields}, payments(payment_type)`;

  let query = supabase
    .from('orders')
    .select(selectCols, { count: 'exact' })
    .eq('status', 'completed')
    .gte('created_at', d.fromDate)
    .lte('created_at', endOfDay(d.toDate))
    .order('created_at', { ascending: false });

  if (d.channel) query = query.eq('channel', d.channel);
  if (d.paymentType) query = query.eq('payments.payment_type', d.paymentType);
  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat O'Z omboridan
  // sotilgan buyurtmalarni ko'radi.
  if (scopedWarehouseIds) query = query.in('warehouse_id', safeInList(scopedWarehouseIds));

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  // Kunlik trend (chart uchun) — sahifalashdan mustaqil, butun davr bo'yicha.
  // ✅ FILIAL CHEKLOVI: `v_order_profit` view'ida `warehouse_id` yo'q
  // (faqat `order_id`), shuning uchun avval shu davr+filial uchun mos
  // order ID'lar olinadi, keyin ular bo'yicha filtrlaymiz.
  let dailyTrendQuery = supabase
    .from('v_order_profit')
    .select('order_id, created_at, revenue')
    .gte('created_at', d.fromDate)
    .lte('created_at', endOfDay(d.toDate))
    .order('created_at', { ascending: true });
  if (scopedWarehouseIds) {
    const { data: scopedOrders } = await supabase
      .from('orders')
      .select('id')
      .eq('status', 'completed')
      .gte('created_at', d.fromDate)
      .lte('created_at', endOfDay(d.toDate))
      .in('warehouse_id', safeInList(scopedWarehouseIds));
    dailyTrendQuery = dailyTrendQuery.in('order_id', safeInList((scopedOrders ?? []).map((o) => o.id)));
  }
  const { data: dailyTrend } = await dailyTrendQuery;

  const trendByDay: Record<string, number> = {};
  (dailyTrend ?? []).forEach((r) => {
    const day = new Date(r.created_at).toISOString().slice(0, 10);
    trendByDay[day] = (trendByDay[day] ?? 0) + Number(r.revenue);
  });

  // ✅ BUG FIX: `Object.entries()` JS obyektlarida SANA KO'RINISHIDAGI
  // ("2026-07-13") kalitlar uchun tartibni kafolatlamaydi — natijada
  // grafikda kunlar aralash-quralash (masalan 13 → 12) ko'rinardi.
  // Endi kalitlar (sanalar) aniq o'sish tartibida saralanadi.
  const chartEntries = Object.entries(trendByDay).sort(([a], [b]) => a.localeCompare(b));

  return {
    data,
    chart: chartEntries.map(([day, revenue]) => ({ day, revenue })),
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

// =====================================================================
// 2. INVENTORY REPORT
// =====================================================================
export async function getInventoryReportAction(input: {
  page?: number;
  pageSize?: number;
  lowStockOnly?: boolean;
  categoryId?: string;
  brandId?: string;
  sortBy?: 'name' | 'quantity' | 'value';
  sortDir?: 'asc' | 'desc';
}) {
  await requireRole(['admin', 'menejer', 'omborchi']);

  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 50;

  const supabase = await createClient();

  // ✅ YANGI: kategoriya/brend nomlari ham qo'shildi (filtr uchun),
  // saralash "nomi" bo'yicha ham qo'llab-quvvatlanadi. "Miqdor"/
  // "qiymat" bo'yicha saralash mavjudligicha (total_quantity) qoladi
  // — chunki "qiymat" DB darajasida hisoblanmaydi (JS'da olinadi).
  // ✅ PostgREST'da ICHKI jadval ustuni bo'yicha filtrlash uchun
  // "!inner" birlashtirish maslahati SHART — aks holda filtr jim
  // e'tiborsiz qoldiriladi (bu FMB — Sales Report'dagi
  // `payments!inner` bilan bir xil naqsh).
  const needsInnerJoin = Boolean(input.categoryId || input.brandId);
  let query = supabase
    .from('warehouse_stock')
    .select(
      needsInnerJoin
        ? '*, products!inner(sku, name_i18n, cost_price, category_id, brand_id, categories(name), brands(name))'
        : '*, products(sku, name_i18n, cost_price, category_id, brand_id, categories(name), brands(name))',
      { count: 'exact' }
    );

  if (input.sortBy === 'name') {
    query = query.order('products(name_i18n)', { ascending: input.sortDir !== 'desc' });
  } else {
    query = query.order('total_quantity', { ascending: input.sortDir === 'asc' });
  }

  if (input.lowStockOnly) {
    query = query.filter('total_quantity', 'lte', 'min_quantity');
  }
  if (input.categoryId) query = query.eq('products.category_id', input.categoryId);
  if (input.brandId) query = query.eq('products.brand_id', input.brandId);

  const from = (page - 1) * pageSize;
  query = query.range(from, from + pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const totalValuation = (data ?? []).reduce(
    (s, row: any) => s + Number(row.total_quantity) * Number(row.products?.cost_price ?? 0),
    0
  );

  return {
    data,
    totalValuation,
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / pageSize),
    },
  };
}

// =====================================================================
// 3. PROFIT REPORT (kanal bo'yicha)
// ✅ SENIOR REVIEW FIX: endi `get_profit_report_summary()` RPC orqali
// — SQL GROUP BY bilan agregatsiya, JS'da reduce/forEach YO'Q, butun
// order_items to'plami serverga tortilmaydi (019-patch).
// =====================================================================
export async function getProfitReportAction(input: z.input<typeof dateRangeSchema>) {
  await requireRole(['admin', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const [profitResult, expensesResult] = await Promise.all([
    supabase.rpc('get_profit_report_summary', {
      p_from_date: d.fromDate,
      p_to_date: d.toDate,
    }),
    // ✅ YANGI: operatsion xarajatlar (ijara, oylik va h.k.) ham
    // qo'shildi — avval "sof foyda" faqat yalpi foyda (savdo −
    // tannarx) edi, xarajatlar hisobga olinmasdi.
    supabase.from('expenses').select('amount').gte('expense_date', d.fromDate).lte('expense_date', d.toDate),
  ]);

  if (profitResult.error) throw new Error(profitResult.error.message);
  if (expensesResult.error) throw new Error(expensesResult.error.message);

  const byChannel: Record<string, { revenue: number; cost: number; profit: number }> = {};
  const totals = { revenue: 0, cost: 0, profit: 0 };

  for (const row of profitResult.data ?? []) {
    byChannel[row.channel] = {
      revenue: Number(row.revenue),
      cost: Number(row.cost),
      profit: Number(row.profit),
    };
    totals.revenue += Number(row.revenue);
    totals.cost += Number(row.cost);
    totals.profit += Number(row.profit);
  }

  const totalExpenses = (expensesResult.data ?? []).reduce((s, e) => s + Number(e.amount), 0);
  const netProfit = totals.profit - totalExpenses;

  return { byChannel, totals, totalExpenses, netProfit };
}

// =====================================================================
// 4. EXPENSE REPORT
// =====================================================================
export async function getExpenseReportAction(
  input: z.input<typeof dateRangeSchema> & { categoryId?: string }
) {
  await requireRole(['admin', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('expenses')
    .select('*, expense_categories(name)', { count: 'exact' })
    .gte('expense_date', d.fromDate)
    .lte('expense_date', d.toDate)
    .order('expense_date', { ascending: false });

  if (input.categoryId) query = query.eq('category_id', input.categoryId);

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  const byCategory: Record<string, number> = {};
  (data ?? []).forEach((e: any) => {
    const name = e.expense_categories?.name ?? 'Boshqa';
    byCategory[name] = (byCategory[name] ?? 0) + Number(e.amount);
  });

  return {
    data,
    byCategory,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

// =====================================================================
// 5. CUSTOMER DEBT REPORT
// =====================================================================
export async function getCustomerDebtReportAction(input: {
  page?: number;
  pageSize?: number;
  sortDir?: 'asc' | 'desc';
}) {
  await requireRole(['admin', 'menejer']);

  const page = input.page ?? 1;
  const pageSize = input.pageSize ?? 50;

  const supabase = await createClient();

  const { data, error, count } = await supabase
    .from('customers')
    .select('id, full_name, phone, total_debt', { count: 'exact' })
    .gt('total_debt', 0)
    .order('total_debt', { ascending: input.sortDir === 'asc' })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (error) throw new Error(error.message);

  const totalDebt = (data ?? []).reduce((s, c) => s + Number(c.total_debt), 0);

  return {
    data,
    totalDebt,
    pagination: { page, pageSize, total: count ?? 0, totalPages: Math.ceil((count ?? 0) / pageSize) },
  };
}

/** ✅ YANGI QO'SHILDI — har bir mijoz uchun ENG ESKI ochiq qarz sanasi. */
export async function getOldestDebtDatesAction(customerIds: string[]) {
  await requireRole(['admin', 'menejer']);
  if (customerIds.length === 0) return {};

  const supabase = await createClient();
  const parts: string[][] = [];
  for (let i = 0; i < customerIds.length; i += 100) parts.push(customerIds.slice(i, i + 100));
  const rs = await Promise.all(
    parts.map((c) =>
      supabase
        .from('debts')
        .select('customer_id, created_at')
        .in('customer_id', c)
        .eq('direction', 'bizga_qarz')
        .eq('status', 'open')
        .order('created_at', { ascending: true })
    )
  );
  const error = rs.find((r) => r.error)?.error ?? null;
  const data = rs.flatMap((r) => r.data ?? []).sort((a: any, b: any) => (a.created_at < b.created_at ? -1 : 1));

  if (error) throw new Error(error.message);

  const map: Record<string, string> = {};
  (data ?? []).forEach((row) => {
    if (row.customer_id && !map[row.customer_id]) map[row.customer_id] = row.created_at;
  });
  return map;
}

// =====================================================================
// 6. EMPLOYEE PERFORMANCE (kassir/operator sotuvlari)
// ✅ SENIOR REVIEW FIX: `get_employee_performance_report()` RPC —
// SQL GROUP BY + LIMIT/OFFSET, JS'da forEach agregatsiya YO'Q,
// sahifalash endi DB darajasida (019-patch).
// =====================================================================
export async function getEmployeePerformanceAction(input: z.input<typeof dateRangeSchema>) {
  await requireRole(['admin', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const [reportResult, countResult] = await Promise.all([
    supabase.rpc('get_employee_performance_report', {
      p_from_date: d.fromDate,
      p_to_date: d.toDate,
      p_limit: d.pageSize,
      p_offset: (d.page - 1) * d.pageSize,
    }),
    supabase.rpc('get_employee_performance_count', {
      p_from_date: d.fromDate,
      p_to_date: d.toDate,
    }),
  ]);

  if (reportResult.error) throw new Error(reportResult.error.message);
  if (countResult.error) throw new Error(countResult.error.message);

  const total = Number(countResult.data ?? 0);

  return {
    data: (reportResult.data ?? []).map((row: any) => ({
      employeeId: row.employee_id,
      name: row.full_name,
      orderCount: Number(row.order_count),
      totalSales: Number(row.total_sales),
      commissionPercent: Number(row.commission_percent ?? 0),
      monthlySalary: Number(row.monthly_salary ?? 0),
    })),
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total,
      totalPages: Math.ceil(total / d.pageSize),
    },
  };
}

// =====================================================================
// 7. CASHIER REPORT (smena bo'yicha naqd solishtiruv)
// =====================================================================
export async function getCashierReportAction(input: z.input<typeof dateRangeSchema>) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('shifts')
    .select('*, profiles(full_name), tills(name)', { count: 'exact' })
    .eq('status', 'closed')
    .gte('started_at', d.fromDate)
    .lte('started_at', endOfDay(d.toDate))
    .order('started_at', { ascending: false })
    .range((d.page - 1) * d.pageSize, d.page * d.pageSize - 1);

  // ✅ FILIAL CHEKLOVI: do'kon boshqaruvchisi faqat O'Z filiali
  // kassalaridagi smenalarni ko'radi.
  if (user.branchId !== null) {
    const tillIds = await getTillIdsForBranch(supabase, user.branchId);
    query = query.in('till_id', safeInList(tillIds));
  }

  const { data, error, count } = await query;

  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

// =====================================================================
// 8. WAREHOUSE REPORT (kirim/chiqim harakatlari xulosasi)
// =====================================================================
export async function getWarehouseReportAction(
  input: z.input<typeof dateRangeSchema> & {
    movementType?: 'kirim' | 'chiqim';
    warehouseId?: string;
    searchTerm?: string;
  }
) {
  const user = await requireRole(['admin', 'omborchi', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  if (input.warehouseId) {
    await assertOwnWarehouse(supabase, user, input.warehouseId);
  }

  // ✅ YANGI: warehouse nomi, kim bajargani (profiles) va tannarx
  // (stock_batches orqali) ham qo'shildi — mavjud maydonlarga
  // tegilmadi, faqat select kengaytirildi.
  let query = supabase
    .from('stock_movements')
    .select(
      '*, products(sku, name_i18n, cost_price), warehouses(name), profiles!stock_movements_created_by_fkey(full_name), stock_batches(cost_price)',
      { count: 'exact' }
    )
    .gte('created_at', d.fromDate)
    .lte('created_at', endOfDay(d.toDate))
    .order('created_at', { ascending: false });

  if (input.movementType) query = query.eq('type', input.movementType);
  if (input.warehouseId) {
    query = query.eq('warehouse_id', input.warehouseId);
  } else if (user.branchId !== null) {
    // ✅ FILIAL CHEKLOVI: ombor tanlanmagan bo'lsa ham, do'kon
    // boshqaruvchisi faqat O'Z ombori harakatlarini ko'radi.
    const ids = await getWarehouseIdsForBranch(supabase, user.branchId);
    query = query.in('warehouse_id', safeInList(ids));
  }
  if (input.searchTerm) {
    for (const f of tokenOrFilters(input.searchTerm.replace(/[%_,()]/g, ''), ['sku', 'name_i18n->>uz'])) query = query.or(f, { foreignTable: 'products' });
  }

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish, mavjud funksiyalarga tegilmagan) —
// "qaysi to'lov turi orqali qancha sotildi" savoli uchun. `payments`
// jadvalidan `payment_type` bo'yicha guruhlab, summa va son hisoblaydi.
// 030-migratsiyadan keyin `payment_type` erkin matn bo'lgani uchun,
// admin qo'shgan har qanday yangi to'lov turi ham AVTOMATIK shu yerda
// ko'rinadi — kod o'zgartirish shart emas.
// =====================================================================

export async function getPaymentTypeBreakdownAction(input: z.input<typeof dateRangeSchema>) {
  await requireRole(['admin', 'menejer']);

  const parsed = dateRangeSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('payments')
    .select('payment_type, amount')
    .gte('paid_at', d.fromDate)
    .lte('paid_at', endOfDay(d.toDate));

  if (error) throw new Error(error.message);

  const byType: Record<string, { amount: number; count: number }> = {};
  (data ?? []).forEach((p: any) => {
    const key = p.payment_type ?? 'boshqa';
    if (!byType[key]) byType[key] = { amount: 0, count: 0 };
    byType[key].amount += Number(p.amount);
    byType[key].count += 1;
  });

  const totalAmount = Object.values(byType).reduce((s, v) => s + v.amount, 0);

  return { byType, totalAmount };
}
