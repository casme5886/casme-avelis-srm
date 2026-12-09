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

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <div>
          <h1 className="font-display text-2xl font-medium">{customer.full_name}</h1>
          <p className="font-data text-sm text-warm-gray">{customer.phone}</p>
        </div>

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

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>{t('summary')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-warm-gray">{t('debt')}</span>
              <span className="font-data font-medium text-amber">
                {formatNumber(Number(customer.total_debt))} {t('som')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-warm-gray">{t('bonus')} {t('balance_word')}</span>
              <span className="font-data font-medium text-sage">
                {formatNumber(Number(customer.bonus_balance))} {t('som')}
              </span>
            </div>
            {customer.loyalty_tiers && (
              <div className="flex justify-between">
                <span className="text-warm-gray">{t('tier')}</span>
                <Badge tone="accent">{customer.loyalty_tiers.name}</Badge>
              </div>
            )}
          </CardContent>
        </Card>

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
