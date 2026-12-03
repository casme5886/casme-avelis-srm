'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bell, Phone, Plus, Ticket, Trash2 } from 'lucide-react';
import {
  sendBillingReminderAction,
  savePromoCodeAction,
  deletePromoCodeAction,
  type BillingRow,
  type PromoRow,
} from '@/lib/actions/superadmin';
import { useToast } from '@/lib/hooks/use-toast';
import { formatNumber } from '@/lib/utils/format';
import { fieldCls } from './tenant-form-bits';

const dmy = (d: string | null) => (d ? d.slice(0, 10).split('-').reverse().join('.') : '—');

type Group = { key: string; title: string; hint: string; cls: string; rows: BillingRow[] };

export function BillingView({ rows, promos }: { rows: BillingRow[]; promos: PromoRow[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState<string | null>(null);

  const active = rows.filter((r) => r.status !== 'blocked');
  const groups: Group[] = [
    {
      key: 'expired',
      title: "Muddati o'tgan",
      hint: "To'lov qilinmagan — qisman yoki to'liq bloklangan",
      cls: 'bg-danger/[0.12] text-danger',
      rows: active.filter((r) => r.daysLeft != null && r.daysLeft < 0).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)),
    },
    {
      key: 'soon',
      title: '10 kun ichida tugaydi',
      hint: "Hozirdan eslatish kerak",
      cls: 'bg-amber/[0.15] text-amber',
      rows: active.filter((r) => r.daysLeft != null && r.daysLeft >= 0 && r.daysLeft <= 10).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)),
    },
    {
      key: 'later',
      title: 'Keyingi 30 kun',
      hint: '11–30 kun qolgan',
      cls: 'bg-ink/[0.07] text-ink/70',
      rows: active.filter((r) => r.daysLeft != null && r.daysLeft > 10 && r.daysLeft <= 30).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)),
    },
  ];
  const expectedMonth = active
    .filter((r) => r.daysLeft != null && r.daysLeft <= 30 && !r.trial)
    .reduce((s, r) => s + r.price, 0);

  function remind(id: string) {
    setBusy(id);
    start(async () => {
      const r = await sendBillingReminderAction(id);
      setBusy(null);
      if (r.error) showToast(r.error, 'error');
      else {
        showToast(`Eslatma yuborildi (${r.sent} ta admin)`, 'success');
        router.refresh();
      }
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Obuna va to&apos;lovlar</h1>
        <p className="text-[15px] text-warm-gray">Kimning muddati tugayapti, kim to&apos;lamagan — vaqtida eslatish uchun</p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {groups.map((g) => (
          <div key={g.key} className="rounded-[22px] bg-surface p-4">
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-semibold ${g.cls}`}>{g.title}</span>
            <p className="mt-3 text-[26px] font-bold tabular-nums text-ink">{g.rows.length}</p>
          </div>
        ))}
        <div className="rounded-[22px] bg-surface p-4">
          <span className="rounded-full bg-sage/[0.12] px-2.5 py-1 text-[12px] font-semibold text-sage">30 kunda kutilayotgan</span>
          <p className="mt-3 text-[22px] font-bold tabular-nums text-ink">{formatNumber(expectedMonth)}</p>
        </div>
      </div>

      {groups.map((g) => (
        <section key={g.key} className="overflow-hidden rounded-[24px] bg-surface">
          <div className="flex items-center justify-between border-b border-ink/[0.06] px-5 py-3.5">
            <div>
              <p className="text-[17px] font-bold text-ink">{g.title}</p>
              <p className="text-[13px] text-warm-gray">{g.hint}</p>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[13px] font-semibold ${g.cls}`}>{g.rows.length}</span>
          </div>
          {g.rows.length === 0 && <p className="px-5 py-5 text-[14px] text-warm-gray">Yo&apos;q</p>}
          {g.rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-ink/[0.06] px-5 py-3 first:border-t-0">
              <div className="min-w-[200px] flex-1">
                <Link href={`/superadmin/${r.id}`} className="font-semibold text-ink hover:text-rose">
                  {r.name}
                </Link>
                <p className="text-[12px] text-warm-gray">
                  {r.plan}
                  {r.trial ? ' · sinov' : ` · ${formatNumber(r.price)} / ${r.period === 'yearly' ? 'yil' : 'oy'}`}
                  {r.access === 'limited' && ' · qisman bloklangan'}
                  {r.access === 'expired' && " · to'liq bloklangan"}
                </p>
              </div>
              <div className="w-[130px] text-[13px]">
                <p className="font-semibold tabular-nums text-ink">{dmy(r.expires)}</p>
                <p className={r.daysLeft != null && r.daysLeft < 0 ? 'text-danger' : 'text-warm-gray'}>
                  {r.daysLeft == null ? '' : r.daysLeft < 0 ? `${-r.daysLeft} kun o'tdi` : r.daysLeft === 0 ? 'bugun' : `${r.daysLeft} kun qoldi`}
                </p>
              </div>
              <div className="w-[150px] text-[12px] text-warm-gray">
                <p>Oxirgi to&apos;lov: {dmy(r.lastPayment)}</p>
                <p>Eslatma: {dmy(r.lastReminder)}</p>
              </div>
              <div className="flex gap-2">
                {r.contactPhone && (
                  <a href={`tel:${r.contactPhone}`} className="flex h-10 w-10 items-center justify-center rounded-full bg-ink/[0.05] text-ink/70" title={r.contactPhone}>
                    <Phone size={17} />
                  </a>
                )}
                <button
                  type="button"
                  disabled={pending && busy === r.id}
                  onClick={() => remind(r.id)}
                  className="flex h-10 items-center gap-1.5 rounded-full bg-amber/[0.15] px-3.5 text-[13px] font-semibold text-amber disabled:opacity-50"
                >
                  <Bell size={15} /> Eslatish
                </button>
                <Link href={`/superadmin/${r.id}`} className="flex h-10 items-center rounded-full bg-rose px-3.5 text-[13px] font-semibold text-white">
                  To&apos;lov
                </Link>
              </div>
            </div>
          ))}
        </section>
      ))}

      <PromoManager promos={promos} />
    </div>
  );
}

