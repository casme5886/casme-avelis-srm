'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ShoppingBag, X } from 'lucide-react';
import { pendingShopOrdersAction } from '@/lib/actions/shop-orders';

const fmt = (n: number) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ');

/** Qisqa «dzin» ovozi (fayl kerak emas). */
function beep() {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.18].forEach((t, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = i ? 1175 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + t);
      o.stop(ctx.currentTime + t + 0.32);
    });
  } catch {}
}

/**
 * 🛒 Merko saytida jonli xabar: botdan yangi buyurtma tushsa — ovoz,
 * ekranda banner va (ruxsat berilgan bo'lsa) brauzer bildirishnomasi.
 * Har 20 soniyada tekshiradi; sahifa yashirin bo'lsa — 60 soniyada.
 */
export function BotOrderWatcher() {
  const router = useRouter();
  const pathname = usePathname();
  const seen = useRef<Set<string> | null>(null);
  const [toast, setToast] = useState<{ id: string; number: number; customer_name: string | null; total: number } | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    async function tick() {
      try {
        const r = await pendingShopOrdersAction();
        if (stop) return;
        if (!seen.current) seen.current = new Set(r.latest.map((o) => o.id));
        else {
          const fresh = r.latest.filter((o) => !seen.current!.has(o.id));
          fresh.forEach((o) => seen.current!.add(o.id));
          if (fresh.length) {
            const o = fresh[0];
            setToast(o);
            beep();
            try {
              if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
                const n = new Notification(`🛒 Telegram buyurtma #${o.number}`, { body: `${o.customer_name ?? 'Mijoz'} · ${fmt(o.total)} so'm`, tag: o.id });
                n.onclick = () => {
                  window.focus();
                  router.push('/orders/bot');
                };
              }
            } catch {}
            router.refresh();
          }
        }
      } catch {}
      if (!stop) timer = setTimeout(tick, document.hidden ? 60_000 : 20_000);
    }
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [router]);

  if (!toast || pathname === '/orders/bot') return null;
  return (
    <div className="fixed inset-x-0 top-3 z-[120] flex justify-center px-3 print:hidden">
      <div className="flex w-full max-w-md items-center gap-3 rounded-2xl bg-surface p-3 shadow-[0_12px_40px_-8px_rgba(15,23,42,0.35)] ring-1 ring-ink/[0.06]">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose text-white">
          <ShoppingBag size={22} />
        </span>
        <Link
          href="/orders/bot"
          onClick={() => {
            setToast(null);
            try {
              if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission();
            } catch {}
          }}
          className="min-w-0 flex-1"
        >
          <span className="block text-[15px] font-bold text-ink">Yangi Telegram buyurtma #{toast.number}</span>
          <span className="block truncate text-[13px] text-warm-gray">
            {toast.customer_name ?? 'Mijoz'} · {fmt(toast.total)} so&apos;m · Ko&apos;rish
          </span>
        </Link>
        <button type="button" aria-label="Yopish" onClick={() => setToast(null)} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink/40">
          <X size={18} />
        </button>
      </div>
    </div>
  );
}
