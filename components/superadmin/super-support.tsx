'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bug, History, MessageSquare, X } from 'lucide-react';
import { setTicketStatusAction, type Ticket } from '@/lib/actions/support';
import { TicketThread } from '@/components/support/ticket-thread';
import { TICKET_STATUS } from '@/components/support/support-view';

type Err = { id: string; tenant_name: string; path: string | null; message: string | null; digest: string | null; user_agent: string | null; created_at: string };
type Audit = { id: string; actor_name: string | null; tenant_name: string; action: string; details: string | null; created_at: string };

const when = (d: string) =>
  new Date(d).toLocaleString('ru-RU', { timeZone: 'Asia/Tashkent', day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

export function SuperSupport({
  tickets,
  errors,
  audit,
  initialTab,
}: {
  tickets: Ticket[];
  errors: Err[];
  audit: Audit[];
  initialTab: 'tickets' | 'errors' | 'audit';
}) {
  const router = useRouter();
  const [tab, setTab] = useState(initialTab);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [pending, start] = useTransition();
  const waiting = tickets.filter((t) => t.status !== 'resolved' && t.last_from === 'tenant').length;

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
        <p className="text-[15px] text-warm-gray">Bizneslar murojaatlari, tizim xatolari va bosh admin harakatlari</p>
      </div>

      <div className="flex gap-2 overflow-x-auto">
        {(
          [
            ['tickets', 'Murojaatlar', MessageSquare, waiting],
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

      {tab === 'tickets' && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <section className="overflow-hidden rounded-[24px] bg-surface">
            <div className="flex gap-1 border-b border-ink/[0.06] p-2">
              {(
                [
                  ['active', 'Faol'],
                  ['resolved', 'Hal bo‘lgan'],
                  ['all', 'Hammasi'],
                ] as const
              ).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilter(k)}
                  className={`h-9 flex-1 rounded-full text-[14px] font-medium ${filter === k ? 'bg-rose/[0.1] text-rose' : 'text-ink/60'}`}
                >
                  {l}
                </button>
              ))}
            </div>
            {shown.length === 0 && <p className="px-5 py-8 text-center text-[14px] text-warm-gray">Murojaat yo&apos;q</p>}
            {shown.map((t) => {
              const st = TICKET_STATUS[t.status] ?? TICKET_STATUS.new;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setOpen(t.id)}
                  className={`block w-full border-t border-ink/[0.06] px-5 py-3.5 text-left first:border-t-0 ${open === t.id ? 'bg-rose/[0.05]' : 'hover:bg-ink/[0.02]'}`}
                >
                  <div className="flex items-center gap-2">
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-ink">{t.subject}</span>
                    {t.last_from === 'tenant' && t.status !== 'resolved' && <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-danger" title="Javob kutyapti" />}
                  </div>
                  <p className="mt-0.5 flex items-center gap-2 text-[12px] text-warm-gray">
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${st.cls}`}>{st.label}</span>
                    {t.tenant_name} · {t.author_name} · {when(t.updated_at)}
                  </p>
                </button>
              );
            })}
          </section>

          <section className="rounded-[24px] bg-surface p-4">
            {!cur ? (
              <p className="py-16 text-center text-[15px] text-warm-gray">Chapdan murojaatni tanlang</p>
            ) : (
              <>
                <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[18px] font-bold text-ink">{cur.subject}</p>
                    <Link href={`/superadmin/${cur.tenant_id}`} className="text-[14px] text-rose">
                      {cur.tenant_name}
                    </Link>
                  </div>
                  <div className="flex gap-1.5">
                    {cur.status !== 'resolved' ? (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => setStatus(cur.id, 'resolved')}
                        className="h-9 rounded-full bg-sage/[0.12] px-3.5 text-[13px] font-semibold text-sage"
                      >
                        ✓ Hal bo&apos;ldi
                      </button>
                    ) : (
                      <button type="button" disabled={pending} onClick={() => setStatus(cur.id, 'open')} className="h-9 rounded-full bg-ink/[0.05] px-3.5 text-[13px] font-semibold text-ink/70">
                        Qayta ochish
                      </button>
                    )}
                    <button type="button" onClick={() => setOpen(null)} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.05]" aria-label="close">
                      <X size={16} />
                    </button>
                  </div>
                </div>
                <TicketThread key={cur.id} ticketId={cur.id} merkoSide onChanged={() => router.refresh()} />
              </>
            )}
          </section>
        </div>
      )}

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
