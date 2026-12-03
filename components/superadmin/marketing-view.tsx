'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Check, Gift, Send } from 'lucide-react';
import { sendBroadcastAction, setReferralBonusAction, setReferrerAction, type getMarketingAction } from '@/lib/actions/superadmin';
import { useToast } from '@/lib/hooks/use-toast';
import { fieldCls } from './tenant-form-bits';

type Data = Awaited<ReturnType<typeof getMarketingAction>>;
const dmy = (d: string) => d.slice(0, 10).split('-').reverse().join('.');

const AUD = [
  ['all', 'Hammasi'],
  ['paid', 'Pullik'],
  ['trial', 'Sinovdagilar'],
  ['expiring', 'Muddati tugayotgan'],
  ['selected', 'Tanlanganlar'],
] as const;

export function MarketingView({ data }: { data: Data }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();

  // ---- ommaviy xabar
  const [text, setText] = useState('');
  const [aud, setAud] = useState<(typeof AUD)[number][0]>('all');
  const [sel, setSel] = useState<string[]>([]);
  function send() {
    const n = aud === 'selected' ? sel.length : data.audienceCounts[aud as keyof typeof data.audienceCounts];
    if (!confirm(`${n} ta biznes adminlariga yuborilsinmi?`)) return;
    start(async () => {
      const r = await sendBroadcastAction({ text, audience: aud, tenantIds: sel });
      if (r.error) return showToast(r.error, 'error');
      showToast(`Yuborildi: ${r.sent}/${r.recipients}`, 'success');
      setText('');
      router.refresh();
    });
  }

  // ---- taklif
  const [bonus, setBonus] = useState(String(data.bonusMonths));
  const [refT, setRefT] = useState('');
  const [refBy, setRefBy] = useState('');

  const top = Math.max(1, data.funnel[0]?.n ?? 1);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Marketing</h1>
        <p className="text-[15px] text-warm-gray">Lidlar voronkasi, taklif dasturi va bizneslarga ommaviy xabar</p>
      </div>

      {/* Voronka */}
      <section className="rounded-[24px] bg-surface p-5">
        <div className="flex items-baseline justify-between">
          <p className="text-[17px] font-bold text-ink">Voronka, oxirgi 90 kun</p>
          <Link href="/superadmin/leads" className="text-[14px] font-semibold text-rose">
            Arizalar →
          </Link>
        </div>
        <div className="mt-4 space-y-2.5">
          {data.funnel.map((f, i) => {
            const prev = i ? data.funnel[i - 1].n : 0;
            const conv = i && prev ? Math.round((f.n / prev) * 100) : null;
            return (
              <div key={f.key} className="flex items-center gap-3">
                <span className="w-[130px] shrink-0 text-[14px] text-ink/80">{f.label}</span>
                <div className="relative h-9 flex-1 overflow-hidden rounded-xl bg-ink/[0.05]">
                  <div className="h-full rounded-xl bg-rose" style={{ width: `${Math.max(2, (f.n / top) * 100)}%`, opacity: 1 - i * 0.18 }} />
                  <span className="absolute inset-y-0 left-3 flex items-center text-[14px] font-bold text-white mix-blend-difference">{f.n}</span>
                </div>
                <span className="w-[56px] shrink-0 text-right text-[13px] tabular-nums text-warm-gray">{conv != null ? `${conv}%` : ''}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[13px] text-warm-gray">
          Rad etilgan arizalar: {data.lost}.{' '}
          {data.sources.length > 0 && <>Manbalar: {data.sources.map(([s, n]) => `${s} — ${n}`).join(', ')}.</>}
        </p>
      </section>

      {/* Taklif dasturi */}
      <section className="overflow-hidden rounded-[24px] bg-surface">
        <div className="flex flex-wrap items-center gap-3 border-b border-ink/[0.06] px-5 py-4">
          <Gift size={22} className="text-rose" />
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold text-ink">Taklif dasturi</p>
            <p className="text-[13px] text-warm-gray">
              Biznes o&apos;z havolasi (merko.uz/?ref=<i>manzil</i>) orqali do&apos;stini olib keladi. Do&apos;sti birinchi to&apos;lovni qilganda ikkalasiga bonus oy
              avtomatik qo&apos;shiladi.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input inputMode="numeric" value={bonus} onChange={(e) => setBonus(e.target.value.replace(/\D/g, '').slice(0, 2))} className={`${fieldCls} h-11 w-16 text-center`} />
            <span className="text-[14px] text-warm-gray">oy</span>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const r = await setReferralBonusAction(Number(bonus) || 0);
                  if (r.error) showToast(r.error, 'error');
                  else showToast('Saqlandi', 'success');
                })
              }
              className="flex h-11 w-11 items-center justify-center rounded-full bg-rose text-white"
              aria-label="save"
            >
              <Check size={18} />
            </button>
          </div>
        </div>
        {data.referrals.length === 0 && <p className="px-5 py-4 text-[14px] text-warm-gray">Hali taklif orqali kelgan biznes yo&apos;q</p>}
        {data.referrals.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-2 border-t border-ink/[0.06] px-5 py-3 first:border-t-0">
            <Link href={`/superadmin/${r.referrerId}`} className="font-semibold text-ink hover:text-rose">
              {r.referrer}
            </Link>
            <span className="text-warm-gray">→</span>
            <Link href={`/superadmin/${r.id}`} className="font-semibold text-ink hover:text-rose">
              {r.name}
            </Link>
            <span className="text-[13px] text-warm-gray">· {dmy(r.created_at)}</span>
            <span
              className={`ml-auto rounded-full px-2.5 py-1 text-[12px] font-semibold ${
                r.rewarded ? 'bg-sage/[0.12] text-sage' : r.paid ? 'bg-amber/[0.15] text-amber' : 'bg-ink/[0.06] text-warm-gray'
              }`}
            >
              {r.rewarded ? 'Bonus berildi' : r.paid ? "To'lagan" : "To'lov kutilmoqda"}
            </span>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2 border-t border-ink/[0.06] bg-ink/[0.02] px-5 py-3">
          <span className="text-[13px] text-warm-gray">Qo&apos;lda belgilash:</span>
          <select value={refT} onChange={(e) => setRefT(e.target.value)} className={`${fieldCls} h-10 w-auto min-w-[160px]`}>
            <option value="">Yangi biznes…</option>
            {data.tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <span className="text-warm-gray">← taklif qildi:</span>
          <select value={refBy} onChange={(e) => setRefBy(e.target.value)} className={`${fieldCls} h-10 w-auto min-w-[160px]`}>
            <option value="">Kim…</option>
            {data.tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={pending || !refT || !refBy}
            onClick={() =>
              start(async () => {
                const r = await setReferrerAction(refT, refBy);
                if (r.error) return showToast(r.error, 'error');
                setRefT('');
                setRefBy('');
                router.refresh();
              })
            }
            className="h-10 rounded-full bg-rose px-4 text-[14px] font-semibold text-white disabled:opacity-40"
          >
            Saqlash
          </button>
        </div>
      </section>

      {/* Ommaviy xabar */}
      <section className="overflow-hidden rounded-[24px] bg-surface">
        <div className="border-b border-ink/[0.06] px-5 py-4">
          <p className="text-[17px] font-bold text-ink">Ommaviy xabar (Telegram)</p>
          <p className="text-[13px] text-warm-gray">Bizneslar adminlariga Merko botidan yuboriladi. Panel ichidagi e&apos;lon uchun «E&apos;lonlar» bo&apos;limi.</p>
        </div>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap gap-2">
            {AUD.map(([k, l]) => (
              <button
                key={k}
                type="button"
                onClick={() => setAud(k)}
                className={`h-10 rounded-full border px-4 text-[14px] ${aud === k ? 'border-rose bg-rose/[0.08] font-semibold text-rose' : 'border-ink/10 text-ink/70'}`}
              >
                {l}
                {k !== 'selected' && <span className="ml-1 text-warm-gray">{data.audienceCounts[k as keyof typeof data.audienceCounts]}</span>}
                {k === 'selected' && sel.length > 0 && <span className="ml-1 text-warm-gray">{sel.length}</span>}
              </button>
            ))}
          </div>
          {aud === 'selected' && (
            <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto rounded-2xl bg-ink/[0.03] p-2">
              {data.tenants.map((t) => {
                const on = sel.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSel((s) => (on ? s.filter((x) => x !== t.id) : [...s, t.id]))}
                    className={`rounded-full px-3 py-1.5 text-[13px] ${on ? 'bg-rose text-white' : 'bg-surface text-ink/75'}`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
          )}
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={5}
            maxLength={3500}
            placeholder="Masalan: Merko'ga yangi imkoniyat qo'shildi — endi onlayn do'kon…"
            className={`${fieldCls} h-auto resize-none py-3`}
          />
          <button
            type="button"
            onClick={send}
            disabled={pending || text.trim().length < 5 || (aud === 'selected' && !sel.length)}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
          >
            <Send size={18} /> Yuborish
          </button>
        </div>
        {data.broadcasts.length > 0 && (
          <div className="border-t border-ink/[0.06]">
            <p className="px-5 pt-3 text-[13px] font-semibold text-warm-gray">Oxirgi yuborilganlar</p>
            {data.broadcasts.map((b) => (
              <div key={b.id} className="border-t border-ink/[0.06] px-5 py-2.5 first:border-t-0">
                <p className="line-clamp-2 text-[14px] text-ink">{b.text}</p>
                <p className="text-[12px] text-warm-gray">
                  {dmy(b.created_at)} · {AUD.find((a) => a[0] === b.audience)?.[1] ?? b.audience} · {b.sent}/{b.recipients} yetkazildi
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
