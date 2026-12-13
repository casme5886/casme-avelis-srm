'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useState } from 'react';

/** Yangi versiya chiqqanda eski sahifa fayllari topilmay qoladigan xatolar. */
export const UPDATE_ERROR = /ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed|unexpected response was received from the server|Failed to find Server Action|Server Action .* was not found|error loading dynamically imported module/i;

const KEY = 'merko-update-reloads';

/**
 * «Merko обновляется…» — Merko yangilanayotganda brauzerning «Application error»
 * o'rniga chiqadi va sahifani o'zi qayta yuklaydi (1 daqiqada 3 martadan ko'p emas —
 * cheksiz aylanib qolmasligi uchun; undan keyin «Обновить» tugmasi).
 * Root layout ishlamay qolgan holatda ham ko'rinishi uchun faqat inline stillar.
 */
const TXT = {
  uz: { title: 'Merko yangilanmoqda…', wait: 'Bir necha soniya kuting', stuck: 'Yangilanish cho‘zildi. «Yangilash» tugmasini bosing.', btn: 'Yangilash' },
  ru: { title: 'Merko обновляется…', wait: 'Это займёт несколько секунд', stuck: 'Обновление заняло больше времени. Нажмите «Обновить».', btn: 'Обновить' },
  en: { title: 'Merko is updating…', wait: 'This takes a few seconds', stuck: 'The update is taking longer. Tap «Reload».', btn: 'Reload' },
};

export function UpdatingScreen() {
  const [stuck, setStuck] = useState(false);
  const [lang, setLang] = useState<keyof typeof TXT>('uz');
  useEffect(() => {
    try {
      const l = localStorage.getItem('app-language');
      if (l === 'ru' || l === 'en' || l === 'uz') setLang(l);
    } catch {}
  }, []);
  const tx = TXT[lang];

  useEffect(() => {
    let list: number[] = [];
    try {
      list = (JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as number[]).filter((t) => Date.now() - t < 60_000);
    } catch {}
    if (list.length >= 3) {
      setStuck(true);
      return;
    }
    const timer = setTimeout(() => {
      try {
        sessionStorage.setItem(KEY, JSON.stringify([...list, Date.now()]));
      } catch {}
      window.location.reload();
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483647,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
        padding: 24,
        background: '#F4F4F8',
        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        textAlign: 'center',
      }}
    >
      <style>{'@keyframes merkoSpin{to{transform:rotate(360deg)}}@keyframes merkoPulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}'}</style>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, animation: 'merkoPulse 1.6s ease-in-out infinite' }}>
        <img src="/brand/merko-mark.png" alt="Merko" style={{ height: 56, width: 'auto' }} />
        <img src="/brand/merko-word.png" alt="" aria-hidden="true" style={{ height: 40, width: 'auto' }} />
      </div>
      {!stuck && (
        <span
          aria-hidden="true"
          style={{ width: 34, height: 34, borderRadius: '50%', border: '3px solid rgba(71,69,219,0.18)', borderTopColor: '#4745DB', animation: 'merkoSpin 0.8s linear infinite' }}
        />
      )}
      <div>
        <p style={{ margin: 0, fontSize: 21, fontWeight: 700, color: '#111118' }}>{tx.title}</p>
        <p style={{ margin: '8px 0 0', fontSize: 15, color: '#6B6B76' }}>
          {stuck ? tx.stuck : tx.wait}
        </p>
      </div>
      {stuck && (
        <button
          type="button"
          onClick={() => {
            try {
              sessionStorage.removeItem(KEY);
            } catch {}
            window.location.reload();
          }}
          style={{ height: 52, padding: '0 28px', border: 0, borderRadius: 16, background: '#4745DB', color: '#fff', fontSize: 16, fontWeight: 600 }}
        >
          {tx.btn}
        </button>
      )}
    </div>
  );
}