function PromoManager({ promos }: { promos: PromoRow[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [code, setCode] = useState('');
  const [percent, setPercent] = useState('');
  const [bonus, setBonus] = useState('');
  const [maxUses, setMaxUses] = useState('');
  const [expires, setExpires] = useState('');
  const [note, setNote] = useState('');

  function add() {
    start(async () => {
      const r = await savePromoCodeAction({
        code,
        percent: Number(percent) || 0,
        bonusMonths: Number(bonus) || 0,
        maxUses: Number(maxUses) || null,
        expiresAt: expires || null,
        note,
      });
      if (r.error) return showToast(r.error, 'error');
      showToast("Promokod qo'shildi", 'success');
      setCode('');
      setPercent('');
      setBonus('');
      setMaxUses('');
      setExpires('');
      setNote('');
      router.refresh();
    });
  }
  function toggle(p: PromoRow) {
    start(async () => {
      const r = await savePromoCodeAction({
        id: p.id,
        code: p.code,
        percent: p.percent,
        bonusMonths: p.bonus_months,
        maxUses: p.max_uses,
        expiresAt: p.expires_at,
        note: p.note ?? '',
        isActive: !p.is_active,
      });
      if (r.error) showToast(r.error, 'error');
      router.refresh();
    });
  }
  function remove(id: string) {
    if (!confirm("Promokod o'chirilsinmi?")) return;
    start(async () => {
      const r = await deletePromoCodeAction(id);
      if (r.error) showToast(r.error, 'error');
      router.refresh();
    });
  }

  return (
    <section className="overflow-hidden rounded-[24px] bg-surface">
      <div className="flex items-center gap-2 border-b border-ink/[0.06] px-5 py-3.5">
        <Ticket size={20} className="text-rose" />
        <div>
          <p className="text-[17px] font-bold text-ink">Promokodlar</p>
          <p className="text-[13px] text-warm-gray">To&apos;lov kiritilayotganda ishlatiladi: chegirma foizi va/yoki bonus oy</p>
        </div>
      </div>
      <div className="grid gap-2.5 p-4 sm:grid-cols-6">
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="KOD (MERKO50)" className={`${fieldCls} font-data sm:col-span-2`} />
        <input inputMode="numeric" value={percent} onChange={(e) => setPercent(e.target.value.replace(/\D/g, ''))} placeholder="Chegirma %" className={fieldCls} />
        <input inputMode="numeric" value={bonus} onChange={(e) => setBonus(e.target.value.replace(/\D/g, ''))} placeholder="Bonus oy" className={fieldCls} />
        <input inputMode="numeric" value={maxUses} onChange={(e) => setMaxUses(e.target.value.replace(/\D/g, ''))} placeholder="Limit (soni)" className={fieldCls} />
        <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={fieldCls} title="Amal qilish muddati" />
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Izoh (masalan: birinchi oy 50%)" className={`${fieldCls} sm:col-span-5`} />
        <button
          type="button"
          onClick={add}
          disabled={pending || !code}
          className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-rose text-[15px] font-semibold text-white disabled:opacity-40"
        >
          <Plus size={18} /> Qo&apos;shish
        </button>
      </div>
      {promos.map((p) => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 border-t border-ink/[0.06] px-5 py-3">
          <span className={`rounded-lg px-2.5 py-1 font-data text-[14px] font-bold ${p.is_active ? 'bg-rose/[0.1] text-rose' : 'bg-ink/[0.06] text-warm-gray line-through'}`}>
            {p.code}
          </span>
          <span className="flex-1 text-[14px] text-ink">
            {[p.percent ? `−${p.percent}%` : null, p.bonus_months ? `+${p.bonus_months} oy` : null].filter(Boolean).join(' · ')}
            <span className="text-warm-gray">
              {' '}
              · ishlatilgan {p.used}
              {p.max_uses ? `/${p.max_uses}` : ''}
              {p.expires_at ? ` · ${dmy(p.expires_at)} gacha` : ''}
              {p.note ? ` · ${p.note}` : ''}
            </span>
          </span>
          <button type="button" onClick={() => toggle(p)} className="rounded-full bg-ink/[0.05] px-3 py-1.5 text-[13px] font-semibold text-ink/70">
            {p.is_active ? "O'chirish" : 'Yoqish'}
          </button>
          <button type="button" onClick={() => remove(p.id)} className="flex h-8 w-8 items-center justify-center rounded-full text-danger hover:bg-danger/[0.08]" aria-label="delete">
            <Trash2 size={16} />
          </button>
        </div>
      ))}
    </section>
  );
}
