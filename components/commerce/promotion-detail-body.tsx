'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PromotionToggleActive } from '@/components/commerce/promotion-toggle-active';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatNumber, formatDateTime } from '@/lib/utils/format';

const MECHANISM_KEY: Record<string, TranslationKey> = {
  percent_discount: 'mechanism_percent_full',
  fixed_discount: 'mechanism_fixed_full',
  buy_x_get_y: 'mechanism_buy_x_get_y_full',
  free_gift: 'mechanism_free_gift_full',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function PromotionDetailBody({ promo }: { promo: any }) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  return (
    <div className="max-w-xl space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="font-data text-2xl font-medium">{promo.code}</h1>
          <p className="text-sm text-warm-gray">{promo.name}</p>
        </div>
        <Badge tone={promo.is_active ? 'positive' : 'neutral'}>
          {promo.is_active ? t('active') : t('inactive')}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('details')}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <Row label={t('mechanism_short')} value={MECHANISM_KEY[promo.mechanism] ? t(MECHANISM_KEY[promo.mechanism]) : promo.mechanism} />
          {promo.discount_percent && <Row label={t('discount_percent')} value={`${promo.discount_percent}%`} />}
          {promo.discount_amount && (
            <Row label={t('discount_amount')} value={`${formatNumber(Number(promo.discount_amount))} ${t('som')}`} />
          )}
          {promo.buy_quantity && (
            <Row
              label={t('scheme')}
              value={t('scheme_template').replace('{buy}', promo.buy_quantity).replace('{get}', promo.get_quantity)}
            />
          )}
          <Row
            label={t('starts_at')}
            value={promo.starts_at ? formatDateTime(promo.starts_at) : t('immediately')}
          />
          <Row
            label={t('ends_at')}
            value={promo.ends_at ? formatDateTime(promo.ends_at) : t('unlimited')}
          />
          <Row label={t('total_limit')} value={promo.usage_limit_total ?? t('unlimited')} />
          <Row label={t('per_customer_limit')} value={promo.usage_limit_per_customer ?? t('unlimited')} />
          <Row label={t('times_used')} value={promo.promotion_usages?.[0]?.count ?? 0} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t('management')}</CardTitle>
        </CardHeader>
        <CardContent>
          <PromotionToggleActive promotionId={promo.id} isActive={promo.is_active} />
        </CardContent>
      </Card>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between">
      <span className="text-warm-gray">{label}</span>
      <span className="font-data font-medium">{value}</span>
    </div>
  );
}
