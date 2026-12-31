'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { X, ExternalLink, Loader2 } from 'lucide-react';
import { getSupplierByIdAction, getSupplierPerformanceAction } from '@/lib/actions/suppliers';
import { useFocusTrap } from '@/lib/hooks/use-focus-trap';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function SupplierQuickViewDrawer({ supplierId, onClose }: { supplierId: string | null; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [supplier, setSupplier] = useState<Awaited<ReturnType<typeof getSupplierByIdAction>> | null>(null);
  const [performance, setPerformance] = useState<Awaited<ReturnType<typeof getSupplierPerformanceAction>> | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];

  const isOpen = !!supplierId;
  useFocusTrap(panelRef, isOpen, onClose);

  useEffect(() => {
    if (!supplierId) {
      setSupplier(null);
      return;
    }
    setIsLoading(true);
    Promise.all([getSupplierByIdAction(supplierId), getSupplierPerformanceAction(supplierId)])
      .then(([s, p]) => {
        setSupplier(s);
        setPerformance(p);
      })
      .catch(() => setSupplier(null))
      .finally(() => setIsLoading(false));
  }, [supplierId]);

  if (!supplierId) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-ink/40 animate-fade-in" onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={t('supplier_details')}
        className="relative flex h-full w-full max-w-md flex-col overflow-y-auto bg-surface p-6 shadow-xl animate-slide-up"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <h2 className="font-display text-[18px] font-bold text-ink">{t('supplier_details')}</h2>
          <button onClick={onClose} aria-label={t('close')} className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-ink/5">
            <X size={18} />
          </button>
        </div>

        {isLoading && (
          <div className="flex h-40 items-center justify-center text-warm-gray">
            <Loader2 size={20} className="animate-spin" />
          </div>
        )}

        {supplier && (
          <div className="space-y-6">
            <div>
              <p className="font-medium text-ink">{supplier.name}</p>
              <p className="font-data text-sm text-warm-gray">{supplier.phone ?? '—'}</p>
              <p className="text-sm text-warm-gray">{supplier.address ?? '—'}</p>
            </div>

            <div className="rounded-lg border border-ink/10 p-3">
              <p className="text-xs text-warm-gray">{t('our_debt_short')}</p>
              <p className="font-data text-lg font-medium text-amber">
                {formatNumber(Number(supplier.total_debt))} {t('som')}
              </p>
            </div>

            {performance && (
              <div>
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-warm-gray">{t('performance')}</p>
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-warm-gray">{t('received_po')}</span>
                    <span className="font-data">{(performance as any).total_received_orders}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-warm-gray">{t('on_time')}</span>
                    <span className="font-data">{(performance as any).on_time_percent ?? '—'}%</span>
                  </div>
                </div>
              </div>
            )}

            <div className="border-t border-ink/10 pt-4">
              <Link href={`/suppliers/${supplier.id}`}>
                <Button className="w-full">
                  <ExternalLink size={15} className="mr-1.5" />
                  {t('full_page')}
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
