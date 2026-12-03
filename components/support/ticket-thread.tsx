'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Send } from 'lucide-react';
import { getTicketAction, replyTicketAction, type Ticket, type TicketMessage } from '@/lib/actions/support';

const time = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Murojaat yozishmasi (chat). `merkoSide` — bosh admin tomonidan ko'rilyaptimi. */
export function TicketThread({ ticketId, merkoSide = false, onChanged }: { ticketId: string; merkoSide?: boolean; onChanged?: () => void }) {
  const [data, setData] = useState<{ ticket: Ticket; messages: TicketMessage[] } | null>(null);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();
  const end = useRef<HTMLDivElement>(null);

  const load = () => getTicketAction(ticketId).then(setData);
  useEffect(() => {
    void load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ticketId]);
  useEffect(() => end.current?.scrollIntoView({ block: 'end' }), [data?.messages.length]);

  function send() {
    if (!text.trim()) return;
    setErr('');
    start(async () => {
      const r = await replyTicketAction(ticketId, text, merkoSide);
      if (r.error) return setErr(r.error);
      setText('');
      await load();
      onChanged?.();
    });
  }

  if (!data) return <p className="py-10 text-center text-warm-gray">Yuklanmoqda…</p>;
  return (
    <div className="flex flex-col">
      <div className="space-y-2.5 py-2">
        {data.messages.map((m) => {
          const mine = merkoSide ? m.from_merko : !m.from_merko;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-[20px] px-4 py-2.5 ${mine ? 'rounded-br-md bg-rose text-white' : 'rounded-bl-md bg-ink/[0.06] text-ink'}`}>
                <p className={`text-[12px] font-semibold ${mine ? 'text-white/80' : 'text-rose'}`}>{m.from_merko ? 'Merko' : m.author_name || 'Biznes'}</p>
                <p className="whitespace-pre-wrap text-[15px] leading-snug">{m.body}</p>
                <p className={`mt-1 text-right text-[11px] ${mine ? 'text-white/70' : 'text-warm-gray'}`}>{time(m.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      {err && <p className="mb-2 text-[14px] text-danger">{err}</p>}
      <div className="sticky bottom-0 flex items-end gap-2 bg-surface pt-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={2}
          placeholder="Xabar yozing…"
          className="min-h-[52px] flex-1 resize-none rounded-2xl bg-ink/[0.05] px-4 py-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30"
        />
        <button
          type="button"
          onClick={send}
          disabled={pending || !text.trim()}
          aria-label="send"
          className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl bg-rose text-white disabled:opacity-40"
        >
          <Send size={20} />
        </button>
      </div>
    </div>
  );
}
