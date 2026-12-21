'use client';

import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { askLandingAiAction, landingChatLeadAction } from '@/lib/actions/landing-ai';

type M = { role: 'user' | 'assistant'; content: string };
const QUICK = ['Tariflar qancha?', "Billz'dan ko'chsa bo'ladimi?", 'Bepul sinov bormi?', 'Telefonda ishlaydimi?'];

/** merko.uz: pastki o'ng burchakdagi AI maslahatchi — savollarga javob va ariza. */
export function LeadChat() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<M[]>([{ role: 'assistant', content: "Assalomu alaykum! 👋 Men Merko AI maslahatchisiman. Tariflar, imkoniyatlar yoki Billz'dan ko'chish haqida so'rang." }]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [lead, setLead] = useState<'hidden' | 'form' | 'done'>('hidden');
  const [err, setErr] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy, lead]);

  async function ask(q: string) {
    const t = q.trim();
    if (!t || busy) return;
    const next = [...msgs, { role: 'user' as const, content: t }];
    setMsgs(next);
    setText('');
    setBusy(true);
    const r = await askLandingAiAction(next.slice(1)).catch(() => ({ error: 'Ulanishda xato' }) as { answer?: string; wantsLead?: boolean; error?: string });
    setBusy(false);
    setMsgs((m) => [...m, { role: 'assistant', content: r.answer ?? r.error ?? 'Xato' }]);
    if ((r.wantsLead || r.error) && lead === 'hidden') setLead('form');
  }

  async function sendLead(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setErr('');
    const r = await landingChatLeadAction({ name: String(fd.get('name') || ''), phone: String(fd.get('phone') || ''), summary: msgs.filter((m) => m.role === 'user').map((m) => m.content).join(' | ') });
    if (r.error) setErr(r.error);
    else setLead('done');
  }

  return (
    <>
      {!open && (
        <button type="button" onClick={() => setOpen(true)} aria-label="Merko AI maslahatchi"
          className="fixed bottom-5 right-5 z-50 flex h-14 items-center gap-2 rounded-full bg-[#4745DB] px-5 font-semibold text-white shadow-[0_12px_30px_rgba(71,69,219,0.45)] transition active:scale-95">
          <MessageCircle size={22} /> Savol berish
        </button>
      )}
      {open && (
        <div className="fixed bottom-0 right-0 z-50 flex h-[min(620px,100dvh)] w-full flex-col overflow-hidden bg-white shadow-2xl sm:bottom-5 sm:right-5 sm:w-[380px] sm:rounded-[24px]">
          <div className="flex items-center gap-3 bg-[#4745DB] px-4 py-3 text-white">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/20 font-bold">M</span>
            <span className="flex-1"><b className="block">Merko AI maslahatchi</b><small className="text-white/80">Darhol javob beradi</small></span>
            <button type="button" onClick={() => setOpen(false)} aria-label="Yopish" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-white/15"><X size={20} /></button>
          </div>
          <div ref={box} className="flex-1 space-y-2 overflow-y-auto bg-[#F6F6FB] p-3 text-[15px] text-[#15153A]">
            {msgs.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <p className={`max-w-[85%] whitespace-pre-wrap rounded-[18px] px-3.5 py-2 leading-[1.4] ${m.role === 'user' ? 'bg-[#4745DB] text-white' : 'bg-white shadow-sm'}`}>{m.content.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*/g, '')}</p>
              </div>
            ))}
            {busy && <p className="w-fit rounded-[18px] bg-white px-3.5 py-2 text-[#9A9AB3] shadow-sm">yozmoqda…</p>}
            {msgs.length === 1 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {QUICK.map((q) => <button key={q} type="button" onClick={() => ask(q)} className="rounded-full bg-white px-3 py-1.5 text-[14px] font-medium text-[#4745DB] shadow-sm">{q}</button>)}
              </div>
            )}
            {lead === 'form' && (
              <form onSubmit={sendLead} className="space-y-2 rounded-[18px] bg-white p-3 shadow-sm">
                <p className="font-semibold">Ariza qoldiring — operatorimiz qo‘ng‘iroq qiladi</p>
                <input name="name" required placeholder="Ismingiz" className="h-11 w-full rounded-xl border border-[#15153A]/10 px-3 outline-none focus:border-[#4745DB]" />
                <input name="phone" required inputMode="tel" placeholder="+998 __ ___ __ __" className="h-11 w-full rounded-xl border border-[#15153A]/10 px-3 outline-none focus:border-[#4745DB]" />
                {err && <p className="text-[13px] text-red-600">{err}</p>}
                <button className="h-11 w-full rounded-xl bg-[#4745DB] font-semibold text-white">Yuborish</button>
              </form>
            )}
            {lead === 'done' && <p className="rounded-[18px] bg-emerald-50 p-3 text-emerald-700">✅ Rahmat! Operatorimiz tez orada bog‘lanadi.</p>}
          </div>
          <form onSubmit={(e) => { e.preventDefault(); void ask(text); }} className="flex gap-2 border-t border-[#15153A]/10 p-2.5">
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Savolingizni yozing…" className="h-11 flex-1 rounded-full bg-[#F6F6FB] px-4 outline-none" />
            <button disabled={!text.trim() || busy} aria-label="Yuborish" className="flex h-11 w-11 items-center justify-center rounded-full bg-[#4745DB] text-white disabled:opacity-40"><Send size={18} /></button>
          </form>
        </div>
      )}
    </>
  );
}
