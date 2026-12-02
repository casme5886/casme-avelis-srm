'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

/** MDH davlatlari telefon kodlari. `mask` — raqam guruhlari (bo'sh joy bilan ajratiladi). */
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
}: {
  onChange: (v: { full: string; valid: boolean }) => void;
  className?: string;
}) {
  const [country, setCountry] = useState<PhoneCountry>(PHONE_COUNTRIES[0]);
  const [digits, setDigits] = useState('');
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const max = lenOf(country);

  useEffect(() => {
    onChange({ full: `+${country.code}${digits}`, valid: digits.length === max });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [country, digits]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const placeholder = country.mask.map((n) => 'X'.repeat(n)).join(' ');

  return (
    <div ref={boxRef} className={`relative ${className}`}>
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
      {open && (
        <div className="absolute left-0 top-[60px] z-30 max-h-72 w-64 overflow-y-auto rounded-2xl bg-surface p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.16)] ring-1 ring-ink/5">
          {PHONE_COUNTRIES.map((c) => (
            <button
              key={c.iso}
              type="button"
              onClick={() => {
                setCountry(c);
                setDigits((d) => d.slice(0, lenOf(c)));
                setOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] ${c.iso === country.iso ? 'bg-rose/[0.08] text-rose' : 'text-ink hover:bg-ink/[0.04]'}`}
            >
              <span className="text-[20px] leading-none">{c.flag}</span>
              <span className="flex-1">{c.name}</span>
              <span className="font-data text-warm-gray">+{c.code}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
