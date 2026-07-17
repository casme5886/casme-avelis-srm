'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { ReportBarChart } from '@/components/reports/report-chart';
import { EmptyState } from '@/components/ui/empty-state';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDate } from '@/lib/utils/format';

const ORDER_STATUS_TONE: Record<string, 'neutral' | 'positive' | 'warning' | 'accent'> = {
  new: 'accent',
  processing: 'warning',
  completed: 'positive',
  cancelled: 'neutral',
  returned: 'warning',
};

const ORDER_STATUS_KEY: Record<string, TranslationKey> = {
  new: 'status_new',
  processing: 'status_processing',
  completed: 'status_completed',
  cancelled: 'status_cancelled',
  returned: 'status_returned',
};

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function DashboardView({
  fullName,
  role,
  isManager,
  summary,
  recentOrders,
  notifications,
  lowStock,
  paymentMethods,
}: {
  fullName?: string;
  role?: string;
  isManager: boolean;
  summary: any;
  recentOrders: any[];
  notifications: any[];
  lowStock: any[];
  paymentMethods: { code: string; display_name: string }[];
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  // ✅ BUG FIX: bugungi sanani (hafta kuni/oy nomi bilan) FAQAT brauzerda
  // hisoblaymiz. Sabab: `new Date()` server va client'da bir xil
  // millisekundda ishlamaydi, VA hafta kuni/oy nomlari ("Dushanba",
  // "iyul") server (Node ICU) va brauzer orasida farqli formatlanishi
  // mumkin — ikkalasi ham "hydration mismatch" xatosiga olib keladi.
  // useEffect faqat mount'dan KEYIN ishlaydi — shuning uchun bu qiymat
  // serverda umuman render qilinmaydi, keyin brauzerda to'ldiriladi.
  const [todayLabel, setTodayLabel] = useState('');
  useEffect(() => {
    setTodayLabel(
      new Date().toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    );
  }, [locale]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-medium text-ink">
            {t('welcome')}, {fullName}
          </h1>
          <p className="text-sm text-warm-gray">{todayLabel}</p>
        </div>
        <Badge tone="accent" className="text-sm">
          {role ? t(ROLE_KEY[role] ?? 'unknown') : ''}
        </Badge>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <KpiCard label={t('today_sales')} value={summary.todayRevenue} tone="rose" icon={<SalesIcon />} />
            <KpiCard label={t('today_profit')} value={summary.todayProfit} tone="sage" icon={<ProfitIcon />} />
            <KpiCard label={t('month_sales')} value={summary.monthRevenue} tone="rose" icon={<CalendarIcon />} />
            <KpiCard label={t('month_profit')} value={summary.monthProfit} tone="sage" icon={<ProfitIcon />} />
          </div>

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
            <Link href="/reports/customer-debt">
              <KpiCard label={t('total_customer_debt')} value={summary.totalCustomerDebt} tone="amber" icon={<DebtIcon />} />
            </Link>
            <Link href="/reports/cashier">
              <KpiCard label={t('open_shifts_count')} value={summary.openShiftsCount} suffix="" tone="sage" icon={<ShiftIcon />} />
            </Link>
            <Link href="/orders/casme">
              <KpiCard label={t('pending_orders_count')} value={summary.pendingOrdersCount} suffix="" tone="amber" icon={<AlertIcon />} />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t('monthly_sales_by_channel')}</CardTitle>
              </CardHeader>
              <CardContent>
                <ReportBarChart
                  data={Object.entries(summary.monthByChannel).map(([channel, revenue]) => ({
                    channel,
                    revenue: Math.round(revenue as number),
                  }))}
                  xKey="channel"
                  yKey="revenue"
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t('top_customers')}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.topCustomers.length === 0 && <p className="text-sm text-warm-gray">{t('no_data')}</p>}
                {summary.topCustomers.map((c: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-rose-soft text-xs font-medium text-rose">
                        {i + 1}
                      </span>
                      <span className="truncate">{c.customers?.full_name ?? t('unknown')}</span>
                    </div>
                    <span className="font-data font-medium">{formatNumber(Number(c.total_amount))}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>{t('recent_orders')}</CardTitle>
            <Link href="/orders/casme" className="text-xs text-rose hover:underline">
              {t('view_all')} →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentOrders.length === 0 && (
              <EmptyState title={t('no_orders_yet')} description={t('new_orders_appear_here')} />
            )}
            {recentOrders.map((o: any) => (
              <Link
                key={o.id}
                href={`/orders/${o.id}`}
                className="flex items-center justify-between rounded px-1 py-1.5 text-sm transition-colors hover:bg-rose-soft/40"
              >
                <div>
                  <p className="font-data text-rose">{o.order_number}</p>
                  <p className="text-xs text-warm-gray">{o.customers?.full_name ?? o.channel}</p>
                </div>
                <div className="text-right">
                  <p className="font-data font-medium">{formatNumber(Number(o.total_amount))}</p>
                  <Badge tone={ORDER_STATUS_TONE[o.status] ?? 'neutral'} className="mt-0.5">
                    {t(ORDER_STATUS_KEY[o.status] ?? 'unknown')}
                  </Badge>
                </div>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('notifications')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.length === 0 && (
              <EmptyState title={t('no_notifications')} description={t('important_events_here')} />
            )}
            {notifications.slice(0, 6).map((n: any) => (
              <div key={n.id} className="flex items-start gap-2 text-sm">
                <span
                  className={`mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full ${n.is_read_by_me ? 'bg-warm-gray/30' : 'bg-rose'}`}
                  aria-hidden="true"
                />
                <div>
                  <p className={n.is_read_by_me ? 'text-warm-gray' : 'text-ink'}>{n.title ?? n.type}</p>
                  <p className="text-xs text-warm-gray">{formatDate(n.created_at)}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {summary && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t('top_products')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {summary.topProducts.map((p: any, i: number) => (
                <div key={i} className="flex justify-between text-sm">
                  <span className="truncate">{p.products?.name_i18n?.uz}</span>
                  <span className="font-data">{p.quantity}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('supplier_rating')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {summary.supplierPerformance.length === 0 && <p className="text-sm text-warm-gray">{t('no_data')}</p>}
              {summary.supplierPerformance.map((s: any) => (
                <div key={s.supplier_id} className="flex justify-between text-sm">
                  <span>{s.name}</span>
                  <Badge tone="positive">{s.on_time_percent ?? '—'}%</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>{t('cash_discrepancies_title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {summary.discrepancyShifts.length === 0 ? (
                <p className="text-sm text-sage">{t('no_discrepancies')}</p>
              ) : (
                summary.discrepancyShifts.map((s: any) => (
                  <div key={s.id} className="flex items-center justify-between text-sm">
                    <div>
                      <p>{s.profiles?.full_name}</p>
                      <p className="text-xs text-warm-gray">
                        {s.tills?.name} · {formatDate(s.ended_at)}
                      </p>
                    </div>
                    <span
                      className={`font-data font-medium ${Number(s.cash_difference) < 0 ? 'text-danger' : 'text-amber'}`}
                    >
                      {Number(s.cash_difference) > 0 ? '+' : ''}
                      {formatNumber(Number(s.cash_difference))}
                    </span>
                  </div>
                ))
              )}
              <Link href="/reports/cashier" className="mt-1 inline-block text-sm text-rose hover:underline">
                {t('view_shifts')} →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('payment_breakdown_title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {Object.keys(summary.paymentBreakdown).length === 0 && (
                <p className="text-sm text-warm-gray">{t('no_data')}</p>
              )}
              {Object.entries(summary.paymentBreakdown)
                .sort((a: any, b: any) => b[1] - a[1])
                .map(([code, amount]: any) => (
                  <div key={code} className="flex justify-between text-sm">
                    <span>{paymentMethods.find((pm) => pm.code === code)?.display_name ?? code}</span>
                    <span className="font-data font-medium">{formatNumber(amount)}</span>
                  </div>
                ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('employee_kpi_title')}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {summary.employeeKpi.length === 0 && <p className="text-sm text-warm-gray">{t('no_data')}</p>}
              {summary.employeeKpi.map((e: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-sage-soft text-xs font-medium text-sage">
                      {i + 1}
                    </span>
                    <span className="truncate">{e.name}</span>
                  </div>
                  <span className="font-data font-medium text-sage">{formatNumber(e.bonus)}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('low_stock_products')}</CardTitle>
          </CardHeader>
          <CardContent>
            {lowStock.length === 0 ? (
              <p className="text-sm text-warm-gray">{t('no_low_stock')}</p>
            ) : (
              <ul className="space-y-2">
                {lowStock.slice(0, 5).map((item: any) => (
                  <li key={`${item.product_id}-${item.warehouse_id}`} className="flex items-center justify-between text-sm">
                    <span className="truncate">{item.name_i18n?.uz ?? item.sku}</span>
                    <Badge tone="warning" className="font-data">
                      {item.total_quantity} / {item.min_quantity}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/warehouse/stock" className="mt-3 inline-block text-sm text-rose hover:underline">
              {t('full_list')} →
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('quick_links')}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-2 text-sm">
            <Link href="/pos" className="rounded border border-ink/10 px-3 py-2 text-rose hover:bg-rose-soft/40">
              {t('nav_pos')}
            </Link>
            <Link href="/orders/casme" className="rounded border border-ink/10 px-3 py-2 text-rose hover:bg-rose-soft/40">
              {t('nav_casme')}
            </Link>
            <Link href="/orders/avelis" className="rounded border border-ink/10 px-3 py-2 text-rose hover:bg-rose-soft/40">
              {t('nav_avelis')}
            </Link>
            {isManager && (
              <Link href="/reports/sales" className="rounded border border-ink/10 px-3 py-2 text-rose hover:bg-rose-soft/40">
                {t('nav_reports_sales')}
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function SalesIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M3 3v18h18M7 15l4-4 3 3 5-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ProfitIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M12 1v22M17 5H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function CalendarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" strokeLinecap="round" />
    </svg>
  );
}
function DebtIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function ShiftIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <rect x="2" y="6" width="20" height="14" rx="2" />
      <path d="M2 10h20M6 6V4M18 6V4" strokeLinecap="round" />
    </svg>
  );
}
function AlertIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
      <path d="M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
