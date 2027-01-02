'use client';

/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState, useTransition } from 'react';
import { ArrowLeft, ChevronDown, CircleHelp, Eye, EyeOff, Phone, Send } from 'lucide-react';
import { MerkoMark } from '@/components/brand/merko-logo';
import { useTranslation } from '@/lib/i18n/language-context';
import { type Language } from '@/lib/i18n/translations';
import { checkWorkspaceMemberAction, findWorkspaceAction } from '@/lib/actions/workspace';
import { createClient } from '@/lib/supabase/client';
import { loginInputToAuthEmail, legacyAuthEmail } from '@/lib/utils/phone-auth';

// Bayroqlar SVG — Windows'da emoji-bayroqlar harf bo'lib ko'rinadi.
function Flag({ code }: { code: Language }) {
  const common = { width: 24, height: 16, viewBox: '0 0 24 16', className: 'shrink-0 rounded-[3px] ring-1 ring-white/15', 'aria-hidden': true } as const;
  if (code === 'uz')
    return (
      <svg {...common}>
        <rect width="24" height="16" fill="#fff" />
        <rect width="24" height="5.2" fill="#0099B5" />
        <rect y="10.8" width="24" height="5.2" fill="#1EB53A" />
        <rect y="5.2" width="24" height="0.5" fill="#CE1126" />
        <rect y="10.3" width="24" height="0.5" fill="#CE1126" />
        <circle cx="4.2" cy="2.6" r="1.8" fill="#fff" />
        <circle cx="4.9" cy="2.6" r="1.6" fill="#0099B5" />
        <g fill="#fff">
          <circle cx="7.6" cy="1.6" r="0.35" />
          <circle cx="8.8" cy="1.6" r="0.35" />
          <circle cx="10" cy="1.6" r="0.35" />
          <circle cx="8.8" cy="2.7" r="0.35" />
          <circle cx="10" cy="2.7" r="0.35" />
          <circle cx="10" cy="3.8" r="0.35" />
        </g>
      </svg>
    );
  if (code === 'ru')
    return (
      <svg {...common}>
        <rect width="24" height="16" fill="#fff" />
        <rect y="5.33" width="24" height="5.34" fill="#0039A6" />
        <rect y="10.67" width="24" height="5.33" fill="#D52B1E" />
      </svg>
    );
  return (
    <svg {...common}>
      <rect width="24" height="16" fill="#012169" />
      <path d="M0 0 24 16M24 0 0 16" stroke="#fff" strokeWidth="3.2" />
      <path d="M0 0 24 16M24 0 0 16" stroke="#C8102E" strokeWidth="1.2" />
      <path d="M12 0v16M0 8h24" stroke="#fff" strokeWidth="5" />
      <path d="M12 0v16M0 8h24" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}

const LANGS: { code: Language; label: string; name: string }[] = [
  { code: 'uz', label: 'UZ', name: "O'zbekcha" },
  { code: 'ru', label: 'RU', name: 'Русский' },
  { code: 'en', label: 'EN', name: 'English' },
];

function LangPicker() {
  const { language, setLanguage } = useTranslation();
  const [open, setOpen] = useState(false);
  const cur = LANGS.find((l) => l.code === language) ?? LANGS[0];
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex h-12 items-center gap-2.5 rounded-2xl bg-[#1E1E38] px-4 text-[16px] font-semibold text-white"
      >
        <Flag code={cur.code} />
        {cur.label}
        <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="absolute right-0 top-14 z-10 w-44 overflow-hidden rounded-2xl bg-[#1E1E38] py-1.5 shadow-xl">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setLanguage(l.code);
                setOpen(false);
              }}
              className={`flex w-full items-center gap-3 px-4 py-3 text-left text-[16px] ${l.code === language ? 'bg-white/[0.06] text-white' : 'text-white/65 hover:text-white'}`}
            >
              <Flag code={l.code} />
              {l.name}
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
  const [ws, setWs] = useState<{ id: string; name: string; slug: string } | null>(null);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Eski versiyada saqlangan havolani tozalaymiz — maydon doim bo'sh ochiladi.
    try {
      localStorage.removeItem('merko:last-workspace');
    } catch {
      /* brauzer xotirasi yo'q */
    }
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (ws) phoneRef.current?.focus();
  }, [ws]);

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
      setHelp(null);
      setWs({ id: r.id, name: r.name, slug: r.slug });
    });
  }

  function formatPhone(raw: string) {
    let d = raw.replace(/\D/g, '');
    if (d.length > 9 && d.startsWith('998')) d = d.slice(3);
    d = d.slice(0, 9);
    return [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean).join(' ');
  }

  function signIn(e: React.FormEvent) {
    e.preventDefault();
    if (!ws) return;
    setError(null);
    const digits = phone.replace(/\D/g, '');
    if (digits.length !== 9 || !password) return setError(t('login_error'));
    start(async () => {
      const supabase = createClient();
      let { data, error: authError } = await supabase.auth.signInWithPassword({
        email: loginInputToAuthEmail('998' + digits),
        password,
      });
      // Eski hisoblar: raqam 998'siz saqlangan bo'lsa
      if (authError || !data.user) {
        const legacy = legacyAuthEmail('998' + digits);
        if (legacy) ({ data, error: authError } = await supabase.auth.signInWithPassword({ email: legacy, password }));
      }
      if (authError || !data.user) {
        setError(t('login_error'));
        return;
      }
      const m = await checkWorkspaceMemberAction(ws.id);
      if (!m.ok) {
        await supabase.auth.signOut();
        setError(t('ws_err_not_member'));
        return;
      }
      window.location.href = ws.id === 'admin' ? '/superadmin' : '/dashboard';
    });
  }

  const tg = supportTelegram ? `https://t.me/${supportTelegram.replace(/^@/, '')}` : null;

  return (
    <div className="ws-auth relative flex min-h-[100dvh] items-center justify-center bg-[#12122A] px-4 py-16">
      {/* Brauzer avto-to'ldirgan maydonlar oq/kulrang bo'lib qolmasin */}
      <style>{`.ws-auth input:-webkit-autofill,.ws-auth input:-webkit-autofill:hover,.ws-auth input:-webkit-autofill:focus{-webkit-text-fill-color:#fff;caret-color:#fff;-webkit-box-shadow:0 0 0 1000px #2A2A4A inset;transition:background-color 9999s ease-in-out 0s}`}</style>
      <div className="absolute right-4 top-4 sm:right-8 sm:top-8">
        <LangPicker />
      </div>

      {!ws ? (
        <form onSubmit={submit} className="w-full max-w-[570px] rounded-[48px] bg-[#1B1B36] px-7 py-12 sm:px-[88px] sm:py-[72px]">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- bosh sahifa boshqa host bo'lishi mumkin */}
          <a href="/" className="inline-flex items-center gap-2.5" aria-label="Merko">
            <MerkoMark height={38} />
            <img src="/brand/merko-word-light.png" alt="" aria-hidden="true" style={{ height: 28, width: 'auto' }} draggable={false} />
          </a>

          <h1 className="mt-9 text-[36px] font-bold sm:text-[40px] leading-tight tracking-[-0.01em] text-white">{t('ws_title')}</h1>

          <div className="mt-9 flex items-center justify-between gap-3">
            <label htmlFor="ws" className="flex items-center gap-2 text-[17px] font-semibold text-white">
              {t('ws_label')}
              <button
                type="button"
                onClick={() => setHelp(help === 'what' ? null : 'what')}
                className="text-white/70 hover:text-white"
                aria-label={t('ws_what')}
              >
                <CircleHelp size={19} />
              </button>
            </label>
            <button
              type="button"
              onClick={() => setHelp(help === 'forgot' ? null : 'forgot')}
              className="text-[17px] font-medium text-[#8C8BFF] hover:text-white"
            >
              {t('ws_forgot')}
            </button>
          </div>

          <div
            className={`mt-3 flex h-[60px] items-center rounded-2xl bg-[#2A2A4A] pr-5 transition-shadow focus-within:ring-2 focus-within:ring-[#4745DB] ${error ? 'ring-2 ring-[#FF6B6B]' : ''}`}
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
              className="h-full min-w-0 flex-1 bg-transparent pl-5 text-[18px] font-medium text-white outline-none placeholder:text-white/45"
            />
            <span className="shrink-0 text-[18px] font-medium text-white/80">.{baseDomain}</span>
          </div>
          {error && <p className="mt-2.5 text-[15px] text-[#FF8A8A]">{error}</p>}

          {help === 'what' && <p className="mt-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px] leading-snug text-white/75">{t('ws_what_text')}</p>}
          {help === 'forgot' && (
            <div className="mt-3 rounded-2xl bg-white/[0.06] px-4 py-3 text-[15px] leading-snug text-white/75">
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
            className="mt-12 h-16 w-full rounded-[20px] bg-[#4745DB] text-[18px] font-semibold text-white transition-colors hover:bg-[#3D3BC9] disabled:opacity-60"
          >
            {pending ? t('ws_checking') : t('ws_next')}
          </button>
        </form>
      ) : (
        <form onSubmit={signIn} className="w-full max-w-[570px] rounded-[48px] bg-[#1B1B36] px-7 py-12 sm:px-[88px] sm:py-[72px]">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- bosh sahifa boshqa host bo'lishi mumkin */}
          <a href="/" className="inline-flex items-center gap-2.5" aria-label="Merko">
            <MerkoMark height={38} />
            <img src="/brand/merko-word-light.png" alt="" aria-hidden="true" style={{ height: 28, width: 'auto' }} draggable={false} />
          </a>

          <h1 className="mt-9 text-[36px] font-bold sm:text-[40px] leading-tight tracking-[-0.01em] text-white">{t('ws_title')}</h1>
          <button
            type="button"
            onClick={() => {
              setWs(null);
              setError(null);
              setPassword('');
            }}
            className="mt-3 flex max-w-full items-center gap-2 rounded-xl bg-white/[0.06] px-3.5 py-2.5 text-left text-[16px] text-white/80 hover:text-white"
          >
            <ArrowLeft size={16} className="shrink-0" />
            <span className="truncate">
              <span className="font-semibold text-white">{ws?.name}</span>
            {ws?.slug ? ` · ${ws.slug}.${baseDomain}` : ''}
            </span>
          </button>

          <label htmlFor="ph" className="mt-8 block text-[17px] font-semibold text-white">
            {t('login_identifier_label')}
          </label>
          <div className="mt-3 flex h-[60px] items-center rounded-2xl bg-[#2A2A4A] px-5 focus-within:ring-2 focus-within:ring-[#4745DB]">
            <span className="mr-2 text-[18px] font-medium text-white/80">+998</span>
            <input
              id="ph"
              ref={phoneRef}
              value={phone}
              onChange={(e) => {
                setPhone(formatPhone(e.target.value));
                setError(null);
              }}
              inputMode="tel"
              autoComplete="username"
              placeholder="90 123 45 67"
              className="h-full min-w-0 flex-1 bg-transparent text-[18px] font-medium text-white outline-none placeholder:text-white/45"
            />
          </div>

          <label htmlFor="pw" className="mt-6 block text-[17px] font-semibold text-white">
            {t('password')}
          </label>
          <div className="mt-3 flex h-[60px] items-center rounded-2xl bg-[#2A2A4A] pr-3 focus-within:ring-2 focus-within:ring-[#4745DB]">
            <input
              id="pw"
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
              }}
              autoComplete="current-password"
              placeholder="••••••••"
              className="h-full min-w-0 flex-1 bg-transparent pl-5 text-[18px] font-medium text-white outline-none placeholder:text-white/45"
            />
            <button type="button" onClick={() => setShowPw(!showPw)} className="p-2 text-white/60 hover:text-white" aria-label={t('password')}>
              {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          {error && <p className="mt-2.5 text-[15px] text-[#FF8A8A]">{error}</p>}

          <button
            type="submit"
            disabled={pending}
            className="mt-12 h-16 w-full rounded-[20px] bg-[#4745DB] text-[18px] font-semibold text-white transition-colors hover:bg-[#3D3BC9] disabled:opacity-60"
          >
            {pending ? t('ws_checking') : t('login_button')}
          </button>
        </form>
      )}
    </div>
  );
}
