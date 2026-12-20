'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Loader2, Send, Sparkles, Headset, RotateCcw } from 'lucide-react';
import { askMerkoAiAction, escalateAiChatAction } from '@/lib/actions/ai-assistant';

type Msg = { role: 'user' | 'assistant'; content: string; error?: boolean; escalate?: boolean };
const KEY = 'merko:ai-chat';
const QUICK = ['Mahsulotni qanday qo‘shaman?', 'Tovarni qanday qaytaraman?', 'Xodimga tannarxni qanday ko‘rsataman?', 'Kirim qanday qilinadi?'];

/** [matn](/yo'l) havolalari va **qalin** matn — oddiy ko'rinishda */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*)/g);
  return (
    <>
      {parts.map((p, i) => {
        const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(p);
        if (link) {
          const href = link[2];
          return href.startsWith('/') ? (
            <Link key={i} href={href} className="font-semibold text-rose underline underline-offset-2">
              {link[1]}
            </Link>
          ) : (
            <a key={i} href={href} target="_blank" rel="noreferrer" className="font-semibold text-rose underline underline-offset-2">
              {link[1]}
            </a>
          );
        }
        const b = /^\*\*([^*]+)\*\*$/.exec(p);
        if (b) return <strong key={i}>{b[1]}</strong>;
        return <Fragment key={i}>{p.replace(/^#{1,4}\s+/gm, '')}</Fragment>;
      })}
    </>
  );
}

export function AiChat() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendErr, setSendErr] = useState('');
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const s = JSON.parse(sessionStorage.getItem(KEY) ?? '[]');
      if (Array.isArray(s)) setMsgs(s);
    } catch {
      /* jim */
    }
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30)));
    } catch {
      /* jim */
    }
    box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, busy]);

  async function ask(q = text) {
    const body = q.trim();
    if (!body || busy) return;
    setText('');
    const next = [...msgs.filter((m) => !m.error), { role: 'user' as const, content: body }];
    setMsgs(next);
    setBusy(true);
    const r = await askMerkoAiAction(next.map(({ role, content }) => ({ role, content }))).catch(() => ({ ok: false as const, error: 'Aloqa xatosi' }));
    setBusy(false);
    setMsgs((m) => [...m, r.ok ? { role: 'assistant', content: r.answer, escalate: r.escalate } : { role: 'assistant', content: r.error, error: true }]);
  }

  async function toOperator() {
    if (sending) return;
    setSending(true);
    setSendErr('');
    const r = await escalateAiChatAction(msgs.filter((m) => !m.error).map(({ role, content }) => ({ role, content }))).catch(() => ({ error: 'Aloqa xatosi' }));
    setSending(false);
    if (r.error) return setSendErr(r.error);
    router.push('/help/support');
  }

  const last = msgs[msgs.length - 1];
  const needOperator = !!last && last.role === 'assistant' && (last.escalate || last.error);

  return (
    <div className="mx-auto flex h-[calc(100dvh-170px)] min-h-[480px] max-w-3xl flex-col overflow-hidden rounded-[24px] bg-surface md:h-[calc(100dvh-130px)]">
      <div data-own-header className="flex items-center gap-3 border-b border-ink/[0.06] px-3 py-3 sm:px-4">
        <Link href="/help" className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-ink/[0.05]" aria-label="Orqaga">
          <ChevronLeft size={22} />
        </Link>
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose text-white">
          <Sparkles size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <h1 className="truncate text-[16.5px] font-semibold text-ink">Merko AI yordamchi</h1>
          <span className="block text-[12.5px] text-warm-gray">Merko bo‘yicha savollarga darhol javob beradi</span>
        </span>
        {msgs.length > 0 && (
          <button type="button" onClick={() => setMsgs([])} aria-label="Yangi suhbat" className="flex h-9 w-9 items-center justify-center rounded-full text-warm-gray hover:bg-ink/[0.05]">
            <RotateCcw size={18} />
          </button>
        )}
      </div>

      <div ref={box} className="flex-1 space-y-3 overflow-y-auto px-3 py-4 sm:px-5">
        {msgs.length === 0 && (
          <div className="mx-auto max-w-md pt-6 text-center">
            <p className="text-[16px] font-semibold text-ink">Savolingizni yozing</p>
            <p className="mt-1 text-[14px] text-warm-gray">Qaysi bo‘lim qayerda, qanday qo‘shish, o‘chirish yoki sozlash — so‘rang.</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {QUICK.map((q) => (
                <button key={q} type="button" onClick={() => ask(q)} className="rounded-full bg-rose/[0.08] px-3.5 py-2 text-[14px] font-medium text-rose active:opacity-70">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
            <div
              className={
                'max-w-[85%] whitespace-pre-wrap rounded-[20px] px-4 py-2.5 text-[15px] leading-relaxed ' +
                (m.role === 'user' ? 'rounded-br-md bg-rose text-white' : m.error ? 'rounded-bl-md bg-danger/[0.08] text-danger' : 'rounded-bl-md bg-ink/[0.05] text-ink')
              }
            >
              {m.role === 'assistant' ? <Rich text={m.content} /> : m.content}
            </div>
          </div>
        ))}
        {busy && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-[20px] rounded-bl-md bg-ink/[0.05] px-4 py-3 text-[14px] text-warm-gray">
              <Loader2 size={16} className="animate-spin" /> Javob yozilmoqda…
            </div>
          </div>
        )}
        {msgs.some((m) => m.role === 'assistant') && !busy && (
          <div className="flex flex-col items-center gap-1.5 pt-1">
            <button
              type="button"
              onClick={() => void toOperator()}
              disabled={sending}
              className={
                'flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium disabled:opacity-60 ' +
                (needOperator ? 'bg-rose text-white' : 'bg-ink/[0.05] text-ink')
              }
            >
              {sending ? <Loader2 size={15} className="animate-spin" /> : <Headset size={15} />}
              {needOperator ? 'Suhbatni operatorga yuborish' : 'Javob yordam bermadimi? Operatorga yuborish'}
            </button>
            <span className="text-[12px] text-warm-gray">Operator shu suhbatni ko‘rib, <Link href="/help/support" className="underline">Qo‘llab-quvvatlash</Link> chatida javob beradi</span>
            {sendErr && <span className="text-[12.5px] text-danger">{sendErr}</span>}
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void ask();
        }}
        className="flex items-end gap-2 border-t border-ink/[0.06] p-3"
      >
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void ask();
            }
          }}
          rows={1}
          maxLength={2000}
          placeholder="Savol yozing…"
          className="max-h-32 min-h-[44px] flex-1 resize-none rounded-[22px] bg-ink/[0.05] px-4 py-2.5 text-[16px] text-ink outline-none placeholder:text-warm-gray"
        />
        <button type="submit" disabled={busy || !text.trim()} aria-label="Yuborish" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose text-white disabled:opacity-40">
          <Send size={18} />
        </button>
      </form>
    </div>
  );
}
