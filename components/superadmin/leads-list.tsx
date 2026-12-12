'use client';

import { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Phone, Send, UserPlus, Search, Plus, ChevronDown, CalendarClock, MessageSquare, PhoneCall, X } from 'lucide-react';
import { updateLeadAction, addLeadNoteAction, createLeadManualAction, type Lead, type LeadNote, type LeadStatus } from '@/lib/actions/leads';
import { fieldCls } from './tenant-form-bits';
import { matchesQuery } from '@/lib/search';
import { formatPhoneOnInput } from '@/lib/phone';

const STATUS: Record<LeadStatus, { label: string; cls: string; dot: string }> = {
  new: { label: 'Yangi', cls: 'bg-rose text-white', dot: 'bg-rose' },
  contacted: { label: "Bog'lanildi", cls: 'bg-amber/20 text-amber', dot: 'bg-amber' },
  won: { label: "Mijoz bo'ldi", cls: 'bg-sage/20 text-sage', dot: 'bg-sage' },
  lost: { label: 'Rad etdi', cls: 'bg-ink/10 text-warm-gray', dot: 'bg-ink/30' },
};
const ORDER: LeadStatus[] = ['new', 'contacted', 'won', 'lost'];
const LOST_REASONS = ['Qimmat', 'Boshqa tizim ishlatadi', 'Hozircha kerak emas', 'Javob bermadi', 'Boshqa'];

