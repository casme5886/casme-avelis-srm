'use client';

import { useState, useTransition } from 'react';
import { Boxes, ExternalLink, Link2, Unlink } from 'lucide-react';
import { connectMarketHubAction, disconnectMarketHubAction } from '@/lib/actions/markethub';

/** Ilovalar → MarketHub: Uzum / Ozon / WB FBS qoldig'ini Merko omboridan boshqarish. */
export function MarketHubCard({ connected, lastUsed, apiOn }: { connected: boolean; lastUsed: string | null; apiOn: boolean }) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [isConnected, setConnected] = useState(connected);

  const open = (mode: 'web' | 'telegram') =>
    start(async () => {
      setMsg(null);
      // Yangi oyna darhol ochiladi (brauzer bloklamasligi uchun), manzil keyin beriladi
      const w = mode === 'web' ? window.open('about:blank', '_blank') : null;
      const r = await connectMarketHubAction(mode);
      if (r.error || !r.url) {
        w?.close();
        return setMsg(r.error ?? 'Xatolik');
      }
      if (w) w.location.href = r.url;
      else window.open(r.url, '_blank', 'noopener');
      setConnected(true);
      if (mode === 'telegram') setMsg("MarketHub Telegram'da ochildi.");
    });

  const disconnect = () =>
    start(async () => {
      if (!confirm("MarketHub ulanishi uzilsinmi? Marketlardagi qoldiq Merko'dan yangilanmay qoladi.")) return;
      const r = await disconnectMarketHubAction();
      if (r.error) return setMsg(r.error);
      setConnected(false);
      setMsg('Ulanish uzildi.');
    });

  return (
    <section className="rounded-3xl bg-surface p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <div className="flex items-start gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#4745DB]/10 text-[#4745DB]">
          <Boxes size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[17px] font-semibold text-ink">MarketHub</p>
            {isConnected ? (
              <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[12px] font-semibold text-emerald-700">Ulangan</span>
            ) : null}
          </div>
          <p className="mt-1 text-[14px] leading-relaxed text-warm-gray">
            Uzum, Ozon va Wildberries do&apos;konlaringizni bitta joydan boshqaring. FBS qoldiq Merko omboridan avtomatik yangilanadi, marketdagi sotuvlar Merko&apos;ga tushadi. Ro&apos;yxatdan o&apos;tish shart emas — Merko hisobingiz bilan kirasiz.
          </p>
          {isConnected && lastUsed ? (
            <p className="mt-1 text-[12px] text-warm-gray">Oxirgi sinxronlash: {new Date(lastUsed).toLocaleString('ru-RU')}</p>
          ) : null}
          {!apiOn ? (
            <p className="mt-2 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">Ulash uchun tarifingizda API moduli yoqilgan bo&apos;lishi kerak.</p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => open('web')}
              disabled={pending || !apiOn}
              className="flex h-10 items-center gap-2 rounded-full bg-[#4745DB] px-4 text-[14px] font-semibold text-white disabled:opacity-50"
            >
              <ExternalLink size={16} /> MarketHub&apos;ni ochish
            </button>
            <button
              type="button"
              onClick={() => open('telegram')}
              disabled={pending || !apiOn}
              className="flex h-10 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[14px] font-semibold text-ink disabled:opacity-50"
            >
              <Link2 size={16} /> Telegram&apos;da
            </button>
            {isConnected ? (
              <button
                type="button"
                onClick={disconnect}
                disabled={pending}
                className="flex h-10 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[14px] font-semibold text-ink disabled:opacity-50"
              >
                <Unlink size={16} /> Uzish
              </button>
            ) : null}
          </div>
          {msg ? <p className="mt-2 text-[13px] text-ink/80">{msg}</p> : null}
        </div>
      </div>
    </section>
  );
}
