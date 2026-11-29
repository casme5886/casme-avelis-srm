'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Gift, Percent, Plus, Stamp, Trash2, X } from 'lucide-react';
import { SettingsSectionPage, SectionCard } from '@/components/settings/settings-section-page';
import { Toggle } from '@/components/superadmin/tenant-form-bits';
import { saveBonusSettingsAction, saveLoyaltyCardAction, deleteLoyaltyCardAction, type LoyaltyCard } from '@/lib/actions/loyalty';
import { formatNumber } from '@/lib/utils/format';

type Data = { canEdit: boolean; cardsEnabled: boolean; bonusEnabled: boolean; bonusPercent: number; cards: LoyaltyCard[] };

const field = 'h-12 w-full rounded-2xl bg-ink/[0.05] px-4 text-[17px] text-ink outline-none focus:ring-2 focus:ring-rose/30';
const digits = (v: string) => Number(v.replace(/[^\d]/g, '')) || 0;

function Stamps({ total, filled = 0 }: { total: number; filled?: number }) {
  const n = Math.min(total, 12);
  return (
    <div className="flex flex-wrap gap-1.5">
      {Array.from({ length: n }).map((_, i) => (
        <span
          key={i}
          className={`flex h-7 w-7 items-center justify-center rounded-full text-[12px] font-bold ${
            i === n - 1 ? 'bg-rose text-white' : i < filled ? 'bg-rose/80 text-white' : 'bg-rose/[0.1] text-rose'
          }`}
        >
          {i === n - 1 ? <Gift size={14} /> : i + 1}
        </span>
      ))}
      {total > 12 && <span className="self-center text-[13px] text-warm-gray">…{total}</span>}
    </div>
  );
}

export function LoyaltyView({ data }: { data: Data }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(data.bonusEnabled);
  const [percent, setPercent] = useState(String(data.bonusPercent));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [edit, setEdit] = useState<Partial<LoyaltyCard> | null>(null);

  const changed = enabled !== data.bonusEnabled || Number(percent.replace(',', '.')) !== data.bonusPercent;

  async function saveBonus() {
    setSaving(true);
    setMsg(null);
    const r = await saveBonusSettingsAction({ enabled, percent: Number(percent.replace(',', '.')) });
    setSaving(false);
    setMsg('error' in r && r.error ? { ok: false, text: r.error } : { ok: true, text: 'Saqlandi' });
    router.refresh();
  }

  const example = (100000 * (Number(percent.replace(',', '.')) || 0)) / 100;

  return (
    <SettingsSectionPage titleKey="set_loyalty">
      <SectionCard>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-rose/[0.1] text-rose">
            <Percent size={22} />
          </span>
          <div className="flex-1">
            <p className="text-[17px] font-semibold text-ink">Har xariddan bonus</p>
            <p className="text-[14px] text-warm-gray">Mijoz balansiga xarid summasidan foiz qo'shiladi</p>
          </div>
          <Toggle checked={enabled} onChange={setEnabled} disabled={!data.canEdit} />
        </div>
        {enabled && (
          <div className="mt-4 space-y-2">
            <div className="relative">
              <input
                inputMode="decimal"
                value={percent}
                disabled={!data.canEdit}
                onChange={(e) => setPercent(e.target.value.replace(/[^\d.,]/g, ''))}
                className={`${field} pr-10`}
              />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[17px] text-warm-gray">%</span>
            </div>
            <p className="text-[14px] text-warm-gray">
              Masalan: 100 000 so'mlik xariddan <b className="text-ink">{formatNumber(example)} so'm</b> bonus
            </p>
          </div>
        )}
        {data.canEdit && changed && (
          <button
            type="button"
            onClick={saveBonus}
            disabled={saving}
            className="mt-4 h-12 w-full rounded-full bg-rose text-[17px] font-semibold text-white disabled:opacity-50"
          >
            {saving ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
        )}
        {msg && <p className={`mt-2 text-center text-[14px] ${msg.ok ? 'text-sage' : 'text-danger'}`}>{msg.text}</p>}
      </SectionCard>

      <SectionCard>
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-amber/[0.12] text-amber">
            <Stamp size={22} />
          </span>
          <div className="flex-1">
            <p className="text-[17px] font-semibold text-ink">Sodiqlik kartalari</p>
            <p className="text-[14px] text-warm-gray">Masalan: 300 000 so'mdan 6 ta xarid — sovg'a bonus</p>
          </div>
        </div>

        {!data.cardsEnabled ? (
          <p className="mt-4 rounded-2xl bg-ink/[0.04] px-4 py-5 text-center text-[15px] text-warm-gray">
            Sodiqlik kartalari Biznes va Pro tariflarida mavjud. Ulash uchun Merko bilan bog&apos;laning.
          </p>
        ) : (
          <>
            <div className="mt-4 space-y-3">
              {data.cards.length === 0 && <p className="rounded-2xl bg-ink/[0.04] px-4 py-5 text-center text-[15px] text-warm-gray">Hali karta yo'q</p>}
              {data.cards.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => data.canEdit && setEdit(c)}
                  className={`w-full rounded-2xl border border-ink/[0.06] p-4 text-left active:bg-ink/[0.03] ${c.is_active ? '' : 'opacity-50'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[17px] font-semibold text-ink">{c.name}</p>
                      <p className="text-[14px] text-warm-gray">
                        {c.min_amount > 0 ? `${formatNumber(c.min_amount)} so'mdan` : 'Har'} xarid × {c.required_count} →{' '}
                        {[c.reward_bonus > 0 ? `${formatNumber(c.reward_bonus)} so'm bonus` : '', c.reward_note ?? ''].filter(Boolean).join(' + ')}
                      </p>
                    </div>
                    {!c.is_active && <span className="rounded-full bg-ink/[0.06] px-2 py-0.5 text-[12px] text-warm-gray">O'chiq</span>}
                  </div>
                  <div className="mt-3">
                    <Stamps total={c.required_count} />
                  </div>
                  <p className="mt-2 text-[13px] text-warm-gray">
                    Yig'ayotgan mijozlar: {c.customers} · Sovg'a berildi: {c.rewards} marta
                  </p>
                </button>
              ))}
            </div>

            {data.canEdit && (
              <button
                type="button"
                onClick={() => setEdit({ name: '', min_amount: 300000, required_count: 6, reward_bonus: 50000, reward_note: '', is_active: true })}
                className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-rose/[0.1] text-[17px] font-semibold text-rose"
              >
                <Plus size={20} /> Karta qo'shish
              </button>
            )}
            <p className="mt-3 text-[13px] leading-snug text-warm-gray">
              Shart summadan katta har bir xarid mijozga bitta "muhr" beradi. Kerakli songa yetganda sovg'a bonus balansga o'zi qo'shiladi, mijozga botda xabar
              boradi va karta yangidan boshlanadi.
            </p>
          </>
        )}
      </SectionCard>

      {edit && (
        <CardEditor
          card={edit}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            router.refresh();
          }}
        />
      )}
    </SettingsSectionPage>
  );
}