function todayTk() {
  return new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
}
function ago(d: string) {
  const m = Math.floor((Date.now() - Date.parse(d)) / 60000);
  if (m < 1) return 'hozirgina';
  if (m < 60) return `${m} daq oldin`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} soat oldin`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'kecha' : `${days} kun oldin`;
}
const dmy = (d: string) => d.split('-').reverse().join('.');

export function LeadsList({ leads, notes, plans }: { leads: Lead[]; notes: LeadNote[]; plans: string[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [tab, setTab] = useState<'all' | 'today' | LeadStatus>('all');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const today = todayTk();
  const due = (l: Lead) => !!l.next_call_at && l.next_call_at <= today && (l.status === 'new' || l.status === 'contacted');
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: leads.length, today: leads.filter(due).length };
    for (const s of ORDER) c[s] = leads.filter((l) => l.status === s).length;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads]);
  const closed = counts.won + counts.lost;
  const conversion = closed ? Math.round((counts.won / closed) * 100) : 0;

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    const digits = term.replace(/\D/g, '');
    return leads
      .filter((l) => (tab === 'all' ? true : tab === 'today' ? due(l) : l.status === tab))
      .filter(
        (l) =>
          !term ||
          matchesQuery(term, l.name, l.business) ||
          (digits.length >= 3 && l.phone.replace(/\D/g, '').includes(digits)),
      )
      .sort((a, b) => {
        // Bugungi/kechikkan qo'ng'iroqlar va yangilar tepada
        const pa = due(a) ? 0 : a.status === 'new' ? 1 : 2;
        const pb = due(b) ? 0 : b.status === 'new' ? 1 : 2;
        return pa - pb || b.created_at.localeCompare(a.created_at);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leads, tab, q]);

  const run = (fn: () => Promise<{ error?: string } | void>) =>
    start(async () => {
      await fn();
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight text-ink">Arizalar</h1>
          <p className="text-[15px] text-warm-gray">Saytdan va qo&apos;ng&apos;iroqdan kelgan potentsial mijozlar</p>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex h-12 items-center gap-2 rounded-full bg-rose px-5 text-[16px] font-semibold text-white active:scale-[0.98]"
        >
          <Plus size={20} /> Ariza qo&apos;shish
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          { k: 'today', label: "Bugun qo'ng'iroq", v: counts.today, tone: counts.today ? 'text-danger' : 'text-ink' },
          { k: 'new', label: 'Yangi', v: counts.new, tone: 'text-rose' },
          { k: 'contacted', label: 'Jarayonda', v: counts.contacted, tone: 'text-amber' },
          { k: 'won', label: "Mijoz bo'ldi", v: counts.won, tone: 'text-sage' },
          { k: 'conv', label: 'Konversiya', v: `${conversion}%`, tone: 'text-ink' },
        ].map((s) => (
          <button
            key={s.k}
            type="button"
            disabled={s.k === 'conv'}
            onClick={() => s.k !== 'conv' && setTab(s.k as any)}
            className="rounded-[22px] bg-surface p-4 text-left disabled:cursor-default"
          >
            <p className="text-[13px] text-warm-gray">{s.label}</p>
            <p className={`mt-1 text-[26px] font-bold tabular-nums ${s.tone}`}>{s.v}</p>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'today', ...ORDER] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`h-9 rounded-full px-3.5 text-[14px] font-medium ${tab === k ? 'bg-ink text-porcelain' : 'bg-surface text-ink/70'}`}
            >
              {k === 'all' ? 'Hammasi' : k === 'today' ? "Bugun qo'ng'iroq" : STATUS[k].label} <span className="tabular-nums opacity-60">{counts[k]}</span>
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-warm-gray" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism, do'kon, telefon" className={`${fieldCls} h-10 pl-10`} />
        </div>
      </div>

      {list.length === 0 && <p className="rounded-2xl bg-surface p-8 text-center text-warm-gray">Bu bo&apos;limda ariza yo&apos;q</p>}

      <div className={`space-y-2 ${pending ? 'opacity-70' : ''}`}>
        {list.map((l) => (
          <LeadCard
            key={l.id}
            lead={l}
            notes={notes.filter((n) => n.lead_id === l.id)}
            isOpen={open === l.id}
            due={due(l)}
            today={today}
            onToggle={() => setOpen(open === l.id ? null : l.id)}
            run={run}
          />
        ))}
      </div>

      {adding && (
        <AddLead
          plans={plans}
          onClose={() => setAdding(false)}
          onDone={() => {
            setAdding(false);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function LeadCard({
  lead: l,
  notes,
  isOpen,
  due,
  today,
  onToggle,
  run,
}: {
  lead: Lead;
  notes: LeadNote[];
  isOpen: boolean;
  due: boolean;
  today: string;
  onToggle: () => void;
  run: (fn: () => Promise<{ error?: string } | void>) => void;
}) {
  const [note, setNote] = useState('');
  const [lostReason, setLostReason] = useState<string | null>(null);
  const s = STATUS[l.status];
  const tgLink = `https://t.me/${l.phone.replace(/[^\d+]/g, '')}`;
  const quickDates = [
    { label: 'Ertaga', d: new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10) },
    { label: '3 kundan keyin', d: new Date(Date.parse(today) + 3 * 86400000).toISOString().slice(0, 10) },
    { label: '1 haftadan keyin', d: new Date(Date.parse(today) + 7 * 86400000).toISOString().slice(0, 10) },
  ];

  return (
    <div className={`overflow-hidden rounded-2xl bg-surface ${due ? 'ring-2 ring-danger/40' : ''}`}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-3 px-4 py-3.5 text-left">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.dot}`} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-semibold text-ink">
            {l.name}
            {l.business ? <span className="font-normal text-warm-gray"> — {l.business}</span> : null}
          </p>
          <p className="truncate text-[13px] text-warm-gray">
            {l.phone}
            {l.business_type ? `, ${l.business_type}` : ''}
            {l.plan ? `, ${l.plan}` : ''} · {l.source === 'manual' ? "qo'lda" : 'sayt'} · {ago(l.created_at)}
          </p>
        </div>
        {l.next_call_at && (l.status === 'new' || l.status === 'contacted') && (
          <span
            className={`hidden shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[12px] font-semibold sm:flex ${due ? 'bg-danger/[0.12] text-danger' : 'bg-ink/[0.06] text-ink/60'}`}
          >
            <CalendarClock size={13} /> {l.next_call_at === today ? 'bugun' : dmy(l.next_call_at)}
          </span>
        )}
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold ${s.cls}`}>{s.label}</span>
        {notes.length > 0 && (
          <span className="hidden shrink-0 items-center gap-1 text-[12px] text-warm-gray sm:flex">
            <MessageSquare size={13} /> {notes.length}
          </span>
        )}
        <ChevronDown size={18} className={`shrink-0 text-ink/30 transition ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="space-y-4 border-t border-ink/[0.06] px-4 pb-4 pt-3.5">
          <div className="flex flex-wrap gap-2">
            <a href={`tel:${l.phone}`} className="flex h-10 items-center gap-1.5 rounded-full bg-sage px-4 text-[14px] font-semibold text-white">
              <Phone size={16} /> Qo&apos;ng&apos;iroq
            </a>
            <a
              href={tgLink}
              target="_blank"
              rel="noreferrer"
              className="flex h-10 items-center gap-1.5 rounded-full bg-[#229ED9] px-4 text-[14px] font-semibold text-white"
            >
              <Send size={16} /> Telegram
            </a>
            <button
              type="button"
              onClick={() =>
                run(() =>
                  addLeadNoteAction({ id: l.id, text: "Qo'ng'iroq qilindi", kind: 'call' }).then(() =>
                    l.status === 'new' ? updateLeadAction({ id: l.id, status: 'contacted' }) : undefined,
                  ),
                )
              }
              className="flex h-10 items-center gap-1.5 rounded-full bg-ink/[0.06] px-4 text-[14px] font-semibold text-ink"
            >
              <PhoneCall size={16} /> Qo&apos;ng&apos;iroq qilindi
            </button>
            {l.status !== 'won' && (
              <Link
                href={`/superadmin/new?lead=${l.id}`}
                className="flex h-10 items-center gap-1.5 rounded-full bg-rose px-4 text-[14px] font-semibold text-white"
              >
                <UserPlus size={16} /> Mijoz ochish
              </Link>
            )}
          </div>

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-warm-gray">Holat</p>
            <div className="flex flex-wrap gap-1.5">
              {ORDER.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => (k === 'lost' ? setLostReason('') : run(() => updateLeadAction({ id: l.id, status: k })))}
                  className={`h-9 rounded-full px-3.5 text-[14px] font-medium ${l.status === k ? STATUS[k].cls : 'bg-ink/[0.05] text-ink/60'}`}
                >
                  {STATUS[k].label}
                </button>
              ))}
            </div>
            {lostReason !== null && (
              <div className="mt-2 flex flex-wrap gap-1.5 rounded-xl bg-ink/[0.04] p-2.5">
                <span className="w-full px-1 text-[13px] text-warm-gray">Nega rad etdi?</span>
                {LOST_REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setLostReason(null);
                      run(() => updateLeadAction({ id: l.id, status: 'lost', lostReason: r }));
                    }}
                    className="h-9 rounded-full bg-surface px-3.5 text-[14px] text-ink"
                  >
                    {r}
                  </button>
                ))}
                <button type="button" onClick={() => setLostReason(null)} aria-label="Bekor qilish" className="ml-auto p-2 text-ink/40">
                  <X size={16} />
                </button>
              </div>
            )}
            {l.status === 'lost' && l.lost_reason && <p className="mt-1.5 text-[13px] text-warm-gray">Sabab: {l.lost_reason}</p>}
          </div>

          {(l.status === 'new' || l.status === 'contacted') && (
            <div>
              <p className="mb-1.5 text-[13px] font-medium text-warm-gray">Keyingi qo&apos;ng&apos;iroq</p>
              <div className="flex flex-wrap items-center gap-1.5">
                {quickDates.map((d) => (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => run(() => updateLeadAction({ id: l.id, nextCallAt: d.d, status: l.status === 'new' ? 'contacted' : undefined }))}
                    className={`h-9 rounded-full px-3.5 text-[14px] ${l.next_call_at === d.d ? 'bg-ink text-porcelain' : 'bg-ink/[0.05] text-ink/70'}`}
                  >
                    {d.label}
                  </button>
                ))}
                <input
                  type="date"
                  value={l.next_call_at ?? ''}
                  min={today}
                  onChange={(e) => run(() => updateLeadAction({ id: l.id, nextCallAt: e.target.value || null }))}
                  className="h-9 rounded-full bg-ink/[0.05] px-3 text-[14px] text-ink outline-none"
                />
                {l.next_call_at && (
                  <button
                    type="button"
                    onClick={() => run(() => updateLeadAction({ id: l.id, nextCallAt: null }))}
                    className="text-[13px] text-warm-gray underline"
                  >
                    olib tashlash
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1.5 text-[13px] font-medium text-warm-gray">Izohlar</p>
            <div className="flex gap-2">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && note.trim()) {
                    const t = note;
                    setNote('');
                    run(() => addLeadNoteAction({ id: l.id, text: t }));
                  }
                }}
                placeholder="Masalan: 2 ta do'koni bor, dushanba demo ko'rsatamiz"
                className={`${fieldCls} h-11 flex-1`}
              />
              <button
                type="button"
                disabled={!note.trim()}
                onClick={() => {
                  const t = note;
                  setNote('');
                  run(() => addLeadNoteAction({ id: l.id, text: t }));
                }}
                className="h-11 shrink-0 rounded-xl bg-rose px-4 text-[15px] font-semibold text-white disabled:opacity-40"
              >
                Qo&apos;shish
              </button>
            </div>
            {notes.length > 0 && (
              <ol className="mt-3 space-y-2.5 border-l-2 border-ink/[0.08] pl-3.5">
                {notes.map((n) => (
                  <li key={n.id}>
                    <p className={`text-[15px] ${n.kind === 'status' ? 'text-ink/60' : 'text-ink'}`}>
                      {n.kind === 'call' ? '📞 ' : ''}
                      {n.text}
                    </p>
                    <p className="text-[12px] text-warm-gray">
                      {n.author ? `${n.author}, ` : ''}
                      {new Date(n.created_at).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function AddLead({ plans, onClose, onDone }: { plans: string[]; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    const r = await createLeadManualAction({
      name: String(fd.get('name') || ''),
      phone: String(fd.get('phone') || ''),
      business: String(fd.get('business') || ''),
      businessType: String(fd.get('type') || ''),
      plan: String(fd.get('plan') || ''),
      note: String(fd.get('note') || ''),
    });
    setBusy(false);
    if (r.error) setErr(r.error);
    else onDone();
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="w-full max-w-md space-y-3 rounded-t-[28px] bg-surface p-5 sm:rounded-[28px]">
        <div className="flex items-center justify-between">
          <p className="text-[20px] font-bold text-ink">Yangi ariza</p>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06]">
            <X size={18} />
          </button>
        </div>
        <input name="name" required placeholder="Ism" className={fieldCls} />
        <input name="phone" type="tel" required inputMode="tel" onInput={formatPhoneOnInput} placeholder="+998 90 123 45 67" className={fieldCls} />
        <input name="business" placeholder="Do'kon nomi" className={fieldCls} />
        <div className="grid grid-cols-2 gap-2.5">
          <select name="type" defaultValue="" className={fieldCls}>
            <option value="">Faoliyat turi</option>
            {['Kosmetika', 'Kiyim va poyabzal', 'Oziq-ovqat', 'Telefon va aksessuar', 'Qurilish mollari', 'Bolalar mollari', 'Boshqa'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <select name="plan" defaultValue="" className={fieldCls}>
            <option value="">Tarif</option>
            {plans.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
        <textarea
          name="note"
          rows={2}
          placeholder="Izoh (ixtiyoriy)"
          className="w-full rounded-xl bg-ink/[0.06] px-3.5 py-3 text-[16px] text-ink outline-none focus:ring-2 focus:ring-rose/40"
        />
        {err && <p className="text-[14px] text-danger">{err}</p>}
        <button type="submit" disabled={busy} className="h-12 w-full rounded-full bg-rose text-[16px] font-semibold text-white disabled:opacity-50">
          {busy ? 'Saqlanmoqda…' : 'Saqlash'}
        </button>
      </form>
    </div>
  );
}
