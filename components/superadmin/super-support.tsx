'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bug, History, MessageSquare, X } from 'lucide-react';
import { setTicketStatusAction, type Ticket } from '@/lib/actions/support';
import { TicketThread } from '@/components/support/ticket-thread';
import { TICKET_STATUS } from '@/components/support/support-view';
import { SuperChat } from '@/components/superadmin/super-chat';
import type { ChatThread } from '@/lib/actions/support-chat';

type Err = { id: string; tenant_name: string; path: string | null; message: string | null; digest: string | null; user_agent: string | null; created_at: string };
type Audit = { id: string; actor_name: string | null; tenant_name: string; action: string; details: string | null; created_at: string };

const when = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export function SuperSupport({
  tickets,
  chats,
  errors,
  audit,
  initialTab,
  initialChat = null,
}: {
  tickets: Ticket[];
  chats: ChatThread[];
  errors: Err[];
  audit: Audit[];
  initialTab: 'tickets' | 'errors' | 'audit';
  initialChat?: string | null;
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [pending, start] = useTransition();
  const waiting = chats.filter((c) => c.waiting > 0).length;

  const shown = tickets.filter((t) => (filter === 'all' ? true : filter === 'resolved' ? t.status === 'resolved' : t.status !== 'resolved'));
  const cur = tickets.find((t) => t.id === open);

  function setStatus(id: string, s: 'new' | 'open' | 'resolved') {
    start(async () => {
      await setTicketStatusAction(id, s);
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Yordam</h1>
        <p className="text-[15px] text-warm-gray">Bizneslar bilan chat, tizim xatolari va bosh admin harakatlari</p>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {(
          [
            ['tickets', 'Chatlar', MessageSquare, waiting],
            ['errors', 'Xatolar', Bug, errors.filter((e) => Date.now() - Date.parse(e.created_at) < 86400000).length],
            ['audit', 'Harakatlar tarixi', History, 0],
          ] as const
        ).map(([k, label, Icon, n]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px] font-semibold ${tab === k ? 'bg-rose text-white' : 'bg-surface text-ink/70'}`}
          >
            <Icon size={17} /> {label}
            {n > 0 && <span className={`rounded-full px-2 text-[12px] ${tab === k ? 'bg-white/25' : 'bg-danger text-white'}`}>{n}</span>}
          </button>
        ))}
      </div>

      {tab === 'tickets' && <SuperChat initial={chats} initialChat={initialChat} />}

      {tab === 'errors' && (
        <section className="overflow-hidden rounded-[24px] bg-surface">
          {errors.length === 0 && <p className="px-5 py-8 text-center text-[14px] text-warm-gray">Xato yo&apos;q 🎉</p>}
          {errors.map((e) => (
            <div key={e.id} className="border-t border-ink/[0.06] px-5 py-3 first:border-t-0">
              <p className="text-[14px] font-semibold text-danger">{e.message || "Noma'lum xato"}</p>
              <p className="mt-0.5 text-[12px] text-warm-gray">
                {when(e.created_at)} · {e.tenant_name || '—'} · <span className="font-data">{e.path}</span>
                {e.digest ? ` · digest ${e.digest}` : ''}
              </p>
              {e.user_agent && <p className="truncate text-[11px] text-warm-gray/80">{e.user_agent}</p>}
            </div>
          ))}
        </section>
      )}

      {tab === 'audit' && (
        <section className="overflow-hidden rounded-[24px] bg-surface">
          {audit.length === 0 && <p className="px-5 py-8 text-center text-[14px] text-warm-gray">Hali yozuv yo&apos;q</p>}
          {audit.map((a) => (
            <div key={a.id} className="flex flex-wrap items-baseline gap-x-3 border-t border-ink/[0.06] px-5 py-3 first:border-t-0">
              <span className="w-[120px] shrink-0 text-[13px] tabular-nums text-warm-gray">{when(a.created_at)}</span>
              <span className="text-[14px] font-semibold text-ink">{a.actor_name || 'Admin'}</span>
              <span className="text-[14px] text-ink/80">{a.action}</span>
              {a.tenant_name && <span className="text-[14px] text-rose">{a.tenant_name}</span>}
              {a.details && <span className="text-[13px] text-warm-gray">· {a.details}</span>}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
