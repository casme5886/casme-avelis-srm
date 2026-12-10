'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, AlertTriangle, Clock, ShoppingBag, DollarSign, Wallet, CheckCheck } from 'lucide-react';
import { markNotificationReadAction } from '@/lib/actions/operations';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { formatDateTime } from '@/lib/utils/format';

type Notification = {
  id: string;
  type: string;
  title: string;
  created_at: string;
  is_read_by_me: boolean;
  payload?: { href?: string } | null;
};

const TYPE_ICON: Record<string, any> = {
  low_stock: AlertTriangle,
  expiring_batch: Clock,
  new_order: ShoppingBag,
  daily_report: DollarSign,
  shift_closed: Wallet,
};

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function NotificationsList({ notifications: initial }: { notifications: Notification[] }) {
  const [notifications, setNotifications] = useState(initial);
  const [isPending, startTransition] = useTransition();
  const { t, language } = useTranslation();
  const router = useRouter();
  const locale = LOCALE_MAP[language];

  function markRead(id: string) {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read_by_me: true } : n)));
    startTransition(async () => {
      try {
        await markNotificationReadAction(id);
      } catch {
        /* jim — vizual holat allaqachon yangilangan, keyingi yuklashda sinxronlanadi */
      }
    });
  }

  function markAllRead() {
    const unread = notifications.filter((n) => !n.is_read_by_me);
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read_by_me: true })));
    startTransition(async () => {
      for (const n of unread) {
        try {
          await markNotificationReadAction(n.id);
        } catch {
          /* keyingisiga o'tamiz */
        }
      }
    });
  }

  const unreadCount = notifications.filter((n) => !n.is_read_by_me).length;

  if (notifications.length === 0) {
    return <EmptyState title={t('no_notifications')} description={t('important_events_here')} />;
  }

  return (
    <div className="space-y-3">
      {unreadCount > 0 && (
        <div className="flex justify-end">
          <Button size="sm" variant="secondary" onClick={markAllRead} disabled={isPending}>
            <CheckCheck size={14} className="mr-1.5" />
            {t('mark_all_read')}
          </Button>
        </div>
      )}

      <ul className="space-y-1">
        {notifications.map((n) => {
          const Icon = TYPE_ICON[n.type] ?? Bell;
          return (
            <li
              key={n.id}
              onClick={() => {
                if (!n.is_read_by_me) markRead(n.id);
                const href = n.payload?.href;
                if (href && href.startsWith('/')) router.push(href);
              }}
              className={`flex cursor-pointer items-start gap-3 rounded-lg px-3 py-3 transition-colors ${
                n.is_read_by_me ? 'opacity-60' : 'bg-rose-soft/40 hover:bg-rose-soft/60'
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  n.is_read_by_me ? 'bg-ink/5 text-warm-gray' : 'bg-rose-soft text-rose'
                }`}
              >
                <Icon size={15} />
              </div>
              <div className="min-w-0 flex-1">
                <p className={`text-sm ${n.is_read_by_me ? 'text-warm-gray' : 'font-medium text-ink'}`}>
                  {n.title}
                </p>
                <p className="mt-0.5 text-xs text-warm-gray">
                  {formatDateTime(n.created_at)}
                </p>
              </div>
              {!n.is_read_by_me && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-rose" aria-hidden="true" />}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
