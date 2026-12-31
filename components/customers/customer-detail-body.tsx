'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { CustomerForm } from '@/components/customers/customer-form';
import { CustomerDetailActions } from '@/components/customers/customer-detail-actions';
import { useTranslation } from '@/lib/i18n/language-context';
import type { UserRole } from '@/lib/auth/get-current-user';
import { formatNumber, formatDate } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function CustomerDetailBody({
  customer,
  tiers,
  debtHistory,
  bonusHistory,
  userRole,
  paymentMethods,
  orders = [],
}: {
  customer: any;
  tiers: any[];
  debtHistory: any[];
  bonusHistory: any[];
  userRole: UserRole;
  paymentMethods: { code: string; display_name: string }[];
  orders?: any[];
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const spent = orders.reduce((a: number, o: any) => a + Number(o.total_amount || 0), 0);
  const debt = Number(customer.total_debt || 0);
  const initials = String(customer.full_name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase())
    .join('');

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
      <section className="overflow-hidden rounded-[26px] bg-gradient-to-br from-rose to-[#6d5dfc] p-5 text-white shadow-[0_12px_32px_-18px_rgb(79_70_229/0.7)] order-first lg:col-span-3">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[20px] bg-white/15 text-[24px] font-bold">{initials}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[24px] font-bold leading-tight tracking-tight">{customer.full_name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              {customer.phone && (
                <a href={`tel:${customer.phone}`} className="rounded-full bg-white/15 px-3 py-1 font-data text-[14px] active:bg-white/25">
                  {customer.phone}
                </a>
              )}
              {customer.loyalty_tiers && (
                <span className="rounded-full bg-white/90 px-3 py-1 text-[13px] font-semibold text-rose">{customer.loyalty_tiers.name}</span>
              )}
            </div>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
            <p className="font-data text-[19px] font-bold leading-none">{formatNumber(spent)}</p>
            <p className="mt-1 text-[11px] text-white/75">{t('cust_purchases')} · {orders.length}</p>
          </div>
          <div className={`rounded-2xl px-3 py-2.5 ${debt > 0 ? 'bg-amber-300/25' : 'bg-white/[0.12]'}`}>
            <p className="font-data text-[19px] font-bold leading-none">{formatNumber(debt)}</p>
            <p className="mt-1 text-[11px] text-white/75">{t('debt')}</p>
          </div>
          <div className="rounded-2xl bg-white/[0.12] px-3 py-2.5">
            <p className="font-data text-[19px] font-bold leading-none">{formatNumber(Number(customer.bonus_balance || 0))}</p>
            <p className="mt-1 text-[11px] text-white/75">{t('bonus')}</p>
          </div>
        </div>
      </section>

      <div className="space-y-4 lg:col-span-2 lg:space-y-6">
        <Card>
          <CardHeader className="flex items-center justify-between">
            <CardTitle>{t('cust_purchases')}</CardTitle>
            {orders.length > 0 && (
              <span className="text-[13px] text-warm-gray">
                {orders.length} · <span className="font-data text-ink">{formatNumber(orders.reduce((a: number, o: any) => a + Number(o.total_amount || 0), 0))}</span> {t('som')}
              </span>
            )}
          </CardHeader>
          <CardContent className="space-y-0 p-0">
            {orders.length === 0 && <p className="px-5 pb-5 text-sm text-warm-gray">{t('cust_no_purchases')}</p>}
            {orders.map((o: any) => {
              const names = (o.order_items ?? []).map((it: any) => `${it.products?.name_i18n?.uz ?? '—'}${Number(it.quantity) > 1 ? ` ×${Number(it.quantity)}` : ''}`);
              return (
                <Link
                  key={o.id}
                  href={`/orders/${o.id}`}
                  className="flex items-start justify-between gap-3 border-t border-ink/[0.06] px-5 py-3 transition-colors hover:bg-ink/[0.03]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-[14px] text-ink">
                      <span className="font-data text-rose">{o.order_number}</span>
                      <span className="ml-2 text-warm-gray">{formatDate(o.created_at)}</span>
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[13px] text-warm-gray">{names.join(', ')}</p>
                  </div>
                  <span className="shrink-0 font-data text-[14px] font-medium text-ink">{formatNumber(Number(o.total_amount))}</span>
                </Link>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('edit_info')}</CardTitle>
          </CardHeader>
          <CardContent>
            <CustomerForm customer={customer} tiers={tiers} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('debt_history')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {debtHistory.length === 0 && <p className="text-sm text-warm-gray">{t('no_debt_history')}</p>}
            {debtHistory.map((d: any) => (
              <div key={d.id} className="flex items-center justify-between text-sm">
                <div>
                  <span className="font-data text-rose">{d.orders?.order_number}</span>
                  <span className="ml-2 text-warm-gray">
                    {formatDate(d.created_at)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-data">
                    {formatNumber(Number(d.amount))} / {t('paid_label')}{' '}
                    {formatNumber(Number(d.paid_amount))}
                  </span>
                  <Badge tone={d.status === 'closed' ? 'positive' : 'warning'}>{d.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('bonus_history')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {bonusHistory.length === 0 && <p className="text-sm text-warm-gray">{t('no_bonus_history')}</p>}
            {bonusHistory.map((b: any) => (
              <div key={b.id} className="flex items-center justify-between text-sm">
                <span className="capitalize text-warm-gray">{b.type}</span>
                <span className="font-data text-sage">+{formatNumber(Number(b.amount))}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="order-first space-y-4 lg:order-none lg:space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t('actions')}</CardTitle>
          </CardHeader>
          <CardContent>
            <CustomerDetailActions
              customerId={customer.id}
              totalDebt={Number(customer.total_debt)}
              userRole={userRole}
              paymentMethods={paymentMethods}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
