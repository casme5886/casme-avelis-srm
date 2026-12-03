'use client';

import { useState } from 'react';
import { Send } from 'lucide-react';
import { createMyTelegramLinkAction } from '@/lib/actions/telegram-link';

export function LinkTelegramButton() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const r = await createMyTelegramLinkAction();
          setBusy(false);
          if (r.url) window.open(r.url, '_blank');
          else setErr(r.error ?? 'Xatolik');
        }}
        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose px-3.5 text-[13px] font-semibold text-white disabled:opacity-50"
      >
        <Send size={14} /> Telegram&apos;ni ulash
      </button>
      {err && <span className="text-danger">{err}</span>}
    </span>
  );
}
