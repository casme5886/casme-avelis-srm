'use client';

import { Check, Circle } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { formatDateTime } from '@/lib/utils/format';

type HistoryEntry = { new_status: string; created_at: string };

const STATUS_KEY: Record<string, TranslationKey> = {
  new: 'status_new',
  processing: 'status_processing',
  completed: 'status_completed',
  cancelled: 'status_cancelled',
  returned: 'status_returned',
  pending: 'status_pending',
  picking: 'status_picking',
  packed: 'status_packed',
  shipped: 'status_shipped',
  delivered: 'status_delivered',
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

/**
 * `getOrderByIdAction()` allaqachon `order_status_history(*)` va
 * `order_fulfillment_history(*)`ni qaytaradi (orders.ts) — bu
 * komponent FAQAT shu mavjud ma'lumotni vizual timeline'ga aylantiradi
 * (yangi backend so'rov yo'q).
 */
export function OrderStatusTimeline({
  statusHistory,
  fulfillmentHistory,
}: {
  statusHistory: HistoryEntry[];
  fulfillmentHistory: HistoryEntry[];
}) {
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const combined = [...statusHistory, ...fulfillmentHistory]
    .filter((h) => h.created_at)
    .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

  if (combined.length === 0) {
    return <p className="text-sm text-warm-gray">{t('no_history')}</p>;
  }

  return (
    <ol className="space-y-0">
      {combined.map((entry, i) => {
        const isLast = i === combined.length - 1;
        return (
          <li key={i} className="relative flex gap-3 pb-5 last:pb-0">
            {!isLast && (
              <span className="absolute left-[9px] top-5 h-full w-px bg-ink/10" aria-hidden="true" />
            )}
            <span
              className={`z-10 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full ${
                isLast ? 'bg-rose text-white' : 'bg-sage-soft text-sage'
              }`}
            >
              {isLast ? <Circle size={8} fill="currentColor" /> : <Check size={11} />}
            </span>
            <div className="-mt-0.5">
              <p className="text-sm font-medium text-ink">
                {STATUS_KEY[entry.new_status] ? t(STATUS_KEY[entry.new_status]) : entry.new_status}
              </p>
              <p className="text-xs text-warm-gray">{formatDateTime(entry.created_at)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
