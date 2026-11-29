'use client';

import { useEffect } from 'react';

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
declare global {
  interface Window {
    __merkoInstall?: BIPEvent | null;
  }
}

/**
 * Service worker'ni ro'yxatdan o'tkazadi va Android/kompyuterdagi
 * "o'rnatish" taklifini ushlab qoladi (keyin "O'rnatish" tugmasi ishlatadi).
 */
export function PwaRegister() {
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      window.__merkoInstall = e as BIPEvent;
      window.dispatchEvent(new Event('merko-installable'));
    };
    const onInstalled = () => {
      window.__merkoInstall = null;
      window.dispatchEvent(new Event('merko-installed'));
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    if (process.env.NODE_ENV === 'production' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return null;
}
