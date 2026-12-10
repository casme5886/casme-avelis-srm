'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Camera, Check, ChevronLeft, Copy, ImageOff, Minus, Plus, Store, Trash2, Truck, X } from 'lucide-react';
import { tgMyShopOrdersAction, tgPlaceShopOrderAction, type PublicProduct } from '@/lib/actions/telegram-webapp';

export type ShopCfg = { pickup: boolean; delivery: boolean; fee: number; note: string | null; card: string; cardName: string | null };
export type CartLine = { p: PublicProduct; qty: number };

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

/** Chek suratini kichraytirish (eng uzun tomoni 1400 px, JPEG). */
function shrink(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => {
      const im = new Image();
      im.onload = () => {
        const k = Math.min(1, 1400 / Math.max(im.width, im.height));
        const c = document.createElement('canvas');
        c.width = Math.round(im.width * k);
        c.height = Math.round(im.height * k);
        c.getContext('2d')!.drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = rej;
      im.src = String(fr.result);
    };
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
}

function Stepper({ qty, max, onChange }: { qty: number; max: number; onChange: (q: number) => void }) {
  return (
    <div className="flex h-10 items-center rounded-full bg-rose/[0.08] text-rose">
      <button type="button" aria-label="Kamaytirish" onClick={() => onChange(qty - 1)} className="flex h-10 w-10 items-center justify-center active:scale-90">
        {qty <= 1 ? <Trash2 size={17} /> : <Minus size={18} />}
      </button>
      <span className="min-w-[28px] text-center font-data text-[16px] font-bold">{qty}</span>
      <button
        type="button"
        aria-label="Ko'paytirish"
        disabled={qty >= max}
        onClick={() => onChange(qty + 1)}
        className="flex h-10 w-10 items-center justify-center active:scale-90 disabled:opacity-30"
      >
        <Plus size={18} />
      </button>
    </div>
  );
}

export function QtyControl({ line, product, onChange }: { line: CartLine | undefined; product: PublicProduct; onChange: (q: number) => void }) {
  if (!line)
    return (
      <button
        type="button"
        onClick={() => onChange(1)}
        className="flex h-10 w-full items-center justify-center gap-1.5 rounded-full bg-rose text-[14px] font-semibold text-white active:scale-95"
      >
        <Plus size={17} /> Savatga
      </button>
    );
  return (
    <div className="flex justify-center">
      <Stepper qty={line.qty} max={Math.floor(product.qty)} onChange={onChange} />
    </div>
  );
}

export function ShopCheckout({
  slug,
  storeName,
  cfg,
  cart,
  setQty,
  clear,
  initData,
  onClose,
}: {
  slug: string;
  storeName: string;
  cfg: ShopCfg;
  cart: CartLine[];
  setQty: (id: string, q: number) => void;
  clear: () => void;
  initData: () => string;
  onClose: () => void;
}) {
  const [step, setStep] = useState<'cart' | 'pay' | 'done'>('cart');
  const [method, setMethod] = useState<'pickup' | 'delivery'>(cfg.pickup ? 'pickup' : 'delivery');
  const [address, setAddress] = useState(() => {
    try {
      return localStorage.getItem('merko-addr') ?? '';
    } catch {
      return '';
    }
  });
  const [comment, setComment] = useState('');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [number, setNumber] = useState<number | null>(null);

  const subtotal = cart.reduce((s, l) => s + l.p.price * l.qty, 0);
  const fee = method === 'delivery' ? cfg.fee : 0;
  const total = subtotal + fee;
  const count = cart.reduce((s, l) => s + l.qty, 0);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  useEffect(() => {
    if (step === 'cart' && cart.length === 0) onClose();
  }, [cart.length, step, onClose]);

  function copy(text: string, key: string) {
    void navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(null), 1500);
  }

  async function submit() {
    if (!receipt) return setErr("Chek suratini yuklang");
    setErr('');
    setSending(true);
    const r = await tgPlaceShopOrderAction(initData(), slug, {
      items: cart.map((l) => ({ id: l.p.id, qty: l.qty })),
      method,
      address,
      comment,
      receipt,
    }).catch(() => ({ error: "Internet bilan muammo — qayta urinib ko'ring" }));
    setSending(false);
    if ('error' in r) return setErr(r.error);
    try {
      if (method === 'delivery') localStorage.setItem('merko-addr', address);
    } catch {}
    setNumber(r.number);
    setStep('done');
    clear();
  }

  const canNext = cart.length > 0 && (method === 'pickup' || address.trim().length >= 5);

  return createPortal(
    <div className="fixed inset-0 z-[90] flex flex-col bg-porcelain">
      <div className="flex items-center gap-2 bg-surface px-2 py-2 shadow-sm">
        <button
          type="button"
          aria-label="Orqaga"
          onClick={() => (step === 'pay' ? setStep('cart') : onClose())}
          className="flex h-11 w-11 items-center justify-center rounded-full text-rose"
        >
          {step === 'pay' ? <ChevronLeft size={24} /> : <X size={22} />}
        </button>
        <p className="flex-1 truncate text-[18px] font-bold text-ink">{step === 'cart' ? 'Savat' : step === 'pay' ? "To'lov" : storeName}</p>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-32 pt-4">
        <div className="mx-auto max-w-md space-y-3">
          {step === 'cart' && (
            <>
              <div className="overflow-hidden rounded-[22px] bg-surface">
                {cart.map((l, i) => (
                  <div key={l.p.id} className={`flex items-center gap-3 p-3 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-ink/[0.04] text-warm-gray">
                      {l.p.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={l.p.image} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <ImageOff size={20} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">{l.p.name}</p>
                      <p className="text-[15px] font-bold text-ink">{fmt(l.p.price * l.qty)} so&apos;m</p>
                    </div>
                    <Stepper qty={l.qty} max={Math.floor(l.p.qty)} onChange={(q) => setQty(l.p.id, q)} />
                  </div>
                ))}
              </div>

              <p className="px-1 pt-1 text-[13px] font-semibold text-warm-gray">Qanday olasiz?</p>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['pickup', "Olib ketaman", Store, cfg.pickup],
                    ['delivery', 'Yetkazib bering', Truck, cfg.delivery],
                  ] as const
                )
                  .filter((x) => x[3])
                  .map(([k, label, Icon]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setMethod(k)}
                      className={`flex flex-col items-start gap-1 rounded-2xl border-2 bg-surface p-3 text-left ${method === k ? 'border-rose' : 'border-transparent'}`}
                    >
                      <Icon size={22} className="text-rose" />
                      <span className="text-[15px] font-semibold text-ink">{label}</span>
                      <span className="text-[12px] text-warm-gray">
                        {k === 'pickup' ? 'Bepul' : cfg.fee ? `${fmt(cfg.fee)} so'm` : 'Bepul'}
                      </span>
                    </button>
                  ))}
              </div>
              {method === 'delivery' && (
                <>
                  {cfg.note && <p className="px-1 text-[13px] text-warm-gray">{cfg.note}</p>}
                  <textarea
                    value={address}
                    onChange={(e) => setAddress(e.target.value.slice(0, 300))}
                    rows={2}
                    placeholder="Manzil: tuman, ko'cha, uy, xonadon, mo'ljal"
                    className="w-full resize-none rounded-2xl bg-surface p-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
                  />
                </>
              )}
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value.slice(0, 500))}
                placeholder="Izoh (ixtiyoriy)"
                className="h-14 w-full rounded-2xl bg-surface px-4 text-[16px] text-ink outline-none placeholder:text-warm-gray focus:ring-2 focus:ring-rose/30"
              />

              <div className="space-y-1.5 rounded-[22px] bg-surface p-4 text-[15px]">
                <div className="flex justify-between text-ink">
                  <span>Mahsulotlar ({count} ta)</span>
                  <span className="font-data">{fmt(subtotal)}</span>
                </div>
                {method === 'delivery' && (
                  <div className="flex justify-between text-ink">
                    <span>Yetkazish</span>
                    <span className="font-data">{fee ? fmt(fee) : 'Bepul'}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-ink/[0.06] pt-2 text-[17px] font-bold text-ink">
                  <span>Jami</span>
                  <span className="font-data">{fmt(total)} so&apos;m</span>
                </div>
              </div>
            </>
          )}

          {step === 'pay' && (
            <>
              <div className="space-y-3 rounded-[22px] bg-surface p-4">
                <p className="text-[15px] text-ink">
                  1. <b>{fmt(total)} so&apos;m</b> ni quyidagi kartaga o&apos;tkazing (Click, Payme yoki bank ilovasi orqali).
                </p>
                <button
                  type="button"
                  onClick={() => copy(cfg.card.replace(/\s/g, ''), 'card')}
                  className="flex w-full items-center gap-3 rounded-2xl bg-rose/[0.08] p-4 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-data text-[20px] font-bold tracking-wider text-ink">{cfg.card}</span>
                    {cfg.cardName && <span className="block text-[13px] text-warm-gray">{cfg.cardName}</span>}
                  </span>
                  <span className="flex items-center gap-1 text-[13px] font-semibold text-rose">
                    {copied === 'card' ? <Check size={16} /> : <Copy size={16} />}
                    {copied === 'card' ? 'Nusxalandi' : 'Nusxa'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => copy(String(Math.round(total)), 'sum')}
                  className="flex w-full items-center justify-between rounded-2xl bg-ink/[0.04] px-4 py-3 text-left"
                >
                  <span className="text-[14px] text-warm-gray">Summa</span>
                  <span className="flex items-center gap-2 font-data text-[17px] font-bold text-ink">
                    {fmt(total)} so&apos;m {copied === 'sum' ? <Check size={16} className="text-rose" /> : <Copy size={16} className="text-rose" />}
                  </span>
                </button>
                <p className="text-[15px] text-ink">2. To&apos;lov chekining skrinshotini yuklang.</p>
                <label className="flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-ink/[0.06] text-[15px] font-semibold text-ink">
                  <Camera size={20} /> {receipt ? 'Boshqa surat tanlash' : 'Chek suratini tanlash'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) shrink(f).then(setReceipt).catch(() => setErr("Suratni o'qib bo'lmadi"));
                      e.target.value = '';
                    }}
                  />
                </label>
                {receipt && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={receipt} alt="Chek" className="max-h-80 w-full rounded-2xl object-contain ring-1 ring-ink/[0.06]" />
                )}
              </div>
              <p className="px-1 text-[13px] leading-snug text-warm-gray">
                Do&apos;kon to&apos;lovni tekshirib buyurtmani tasdiqlaydi. Holati shu botga xabar bo&apos;lib keladi.
              </p>
            </>
          )}

          {step === 'done' && (
            <div className="flex flex-col items-center rounded-[26px] bg-surface px-6 py-10 text-center">
              <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose text-white">
                <Check size={32} />
              </span>
              <p className="text-[22px] font-bold text-ink">Buyurtma #{number} yuborildi</p>
              <p className="mt-2 text-[15px] leading-snug text-warm-gray">
                {storeName} to&apos;lovni tekshirib tasdiqlaydi. Holati haqida botga xabar keladi.
              </p>
            </div>
          )}

          {err && <p className="rounded-2xl bg-danger/[0.08] p-3 text-center text-[14px] text-danger">{err}</p>}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 bg-surface/95 px-4 pt-3 backdrop-blur" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}>
        <div className="mx-auto max-w-md">
          {step === 'cart' && (
            <button
              type="button"
              disabled={!canNext}
              onClick={() => {
                setErr('');
                setStep('pay');
              }}
              className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              To&apos;lovga o&apos;tish · {fmt(total)} so&apos;m
            </button>
          )}
          {step === 'pay' && (
            <button
              type="button"
              disabled={!receipt || sending}
              onClick={submit}
              className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              {sending ? 'Yuborilmoqda…' : 'Buyurtma berish'}
            </button>
          )}
          {step === 'done' && (
            <button type="button" onClick={onClose} className="h-14 w-full rounded-2xl bg-rose text-[16px] font-semibold text-white">
              Tayyor
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Mijoz kabineti: bot orqali berilgan buyurtmalar (bo'lmasa — hech narsa ko'rinmaydi). */
export function MyShopOrders({ initData }: { initData: () => string }) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof tgMyShopOrdersAction>> | null>(null);
  useEffect(() => {
    tgMyShopOrdersAction(initData()).then(setRows).catch(() => setRows([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!rows?.length) return null;
  return (
    <div className="overflow-hidden rounded-[24px] bg-surface">
      <p className="px-4 pb-1 pt-3.5 text-[13px] font-semibold text-warm-gray">Buyurtmalarim</p>
      {rows.map((o, i) => (
        <div key={o.id} className={`flex items-center gap-3 px-4 py-3 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose/[0.08] text-rose">
            {o.method === 'delivery' ? <Truck size={18} /> : <Store size={18} />}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] font-semibold text-ink">
              #{o.number} · {o.store}
            </span>
            <span className="block truncate text-[13px] text-warm-gray">{o.label}</span>
          </span>
          <span className="shrink-0 text-right">
            <span className="block font-data text-[15px] font-bold text-ink">{fmt(o.total)}</span>
            <span className="block text-[12px] text-warm-gray">{o.count} ta</span>
          </span>
        </div>
      ))}
    </div>
  );
}
