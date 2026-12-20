'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ArrowDown, Check, CheckCheck, Send } from 'lucide-react';
import type { ChatMsg } from '@/lib/actions/support-chat';

const TZ = 'Asia/Tashkent';
const hm = (d: string) => new Date(d).toLocaleTimeString('ru-RU', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
const dayKey = (d: string) => new Date(d).toLocaleDateString('ru-RU', { timeZone: TZ });
function dayLabel(d: string) {
  const k = dayKey(d);
  if (k === dayKey(new Date().toISOString())) return 'Bugun';
  if (k === dayKey(new Date(Date.now() - 86400000).toISOString())) return 'Kecha';
  return new Date(d).toLocaleDateString('uz-UZ', { timeZone: TZ, day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Messenjer ko'rinishidagi chat oynasi (biznes ↔ Merko).
 * `mine(m)` — xabar shu tomonnikimi; `load` har 5 soniyada qayta chaqiriladi.
 */
/** [Matn](/yo'l) va **qalin** ni bosiladigan havola/qalin matnga aylantiradi (faqat ilova ichidagi yo'llar). */
function linkify(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\[([^\]]{1,80})\]\((\/[^\s)]{0,200})\)|\*\*([^*]{1,200})\*\*/g;
  let last = 0, m: RegExpExecArray | null, k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1]) out.push(<Link key={k++} href={m[2]} className="font-semibold text-rose underline underline-offset-2">{m[1]}</Link>);
    else out.push(<b key={k++}>{m[3]}</b>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function ChatWindow({
  load,
  send,
  mine,
  otherName,
  emptyTitle,
  quick,
  typing,
  className = '',
}: {
  load: () => Promise<ChatMsg[]>;
  send: (text: string) => Promise<{ error?: string }>;
  mine: (m: ChatMsg) => boolean;
  otherName: (m: ChatMsg) => string;
  emptyTitle: string;
  quick?: string[];
  typing?: string;
  className?: string;
}) {
  const [msgs, setMsgs] = useState<ChatMsg[] | null>(null);
  const [pending, setPending] = useState<{ id: string; body: string; created_at: string; failed?: boolean }[]>([]);
  const [text, setText] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const box = useRef<HTMLDivElement>(null);
  const ta = useRef<HTMLTextAreaElement>(null);
  const firstLoad = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const m = await load();
      setMsgs(m);
    } catch {
      setMsgs((x) => x ?? []);
    }
  }, [load]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => {
      if (!document.hidden) void refresh();
    }, 5000);
    return () => clearInterval(t);
  }, [refresh]);

  const count = (msgs?.length ?? 0) + pending.length;
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || msgs === null) return;
    if (firstLoad.current || atBottom) el.scrollTop = el.scrollHeight;
    firstLoad.current = false;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, msgs === null]);

  const onScroll = () => {
    const el = box.current;
    if (el) setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  };

  async function submit(body = text) {
    const b = body.trim();
    if (!b) return;
    const tmp = { id: 'tmp-' + Date.now(), body: b, created_at: new Date().toISOString() };
    setPending((p) => [...p, tmp]);
    setText('');
    setAtBottom(true);
    if (ta.current) ta.current.style.height = '';
    const r = await send(b).catch((e) => ({ error: e instanceof Error ? e.message : 'Xatolik' }));
    if (r.error) {
      setPending((p) => p.map((x) => (x.id === tmp.id ? { ...x, failed: true } : x)));
      return;
    }
    await refresh();
    setPending((p) => p.filter((x) => x.id !== tmp.id));
  }

  const all: (ChatMsg & { tmp?: boolean; failed?: boolean })[] = [
    ...(msgs ?? []),
    ...pending.map((p) => ({ id: p.id, ticket_id: '', from_merko: false, author_name: null, body: p.body, created_at: p.created_at, tmp: true, failed: p.failed })),
  ];

  return (
    <div className={`relative flex min-h-0 flex-col ${className}`}>
      <div ref={box} onScroll={onScroll} className="min-h-0 flex-1 overflow-y-auto bg-[radial-gradient(circle_at_1px_1px,rgb(var(--ink)/0.045)_1px,transparent_0)] [background-size:18px_18px] px-3 py-4 sm:px-5">
        {msgs === null ? (
          <p className="py-16 text-center text-warm-gray">Yuklanmoqda…</p>
        ) : all.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 py-10 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-rose/10 text-3xl">💬</span>
            <p className="text-[17px] font-semibold text-ink">{emptyTitle}</p>
            {quick?.length ? (
              <div className="flex flex-wrap justify-center gap-2">
                {quick.map((q) => (
                  <button key={q} type="button" onClick={() => submit(q)} className="rounded-full bg-surface px-3.5 py-2 text-[14px] font-medium text-rose shadow-sm">
                    {q}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          all.map((m, i) => {
            const own = m.tmp ? true : mine(m);
            const prev = all[i - 1];
            const newDay = !prev || dayKey(prev.created_at) !== dayKey(m.created_at);
            const sameAuthor = prev && !newDay && (prev.tmp ? true : mine(prev)) === own && Date.parse(m.created_at) - Date.parse(prev.created_at) < 5 * 60000;
            const newTopic = !m.tmp && prev && !prev.tmp && prev.ticket_id && m.ticket_id && prev.ticket_id !== m.ticket_id;
            return (
              <div key={m.id}>
                {newDay && (
                  <div className="my-3 flex justify-center">
                    <span className="rounded-full bg-surface/90 px-3 py-1 text-[12px] font-medium text-warm-gray shadow-sm">{dayLabel(m.created_at)}</span>
                  </div>
                )}
                {newTopic && m.subject && (
                  <div className="my-2 flex justify-center">
                    <span className="max-w-[80%] truncate rounded-full bg-rose/[0.08] px-3 py-1 text-[11.5px] font-medium text-rose">📌 {m.subject}</span>
                  </div>
                )}
                <div className={`flex ${own ? 'justify-end' : 'justify-start'} ${sameAuthor ? 'mt-0.5' : 'mt-2'}`}>
                  <div
                    className={`max-w-[82%] px-3.5 py-2 shadow-[0_1px_1px_rgb(0_0_0/0.06)] sm:max-w-[70%] ${
                      own ? `bg-rose text-white ${sameAuthor ? 'rounded-[18px]' : 'rounded-[18px] rounded-br-[6px]'}` : `bg-surface text-ink ${sameAuthor ? 'rounded-[18px]' : 'rounded-[18px] rounded-bl-[6px]'}`
                    } ${m.failed ? 'opacity-60' : ''}`}
                  >
                    {!own && !sameAuthor && <p className="mb-0.5 text-[12.5px] font-semibold text-rose">{otherName(m)}</p>}
                    <p className="whitespace-pre-wrap break-words text-[15px] leading-[1.38]">{own ? m.body : linkify(m.body)}</p>
                    <p className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${own ? 'text-white/75' : 'text-warm-gray'}`}>
                      {m.failed ? 'Yuborilmadi' : hm(m.created_at)}
                      {own && !m.failed ? m.tmp ? <Check size={13} /> : <CheckCheck size={13} /> : null}
                    </p>
                  </div>
                </div>
                {m.failed && (
                  <div className="mt-1 flex justify-end">
                    <button
                      type="button"
                      className="text-[12px] font-semibold text-danger"
                      onClick={() => {
                        setPending((p) => p.filter((x) => x.id !== m.id));
                        void submit(m.body);
                      }}
                    >
                      Qayta yuborish
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
        {typing && pending.some((p) => !p.failed) && (
          <div className="mt-2 flex justify-start">
            <div className="flex items-center gap-2 rounded-[18px] rounded-bl-[6px] bg-surface px-3.5 py-2.5 text-[13.5px] text-warm-gray shadow-[0_1px_1px_rgb(0_0_0/0.06)]">
              <span className="flex gap-1">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-rose" />
              </span>
              {typing}
            </div>
          </div>
        )}
      </div>

      {!atBottom && (
        <button
          type="button"
          onClick={() => box.current?.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' })}
          className="absolute bottom-[84px] right-4 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-ink shadow-lg"
          aria-label="Pastga"
        >
          <ArrowDown size={18} />
        </button>
      )}

      <div className="flex items-end gap-2 border-t border-ink/[0.06] bg-surface px-3 py-2.5 sm:px-4">
        <textarea
          ref={ta}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            e.target.style.height = 'auto';
            e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px';
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
              e.preventDefault();
              void submit();
            }
          }}
          rows={1}
          placeholder="Xabar yozing…"
          enterKeyHint="send"
          className="max-h-[140px] min-h-[46px] flex-1 resize-none rounded-[22px] bg-ink/[0.05] px-4 py-3 text-[16px] leading-snug text-ink outline-none focus:ring-2 focus:ring-rose/30"
        />
        <button
          type="button"
          onClick={() => submit()}
          disabled={!text.trim()}
          aria-label="Yuborish"
          className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-rose text-white transition active:scale-95 disabled:opacity-40"
        >
          <Send size={19} />
        </button>
      </div>
    </div>
  );
}
