'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';

/** Telefon kodlari (MDH va boshqa ko'p ishlatiladigan davlatlar). `mask` — raqam guruhlari (bo'sh joy bilan ajratiladi). */
export const PHONE_COUNTRIES = [
  { iso: 'UZ', flag: '🇺🇿', name: "O'zbekiston", code: '998', mask: [2, 3, 2, 2] },
  { iso: 'KZ', flag: '🇰🇿', name: "Qozog'iston", code: '7', mask: [3, 3, 2, 2] },
  { iso: 'RU', flag: '🇷🇺', name: 'Rossiya', code: '7', mask: [3, 3, 2, 2] },
  { iso: 'KG', flag: '🇰🇬', name: "Qirg'iziston", code: '996', mask: [3, 3, 3] },
  { iso: 'TJ', flag: '🇹🇯', name: 'Tojikiston', code: '992', mask: [2, 3, 2, 2] },
  { iso: 'TM', flag: '🇹🇲', name: 'Turkmaniston', code: '993', mask: [2, 2, 2, 2] },
  { iso: 'AZ', flag: '🇦🇿', name: 'Ozarbayjon', code: '994', mask: [2, 3, 2, 2] },
  { iso: 'AM', flag: '🇦🇲', name: 'Armaniston', code: '374', mask: [2, 3, 3] },
  { iso: 'BY', flag: '🇧🇾', name: 'Belarus', code: '375', mask: [2, 3, 2, 2] },
  { iso: 'MD', flag: '🇲🇩', name: 'Moldova', code: '373', mask: [2, 3, 3] },
  { iso: 'GE', flag: '🇬🇪', name: 'Gruziya', code: '995', mask: [3, 2, 2, 2] },
  { iso: 'UA', flag: '🇺🇦', name: 'Ukraina', code: '380', mask: [2, 3, 2, 2] },
  { iso: 'TR', flag: '🇹🇷', name: 'Turkiya', code: '90', mask: [3, 3, 2, 2] },
  { iso: 'AE', flag: '🇦🇪', name: 'BAA', code: '971', mask: [2, 3, 4] },
  { iso: 'KR', flag: '🇰🇷', name: 'Janubiy Koreya', code: '82', mask: [2, 4, 4] },
  { iso: 'CN', flag: '🇨🇳', name: 'Xitoy', code: '86', mask: [3, 4, 4] },
  { iso: 'DE', flag: '🇩🇪', name: 'Germaniya', code: '49', mask: [3, 4, 4] },
  { iso: 'GB', flag: '🇬🇧', name: 'Buyuk Britaniya', code: '44', mask: [4, 6] },
  { iso: 'US', flag: '🇺🇸', name: 'AQSh', code: '1', mask: [3, 3, 4] },
] as const;

export type PhoneCountry = (typeof PHONE_COUNTRIES)[number];

const lenOf = (c: PhoneCountry) => c.mask.reduce((a, b) => a + b, 0);

/** "901234567" → "90 123 45 67" (davlat niqobiga ko'ra). */
export function formatLocal(digits: string, c: PhoneCountry) {
  const parts: string[] = [];
  let i = 0;
  for (const n of c.mask) {
    if (i >= digits.length) break;
    parts.push(digits.slice(i, i + n));
    i += n;
  }
  return parts.join(' ');
}

/**
 * Davlat kodi tanlanadigan telefon maydoni. `onChange` to'liq raqamni
 * (+998901234567) va to'g'riligini qaytaradi.
 */
export function PhoneInput({
  onChange,
  className = '',
  title = 'Davlat kodi',
  closeLabel = 'Yopish',
}: {
  onChange: (v: { full: string; valid: boolean }) => void;
  className?: string;
  title?: string;
  closeLabel?: string;
}) {
  const [country, setCountry] = useState<PhoneCountry>(PHONE_COUNTRIES[0]);
  const [digits, setDigits] = useState('');
  const [open, setOpen] = useState(false);
  const max = lenOf(country);

  useEffect(() => {
    onChange({ full: `+${country.code}${digits}`, valid: digits.length === max });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, digits]);


  const placeholder = country.mask.map((n) => 'X'.repeat(n)).join(' ');

  return (
    <div className={`relative ${className}`}>
      <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.05] focus-within:ring-2 focus-within:ring-rose/30">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex h-full shrink-0 items-center gap-1.5 border-r border-ink/10 pl-4 pr-3 text-[17px] text-ink/80"
          aria-label="country code"
        >
          <span className="text-[20px] leading-none">{country.flag}</span>
          <span className="font-data">+{country.code}</span>
          <ChevronDown size={16} className={`text-warm-gray transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          value={formatLocal(digits, country)}
          onChange={(e) => setDigits(e.target.value.replace(/\D/g, '').slice(0, max))}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] tracking-wide text-ink outline-none placeholder:text-warm-gray/70"
        />
      </div>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[90] flex items-end justify-center bg-black/40 animate-fade-in" onClick={() => setOpen(false)}>
            <div
              className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-t-[36px] bg-surface pt-6 animate-slide-up"
              style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1rem)' }}
              onClick={(e) => e.stopPropagation()}
            >
              <p className="pb-3 text-center text-[20px] font-bold text-ink">{title}</p>
              <div className="flex-1 space-y-1.5 overflow-y-auto px-4">
                {PHONE_COUNTRIES.map((c) => {
                  const active = c.iso === country.iso;
                  return (
                    <button
                      key={c.iso}
                      type="button"
                      onClick={() => {
                        setCountry(c);
                        setDigits((d) => d.slice(0, lenOf(c)));
                        setOpen(false);
                      }}
                      className={`flex h-14 w-full items-center gap-3 rounded-2xl px-4 text-left text-[17px] ${active ? 'bg-rose/[0.08] text-rose' : 'bg-ink/[0.04] text-ink'}`}
                    >
                      <span className="text-[22px] leading-none">{c.flag}</span>
                      <span className="flex-1">{c.name}</span>
                      <span className="font-data text-warm-gray">+{c.code}</span>
                      {active && <Check size={18} className="text-rose" />}
                    </button>
                  );
                })}
              </div>
              <div className="px-4 pt-3">
                <button type="button" onClick={() => setOpen(false)} className="h-14 w-full rounded-2xl bg-ink/[0.05] text-[17px] font-semibold text-ink/80">
                  {closeLabel}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
