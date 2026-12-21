'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, PackagePlus, Tag, X } from 'lucide-react';
import { cancelAiProposalAction, confirmAiProposalAction, getAiProposalAction, patchAiProposalItemAction } from '@/lib/actions/support-chat';

type P = NonNullable<Awaited<ReturnType<typeof getAiProposalAction>>>;
const fmt = (n: number | null | undefined) => (n == null ? '—' : Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' '));

/** AI tayyorlagan kirim / narx ro'yxati: tekshirish, raqamni tuzatish, tasdiqlash. */
export function ProposalCard({ id, onDone }: { id: string; onDone?: () => void }) {
  const [p, setP] = useState<P | null | 'none'>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const load = useCallback(() => getAiProposalAction(id).then((x) => setP(x ?? 'none')).catch(() => setP('none')), [id]);
  useEffect(() => { void load(); }, [load]);
  // Tasdiq kutayotgan karta holatini yangilab turamiz (chatda tuzatish yozilsa — eskisi «Yangilandi» bo'ladi)
  const isPending = p !== null && p !== 'none' && p.status === 'pending';
  useEffect(() => {
    if (!isPending) return;
    const t = setInterval(() => { if (!document.hidden) void load(); }, 5000);
    return () => clearInterval(t);
  }, [isPending, load]);

  if (p === null) return <div className="h-16 animate-pulse rounded-2xl bg-ink/[0.05]" />;
  if (p === 'none') return <p className="text-[13px] text-warm-gray">📋 AI ro‘yxati</p>;
  const receive = p.kind === 'receive';
  const pending = p.status === 'pending';
  const missing = p.items.filter((i) => !i.product_id).length;

  async function patch(i: number, field: 'qty' | 'cost' | 'new_price', v: string) {
    const n = v.trim() === '' ? null : Number(v.replace(/\s/g, ''));
    if (n !== null && !Number.isFinite(n)) return;
    const r = await patchAiProposalItemAction(id, i, { [field]: n }).catch(() => null);
    if (r) setP(r);
  }

  return (
    <div className="w-full min-w-[260px] overflow-hidden rounded-2xl border border-ink/[0.08] bg-surface text-ink">
      <div className="flex items-center gap-2 border-b border-ink/[0.06] bg-rose/[0.06] px-3 py-2 text-[13.5px] font-semibold">
        {receive ? <PackagePlus size={16} className="text-rose" /> : <Tag size={16} className="text-rose" />}
        {receive ? 'Kirim ro‘yxati' : 'Narx o‘zgartirish'} · {p.items.length} ta
        <span className={`ml-auto rounded-full px-2 py-0.5 text-[11.5px] ${pending ? 'bg-amber-500/15 text-amber-700' : p.status === 'done' ? 'bg-sage/15 text-sage' : 'bg-ink/[0.06] text-warm-gray'}`}>
          {pending ? 'Tasdiq kutmoqda' : p.status === 'done' ? 'Bajarildi' : p.status === 'replaced' ? 'Yangilandi' : p.status === 'cancelled' ? 'Bekor qilindi' : 'Bajarilmadi'}
        </span>
      </div>
      <div className="divide-y divide-ink/[0.05]">
        {p.items.map((it, i) => (
          <div key={i} className="flex items-center gap-2 px-3 py-2 text-[13.5px]">
            <span className="w-5 shrink-0 text-warm-gray">{i + 1}.</span>
            <span className="min-w-0 flex-1">
              {it.product_id ? (
                <Link href={`/products/${it.product_id}`} className="block truncate font-medium hover:underline">{it.name}</Link>
              ) : (
                <span className="block truncate font-medium text-danger">«{it.query}» topilmadi</span>
              )}
              {!it.product_id && it.candidates?.length ? <span className="block truncate text-[12px] text-warm-gray">O‘xshash: {it.candidates.join(', ')}</span> : null}
              {!receive && it.product_id && <span className="block text-[12px] text-warm-gray">Hozir: {fmt(it.old_price)} so‘m</span>}
            </span>
            {receive ? (
              <>
                <Num value={it.qty} disabled={!pending} onSave={(v) => patch(i, 'qty', v)} suffix="ta" />
                <Num value={it.cost} disabled={!pending} onSave={(v) => patch(i, 'cost', v)} suffix="so‘m" placeholder="narx" wide />
              </>
            ) : (
              <Num value={it.new_price} disabled={!pending} onSave={(v) => patch(i, 'new_price', v)} suffix="so‘m" wide />
            )}
          </div>
        ))}
      </div>
      {pending ? (
        <div className="space-y-2 border-t border-ink/[0.06] p-2.5">
          {missing > 0 && <p className="text-[12.5px] text-amber-700">⚠️ {missing} ta mahsulot topilmadi — ular o‘tkazib yuboriladi. Nomini chatda aniqroq yozsangiz, ro‘yxat yangilanadi.</p>}
          <p className="text-[12px] text-warm-gray">Raqamni bosib o‘zgartiring yoki chatga «3-si 45 ta» kabi yozing.</p>
          {err && <p className="text-[12.5px] text-danger">{err}</p>}
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={async () => {
              setBusy(true); setErr('');
              const r = await confirmAiProposalAction(id);
              setBusy(false);
              if (r.error) setErr(r.error); else { await load(); onDone?.(); }
            }} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-rose text-[14px] font-semibold text-white disabled:opacity-50">
              <Check size={16} /> {busy ? 'Bajarilmoqda…' : receive ? 'Kirimni tasdiqlash' : 'Narxni tasdiqlash'}
            </button>
            <button type="button" disabled={busy} onClick={async () => { await cancelAiProposalAction(id); await load(); }} className="flex h-10 items-center justify-center gap-1 rounded-full bg-ink/[0.06] px-4 text-[14px] font-medium">
              <X size={15} /> Bekor
            </button>
          </div>
        </div>
      ) : p.result ? (
        <p className="whitespace-pre-wrap border-t border-ink/[0.06] p-2.5 text-[13px]">{p.result}</p>
      ) : null}
    </div>
  );
}

function Num({ value, onSave, disabled, suffix, placeholder, wide }: { value: number | null | undefined; onSave: (v: string) => void; disabled: boolean; suffix: string; placeholder?: string; wide?: boolean }) {
  const [v, setV] = useState(value == null ? '' : String(value));
  useEffect(() => setV(value == null ? '' : String(value)), [value]);
  return (
    <label className={`flex shrink-0 items-center gap-1 rounded-lg bg-ink/[0.05] px-2 ${wide ? 'w-[104px]' : 'w-[64px]'}`}>
      <input
        inputMode="numeric"
        value={v}
        disabled={disabled}
        placeholder={placeholder ?? '?'}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => v !== (value == null ? '' : String(value)) && onSave(v)}
        className="h-8 w-full min-w-0 bg-transparent text-right text-[13.5px] font-semibold outline-none disabled:text-ink/70"
      />
      <span className="text-[11px] text-warm-gray">{suffix}</span>
    </label>
  );
}
