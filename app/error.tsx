'use client';

import { UpdatingScreen, UPDATE_ERROR } from '@/components/updating-screen';

/** Dashboarddan tashqaridagi sahifalar (mijoz ilovasi, sayt): yangilanish xatosi — «Merko обновляется…». */
export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  if (UPDATE_ERROR.test(`${error?.name ?? ''} ${error?.message ?? ''}`)) return <UpdatingScreen />;
  return (
    <div style={{ minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, padding: 24, textAlign: 'center' }}>
      <p style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Nimadir xato ketdi</p>
      <button type="button" onClick={reset} style={{ height: 48, padding: '0 24px', border: 0, borderRadius: 14, background: '#4745DB', color: '#fff', fontSize: 15, fontWeight: 600 }}>
        Qayta urinish
      </button>
    </div>
  );
}
