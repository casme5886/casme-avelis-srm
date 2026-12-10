'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Phone, Store, Truck, X } from 'lucide-react';
import { changeShopOrderAction } from '@/lib/actions/shop-orders';
import { useToast } from '@/lib/hooks/use-toast';

type Item = { id: string; name: string; price: number; qty: number; image: string | null };
type Order = {
  id: string;
  number: number;
  customer_name: string | null;
  phone: string | null;
  items: Item[];
  subtotal: number;
  delivery_fee: number;
  total: number;
  method: 'pickup' | 'delivery';
  address: string | null;
  comment: string | null;
  status: 'new' | 'accepted' | 'ready' | 'shipped' | 'done' | 'cancelled';
  cancel_reason: string | null;
  handled_by: string | null;
  receipt_url: string | null;
  created_at: string;
};

const fmt = (n: number) => Math.round(Number(n)).toLocaleString('ru-RU').replace(/ /g, ' ');
const LABEL: Record<Order['status'], [string, string]> = {
  new: ["To'lov tekshiruvi", 'bg-amber/15 text-amber'],
  accepted: ['Qabul qilindi', 'bg-rose/10 text-rose'],
  ready: ['Tayyor', 'bg-rose/10 text-rose'],
  shipped: ["Yo'lda", 'bg-rose/10 text-rose'],
  done: ['Topshirildi', 'bg-sage/15 text-sage'],
  cancelled: ['Bekor qilindi', 'bg-danger/10 text-danger'],
};
const TABS = [
  ['open', 'Faol'],
  ['done', 'Topshirilgan'],
  ['cancelled', 'Bekor'],
] as const;

export function BotOrdersList({ orders }: { orders: Order[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('open');
  const [busy, setBusy] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);

  const list = useMemo(
    () => orders.filter((o) => (tab === 'open' ? !['done', 'cancelled'].includes(o.status) : o.status === tab)),
    [orders, tab]
  );
  const count = (k: string) => orders.filter((o) => (k === 'open' ? !['done', 'cancelled'].includes(o.status) : o.status === k)).length;

  async function act(o: Order, action: 'accept' | 'cancel' | 'ready' | 'shipped' | 'done') {
    let reason: string | undefined;
    if (action === 'cancel') {
      const r = window.prompt('Bekor qilish sababi (mijozga yuboriladi):', '');
      if (r === null) return;
      reason = r;
    }
    setBusy(o.id);
    const r = await changeShopOrderAction(o.id, action, reason).catch((e: Error) => ({ error: e.message }));
    setBusy(null);
    if ('error' in r && r.error) return showToast(r.error, 'error');
    showToast('Saqlandi', 'success');
    router.refresh();
  }

  return (
    <div className="space-y-3 pb-6">
      <div data-own-header className="space-y-3 rounded-b-3xl bg-surface px-4 pb-3 pt-3 shadow-sm sm:rounded-3xl">
        <p className="text-[22px] font-bold text-ink">Telegram buyurtmalar</p>
        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-ink/[0.06] p-1">
          {TABS.map(([k, l]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-10 rounded-xl text-[14px] font-semibold ${tab === k ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
            >
              {l} <span className="text-[12px] opacity-70">{count(k)}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3 px-3 sm:px-0">
        {list.length === 0 && <p className="rounded-3xl bg-surface p-8 text-center text-[15px] text-warm-gray">Buyurtma yo&apos;q</p>}
        {list.map((o) => {
          const [lbl, cls] = LABEL[o.status];
          const digits = (o.phone ?? '').replace(/\D/g, '');
          return (
            <div key={o.id} className={`space-y-3 rounded-3xl bg-surface p-4 ${busy === o.id ? 'pointer-events-none opacity-60' : ''}`}>
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[17px] font-bold text-ink">#{o.number} · {o.customer_name || 'Mijoz'}</p>
                  <p className="text-[13px] text-warm-gray">
                    {new Date(o.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    {o.handled_by ? ` · ${o.handled_by}` : ''}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[12px] font-semibold ${cls}`}>{lbl}</span>
              </div>

              <div className="flex flex-wrap gap-2 text-[14px]">
                {digits && (
                  <a href={`tel:+${digits}`} className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 font-data text-rose">
                    <Phone size={15} /> {o.phone}
                  </a>
                )}
                <span className="flex items-center gap-1.5 rounded-xl bg-ink/[0.05] px-3 py-2 text-ink">
                  {o.method === 'delivery' ? <Truck size={15} /> : <Store size={15} />}
                  {o.method === 'delivery' ? 'Yetkazish' : 'Olib ketadi'}
                </span>
              </div>
              {o.address && <p className="text-[14px] text-ink">📍 {o.address}</p>}

              <div className="space-y-1 rounded-2xl bg-ink/[0.03] p-3">
                {o.items.map((i) => (
                  <div key={i.id} className="flex gap-2 text-[14px]">
                    <span className="min-w-0 flex-1 text-ink">{i.name} <span className="text-warm-gray">× {i.qty}</span></span>
                    <span className="shrink-0 font-data text-ink">{fmt(i.price * i.qty)}</span>
                  </div>
                ))}
                {o.delivery_fee > 0 && (
                  <div className="flex gap-2 text-[14px] text-warm-gray">
                    <span className="flex-1">Yetkazish</span>
                    <span className="font-data">{fmt(o.delivery_fee)}</span>
                  </div>
                )}
                <div className="flex gap-2 border-t border-ink/[0.06] pt-1.5 text-[15px] font-bold text-ink">
                  <span className="flex-1">Jami (kartaga)</span>
                  <span className="font-data">{fmt(o.total)} so&apos;m</span>
                </div>
              </div>
              {o.comment && <p className="text-[14px] text-warm-gray">💬 {o.comment}</p>}
              {o.status === 'cancelled' && o.cancel_reason && <p className="text-[14px] text-danger">Sabab: {o.cancel_reason}</p>}

              <div className="flex flex-wrap gap-2">
                {o.receipt_url && (
                  <button type="button" onClick={() => setPhoto(o.receipt_url)} className="h-11 rounded-xl bg-ink/[0.06] px-4 text-[14px] font-semibold text-ink">
                    🧾 Chek
                  </button>
                )}
                {o.status === 'new' && (
                  <button type="button" onClick={() => act(o, 'accept')} className="h-11 flex-1 rounded-xl bg-rose px-4 text-[14px] font-semibold text-white">
                    ✅ Qabul qilish
                  </button>
                )}
                {o.status === 'accepted' && (
                  <button
                    type="button"
                    onClick={() => act(o, o.method === 'delivery' ? 'shipped' : 'ready')}
                    className="h-11 flex-1 rounded-xl bg-rose px-4 text-[14px] font-semibold text-white"
                  >
                    {o.method === 'delivery' ? "🚚 Yo'lga chiqdi" : '📦 Tayyor'}
                  </button>
                )}
                {(o.status === 'ready' || o.status === 'shipped') && (
                  <button type="button" onClick={() => act(o, 'done')} className="h-11 flex-1 rounded-xl bg-rose px-4 text-[14px] font-semibold text-white">
                    ✅ Topshirildi
                  </button>
                )}
                {!['done', 'cancelled'].includes(o.status) && (
                  <button type="button" onClick={() => act(o, 'cancel')} className="h-11 rounded-xl bg-danger/10 px-4 text-[14px] font-semibold text-danger">
                    Bekor qilish
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {photo && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="Chek" className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
          <button type="button" aria-label="Yopish" className="absolute right-4 top-4 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white">
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}
