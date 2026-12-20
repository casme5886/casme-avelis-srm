'use client';

import { useEffect, useState, useTransition } from 'react';
import { Bot, Copy, KeyRound } from 'lucide-react';
import { createAgentTokenAction, getAgentLinkAction, setSupportAiAutoAction } from '@/lib/actions/support-chat';

/** AI Agent Markazi bilan ulanish: kalit yaratish (bir marta ko'rsatiladi) va avtomatik AI javoblar. */
export function AgentLinkCard() {
  const [st, setSt] = useState<{ linked: boolean; auto: boolean } | null>(null);
  const [token, setToken] = useState('');
  const [msg, setMsg] = useState('');
  const [pending, start] = useTransition();
  useEffect(() => { getAgentLinkAction().then(setSt).catch(() => null); }, []);
  if (!st) return null;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-[22px] bg-surface p-4">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-600"><Bot size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold text-ink">AI support agenti</p>
        <p className="text-[12.5px] text-warm-gray">
          {st.linked ? 'AI Agent Markazi ulangan' : 'AI Agent Markazi hali ulanmagan'} · «Qanday qilinadi» savollariga avtomatik javob: {st.auto ? 'yoqilgan' : "o'chirilgan"}
        </p>
      </div>
      <button type="button" disabled={pending} onClick={() => start(async () => { await setSupportAiAutoAction(!st.auto); setSt({ ...st, auto: !st.auto }); })} className="h-9 rounded-full bg-ink/[0.06] px-4 text-[13px] font-medium">
        {st.auto ? "Avto-javobni o'chirish" : 'Avto-javobni yoqish'}
      </button>
      <button type="button" disabled={pending} onClick={() => { if (st.linked && !confirm('Yangi kalit yaratilsa, eskisi ishlamay qoladi. Davom etaymi?')) return; start(async () => { const r = await createAgentTokenAction(); if (r.error) setMsg(r.error); else { setToken(r.token!); setSt({ ...st, linked: true }); } }); }}
        className="flex h-9 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-[13px] font-semibold text-white">
        <KeyRound size={14} /> {st.linked ? 'Yangi kalit' : 'Ulash kaliti yaratish'}
      </button>
      {token && (
        <div className="w-full rounded-xl bg-amber-500/10 p-3 text-[13px]">
          <p className="mb-1 font-semibold">Kalit faqat hozir ko&apos;rinadi — nusxalab, AI Agent Markazi → Sozlamalar → Merko maydoniga qo&apos;ying:</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg bg-surface px-2 py-1.5">{token}</code>
            <button type="button" onClick={() => { void navigator.clipboard?.writeText(token); setMsg('Nusxalandi'); }} className="flex h-8 w-8 items-center justify-center rounded-full bg-ink/[0.06]" aria-label="Nusxalash"><Copy size={14} /></button>
          </div>
        </div>
      )}
      {msg && <p className="w-full text-[12.5px] text-warm-gray">{msg}</p>}
    </div>
  );
}
