'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/error-state';
import { UpdatingScreen, UPDATE_ERROR } from '@/components/updating-screen';
import { useTranslation } from '@/lib/i18n/language-context';

/**
 * ✅ SENIOR REVIEW FIX: avval Server Component'da chiqqan xato Next'ning
 * umumiy (brendlanmagan) xato sahifasini ko'rsatardi. Next.js App
 * Router `error.tsx`ni AVTOMATIK ravishda eng yaqin Error Boundary
 * sifatida ishlatadi — bu fayl "use client" bo'lishi SHART (Next.js
 * talabi).
 */
export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useTranslation();
  useEffect(() => {
    // Production'da bu yerga Sentry/monitoring integratsiyasi qo'shiladi
    // (PRODUCTION_DEPLOY_GUIDE.md'dagi "Monitoring" bo'limiga qarang).
    console.error('Dashboard xatosi:', error);
    try {
      void fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: window.location.pathname, message: error.message, digest: error.digest, stack: error.stack }),
        keepalive: true,
      });
    } catch {}
  }, [error]);

  // Yangi versiya chiqqan — eski fayllar topilmadi: «Merko обновляется…» va o'zi yangilanadi
  if (UPDATE_ERROR.test(`${error?.name ?? ''} ${error?.message ?? ''}`)) return <UpdatingScreen />;

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md">
        <ErrorState
          message={error.message && !/Server Components|digest/i.test(error.message) ? error.message : t('unexpected_error')}
        />
        <button
          onClick={reset}
          className="mt-4 w-full rounded bg-rose px-4 py-2 text-sm font-medium text-white hover:bg-rose/90"
        >
          {t('retry')}
        </button>
      </div>
    </div>
  );
}