function CardEditor({ card, onClose, onSaved }: { card: Partial<LoyaltyCard>; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(card.name ?? '');
  const [min, setMin] = useState(String(card.min_amount ?? 0));
  const [count, setCount] = useState(card.required_count ?? 6);
  const [bonus, setBonus] = useState(String(card.reward_bonus ?? 0));
  const [note, setNote] = useState(card.reward_note ?? '');
  const [active, setActive] = useState(card.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setErr(null);
    const r = await saveLoyaltyCardAction({
      id: card.id,
      name: name || `${count} ta xarid — sovg'a`,
      minAmount: digits(min),
      requiredCount: count,
      rewardBonus: digits(bonus),
      rewardNote: note || undefined,
      isActive: active,
    });
    setBusy(false);
    if ('error' in r && r.error) setErr(r.error);
    else onSaved();
  }

  async function remove() {
    if (!card.id) return;
    setBusy(true);
    const r = await deleteLoyaltyCardAction(card.id);
    setBusy(false);
    if ('error' in r && r.error) setErr(r.error);
    else onSaved();
  }

  const label = 'mb-1.5 block px-1 text-[14px] font-medium text-warm-gray';

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[28px] bg-surface px-5 pb-8 pt-4 sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="text-[20px] font-bold text-ink">{card.id ? 'Kartani tahrirlash' : 'Yangi sodiqlik kartasi'}</p>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full bg-ink/[0.06]">
            <X size={18} />
          </button>
        </div>
        <div className="space-y-4">
          <div>
            <span className={label}>Nomi</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan: 6-xarid sovg'a" className={field} />
          </div>
          <div>
            <span className={label}>Bitta xaridning eng kam summasi</span>
            <div className="relative">
              <input inputMode="numeric" value={formatNumber(digits(min))} onChange={(e) => setMin(e.target.value)} className={`${field} pr-16`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-gray">so'm</span>
            </div>
          </div>
          <div>
            <span className={label}>Nechta xarid kerak</span>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setCount((c) => Math.max(2, c - 1))} className="h-12 w-12 rounded-2xl bg-ink/[0.05] text-[22px] text-ink">
                −
              </button>
              <span className="flex-1 text-center text-[24px] font-bold text-ink">{count}</span>
              <button type="button" onClick={() => setCount((c) => Math.min(100, c + 1))} className="h-12 w-12 rounded-2xl bg-ink/[0.05] text-[22px] text-ink">
                +
              </button>
            </div>
            <div className="mt-3">
              <Stamps total={count} />
            </div>
          </div>
          <div>
            <span className={label}>Sovg'a bonus (balansga qo'shiladi)</span>
            <div className="relative">
              <input inputMode="numeric" value={formatNumber(digits(bonus))} onChange={(e) => setBonus(e.target.value)} className={`${field} pr-16`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-warm-gray">so'm</span>
            </div>
          </div>
          <div>
            <span className={label}>Qo'shimcha sovg'a (ixtiyoriy)</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Masalan: krem sovg'a" className={field} />
          </div>
          <label className="flex h-14 items-center justify-between rounded-2xl bg-ink/[0.05] px-4">
            <span className="text-[17px] text-ink">Faol</span>
            <Toggle checked={active} onChange={setActive} />
          </label>
          {err && <p className="text-center text-[14px] text-danger">{err}</p>}
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="h-14 w-full rounded-full bg-rose text-[17px] font-semibold text-white disabled:opacity-50"
          >
            {busy ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
          {card.id && (
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="flex h-12 w-full items-center justify-center gap-2 text-[16px] font-medium text-danger"
            >
              <Trash2 size={18} /> O'chirish
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
