'use client';

import { useState, useTransition } from 'react';
import { ArrowUpRight, Check, Send, Unlink, Store, RefreshCw, ShoppingBag, KeyRound } from 'lucide-react';
import { connectMarketHubAction, disconnectMarketHubAction } from '@/lib/actions/markethub';

const FEATURES = [
  { icon: Store, title: 'Uzum, Ozon, Wildberries', text: 'Barcha do’konlaringiz bitta oynada' },
  { icon: RefreshCw, title: 'Qoldiq avtomatik', text: 'FBS qoldig’i Merko omboridan yangilanadi' },
  { icon: ShoppingBag, title: 'Sotuvlar Merko’da', text: 'Marketdagi har bir sotuv omborda yoziladi' },
  { icon: KeyRound, title: 'Ro’yxatdan o’tmasdan', text: 'Merko hisobingiz bilan bir bosishda kirasiz' },
];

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
      if (!confirm("MarketHub uzilsinmi? Marketlardagi qoldiq Merko'dan yangilanmay qoladi.")) return;
      const r = await disconnectMarketHubAction();
      if (r.error) return setMsg(r.error);
      setConnected(false);
      setMsg('MarketHub uzildi.');
    });

  return (
    <section className="overflow-hidden rounded-3xl bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      {/* Sarlavha: logotip rangidagi to'q fon */}
      <div className="relative overflow-hidden bg-[#00032A] px-5 pb-5 pt-5 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full opacity-60 blur-3xl"
          style={{ background: 'radial-gradient(circle, #8B2CF5 0%, #4745DB 45%, transparent 70%)' }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 left-24 h-56 w-56 rounded-full opacity-40 blur-3xl"
          style={{ background: 'radial-gradient(circle, #1FE5C0 0%, transparent 65%)' }}
        />
        <div className="relative flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/apps/markethub.webp"
            alt="MarketHub"
            width={80}
            height={80}
            className="h-20 w-20 shrink-0 rounded-[22px] ring-1 ring-white/15"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[20px] font-bold tracking-tight">MarketHub</h2>
              {isConnected ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2 py-0.5 text-[12px] font-semibold text-emerald-300">
                  <Check size={12} strokeWidth={3} /> Ulangan
                </span>
              ) : null}
            </div>
            <p className="mt-0.5 text-[14px] leading-snug text-white/75">
              Marketplace do&apos;konlaringizni Merko ombori bilan boshqaring
            </p>
            {isConnected && lastUsed ? (
              <p className="mt-1 text-[12px] text-white/50">Oxirgi sinxronlash: {new Date(lastUsed).toLocaleString('ru-RU')}</p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="p-5">
        <ul className="grid gap-2 sm:grid-cols-2">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3 rounded-2xl bg-ink/[0.03] p-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#4745DB]/10 text-[#4745DB]">
                <Icon size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-ink">{title}</p>
                <p className="text-[13px] leading-snug text-warm-gray">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        {!apiOn ? (
          <p className="mt-3 rounded-xl bg-amber-500/10 px-3 py-2 text-[13px] text-amber-800">
            MarketHub&apos;ni ochish uchun tarifingizda API moduli yoqilgan bo&apos;lishi kerak.
          </p>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => open('web')}
            disabled={pending || !apiOn}
            className="flex h-11 items-center gap-2 rounded-full bg-[#4745DB] px-5 text-[15px] font-semibold text-white transition hover:bg-[#3b39c4] disabled:opacity-50"
          >
            {isConnected ? 'MarketHub’ga kirish' : 'Ulash va kirish'} <ArrowUpRight size={18} />
          </button>
          <button
            type="button"
            onClick={() => open('telegram')}
            disabled={pending || !apiOn}
            className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[14px] font-semibold text-ink transition hover:bg-ink/[0.1] disabled:opacity-50"
          >
            <Send size={16} /> Telegram&apos;da ochish
          </button>
          {isConnected ? (
            <button
              type="button"
              onClick={disconnect}
              disabled={pending}
              className="ml-auto flex h-11 items-center gap-2 rounded-full px-4 text-[14px] font-semibold text-red-600 transition hover:bg-red-500/10 disabled:opacity-50"
            >
              <Unlink size={16} /> Uzish
            </button>
          ) : null}
        </div>
        {msg ? <p className="mt-2 text-[13px] text-ink/80">{msg}</p> : null}
      </div>
    </section>
  );
}
