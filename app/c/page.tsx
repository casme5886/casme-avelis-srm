'use client';

import { useEffect, useMemo, useState } from 'react';
import Script from 'next/script';
import { Gift, Wallet, Receipt, ChevronRight, Store, X, Stamp } from 'lucide-react';
import { tgCustomerPortalAction, tgCustomerReceiptAction } from '@/lib/actions/telegram-webapp';
import { RegisterForm } from '@/components/tg/register-form';
import { MerkoLogo } from '@/components/brand/merko-logo';
import { StoresTab } from '@/components/tg/stores-tab';

type Data = Awaited<ReturnType<typeof tgCustomerPortalAction>>;
type ReceiptData = NonNullable<Awaited<ReturnType<typeof tgCustomerReceiptAction>>>;
const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');
const fmtDate = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-[28px] bg-porcelain px-4 pb-8 pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink/15" />
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[20px] font-bold text-ink">{title}</p>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06]">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** Mijoz kabineti — Telegram Mini App (barcha Merko do'konlari bo'yicha). */
export default function CustomerPortal() {
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [sheet, setSheet] = useState<'bonus' | 'debt' | null>(null);
  const [receipt, setReceipt] = useState<ReceiptData | 'loading' | null>(null);
  const [tab, setTab] = useState<'me' | 'stores'>('me');

  const initData = () => ((window as any).Telegram?.WebApp?.initData as string) ?? '';

  // Telegram iOS'da klaviaturada "Tayyor" tugmasi yo'q: maydondan tashqariga
  // tegilganda yoki sahifa varaqlanganda klaviatura yopiladi.
  useEffect(() => {
    const isField = (el: EventTarget | null) => el instanceof HTMLElement && !!el.closest('input, textarea, select, [contenteditable="true"]');
    const blur = () => {
      const a = document.activeElement as HTMLElement | null;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) a.blur();
    };
    const onTouchStart = (e: TouchEvent) => {
      if (!isField(e.target)) blur();
    };
    let startY = 0;
    const onStart = (e: TouchEvent) => (startY = e.touches[0]?.clientY ?? 0);
    const onMove = (e: TouchEvent) => {
      if (Math.abs((e.touches[0]?.clientY ?? 0) - startY) > 12 && !isField(e.target)) blur();
    };
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchstart', onStart, { passive: true });
    document.addEventListener('touchmove', onMove, { passive: true });
    return () => {
      document.removeEventListener('touchstart', onTouchStart);
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const wa = (window as any).Telegram?.WebApp;
    wa?.ready();
    wa?.expand();
    tgCustomerPortalAction(initData()).then(setData);
  }, [loaded]);

  const stores = useMemo(() => data?.stores ?? [], [data]);
  const needsReg = !!data?.reg && data.reg.step !== 'done' && !('error' in data && data.error);
  const totalBonus = stores.reduce((s, c) => s + c.bonus, 0);
  const totalDebt = stores.reduce((s, c) => s + c.debt, 0);
  const orders = useMemo(
    () => stores.flatMap((c) => c.orders.map((o) => ({ ...o, store: c.storeName }))).sort((a, b) => b.date.localeCompare(a.date)),
    [stores]
  );

  const loyaltyCards = useMemo(() => stores.flatMap((c) => (c.loyalty ?? []).map((k) => ({ ...k, store: c.storeName }))), [stores]);

  async function openReceipt(id: string) {
    setReceipt('loading');
    const r = await tgCustomerReceiptAction(initData(), id);
    setReceipt(r ?? null);
  }

  return (
    <div className="min-h-screen bg-porcelain px-4 pb-10 pt-6">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onLoad={() => setLoaded(true)} />
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <MerkoLogo height={30} />
          {data?.name && <span className="text-[15px] text-warm-gray">Salom, {data.name}!</span>}
        </div>

        {needsReg && data?.reg && (
          <RegisterForm
            lang={data.reg.lang}
            phone={data.reg.phone}
            defaultName={(window as any).Telegram?.WebApp?.initDataUnsafe?.user?.first_name ?? ''}
            initData={initData}
            onDone={() => {
              setData(null);
              tgCustomerPortalAction(initData()).then(setData);
            }}
          />
        )}

        {!needsReg && (
        <>
        <div className="grid grid-cols-2 gap-1 rounded-2xl bg-ink/[0.06] p-1">
          {(
            [
              ['me', 'Mening kabinetim'],
              ['stores', "Merko do'konlari"],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-11 rounded-xl text-[15px] font-semibold transition-colors ${tab === k ? 'bg-surface text-rose shadow-sm' : 'text-ink/60'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'stores' && loaded && <StoresTab initData={initData} />}

        {tab === 'me' && (
        <>
        {!data && <p className="pt-20 text-center text-warm-gray">Yuklanmoqda…</p>}
        {data && 'error' in data && data.error && <p className="rounded-2xl bg-danger/[0.08] p-4 text-center text-danger">{data.error}</p>}

        {data?.qr && (
          <div className="rounded-[24px] bg-surface p-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.qr.qr} alt="QR" className="mx-auto h-56 w-56" />
            <p className="mt-2 text-[17px] font-semibold text-ink">{data.qr.name}</p>
            <p className="text-[14px] text-warm-gray">{data.qr.phone}</p>
            <p className="mt-3 text-[14px] leading-snug text-warm-gray">
              Merko tizimidan foydalanuvchi istalgan do'konda kassirga shu QR kodni ko'rsating — sizni bir zumda mijozlar ro'yxatiga qo'shadi.
            </p>
          </div>
        )}

        {data && !('error' in data && data.error) && stores.length === 0 && (
          <div className="rounded-[24px] bg-surface p-6 text-center">
            <p className="text-[17px] font-semibold text-ink">{data.qr ? "Hali birorta do'kon mijozi emassiz" : "Ro'yxatdan o'tilmagan"}</p>
            <p className="mt-1 text-[15px] text-warm-gray">
              {data.qr ? "Xarid qilganda kassirga yuqoridagi QR kodni ko'rsating." : "Botga qayting va /start bosib, ro'yxatdan o'ting."}
            </p>
          </div>
        )}

        {stores.length > 0 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setSheet('bonus')} className="rounded-[22px] bg-rose p-4 text-left text-white active:scale-[0.98]">
                <div className="flex items-center justify-between">
                  <Gift size={22} />
                  <ChevronRight size={18} className="opacity-70" />
                </div>
                <p className="mt-3 text-[13px] opacity-80">Bonus</p>
                <p className="text-[24px] font-bold">{fmt(totalBonus)}</p>
              </button>
              <button type="button" onClick={() => setSheet('debt')} className="rounded-[22px] bg-surface p-4 text-left active:scale-[0.98]">
                <div className="flex items-center justify-between">
                  <Wallet size={22} className={totalDebt > 0 ? 'text-danger' : 'text-sage'} />
                  <ChevronRight size={18} className="text-warm-gray" />
                </div>
                <p className="mt-3 text-[13px] text-warm-gray">Qarz</p>
                <p className={`text-[24px] font-bold ${totalDebt > 0 ? 'text-danger' : 'text-ink'}`}>{fmt(totalDebt)}</p>
              </button>
            </div>

            {loyaltyCards.length > 0 && (
              <div className="space-y-3 rounded-[22px] bg-surface p-4">
                <p className="flex items-center gap-2 text-[16px] font-semibold text-ink">
                  <Stamp size={18} className="text-rose" /> Sodiqlik kartalari
                </p>
                {loyaltyCards.map((k) => {
                  const n = Math.min(k.required, 12);
                  const filled = Math.min(Math.round((k.stamps / k.required) * n), n);
                  return (
                    <div key={k.id} className="rounded-2xl bg-ink/[0.04] p-3.5">
                      <p className="text-[13px] text-warm-gray">{k.store}</p>
                      <p className="text-[16px] font-semibold text-ink">{k.name}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {Array.from({ length: n }).map((_, i) => (
                          <span
                            key={i}
                            className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold ${
                              i < filled ? 'bg-rose text-white' : i === n - 1 ? 'bg-amber/[0.15] text-amber' : 'bg-rose/[0.1] text-rose/60'
                            }`}
                          >
                            {i === n - 1 && i >= filled ? <Gift size={14} /> : i + 1}
                          </span>
                        ))}
                      </div>
                      <p className="mt-2 text-[14px] text-warm-gray">
                        {k.stamps}/{k.required} · sovg'agacha {Math.max(k.required - k.stamps, 0)} ta xarid
                        {k.minAmount > 0 ? ` (${fmt(k.minAmount)} so'mdan)` : ''} →{' '}
                        <b className="text-ink">{[k.rewardBonus > 0 ? `${fmt(k.rewardBonus)} so'm bonus` : '', k.rewardNote ?? ''].filter(Boolean).join(' + ')}</b>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="overflow-hidden rounded-[22px] bg-surface">
              <p className="flex items-center gap-2 border-b border-ink/[0.06] px-4 py-3 text-[16px] font-semibold text-ink">
                <Receipt size={18} className="text-rose" /> Xaridlar
              </p>
              {orders.length === 0 ? (
                <p className="px-4 py-5 text-center text-[15px] text-warm-gray">Hali xarid yo'q</p>
              ) : (
                orders.map((o, i) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => openReceipt(o.id)}
                    className={`flex w-full items-center justify-between px-4 py-3 text-left active:bg-ink/[0.04] ${i ? 'border-t border-ink/[0.06]' : ''}`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] text-ink">{o.store}</p>
                      <p className="text-[13px] text-warm-gray">
                        №{o.number} · {new Date(o.date).toLocaleDateString('ru-RU')}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <p className="text-[16px] font-semibold text-ink">{fmt(o.total)} so'm</p>
                      <ChevronRight size={18} className="text-warm-gray" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </>
        )}
        </>
        )}
        </>
        )}
      </div>

      {sheet && (
        <Sheet title={sheet === 'bonus' ? "Bonuslar do'konlar bo'yicha" : "Qarzlar do'konlar bo'yicha"} onClose={() => setSheet(null)}>
          <div className="overflow-hidden rounded-[22px] bg-surface">
            {stores.map((c, i) => {
              const v = sheet === 'bonus' ? c.bonus : c.debt;
              return (
                <div key={c.customerId} className={`flex items-center justify-between px-4 py-3.5 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
                      <Store size={18} />
                    </span>
                    <p className="truncate text-[16px] text-ink">{c.storeName}</p>
                  </div>
                  <p className={`shrink-0 text-[17px] font-semibold ${sheet === 'debt' && v > 0 ? 'text-danger' : sheet === 'bonus' && v > 0 ? 'text-rose' : 'text-warm-gray'}`}>
                    {fmt(v)} so'm
                  </p>
                </div>
              );
            })}
          </div>
        </Sheet>
      )}

      {receipt && (
        <Sheet title="Chek" onClose={() => setReceipt(null)}>
          {receipt === 'loading' ? (
            <p className="py-10 text-center text-warm-gray">Yuklanmoqda…</p>
          ) : (
            <div className="rounded-[22px] bg-surface p-5">
              <p className="text-center text-[18px] font-bold text-ink">{receipt.store}</p>
              <p className="text-center text-[13px] text-warm-gray">
                №{receipt.number} · {fmtDate(receipt.date)}
              </p>
              <div className="my-4 border-t border-dashed border-ink/20" />
              <div className="space-y-3">
                {receipt.items.map((it, i) => (
                  <div key={i}>
                    <p className="text-[15px] text-ink">{it.name}</p>
                    <div className="flex justify-between text-[14px] text-warm-gray">
                      <span>
                        {it.quantity} × {fmt(it.price)}
                      </span>
                      <span className="font-medium text-ink">{fmt(it.quantity * it.price)}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="my-4 border-t border-dashed border-ink/20" />
              {receipt.discount > 0 && (
                <div className="flex justify-between text-[15px] text-warm-gray">
                  <span>Chegirma</span>
                  <span>−{fmt(receipt.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[18px] font-bold text-ink">
                <span>Jami</span>
                <span>{fmt(receipt.total)} so'm</span>
              </div>
              <div className="mt-2 space-y-1">
                {receipt.payments.map((p, i) => (
                  <div key={i} className="flex justify-between text-[15px] text-warm-gray">
                    <span>{p.label}</span>
                    <span>{fmt(p.amount)}</span>
                  </div>
                ))}
                {receipt.debt > 0 && (
                  <div className="flex justify-between text-[15px] text-danger">
                    <span>Qarzga</span>
                    <span>{fmt(receipt.debt)}</span>
                  </div>
                )}
              </div>
              <p className="mt-5 text-center text-[14px] text-warm-gray">Xaridingiz uchun rahmat!</p>
            </div>
          )}
        </Sheet>
      )}
    </div>
  );
}
