'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import { Gift, Wallet, Receipt, Store } from 'lucide-react';
import { tgCustomerPortalAction } from '@/lib/actions/telegram-webapp';
import { MerkoLogo } from '@/components/brand/merko-logo';

type Data = Awaited<ReturnType<typeof tgCustomerPortalAction>>;
const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

/** Mijoz kabineti — Telegram Mini App (bonus, qarz, xaridlar). */
export default function CustomerPortal() {
  const [loaded, setLoaded] = useState(false);
  const [data, setData] = useState<Data | null>(null);

  useEffect(() => {
    if (!loaded) return;
    const wa = (window as any).Telegram?.WebApp;
    wa?.ready();
    wa?.expand();
    tgCustomerPortalAction(wa?.initData ?? '').then(setData);
  }, [loaded]);

  return (
    <div className="min-h-screen bg-porcelain px-4 pb-10 pt-6">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onLoad={() => setLoaded(true)} />
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <MerkoLogo height={30} />
          {data?.name && <span className="text-[15px] text-warm-gray">Salom, {data.name}!</span>}
        </div>

        {data?.qr && (
          <div className="rounded-[24px] bg-surface p-5 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={data.qr.qr} alt="QR" className="mx-auto h-56 w-56" />
            <p className="mt-2 text-[17px] font-semibold text-ink">{data.qr.name}</p>
            <p className="text-[14px] text-warm-gray">{data.qr.phone}</p>
            <p className="mt-3 text-[14px] leading-snug text-warm-gray">Istalgan Merko do'konida kassirga shu QR kodni ko'rsating — sizni bir zumda mijozlar ro'yxatiga qo'shadi.</p>
          </div>
        )}

        {!data && <p className="pt-20 text-center text-warm-gray">Yuklanmoqda…</p>}
        {data && 'error' in data && data.error && <p className="rounded-2xl bg-danger/[0.08] p-4 text-center text-danger">{data.error}</p>}
        {data && data.stores.length === 0 && !('error' in data && data.error) && (
          <div className="rounded-[24px] bg-surface p-6 text-center">
            <p className="text-[17px] font-semibold text-ink">{data.qr ? "Hali birorta do'kon mijozi emassiz" : "Ro'yxatdan o'tilmagan"}</p>
            <p className="mt-1 text-[15px] text-warm-gray">
              {data.qr ? "Xarid qilganda kassirga yuqoridagi QR kodni ko'rsating." : 'Botga qayting va /start bosib, ro\'yxatdan o\'ting.'}
            </p>
          </div>
        )}

        {data?.stores.map((s) => (
          <div key={s.customerId} className="space-y-3">
            <div className="flex items-center gap-2 px-1 pt-2">
              <Store size={18} className="text-rose" />
              <p className="text-[18px] font-bold text-ink">{s.storeName}</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-[22px] bg-rose p-4 text-white">
                <Gift size={22} />
                <p className="mt-3 text-[13px] opacity-80">Bonus</p>
                <p className="text-[24px] font-bold">{fmt(s.bonus)}</p>
              </div>
              <div className="rounded-[22px] bg-surface p-4">
                <Wallet size={22} className={s.debt > 0 ? 'text-danger' : 'text-sage'} />
                <p className="mt-3 text-[13px] text-warm-gray">Qarz</p>
                <p className={`text-[24px] font-bold ${s.debt > 0 ? 'text-danger' : 'text-ink'}`}>{fmt(s.debt)}</p>
              </div>
            </div>
            <div className="overflow-hidden rounded-[22px] bg-surface">
              <p className="flex items-center gap-2 border-b border-ink/[0.06] px-4 py-3 text-[16px] font-semibold text-ink">
                <Receipt size={18} className="text-rose" /> Xaridlar
              </p>
              {s.orders.length === 0 ? (
                <p className="px-4 py-5 text-center text-[15px] text-warm-gray">Hali xarid yo'q</p>
              ) : (
                s.orders.map((o, i) => (
                  <div key={o.number} className={`flex items-center justify-between px-4 py-3 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
                    <div>
                      <p className="text-[15px] text-ink">№{o.number}</p>
                      <p className="text-[13px] text-warm-gray">{new Date(o.date).toLocaleDateString('ru-RU')}</p>
                    </div>
                    <p className="text-[16px] font-semibold text-ink">{fmt(o.total)} so'm</p>
                  </div>
                ))
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
