'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight, MessageSquarePlus } from 'lucide-react';
import { SubpageHeader } from '@/components/settings/ios-list';
import { createTicketAction, type Ticket } from '@/lib/actions/support';
import { TicketThread } from './ticket-thread';

export const TICKET_STATUS = {
  new: { label: 'Yangi', cls: 'bg-rose/[0.1] text-rose' },
  open: { label: 'Jarayonda', cls: 'bg-amber/[0.15] text-amber' },
  resolved: { label: 'Hal bo‘ldi', cls: 'bg-sage/[0.12] text-sage' },
} as const;

const input = 'w-full rounded-2xl bg-ink/[0.05] px-4 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/30';

/** Biznes tomoni: Merko'ga murojaatlar ro'yxati, yangi murojaat va yozishma. */
export function SupportView({ tickets }: { tickets: Ticket[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [creating, setCreating] = useState(tickets.length === 0);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [err, setErr] = useState('');
  const [pending, start] = useTransition();

  function create() {
    setErr('');
    start(async () => {
      const r = await createTicketAction({ subject, body });
      if (r.error) return setErr(r.error);
      setSubject('');
      setBody('');
      setCreating(false);
      router.refresh();
      if (r.id) setOpen(r.id);
    });
  }

  if (open) {
    const t = tickets.find((x) => x.id === open);
    return (
      <div className="mx-auto max-w-2xl space-y-3 pb-8">
        <button type="button" onClick={() => setOpen(null)} className="flex items-center gap-1 text-[16px] font-medium text-rose">
          <ChevronLeft size={22} /> Murojaatlar
        </button>
        <div className="rounded-3xl bg-surface p-4">
          <p className="text-[19px] font-bold text-ink">{t?.subject ?? 'Murojaat'}</p>
          <TicketThread ticketId={open} onChanged={() => router.refresh()} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-3 pb-8">
      <SubpageHeader title="Murojaatlar" backHref="/help" />

      {creating ? (
        <section className="space-y-3 rounded-3xl bg-surface p-4">
          <p className="text-[19px] font-bold text-ink">Yangi murojaat</p>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={140} placeholder="Mavzu (masalan: chek chiqmayapti)" className={`${input} h-14`} />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder="Muammoni batafsil yozing: qaysi bo'limda, nima qildingiz, nima chiqdi…"
            className={`${input} resize-none py-3`}
          />
          {err && <p className="text-[14px] text-danger">{err}</p>}
          <div className="flex gap-2">
            {tickets.length > 0 && (
              <button type="button" onClick={() => setCreating(false)} className="h-14 flex-1 rounded-2xl bg-ink/[0.05] text-[16px] font-semibold text-ink/70">
                Bekor qilish
              </button>
            )}
            <button type="button" onClick={create} disabled={pending} className="h-14 flex-[2] rounded-2xl bg-rose text-[16px] font-semibold text-white disabled:opacity-50">
              {pending ? 'Yuborilmoqda…' : 'Yuborish'}
            </button>
          </div>
          <p className="text-[13px] text-warm-gray">Javob shu yerda va Telegram botda keladi.</p>
        </section>
      ) : (
        <button type="button" onClick={() => setCreating(true)} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-rose text-[16px] font-semibold text-white">
          <MessageSquarePlus size={20} /> Yangi murojaat
        </button>
      )}

      {tickets.length > 0 && (
        <section className="overflow-hidden rounded-3xl bg-surface">
          {tickets.map((t, i) => {
            const st = TICKET_STATUS[t.status] ?? TICKET_STATUS.new;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setOpen(t.id)}
                className={`flex w-full items-center gap-3 px-5 py-4 text-left active:bg-ink/[0.03] ${i ? 'border-t border-ink/[0.06]' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold text-ink">{t.subject}</span>
                  <span className="mt-0.5 flex items-center gap-2 text-[13px] text-warm-gray">
                    <span className={`rounded-full px-2 py-0.5 text-[12px] font-semibold ${st.cls}`}>{st.label}</span>
                    {t.last_from === 'merko' && t.status !== 'resolved' && <span className="font-semibold text-rose">Merko javob berdi</span>}
                  </span>
                </span>
                <ChevronRight size={18} className="text-ink/25" />
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}
