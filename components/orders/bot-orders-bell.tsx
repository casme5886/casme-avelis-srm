'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { pendingShopOrdersAction } from '@/lib/actions/shop-orders';

/**
 * 🔔 Sotuv (kassa) tepasidagi qo'ng'iroqcha: botdan kelgan, tasdiqlanmagan
 * buyurtmalar soni. Bosilsa — «Telegram buyurtmalar» sahifasi.
 * Bot buyurtmalari yoqilmagan do'konda ko'rinmaydi.
 */
export function BotOrdersBell({ className = '' }: { className?: string }) {
  const [state, setState] = useState<{ enabled: boolean; count: number }>({ enabled: false, count: 0 });
  const [ring, setRing] = useState(false);

  useEffect(() => {
    let stop = false;
    let prev = -1;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const r = await pendingShopOrdersAction();
        if (stop) return;
        setState({ enabled: r.enabled, count: r.count });
        if (prev >= 0 && r.count > prev) {
          setRing(true);
          setTimeout(() => setRing(false), 2500);
        }
        prev = r.count;
      } catch {}
      if (!stop) timer = setTimeout(tick, document.hidden ? 60_000 : 20_000);
    }
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, []);

  if (!state.enabled) return null;
  return (
    <Link
      href="/orders/bot"
      aria-label={`Telegram buyurtmalar: ${state.count}`}
      className={`relative flex h-12 w-12 items-center justify-center rounded-full ${state.count ? 'bg-rose/[0.1] text-rose' : 'bg-ink/[0.06] text-rose'} ${className}`}
    >
      <Bell size={23} strokeWidth={2.3} className={ring ? 'animate-[bell_0.5s_ease-in-out_4]' : ''} fill={state.count ? 'currentColor' : 'none'} />
      {state.count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-bold text-white">
          {state.count > 99 ? '99+' : state.count}
        </span>
      )}
      <style>{'@keyframes bell{0%,100%{transform:rotate(0)}25%{transform:rotate(16deg)}75%{transform:rotate(-16deg)}}'}</style>
    </Link>
  );
}
