'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/lib/i18n/language-context';
import { loginInputToAuthEmail } from '@/lib/utils/phone-auth';

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();
  const { t } = useTranslation();

  const [identifier, setIdentifier] = useState('');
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
    const authEmail = loginInputToAuthEmail(identifier);

    const { data, error: authError } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password,
    });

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
            <label htmlFor="identifier" className="mb-1 block text-sm font-medium text-ink">
              {t('login_identifier_label')}
            </label>
            <input
              id="identifier"
              type="text"
              inputMode="tel"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm text-gray-900 caret-gray-900 placeholder:text-gray-400 outline-none focus:border-rose"
              placeholder="+998 90 123 45 67"
            />
          </div>

          <div>
            <label htmlFor="password" className="mb-1 block text-sm font-medium text-ink">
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
