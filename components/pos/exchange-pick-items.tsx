'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronLeft, ImageOff, Minus, Plus } from 'lucide-react';
import { formatNumber } from '@/lib/utils/format';
import { writeExchange, type ExchangeLine } from '@/lib/pos/exchange-store';

type Sale = {
  id: string;
  orderNumber: string;
  status: string;
  total: number;
  createdAt: string;
  items: {
    orderItemId: string;
    productId: string;
    parentId: string | null;
    name: string;
    sku: string | null;
    barcode: string | null;
    price: number;
    sold: number;
    available: number;
  }[];
};

/** Sotuvdan qaytariladigan / almashtiriladigan mahsulotlarni belgilash → kassaga o'tish. */
export function ExchangePickItems({ sale, images }: { sale: Sale; images: Record<string, string> }) {
  const router = useRouter();
  const [qty, setQty] = useState<Record<string, number>>(() => {
    const open = sale.items.filter((i) => i.available > 0);
    return open.length === 1 ? { [open[0].orderItemId]: 1 } : {};
  });
  const picked = sale.items.filter((i) => (qty[i.orderItemId] ?? 0) > 0);

  function setItem(id: string, v: number, max: number) {
    setQty((m) => ({ ...m, [id]: Math.max(0, Math.min(max, v)) }));
  }

  function go() {
    const items: ExchangeLine[] = picked.map((i) => ({
      orderItemId: i.orderItemId,
      productId: i.productId,
      parentId: i.parentId,
      name: i.name,
      price: i.price,
      quantity: qty[i.orderItemId],
      max: i.available,
      sku: i.sku,
      barcode: i.barcode,
    }));
    writeExchange({ orderId: sale.id, orderNumber: sale.orderNumber, items });
    router.push('/pos');
  }

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-48">
      <style>{'@media (max-width: 767px) { [data-topbar] { display: none; } }'}</style>
      <div data-own-header className="rounded-b-[24px] bg-surface px-2 pb-3" style={{ paddingTop: 'max(env(safe-area-inset-top), 0.5rem)' }}>
        <div className="relative flex min-h-14 items-center justify-center">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? router.back() : router.push('/pos/exchange'))}
            className="absolute left-0 flex h-12 w-12 items-center justify-center text-rose"
            aria-label="back"
          >
            <ChevronLeft size={32} />
          </button>
          <div className="text-center">
            <p className="font-data text-[18px] font-semibold text-ink">Sotuv #{sale.orderNumber}</p>
            <p className="font-data text-[15px] font-semibold text-rose">{formatNumber(sale.total)} UZS</p>
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-[28px] bg-surface">
        <p className="border-b border-ink/[0.06] px-5 py-5 text-[24px] font-bold text-ink">Savatcha</p>
        <ul className="divide-y divide-ink/[0.06]">
          {sale.items.map((i) => {
            const q = qty[i.orderItemId] ?? 0;
            const on = q > 0;
            const done = i.available <= 0;
            const img = images[i.productId];
            return (
              <li key={i.orderItemId} className={`flex items-center gap-3 px-4 py-4 ${done ? 'opacity-45' : ''}`}>
                <button
                  type="button"
                  disabled={done}
                  onClick={() => setItem(i.orderItemId, on ? 0 : 1, i.available)}
                  aria-label="select"
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${on ? 'bg-rose text-white' : 'border-2 border-ink/25'}`}
                >
                  {on && <Check size={18} strokeWidth={3} />}
                </button>
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-ink/10 bg-white">
                  {img ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-warm-gray">
                      <ImageOff size={16} />
                    </div>
                  )}
                </div>
                <button type="button" disabled={done} onClick={() => setItem(i.orderItemId, on ? 0 : 1, i.available)} className="min-w-0 flex-1 text-left">
                  <p className="line-clamp-2 text-[16px] font-semibold leading-snug text-ink">{i.name}</p>
                  <p className="font-data text-[15px] font-semibold text-rose">{formatNumber(i.price)} UZS</p>
                  <p className="truncate font-data text-[13px] text-warm-gray">
                    {done ? 'Hammasi qaytarilgan' : [i.sku, i.barcode].filter(Boolean).join(' / ')}
                  </p>
                </button>
                {on && i.available > 1 ? (
                  <div className="flex shrink-0 items-center rounded-2xl bg-rose/[0.08]">
                    <button type="button" onClick={() => setItem(i.orderItemId, q - 1, i.available)} className="flex h-11 w-9 items-center justify-center text-ink/70">
                      <Minus size={17} />
                    </button>
                    <span className="min-w-[2ch] text-center font-data text-[16px] font-semibold">{q}</span>
                    <button
                      type="button"
                      onClick={() => setItem(i.orderItemId, q + 1, i.available)}
                      disabled={q >= i.available}
                      className="flex h-11 w-9 items-center justify-center text-rose disabled:opacity-30"
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                ) : (
                  <span className="flex h-14 min-w-[64px] shrink-0 items-center justify-center rounded-2xl border-2 border-dashed border-ink/15 px-2 text-[15px] text-ink/70">
                    {formatNumber(on ? q : i.available)} ta
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <div
        className="fixed inset-x-0 z-30 rounded-t-[28px] bg-surface px-4 pb-3 pt-4 shadow-[0_-6px_24px_rgba(0,0,0,0.05)]"
        style={{ bottom: 'calc(68px + max(env(safe-area-inset-bottom), 30px))' }}
      >
        <button
          type="button"
          onClick={go}
          disabled={picked.length === 0 || sale.status !== 'completed'}
          className="flex h-[60px] w-full items-center justify-center rounded-full bg-rose text-[17px] font-semibold text-white active:scale-[0.98] disabled:opacity-45"
        >
          {picked.length === 0 ? 'Mahsulotni belgilang' : 'Qaytarib olishlar / Almashtirishlar'}
        </button>
      </div>
    </div>
  );
}
