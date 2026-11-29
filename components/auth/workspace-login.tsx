'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, useTransition } from 'react';
import { ChevronDown, CircleHelp, Phone, Send } from 'lucide-react';
import { MerkoMark } from '@/components/brand/merko-logo';
import { useTranslation } from '@/lib/i18n/language-context';
import { type Language } from '@/lib/i18n/translations';
import { findWorkspaceAction } from '@/lib/actions/workspace';

const LANGS: { code: Language; label: string; flag: string }[] = [
  { code: 'uz', label: 'UZ', flag: '🇺🇿' },
  { code: 'ru', label: 'RU', flag: '🇷🇺' },
  { code: 'en', label: 'EN', flag: '🇬🇧' },
];
const LAST_KEY = 'merko:last-workspace';

function LangPicker() {
  const { language, setLanguage } = useTranslation();
  const [open, setOpen] = useState(false);
  const cur = LANGS.find((l) => l.code === language) ?? LANGS[0];
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-12 items-center gap-2 rounded-2xl bg-[#1E1E38] px-4 text-[15px] font-semibold text-white"
      >
        <span>{cur.flag}</span>
        {cur.label}
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-14 z-10 w-36 overflow-hidden rounded-2xl bg-[#1E1E38] py-1 shadow-xl">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setLanguage(l.code);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-[15px] ${l.code === language ? 'text-white' : 'text-white/60 hover:text-white'}`}
            >
              <span>{l.flag}</span>
              {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkspaceLogin({ baseDomain, supportPhone, supportTelegram }: { baseDomain: string; supportPhone: string; supportTelegram: string }) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [help, setHelp] = useState<'what' | 'forgot' | null>(null);
  const [pending, start] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_KEY);
      if (last) setValue(last);
    } catch {
      /* brauzer xotirasi yo'q */
    }
    inputRef.current?.focus();
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const v = value.trim();
    if (!v) return setError(t('ws_err_empty'));
    start(async () => {
      const r = await findWorkspaceAction(v);
      if ('error' in r) {
        setError(r.error === 'blocked' ? t('ws_err_blocked') : r.error === 'empty' ? t('ws_err_empty') : t('ws_err_not_found'));
        return;
      }
      try {
        localStorage.setItem(LAST_KEY, v.toLowerCase());
      } catch {
        /* e'tibor bermaymiz */
      }
      window.location.href = r.url;
    });
  }

  const tg = supportTelegram ? `https://t.me/${supportTelegram.replace(/^@/, '')}` : null;

  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center bg-[#12122A] px-4 py-16">
      <div className="absolute right-4 top-4 sm:right-8 sm:top-8">
        <LangPicker />
      </div>

      <form onSubmit={submit} className="w-full max-w-[540px] rounded-[48px] bg-[#1B1B36] px-7 py-12 sm:px-[88px] sm:py-[72px]">
        <a href="/" className="inline-flex items-center gap-2.5" aria-label="Merko">
          <MerkoMark height={30} />
          <img src="/brand/merko-word-light.png" alt="" aria-hidden="true" style={{ height: 22, width: 'auto' }} draggable={false} />
        </a>

        <h1 className="mt-9 text-[34px] font-bold leading-tight tracking-[-0.01em] text-white">{t('ws_title')}</h1>

        <div className="mt-9 flex items-center justify-between gap-3">
          <label htmlFor="ws" className="flex items-center gap-2 text-[16px] font-semibold text-white">
            {t('ws_label')}
            <button
              type="button"
              onClick={() => setHelp(help === 'what' ? null : 'what')}
              className="text-white/70 hover:text-white"
              aria-label={t('ws_what')}
            >
              <CircleHelp size={18} />
            </button>
          </label>
          <button type="button" onClick={() => setHelp(help === 'forgot' ? null : 'forgot')} className="text-[16px] font-medium text-[#8C8BFF] hover:text-white">
            {t('ws_forgot')}
          </button>
        </div>

        <div
          className={`mt-3 flex h-14 items-center rounded-2xl bg-[#2A2A4A] pr-5 transition-shadow focus-within:ring-2 focus-within:ring-[#4745DB] ${error ? 'ring-2 ring-[#FF6B6B]' : ''}`}
        >
          <input
            id="ws"
            ref={inputRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value.replace(/\s/g, ''));
              setError(null);
            }}
            placeholder={t('ws_placeholder')}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="organization"
            className="h-full min-w-0 flex-1 bg-transparent pl-5 text-[17px] font-medium text-white outline-none placeholder:text-white/45"
          />
          <span className="shrink-0 text-[17px] font-medium text-white/80">.{baseDomain}</span>
        </div>
        {error && <p className="mt-2.5 text-[14px] text-[#FF8A8A]">{error}</p>}

        {help === 'what' && <p className="mt-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[14px] leading-snug text-white/75">{t('ws_what_text')}</p>}
        {help === 'forgot' && (
          <div className="mt-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[14px] leading-snug text-white/75">
            <p>{t('ws_forgot_text')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <a href={`tel:${supportPhone.replace(/\s/g, '')}`} className="flex h-10 items-center gap-2 rounded-xl bg-white/10 px-3 font-medium text-white">
                <Phone size={15} /> {supportPhone}
              </a>
              {tg && (
                <a href={tg} target="_blank" rel="noreferrer" className="flex h-10 items-center gap-2 rounded-xl bg-white/10 px-3 font-medium text-white">
                  <Send size={15} /> Telegram
                </a>
              )}
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={pending}
          className="mt-12 h-16 w-full rounded-[20px] bg-[#4745DB] text-[17px] font-semibold text-white transition-colors hover:bg-[#3D3BC9] disabled:opacity-60"
        >
          {pending ? t('ws_checking') : t('ws_next')}
        </button>
      </form>
    </div>
  );
}
