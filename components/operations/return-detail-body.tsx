'use client';

import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function ReturnDetailBody({ ret }: { ret: any }) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('return_details_title')}</h1>
          <Link href={`/orders/${ret.orders?.id}`} className="font-data text-sm text-rose hover:underline">
            {ret.orders?.order_number}
          </Link>
        </div>
        <Badge tone={ret.is_resellable ? 'positive' : 'warning'}>
          {ret.is_resellable ? t('returned_to_stock') : t('became_defect')}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('product')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label={t('name')} value={ret.products?.name_i18n?.uz} />
          <Row label="SKU" value={ret.products?.sku} mono />
          <Row label={t('quantity')} value={ret.quantity} mono />
          <Row label={t('reason')} value={ret.reason ?? '—'} />
          <Row label={t('channel_col')} value={ret.channel} />
          <Row label={t('date_col')} value={formatDateTime(ret.created_at)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('refund_status')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {ret.refund_amount > 0 ? (
            <>
              <Row
                label={t('refunded_amount')}
                value={`${formatNumber(Number(ret.refund_amount))} ${t('som')}`}
                mono
              />
              <p className="text-xs text-warm-gray">{t('refund_note')}</p>
            </>
          ) : (
            <p className="text-warm-gray">{t('no_money_refunded')}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: any; mono?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className="text-warm-gray">{label}</span>
      <span className={mono ? 'font-data font-medium' : 'font-medium'}>{value}</span>
    </div>
  );
}
