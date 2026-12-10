'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { createSuperHelperAction, updateSuperHelperAction, type listSuperTeamAction } from '@/lib/actions/super-security';
import { useToast } from '@/lib/hooks/use-toast';
import { fieldCls } from './tenant-form-bits';
import { formatPhoneInput } from '@/lib/phone';

type Team = Awaited<ReturnType<typeof listSuperTeamAction>>;

export function SuperTeam({ team, meId, perms }: { team: Team; meId: string; perms: { key: string; label: string }[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998');
  const [pw, setPw] = useState('');
  const [sel, setSel] = useState<string[]>(['support']);

  function create() {
    start(async () => {
      const r = await createSuperHelperAction({ name, phone, password: pw, perms: sel });
      if (r.error) return showToast(r.error, 'error');
      showToast("Yordamchi qo'shildi", 'success');
      setName('');
      setPhone('+998');
      setPw('');
      router.refresh();
    });
  }
  function update(id: string, patch: { perms?: string[]; active?: boolean }) {
    start(async () => {
      const r = await updateSuperHelperAction({ id, ...patch });
      if (r.error) showToast(r.error, 'error');
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[30px] font-bold tracking-tight text-ink">Jamoa va xavfsizlik</h1>
        <p className="text-[15px] text-warm-gray">Admin panelga kiradiganlar va ularning ruxsatlari. Har kirishda Telegram kod so&apos;raladi.</p>
      </div>

      <section className="overflow-hidden rounded-[24px] bg-surface">
        {team.map((m) => (
          <div key={m.id} className="border-t border-ink/[0.06] px-5 py-4 first:border-t-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`text-[16px] font-semibold ${m.active ? 'text-ink' : 'text-ink/40 line-through'}`}>{m.name}</span>
              <span className="text-[13px] text-warm-gray">{m.phone}</span>
              {m.perms == null && <span className="rounded-full bg-rose/[0.1] px-2.5 py-0.5 text-[12px] font-semibold text-rose">Asosiy admin</span>}
              {m.id === meId && <span className="text-[12px] text-warm-gray">(siz)</span>}
              <span className={`ml-auto rounded-full px-2.5 py-0.5 text-[12px] font-semibold ${m.telegram ? 'bg-sage/[0.12] text-sage' : 'bg-amber/[0.15] text-amber'}`}>
                {m.telegram ? 'Telegram ulangan · 2FA' : "Telegram yo'q · 2FA o'chiq"}
              </span>
            </div>
            {m.perms != null && (
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                {perms.map((p) => {
                  const on = m.perms!.includes(p.key);
                  return (
                    <button
                      key={p.key}
                      type="button"
                      disabled={pending}
                      onClick={() => update(m.id, { perms: on ? m.perms!.filter((x) => x !== p.key) : [...m.perms!, p.key] })}
                      className={`rounded-full px-3 py-1.5 text-[13px] ${on ? 'bg-rose text-white' : 'bg-ink/[0.05] text-ink/60'}`}
                      title={p.label}
                    >
                      {p.label.split(' (')[0].split(',')[0]}
                    </button>
                  );
                })}
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => update(m.id, { active: !m.active })}
                  className={`ml-auto rounded-full px-3 py-1.5 text-[13px] font-semibold ${m.active ? 'bg-danger/[0.1] text-danger' : 'bg-sage/[0.12] text-sage'}`}
                >
                  {m.active ? "Kirishni o'chirish" : 'Qayta yoqish'}
                </button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="overflow-hidden rounded-[24px] bg-surface">
        <div className="flex items-center gap-2 border-b border-ink/[0.06] px-5 py-3.5">
          <UserPlus size={20} className="text-rose" />
          <p className="text-[17px] font-bold text-ink">Yordamchi admin qo&apos;shish</p>
        </div>
        <div className="space-y-3 p-4">
          <div className="grid gap-2.5 sm:grid-cols-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Ism" className={fieldCls} />
            <input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} placeholder="+998 90 123 45 67" className={`${fieldCls} font-data`} />
            <input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Parol (kamida 8 belgi)" className={fieldCls} />
          </div>
          <div className="space-y-1.5">
            {perms.map((p) => {
              const on = sel.includes(p.key);
              return (
                <label key={p.key} className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-ink/[0.03]">
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => setSel((s) => (on ? s.filter((x) => x !== p.key) : [...s, p.key]))}
                    className="h-5 w-5 accent-[#4745DB]"
                  />
                  <span className="text-[15px] text-ink">{p.label}</span>
                </label>
              );
            })}
          </div>
          <button
            type="button"
            onClick={create}
            disabled={pending || !name || pw.length < 8 || !sel.length}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
          >
            <ShieldCheck size={18} /> Qo&apos;shish
          </button>
          <p className="text-[13px] text-warm-gray">
            Yordamchi o&apos;z telefon raqami va paroli bilan kiradi. 2FA ishlashi uchun u Merko botiga ulanishi kerak.
          </p>
        </div>
      </section>
    </div>
  );
}
