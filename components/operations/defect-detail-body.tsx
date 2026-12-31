'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate, formatDateTime } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function DefectDetailBody({ defect, movements }: { defect: any; movements: any[] }) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('defect_details_title')}</h1>

      <Card>
        <CardHeader>
          <CardTitle>{t('product')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label={t('name')} value={defect.products?.name_i18n?.uz} />
          <Row label="SKU" value={defect.products?.sku} mono />
          <Row label={t('quantity')} value={defect.quantity} mono />
          <Row label={t('reason')} value={defect.reason ?? '—'} />
          <Row label={t('lost_amount')} value={`${formatNumber(Number(defect.cost_loss))} ${t('som')}`} mono />
          <Row label={t('date_col')} value={formatDateTime(defect.created_at)} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('related_stock_movements')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="mb-3 text-xs text-warm-gray">{t('stock_movements_note')}</p>
          {movements.map((m: any) => (
            <div key={m.id} className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2">
                <Badge tone="warning">{m.type}</Badge>
                <span className="text-warm-gray">{m.reason}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-data">{m.quantity}</span>
                <span className="font-data text-xs text-warm-gray">
                  {formatDate(m.created_at)}
                </span>
              </div>
            </div>
          ))}
          {movements.length === 0 && <p className="text-sm text-warm-gray">{t('movement_not_found')}</p>}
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
