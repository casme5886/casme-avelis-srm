'use client';

import { useEffect } from 'react';
import { UpdatingScreen } from '@/components/updating-screen';

/**
 * Ilova umuman ochilmay qolsa (asosan yangi versiya chiqqan paytda eski fayllar
 * topilmaganda) — brauzerning inglizcha «Application error» sahifasi o'rniga
 * Merko logotipi bilan «Merko обновляется…» va avtomatik qayta yuklash.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    try {
      void fetch('/api/errors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: window.location.pathname, message: error.message, digest: error.digest, stack: error.stack, global: true }),
        keepalive: true,
      });
    } catch {}
  }, [error]);
  return (
    <html lang="ru">
      <body style={{ margin: 0 }}>
        <UpdatingScreen />
      </body>
    </html>
  );
}
