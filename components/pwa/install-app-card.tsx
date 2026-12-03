'use client';

import { useEffect, useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';

const KEY = 'merko-install-dismissed';

type Mode = 'prompt' | 'ios' | 'ios-other' | 'android' | null;

function detect(): Mode {
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone = window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true;
  if (standalone) return null;
  const ua = navigator.userAgent;
  // Telegram ichida (Mini App) — o'rnatish taklif qilinmaydi.
  if ((window as any).Telegram?.WebApp?.initData || /Telegram/i.test(ua)) return null;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|Instagram|FBAN|FBAV/.test(ua) ? 'ios-other' : 'ios';
  // Android: o'z ilovamiz (APK) — kamera, to'liq ekran va avtomatik yangilanish.
  if (/Android/i.test(ua)) return 'android';
  return window.__merkoInstall ? 'prompt' : null;
}

/** "Merko'ni telefonga o'rnating" kartasi — ilova sifatida o'rnatilmagan bo'lsa. */
export function InstallAppCard({ className = '' }: { className?: string }) {
  const [mode, setMode] = useState<Mode>(null);
  const [sheet, setSheet] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    try {
      const t = Number(localStorage.getItem(KEY) || 0);
      if (t && Date.now() - t < 14 * 86400000) return;
    } catch {
      /* e'tiborsiz */
    }
    setMode(detect());
    const on = () => setMode(detect());
    const off = () => setMode(null);
    window.addEventListener('merko-installable', on);
    window.addEventListener('merko-installed', off);
    return () => {
      window.removeEventListener('merko-installable', on);
      window.removeEventListener('merko-installed', off);
    };
  }, []);

  if (!mode) return null;

  function dismiss() {
    try {
      localStorage.setItem(KEY, String(Date.now()));
    } catch {
      /* e'tiborsiz */
    }
    setMode(null);
  }

  async function install() {
    if (mode === 'android') {
      window.location.href = '/download/android';
      return;
    }
    if (mode === 'prompt' && window.__merkoInstall) {
      const ev = window.__merkoInstall;
      await ev.prompt();
      const r = await ev.userChoice;
      window.__merkoInstall = null;
      if (r.outcome === 'accepted') setMode(null);
      return;
    }
    setSheet(true);
  }

  return (
    <>
      <div className={`flex items-center gap-3.5 rounded-[22px] bg-surface p-4 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/icon-192.png" alt="" className="h-12 w-12 shrink-0 rounded-[13px] ring-1 ring-ink/[0.08]" />
        <div className="min-w-0 flex-1">
          <p className="text-[16px] font-semibold text-ink">{t('pwa_title')}</p>
          <p className="text-[14px] leading-snug text-warm-gray">{t('pwa_sub')}</p>
        </div>
        <button type="button" onClick={install} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-rose px-4 text-[15px] font-semibold text-white">
          <Download size={16} /> {t('pwa_install')}
        </button>
        <button type="button" onClick={dismiss} aria-label={t('close')} className="-mr-1 shrink-0 rounded-full p-1 text-ink/35 hover:text-ink">
          <X size={18} />
        </button>
      </div>
      {mode === 'android' && (
        <a href="/download/kassa" className={`mt-2 flex items-center gap-3 rounded-[18px] bg-surface px-4 py-3 ${className}`}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#4745DB]/10 text-[#4745DB]">
            <Download size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold text-ink">Merko Kassa</span>
            <span className="block text-[13px] leading-snug text-warm-gray">Internetsiz sotuv va Bluetooth printer uchun kassa ilovasi</span>
          </span>
        </a>
      )}

      {sheet && (
        <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/40" onClick={() => setSheet(false)}>
          <div className="w-full max-w-md rounded-t-[28px] bg-surface px-5 pb-10 pt-3" onClick={(e) => e.stopPropagation()}>
            <div className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-ink/15" />
            <p className="text-center text-[20px] font-bold text-ink">{t('pwa_ios_title')}</p>
            {mode === 'ios-other' ? (
              <p className="mt-3 text-center text-[16px] leading-relaxed text-ink/70">{t('pwa_ios_safari')}</p>
            ) : (
              <ol className="mt-5 space-y-4">
                {[
                  { icon: <Share size={22} />, t: t('pwa_step1') },
                  { icon: <PlusSquare size={22} />, t: t('pwa_step2') },
                  { icon: <span className="text-[15px] font-bold">{t('pwa_add')}</span>, t: t('pwa_step3') },
                ].map((s, i) => (
                  <li key={i} className="flex items-center gap-3.5">
                    <span className="flex h-11 min-w-11 items-center justify-center rounded-xl bg-rose/[0.1] px-2 text-rose">{s.icon}</span>
                    <span className="text-[16px] text-ink">{s.t}</span>
                  </li>
                ))}
              </ol>
            )}
            <button type="button" onClick={() => setSheet(false)} className="mt-7 h-12 w-full rounded-full bg-ink/[0.06] text-[16px] font-semibold text-ink">
              {t('pwa_ok')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
