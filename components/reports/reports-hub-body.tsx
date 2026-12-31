'use client';

import { usePerms } from '@/lib/auth/perms-context';
import Link from 'next/link';
import {
  TrendingUp,
  PackageSearch,
  DollarSign,
  Receipt,
  CreditCard,
  Award,
  Calculator,
  History,
  ArrowRight,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDate } from '@/lib/utils/format';

const REPORTS: {
  href: string;
  labelKey: TranslationKey;
  descKey: TranslationKey;
  icon: typeof TrendingUp;
}[] = [
  { href: '/reports/sales', labelKey: 'nav_reports_sales', descKey: 'report_sales_desc', icon: TrendingUp },
  { href: '/reports/inventory', labelKey: 'nav_reports_inventory', descKey: 'report_inventory_desc', icon: PackageSearch },
  { href: '/reports/profit-loss', labelKey: 'nav_reports_profit_loss', descKey: 'report_profit_loss_desc', icon: DollarSign },
  { href: '/reports/expenses', labelKey: 'nav_reports_expenses', descKey: 'report_expenses_desc', icon: Receipt },
  { href: '/reports/customer-debt', labelKey: 'nav_reports_customer_debt', descKey: 'report_customer_debt_desc', icon: CreditCard },
  { href: '/reports/employee-performance', labelKey: 'nav_reports_employee_performance', descKey: 'report_employee_performance_desc', icon: Award },
  { href: '/reports/cashier', labelKey: 'nav_reports_cashier', descKey: 'report_cashier_desc', icon: Calculator },
  { href: '/reports/warehouse', labelKey: 'nav_reports_warehouse', descKey: 'report_warehouse_desc', icon: History },
];

export function ReportsHubBody({ summary, paymentMethods }: { summary: any; paymentMethods: { code: string; display_name: string }[] }) {
  const { t } = useTranslation();
  const { canSeeCost } = usePerms();

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('reports_title')}</h1>
        <p className="text-sm text-warm-gray">{t('reports_subtitle')}</p>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <KpiCard label={t('today_sales')} value={summary.todayRevenue} tone="rose" icon={<TrendingUp size={20} />} />
          {canSeeCost && <KpiCard label={t('today_profit')} value={summary.todayProfit} tone="sage" icon={<DollarSign size={20} />} />}
          <KpiCard label={t('month_sales')} value={summary.monthRevenue} tone="rose" icon={<Calculator size={20} />} />
          {canSeeCost && <KpiCard label={t('month_profit')} value={summary.monthProfit} tone="sage" icon={<Award size={20} />} />}
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Link href="/reports/customer-debt">
            <KpiCard label={t('total_customer_debt')} value={summary.totalCustomerDebt} tone="amber" icon={<CreditCard size={20} />} />
          </Link>
          <Link href="/reports/cashier">
            <KpiCard label={t('open_shifts_count')} value={summary.openShiftsCount} suffix="" tone="sage" icon={<Wallet size={20} />} />
          </Link>
          <Link href="/transactions">
            <KpiCard label={t('pending_orders_count')} value={summary.pendingOrdersCount} suffix="" tone="amber" icon={<AlertTriangle size={20} />} />
          </Link>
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

      <div>
        <p className="mb-3 text-xs font-medium uppercase tracking-wide text-warm-gray">{t('all_reports')}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {REPORTS.map((r) => {
            const Icon = r.icon;
            return (
              <Link key={r.href} href={r.href}>
                <Card className="group h-full p-4 transition-all hover:-translate-y-0.5 hover:border-rose/30 hover:shadow-md">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-rose-soft text-rose">
                    <Icon size={18} />
                  </div>
                  <p className="mt-3 flex items-center gap-1 font-medium text-ink group-hover:text-rose">
                    {t(r.labelKey)}
                    <ArrowRight size={13} className="opacity-0 transition-opacity group-hover:opacity-100" />
                  </p>
                  <p className="mt-1 text-xs text-warm-gray">{t(r.descKey)}</p>
                </Card>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
