'use client';

import { useEffect, useState, useTransition } from 'react';
import { Sparkles, Send, X } from 'lucide-react';
import { getSupportDraftAction, skipSupportDraftAction } from '@/lib/actions/support-chat';

/** Operator uchun AI javob loyihasi: bir bosishda yuborish yoki o'tkazib yuborish. */
export function AiDraftCard({ tenantId, send, refreshKey }: { tenantId: string; send: (text: string) => Promise<{ error?: string }>; refreshKey?: unknown }) {
  const [d, setD] = useState<{ text: string; note: string } | null>(null);
  const [text, setText] = useState('');
  const [edit, setEdit] = useState(false);
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => {
    let alive = true;
    const load = () => getSupportDraftAction(tenantId).then((x) => { if (alive) { setD(x); if (x && !edit) setText(x.text); } }).catch(() => null);
    void load();
    const t = setInterval(load, 15000);
    return () => { alive = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, refreshKey]);
  if (!d) return null;
  return (
    <div className="mx-3 mt-3 rounded-[18px] border border-indigo-500/20 bg-indigo-500/[0.06] p-3 sm:mx-4">
      <div className="mb-1.5 flex items-center gap-2 text-[13px] font-semibold text-indigo-600">
        <Sparkles size={15} /> AI javob loyihasi
        <button type="button" onClick={() => start(async () => { await skipSupportDraftAction(tenantId); setD(null); })} className="ml-auto flex h-7 w-7 items-center justify-center rounded-full hover:bg-ink/[0.06]" aria-label="Loyihani yopish">
          <X size={15} />
        </button>
      </div>
      {d.note && <p className="mb-2 text-[12.5px] text-warm-gray">💡 {d.note}</p>}
      {edit ? (
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="w-full rounded-xl bg-surface p-2.5 text-[14px] outline-none ring-1 ring-indigo-500/30" />
      ) : (
        <p className="whitespace-pre-wrap text-[14px] text-ink">{text}</p>
      )}
      {err && <p className="mt-1 text-[12.5px] text-rose">{err}</p>}
      <div className="mt-2 flex gap-2">
        <button type="button" disabled={pending || !text.trim()} onClick={() => start(async () => { const r = await send(text.trim()); if (r?.error) setErr(r.error); else setD(null); })}
          className="flex h-9 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-[13.5px] font-semibold text-white disabled:opacity-50">
          <Send size={14} /> Yuborish
        </button>
        <button type="button" onClick={() => setEdit((v) => !v)} className="h-9 rounded-full bg-ink/[0.06] px-4 text-[13.5px] font-medium">{edit ? 'Tayyor' : 'Tahrirlash'}</button>
      </div>
    </div>
  );
}
