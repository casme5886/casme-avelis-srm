'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const STALE = /unexpected response was received from the server|Failed to find Server Action|Server Action .* was not found|ChunkLoadError|Loading (CSS )?chunk|Failed to fetch dynamically imported module|Importing a module script failed/i;

/**
 * Yangi versiya chiqqanda ochiq turgan eski sahifa serverdagi amallarni (server action) topa olmay,
 * «An unexpected response was received from the server» xatosini beradi.
 * Shuning uchun: ilovaga qaytilganda yoki shu xato chiqqanda — versiya o'zgargan bo'lsa sahifa o'zi yangilanadi.
 */
export function VersionWatcher() {
  // Yangi versiya topilsa — sahifa DARHOL yangilanmaydi (forma, rasm qo'shish yarim qolib ketardi).
  // Keyingi sahifaga o'tilganda yangilanadi; faqat server amali eski versiya sabab xato bersa — darhol.
  const pathname = usePathname();
  const stale = useRef(false);
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (pathname !== lastPath.current) {
      lastPath.current = pathname;
      if (stale.current) window.location.reload();
    }
  }, [pathname]);

  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD_ID ?? '';
    if (!mine) return;
    let busy = false;
    const check = async (now = false) => {
      if (busy) return;
      busy = true;
      try {
        const r = await fetch('/api/version', { cache: 'no-store' });
        const j = await r.json();
        if (j.build && j.build !== mine) {
          if (now) window.location.reload();
          else stale.current = true;
        }
      } catch {
        /* tarmoq yo'q — keyinroq */
      } finally {
        busy = false;
      }
    };
    const onVis = () => document.visibilityState === 'visible' && check();
    const onErr = (msg: unknown) => {
      if (STALE.test(String(msg ?? ''))) check(true);
    };
    const onRejection = (e: PromiseRejectionEvent) => onErr((e.reason as Error)?.message ?? e.reason);
    const onError = (e: ErrorEvent) => onErr(e.message);
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('unhandledrejection', onRejection);
    window.addEventListener('error', onError);
    const timer = window.setInterval(() => check(), 10 * 60 * 1000);
    // Server action javobi kutilmagan bo'lsa (eski versiyadagi amal topilmadi) — versiyani tekshiramiz
    const origFetch = window.fetch;
    window.fetch = async (...args: Parameters<typeof fetch>) => {
      const res = await origFetch(...args);
      try {
        const h = new Headers((args[1] as RequestInit | undefined)?.headers ?? (args[0] instanceof Request ? args[0].headers : undefined));
        if (h.has('next-action') && (!res.ok || !(res.headers.get('content-type') ?? '').includes('text/x-component'))) check(true);
      } catch {
        /* jim */
      }
      return res;
    };
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('unhandledrejection', onRejection);
      window.removeEventListener('error', onError);
      window.clearInterval(timer);
      window.fetch = origFetch;
    };
  }, []);
  return null;
}

/** Forma xatolarida: eski versiya xatosini tushunarli qilish va sahifani yangilash */
export function isStaleVersionError(e: unknown) {
  return STALE.test(e instanceof Error ? e.message : String(e ?? ''));
}
