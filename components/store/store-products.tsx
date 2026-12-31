'use client';

import { useEffect, useMemo, useState } from 'react';
import { ImageOff, Loader2, Minus, Plus, Send, ShoppingBag, Trash2, X } from 'lucide-react';
import { startStoreCheckoutAction } from '@/lib/actions/store-cart';
import type { PublicProduct } from '@/lib/store-page/public';

type Line = { p: PublicProduct; qty: number };

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU');
const sellable = (p: PublicProduct) => p.price > 0 && !p.offline && p.qty > 0;

/** Ommaviy do'kon sahifasi: mahsulotlar, savat va Telegram bot orqali rasmiylashtirish. */
export function StoreProducts({ slug, products, canOrder }: { slug: string; products: PublicProduct[]; canOrder: boolean }) {
  const key = `merko-webcart:${slug}`;
  const [cart, setCart] = useState<Line[]>([]);
  const [open, setOpen] = useState(false);
  const [photo, setPhoto] = useState<PublicProduct | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) ?? '[]');
      if (Array.isArray(raw)) setCart(raw.filter((l) => l?.p?.id && l.qty > 0));
    } catch {}
  }, [key]);
  useEffect(() => {
    try {
      if (cart.length) localStorage.setItem(key, JSON.stringify(cart));
      else localStorage.removeItem(key);
    } catch {}
  }, [cart, key]);

  const count = cart.reduce((a, l) => a + l.qty, 0);
  const sum = cart.reduce((a, l) => a + l.p.price * l.qty, 0);
  const qtyOf = useMemo(() => new Map(cart.map((l) => [l.p.id, l.qty])), [cart]);

  function setQty(p: PublicProduct, q: number) {
    setErr(null);
    setCart((c) => {
      const max = Math.max(1, Math.floor(p.qty || 999));
      const v = Math.max(0, Math.min(max, q));
      const has = c.some((l) => l.p.id === p.id);
      if (!v) return c.filter((l) => l.p.id !== p.id);
      return has ? c.map((l) => (l.p.id === p.id ? { ...l, qty: v } : l)) : [...c, { p, qty: v }];
    });
  }

  async function checkout() {
    setBusy(true);
    setErr(null);
    const r = await startStoreCheckoutAction(slug, cart).catch(() => ({ error: 'Internet bilan muammo — qayta urinib ko‘ring' }));
    setBusy(false);
    if ('error' in r) return setErr(r.error);
    window.location.href = r.url;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {products.map((p) => {
          const q = qtyOf.get(p.id) ?? 0;
          const can = canOrder && sellable(p);
          return (
            <div key={p.id} className="flex flex-col overflow-hidden rounded-[22px] bg-white shadow-[0_2px_12px_rgba(71,69,219,0.06)]">
              <button type="button" onClick={() => p.image && setPhoto(p)} className="relative aspect-square w-full bg-slate-100">
                {p.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.image} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-slate-300">
                    <ImageOff size={26} />
                  </span>
                )}
                {p.brand && (
                  <span className="absolute left-2 top-2 max-w-[80%] truncate rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-700 backdrop-blur">
                    {p.brand}
                  </span>
                )}
              </button>
              <div className="flex flex-1 flex-col p-3">
                <p className="line-clamp-2 min-h-[2.5rem] text-[14px] font-medium leading-snug">{p.name}</p>
                {p.price > 0 ? (
                  <p className="mt-1 text-[17px] font-bold text-[#4745DB]">{fmt(p.price)} so&apos;m</p>
                ) : (
                  <p className="mt-1 text-[14px] font-semibold text-[#6B6B70]">Narxi do&apos;konda</p>
                )}
                <div className="mt-auto pt-2.5">
                  {can ? (
                    q > 0 ? (
                      <div className="flex h-10 items-center justify-between rounded-full bg-[#4745DB]/[0.08]">
                        <button type="button" onClick={() => setQty(p, q - 1)} aria-label="−" className="flex h-10 w-10 items-center justify-center text-[#4745DB]">
                          <Minus size={18} />
                        </button>
                        <span className="text-[16px] font-bold tabular-nums">{q}</span>
                        <button
                          type="button"
                          onClick={() => setQty(p, q + 1)}
                          disabled={q >= p.qty}
                          aria-label="+"
                          className="flex h-10 w-10 items-center justify-center text-[#4745DB] disabled:opacity-30"
                        >
                          <Plus size={18} />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setQty(p, 1)}
                        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-[#4745DB] text-[14px] font-semibold text-white active:scale-[0.97]"
                      >
                        <Plus size={16} /> Savatga
                      </button>
                    )
                  ) : (
                    <p className="text-[12px] text-[#6B6B70]">🏪 Faqat do&apos;konda sotiladi</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pastki savat paneli */}
      {count > 0 && !open && (
        <div className="fixed inset-x-0 bottom-0 z-40 px-4" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}>
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="mx-auto flex h-16 w-full max-w-2xl items-center gap-3 rounded-[22px] bg-[#4745DB] px-4 text-white shadow-[0_12px_30px_rgba(71,69,219,0.45)] active:scale-[0.99]"
          >
            <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-white/15">
              <ShoppingBag size={20} />
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-bold text-[#4745DB]">{count}</span>
            </span>
            <span className="flex-1 text-left">
              <span className="block text-[12px] text-white/75">Savat</span>
              <span className="block text-[17px] font-bold">{fmt(sum)} so&apos;m</span>
            </span>
            <span className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold text-[#4745DB]">Rasmiylashtirish</span>
          </button>
        </div>
      )}

      {/* Savat oynasi */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" onClick={() => setOpen(false)}>
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-[28px] bg-[#F6F5FF] px-4 pt-3"
            style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15" />
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[22px] font-bold">Savat · {count} ta</p>
              <button type="button" onClick={() => setOpen(false)} aria-label="Yopish" className="flex h-9 w-9 items-center justify-center rounded-full bg-black/[0.06]">
                <X size={18} />
              </button>
            </div>
            <ul className="space-y-2">
              {cart.map((l) => (
                <li key={l.p.id} className="flex items-center gap-3 rounded-2xl bg-white p-2.5 shadow-sm">
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {l.p.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={l.p.image} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-slate-300">
                        <ImageOff size={18} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 block text-[14px] font-medium leading-snug">{l.p.name}</span>
                    <span className="block text-[15px] font-bold text-[#4745DB]">{fmt(l.p.price * l.qty)} so&apos;m</span>
                  </span>
                  <span className="flex shrink-0 items-center rounded-full bg-[#4745DB]/[0.08]">
                    <button type="button" onClick={() => setQty(l.p, l.qty - 1)} aria-label="−" className="flex h-9 w-9 items-center justify-center text-[#4745DB]">
                      {l.qty === 1 ? <Trash2 size={16} /> : <Minus size={16} />}
                    </button>
                    <span className="min-w-[1.5rem] text-center text-[15px] font-bold tabular-nums">{l.qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty(l.p, l.qty + 1)}
                      disabled={l.qty >= l.p.qty}
                      aria-label="+"
                      className="flex h-9 w-9 items-center justify-center text-[#4745DB] disabled:opacity-30"
                    >
                      <Plus size={16} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-[17px] font-bold">
                <span>Jami</span>
                <span>{fmt(sum)} so&apos;m</span>
              </div>
              <p className="mt-1 text-[13px] leading-snug text-slate-500">
                Yetkazib berish yoki olib ketish, to&apos;lov usuli va manzil keyingi qadamda — Telegram botda tanlanadi.
              </p>
            </div>

            {err && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">{err}</p>}

            <button
              type="button"
              onClick={checkout}
              disabled={busy || !count}
              className="mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#229ED9] text-[17px] font-semibold text-white shadow-[0_10px_24px_rgba(34,158,217,0.35)] active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
              Telegram orqali rasmiylashtirish
            </button>
            <button type="button" onClick={() => setCart([])} className="mt-2 h-11 w-full text-[14px] font-medium text-slate-500">
              Savatni tozalash
            </button>
          </div>
        </div>
      )}

      {/* Rasmni kattalashtirish */}
      {photo?.image && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4" onClick={() => setPhoto(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.image} alt={photo.name} className="max-h-[85vh] max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </>
  );
}
