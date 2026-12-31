'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, ExternalLink, Loader2 } from 'lucide-react';
import { getCustomerByIdAction, getCustomerDebtHistoryAction } from '@/lib/actions/customers';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useTranslation } from '@/lib/i18n/language-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function CustomerQuickViewDrawer({
  customerId,
  onClose,
}: {
  customerId: string | null;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [customer, setCustomer] = useState<Awaited<ReturnType<typeof getCustomerByIdAction>> | null>(null);
  const [debts, setDebts] = useState<Awaited<ReturnType<typeof getCustomerDebtHistoryAction>>>([]);
  const [isLoading, setIsLoading] = useState(false);
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const isOpen = !!customerId;
  useFocusTrap(panelRef, isOpen, onClose);

  useEffect(() => {
    if (!customerId) {
      setCustomer(null);
      return;
    }
    setIsLoading(true);
    Promise.all([getCustomerByIdAction(customerId), getCustomerDebtHistoryAction(customerId)])
      .then(([c, d]) => {
        setCustomer(c);
        setDebts(d);
      })
      .catch(() => setCustomer(null))
      .finally(() => setIsLoading(false));
  }, [customerId]);

  if (!customerId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('customer_details')}
        className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-6 shadow-xl animate-slide-up"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="font-display text-[18px] font-bold text-ink">{t('customer_details')}</h2>
          <button onClick={onClose} aria-label={t('close')} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-ink/5">
            <X size={18} />
          </button>
        </div>

        {isLoading && (
          <div className="flex h-40 items-center justify-center text-warm-gray">
            <Loader2 size={20} className="animate-spin" />
          </div>
        )}

        {customer && (
          <div className="space-y-6">
            <div>
              <p className="font-medium text-ink">{customer.full_name}</p>
              <p className="font-data text-sm text-warm-gray">{customer.phone}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-ink/10 p-3">
                <p className="text-xs text-warm-gray">{t('debt')}</p>
                <p className="font-data font-medium text-amber">
                  {formatNumber(Number(customer.total_debt))}
                </p>
              </div>
              <div className="rounded-lg border border-ink/10 p-3">
                <p className="text-xs text-warm-gray">{t('bonus')}</p>
                <p className="font-data font-medium text-sage">
                  {formatNumber(Number(customer.bonus_balance))}
                </p>
              </div>
            </div>

            {(customer as any).loyalty_tiers && (
              <Badge tone="accent">{(customer as any).loyalty_tiers.name}</Badge>
            )}

            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wide text-warm-gray">{t('recent_debt_history')}</p>
              {debts.length === 0 ? (
                <p className="text-sm text-warm-gray">{t('no_debt_history')}</p>
              ) : (
                <ul className="space-y-1.5 text-sm">
                  {debts.slice(0, 5).map((d: any) => (
                    <li key={d.id} className="flex justify-between">
                      <span className="font-data text-rose">{d.orders?.order_number}</span>
                      <span className="font-data">{formatNumber(Number(d.amount))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-ink/10 pt-4">
              <Link href={`/customers/${customer.id}`}>
                <Button className="w-full">
                  <ExternalLink size={15} className="mr-1.5" />
                  {t('full_page_edit_payment')}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
