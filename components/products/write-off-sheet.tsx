'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { writeOffStockAction } from '@/lib/actions/warehouse';

const INPUT =
  'h-12 w-full rounded-2xl border border-ink/10 bg-surface px-4 text-[17px] font-data outline-none focus:border-rose';

type Kind = 'brak' | 'wrong' | 'other';

/** Mahsulot sahifasidan chiqarib yuborish: brak yoki noto'g'ri yozilgan sonni kamaytirish. */
export function WriteOffSheet({
  open,
  onClose,
  productId,
  productName,
  currentStock,
  warehouses,
}: {
  open: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  currentStock: number;
  warehouses?: { id: string; name: string }[];
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [qty, setQty] = useState('');
  const [kind, setKind] = useState<Kind>('brak');
  const [note, setNote] = useState('');
  const [wh, setWh] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQty('');
    setKind('brak');
    setNote('');
    setWh('');
    setErr(null);
    setTimeout(() => qtyRef.current?.focus(), 80);
  }, [open]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(qty.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return setErr(t('quantity_invalid'));
    if (n > currentStock) return setErr(t('wo_too_many'));
    setBusy(true);
    setErr(null);
    try {
      await writeOffStockAction({ productId, warehouseId: wh || undefined, quantity: n, kind, note });
      showToast(t('wo_done').replace('{n}', formatNumber(n)), 'success');
      onClose();
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : t('error_occurred'));
    } finally {
      setBusy(false);
    }
  }

  const kinds: { k: Kind; label: string }[] = [
    { k: 'brak', label: t('wo_brak') },
    { k: 'wrong', label: t('wo_wrong') },
    { k: 'other', label: t('wo_other') },
  ];

  return (
    <Modal isOpen={open} onClose={onClose} title={t('wo_title')} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <p className="line-clamp-2 text-[16px] font-semibold text-ink">{productName}</p>
          <p className="mt-0.5 text-[14px] text-warm-gray">
            {t('qr_current')}: <span className="font-data text-ink">{formatNumber(currentStock)}</span>
          </p>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('wo_qty')}</span>
          <input
            ref={qtyRef}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            inputMode="decimal"
            type="text"
            placeholder="0"
            className={INPUT}
          />
        </label>
        <div>
          <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('wo_reason')}</span>
          <div className="flex flex-wrap gap-2">
            {kinds.map((o) => (
              <button
                key={o.k}
                type="button"
                onClick={() => setKind(o.k)}
                aria-pressed={kind === o.k}
                className={`rounded-full border px-3.5 py-2 text-[14px] font-medium transition-colors ${
                  kind === o.k ? 'border-rose bg-rose-soft text-rose' : 'border-ink/10 bg-surface text-ink/70'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <label className="block">
          <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('wo_note')}</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} type="text" className={INPUT + ' font-sans text-[16px]'} />
        </label>
        {warehouses && warehouses.length > 1 && (
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_warehouse')}</span>
            <select value={wh} onChange={(e) => setWh(e.target.value)} className={INPUT}>
              <option value="">{t('wo_auto_wh')}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">{err}</p>}
        <Button type="submit" variant="danger" className="h-12 w-full text-[16px]" disabled={busy}>
          {t('wo_title')}
        </Button>
      </form>
    </Modal>
  );
}
