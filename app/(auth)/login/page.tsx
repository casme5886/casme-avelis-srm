'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/lib/i18n/language-context';
import { loginInputToAuthEmail, legacyAuthEmail } from '@/lib/utils/phone-auth';

// Telefon kodlari. Keyinchalik boshqa davlatlar shu ro'yxatga qo'shiladi
// (masalan { code: 'KZ', dial: '7', digits: 10, mask: [3, 3, 2, 2] }).
const COUNTRIES = [{ code: 'UZ', dial: '998', digits: 9, mask: [2, 3, 2, 2] }] as const;

/** "901234567" -> "90 123 45 67" (davlat maskasi bo'yicha). */
function formatLocal(digits: string, mask: readonly number[]): string {
  const parts: string[] = [];
  let i = 0;
  for (const len of mask) {
    if (i >= digits.length) break;
    parts.push(digits.slice(i, i + len));
    i += len;
  }
  return parts.join(' ');
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useTranslation();

  const [country] = useState<(typeof COUNTRIES)[number]>(COUNTRIES[0]);
  const [identifier, setIdentifier] = useState('');
  // Eski hisoblar uchun email bilan kirish ham ishlaydi: "@" yozilsa, maydon email rejimiga o'tadi.
  const isEmail = /[@a-zA-Z]/.test(identifier);

  function handleIdentifierChange(value: string) {
    if (/[@a-zA-Z]/.test(value)) {
      setIdentifier(value);
      return;
    }
    let digits = value.replace(/\D/g, '');
    // Kimdir to'liq raqamni (998...) qo'ysa yoki joylashtirsa, kodni olib tashlaymiz.
    if (digits.length > country.digits && digits.startsWith(country.dial)) {
      digits = digits.slice(country.dial.length);
    }
    setIdentifier(formatLocal(digits.slice(0, country.digits), country.mask));
  }
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!identifier || !password) {
      setError(t('login_error'));
      return;
    }

    setIsSubmitting(true);

    // ✅ Xodimlar endi TELEFON RAQAMI orqali kiradi (avval faqat email
    // orqali edi). Supabase Auth email-asosli bo'lgani uchun telefon
    // raqami ichki (sintetik) email'ga aylantiriladi — foydalanuvchi
    // buni ko'rmaydi. Hali telefon-kirishga o'tkazilmagan eski hisoblar
    // uchun haqiqiy email kiritish ham davom etadi (orqaga moslik).
    const authEmail = loginInputToAuthEmail(
      isEmail ? identifier : country.dial + identifier.replace(/\D/g, ''),
    );

    let { data, error: authError } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password,
    });
    if (authError && !isEmail) {
      const legacy = legacyAuthEmail(authEmail.replace(/\D/g, ''));
      if (legacy) ({ data, error: authError } = await supabase.auth.signInWithPassword({ email: legacy, password }));
    }

    if (authError) {
      const message = authError.message === 'Invalid login credentials' ? t('login_error') : authError.message;
      setError(message);
      setIsSubmitting(false);
      return;
    }

    if (!data.user) {
      setError(t('login_error'));
      setIsSubmitting(false);
      return;
    }

    router.push('/dashboard');
    router.refresh();
  }

  return (
    <Card>
      <CardContent className="space-y-4 pt-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="identifier" className="mb-1.5 block text-[14px] font-medium text-ink">
              {t('login_identifier_label')}
            </label>
            <div className="flex w-full items-center rounded border border-ink/10 bg-white focus-within:border-rose">
              {!isEmail && (
                <span className="select-none pl-3 pr-1 text-sm text-gray-900">+{country.dial}</span>
              )}
              <input
                id="identifier"
                type="text"
                inputMode="tel"
                autoComplete="username"
                value={identifier}
                onChange={(e) => handleIdentifierChange(e.target.value)}
                className={`w-full rounded bg-white py-2 pr-3 text-sm text-gray-900 caret-gray-900 placeholder:text-gray-400 outline-none ${isEmail ? 'pl-3' : 'pl-1'}`}
                placeholder="90 123 45 67"
              />
            </div>
          </div>

          <div>
            <label htmlFor="password" className="mb-1.5 block text-[14px] font-medium text-ink">
              {t('password')}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm text-gray-900 caret-gray-900 placeholder:text-gray-400 outline-none focus:border-rose"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          )}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? '...' : t('login_button')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
