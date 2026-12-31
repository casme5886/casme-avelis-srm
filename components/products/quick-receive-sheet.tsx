'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber } from '@/lib/utils/format';
import { quickReceiveAction } from '@/lib/actions/warehouse';

const INPUT =
  'h-12 w-full rounded-2xl border border-ink/10 bg-surface px-4 text-[17px] font-data outline-none focus:border-rose';

/**
 * Mahsulot sahifasidan chiqmasdan kirim: soni + (ixtiyoriy) yangi tannarx.
 * Yangi tannarx yozilsa — mahsulotning tannarxi hamma joyda yangisiga almashadi.
 */
export function QuickReceiveSheet({
  open,
  onClose,
  productId,
  productName,
  currentStock,
  currentCost,
  showCost,
  warehouses,
  variants,
}: {
  open: boolean;
  onClose: () => void;
  productId: string;
  productName: string;
  currentStock: number;
  currentCost: number;
  showCost: boolean;
  warehouses?: { id: string; name: string }[];
  /** Variantli mahsulot: har bir variantga alohida son */
  variants?: { id: string; label: string; sku: string; stock: number }[];
}) {
  const multi = !!variants?.length;
  const [vq, setVq] = useState<Record<string, string>>({});
  const { t } = useTranslation();
  const { showToast } = useToast();
  const router = useRouter();
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [wh, setWh] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const qtyRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQty('');
    setVq({});
    setCost('');
    setErr(null);
    const def = warehouses?.find((w) => w.name === 'Markaziy ombor') ?? warehouses?.[0];
    setWh(def?.id ?? '');
    setTimeout(() => qtyRef.current?.focus(), 80);
  }, [open, warehouses]);

  async function submitMulti() {
    const lines = (variants ?? [])
      .map((v) => ({ v, n: Number((vq[v.id] ?? '').replace(',', '.')) }))
      .filter((x) => Number.isFinite(x.n) && x.n > 0);
    if (!lines.length) return setErr(t('quantity_invalid'));
    const c = cost.trim() ? Number(cost.replace(/\s/g, '').replace(',', '.')) : null;
    if (c != null && (!Number.isFinite(c) || c < 0)) return setErr(t('price_invalid'));
    setBusy(true);
    setErr(null);
    let done = 0;
    try {
      for (const { v, n } of lines) {
        await quickReceiveAction({ productId: v.id, warehouseId: wh || undefined, quantity: n, costPrice: c });
        done += n;
      }
      showToast(t('qr_done').replace('{n}', formatNumber(done)), 'success');
      onClose();
      router.refresh();
    } catch (e2) {
      setErr((e2 instanceof Error ? e2.message : t('error_occurred')) + (done ? ` (${formatNumber(done)} ✓)` : ''));
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (multi) return submitMulti();
    const n = Number(qty.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0) return setErr(t('quantity_invalid'));
    const c = cost.trim() ? Number(cost.replace(/\s/g, '').replace(',', '.')) : null;
    if (c != null && (!Number.isFinite(c) || c < 0)) return setErr(t('price_invalid'));
    setBusy(true);
    setErr(null);
    try {
      const r = await quickReceiveAction({ productId, warehouseId: wh || undefined, quantity: n, costPrice: c });
      showToast(t('qr_done').replace('{n}', formatNumber(n)) + (r.costChanged ? ` · ${t('qr_cost_done')}` : ''), 'success');
      onClose();
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : t('error_occurred'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen={open} onClose={onClose} title={t('qr_title')} size="sm">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <p className="line-clamp-2 text-[16px] font-semibold text-ink">{productName}</p>
          <p className="mt-0.5 text-[14px] text-warm-gray">
            {t('qr_current')}: <span className="font-data text-ink">{formatNumber(currentStock)}</span>
          </p>
        </div>
        {multi ? (
          <div>
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_qty')}</span>
            <ul className="divide-y divide-ink/[0.06] overflow-hidden rounded-2xl border border-ink/10">
              {variants!.map((v, i) => (
                <li key={v.id} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-ink">{v.label}</p>
                    <p className="truncate text-[12px] text-warm-gray">
                      {v.sku} · {t('qr_current')}: <span className="font-data">{formatNumber(v.stock)}</span>
                    </p>
                  </div>
                  <input
                    ref={i === 0 ? qtyRef : undefined}
                    value={vq[v.id] ?? ''}
                    onChange={(e) => setVq((m) => ({ ...m, [v.id]: e.target.value }))}
                    inputMode="decimal"
                    type="text"
                    placeholder="0"
                    aria-label={v.label}
                    className="h-11 w-24 shrink-0 rounded-xl border border-ink/10 bg-surface px-3 text-right text-[17px] font-data outline-none focus:border-rose"
                  />
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-right text-[13px] text-warm-gray">
              Jami: <span className="font-data font-semibold text-ink">
                {formatNumber(Object.values(vq).reduce((a, x) => a + (Number(String(x).replace(',', '.')) || 0), 0))}
              </span>
            </p>
          </div>
        ) : (
        <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_qty')}</span>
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
        )}
        {showCost && (
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_cost')}</span>
            <input
              value={cost}
              onChange={(e) => setCost(e.target.value)}
              inputMode="decimal"
              type="text"
              placeholder={formatNumber(currentCost)}
              className={INPUT}
            />
            <span className="mt-1 block text-[12.5px] text-warm-gray">{t('qr_cost_hint')}</span>
          </label>
        )}
        {warehouses && warehouses.length > 1 && (
          <label className="block">
            <span className="mb-1.5 block text-[14px] font-medium text-ink">{t('qr_warehouse')}</span>
            <select value={wh} onChange={(e) => setWh(e.target.value)} className={INPUT}>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {err && <p className="rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">{err}</p>}
        <Button type="submit" className="h-12 w-full text-[16px]" disabled={busy}>
          {busy ? t('receiving') : t('qr_title')}
        </Button>
      </form>
    </Modal>
  );
}
