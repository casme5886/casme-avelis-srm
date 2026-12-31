'use client';

import { Bell, BellRing } from 'lucide-react';
import { KpiCard } from '@/components/dashboard/kpi-card';
import { useTranslation } from '@/lib/i18n/language-context';

export function NotificationsHeader({ total, unreadCount }: { total: number; unreadCount: number }) {
  const { t } = useTranslation();

  return (
    <>
      <div>
        <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('notifications_title')}</h1>
        <p className="text-sm text-warm-gray">{t('notifications_subtitle')}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:max-w-md">
        <KpiCard label={t('total_records')} value={total} suffix={t('unit_pieces')} tone="rose" icon={<Bell size={20} />} />
        <KpiCard label={t('unread')} value={unreadCount} suffix={t('unit_pieces')} tone="amber" icon={<BellRing size={20} />} />
      </div>
    </>
  );
}
