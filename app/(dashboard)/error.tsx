'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/ui/error-state';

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
  useEffect(() => {
    // Production'da bu yerga Sentry/monitoring integratsiyasi qo'shiladi
    // (PRODUCTION_DEPLOY_GUIDE.md'dagi "Monitoring" bo'limiga qarang).
    console.error('Dashboard xatosi:', error);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="w-full max-w-md">
        <ErrorState
          message={error.message || 'Kutilmagan xato yuz berdi. Sahifani qayta yuklab ko\'ring.'}
        />
        <button
          onClick={reset}
          className="mt-4 w-full rounded bg-rose px-4 py-2 text-sm font-medium text-white hover:bg-rose/90"
        >
          Qayta urinish
        </button>
      </div>
    </div>
  );
}
