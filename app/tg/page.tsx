'use client';

import { useEffect, useState } from 'react';
import Script from 'next/script';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { tgStaffLoginAction } from '@/lib/actions/telegram-webapp';
import { MerkoLogo } from '@/components/brand/merko-logo';

declare global {
  interface Window {
    Telegram?: { WebApp?: { initData: string; ready: () => void; expand: () => void } };
  }
}

/** Telegram Mini App: xodimni avtomatik tizimga kiritadi. */
export default function TelegramEntry() {
  const router = useRouter();
  const [msg, setMsg] = useState('Kirilmoqda…');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!loaded) return;
    const wa = window.Telegram?.WebApp;
    wa?.ready();
    wa?.expand();
    const initData = wa?.initData ?? '';
    if (!initData) {
      router.replace('/login');
      return;
    }
    (async () => {
      const r = await tgStaffLoginAction(initData);
      if (r.customer) {
        router.replace('/c');
        return;
      }
      if (!r.tokenHash) {
        setMsg(r.error ?? 'Xato yuz berdi');
        return;
      }
      const { error } = await createClient().auth.verifyOtp({ token_hash: r.tokenHash, type: 'magiclink' });
      if (error) {
        setMsg(error.message);
        return;
      }
      router.replace('/dashboard');
      router.refresh();
    })();
  }, [loaded, router]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-porcelain">
      <Script src="https://telegram.org/js/telegram-web-app.js" strategy="afterInteractive" onLoad={() => setLoaded(true)} />
      <MerkoLogo height={42} />
      <p className="text-[16px] text-warm-gray">{msg}</p>
    </div>
  );
}
