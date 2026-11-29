'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { Phone, UserPlus } from 'lucide-react';
import { setLeadStatusAction } from '@/lib/actions/leads';

type Lead = Awaited<ReturnType<typeof import('@/lib/actions/leads').listLeadsAction>>[number];

const STATUS: { v: Lead['status']; label: string; cls: string }[] = [
  { v: 'new', label: 'Yangi', cls: 'bg-rose text-white' },
  { v: 'contacted', label: "Bog'lanildi", cls: 'bg-amber/20 text-amber' },
  { v: 'won', label: 'Mijoz bo\'ldi', cls: 'bg-sage/20 text-sage' },
  { v: 'lost', label: 'Rad etdi', cls: 'bg-ink/10 text-warm-gray' },
];

export function LeadsList({ leads }: { leads: Lead[] }) {
  const [pending, start] = useTransition();
  return (
    <div className="space-y-3">
      <h1 className="text-[28px] font-bold text-ink">Arizalar</h1>
      <p className="text-[15px] text-warm-gray">merko.uz saytidan kelgan «Bepul sinash» arizalari. Yangisi kelganda Telegramga xabar keladi.</p>
      {leads.length === 0 && <p className="rounded-2xl bg-surface p-6 text-center text-warm-gray">Hali ariza yo&apos;q</p>}
      <div className="space-y-2.5">
        {leads.map((l) => (
          <div key={l.id} className={`rounded-2xl bg-surface p-4 ${pending ? 'opacity-70' : ''}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[17px] font-semibold text-ink">
                  {l.name}
                  {l.business ? <span className="font-normal text-warm-gray"> — {l.business}</span> : null}
                </p>
                <a href={`tel:${l.phone}`} className="inline-flex items-center gap-1.5 text-[15px] text-rose">
                  <Phone size={14} /> {l.phone}
                </a>
                <p className="mt-1 text-[13px] text-warm-gray">
                  {[l.business_type, l.stores ? `${l.stores} do'kon` : null, l.plan ? `Tarif: ${l.plan}` : null].filter(Boolean).join(', ')}
                  {' · '}
                  {new Date(l.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {l.status !== 'won' && (
                  <Link href={`/superadmin/new?lead=${l.id}`} className="flex h-8 items-center gap-1.5 rounded-full bg-rose px-3 text-[13px] font-semibold text-white">
                    <UserPlus size={14} /> Mijoz ochish
                  </Link>
                )}
                {STATUS.map((s) => (
                  <button
                    key={s.v}
                    type="button"
                    onClick={() => start(() => setLeadStatusAction(l.id, s.v))}
                    className={`h-8 rounded-full px-3 text-[13px] font-medium ${l.status === s.v ? s.cls : 'bg-ink/[0.05] text-ink/60'}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
