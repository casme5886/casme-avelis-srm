'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { createTenantAction } from '@/lib/actions/superadmin';
import { PLANS, MODULES } from '@/lib/tenant/plans';
import { useToast } from '@/lib/hooks/use-toast';
import { Section, Field, Toggle, Segmented, fieldCls, slugify } from './tenant-form-bits';

export function NewTenantForm({ baseDomain }: { baseDomain: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [plan, setPlan] = useState<string>('Start');
  const [maxStores, setMaxStores] = useState(1);
  const [price, setPrice] = useState('');
  const [months, setMonths] = useState('1');
  const [adminName, setAdminName] = useState('');
  const [adminPhone, setAdminPhone] = useState('+998');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [modules, setModules] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  const finalSlug = slugTouched ? slug : slugify(name);

  function submit() {
    setError(null);
    start(async () => {
      const res = await createTenantAction({
        name,
        slug: finalSlug,
        plan,
        maxStores,
        monthlyPrice: Number(price.replace(/\D/g, '')) || 0,
        months: Number(months) || 0,
        adminName,
        adminPhone: adminPhone.replace(/[^\d+]/g, ''),
        adminPassword: password,
        modules,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      showToast('Mijoz yaratildi', 'success');
      router.push(`/superadmin/${res.id}`);
    });
  }

  const valid = name.trim().length >= 2 && finalSlug.length >= 2 && adminName.trim().length >= 2 && adminPhone.length >= 12 && password.length >= 6;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-[28px] font-bold tracking-tight text-ink">Yangi mijoz</h1>

      <Section title="Biznes">
        <Field label="Nomi">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Masalan: Lola Kosmetika" className={fieldCls} />
        </Field>
        <Field label="Manzil (subdomen)" hint={`Mijoz shu manzil orqali kiradi: ${finalSlug || '...'}.${baseDomain}`}>
          <div className="flex items-center rounded-xl bg-ink/[0.06] pr-3.5 focus-within:ring-2 focus-within:ring-rose/40">
            <input
              value={finalSlug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              className="h-12 min-w-0 flex-1 bg-transparent px-3.5 text-[16px] text-ink outline-none"
            />
            <span className="text-[15px] text-warm-gray">.{baseDomain}</span>
          </div>
        </Field>
      </Section>

      <Section title="Tarif va obuna">
        <Segmented
          value={plan}
          options={PLANS.map((p) => ({ value: p.name, label: p.name }))}
          onChange={(v) => {
            setPlan(v);
            const pl = PLANS.find((p) => p.name === v);
            setMaxStores(pl?.maxStores ?? 1);
            if (pl) setPrice(String(pl.price));
          }}
        />
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Do'konlar">
            <input inputMode="numeric" value={maxStores} onChange={(e) => setMaxStores(Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1))} className={fieldCls} />
          </Field>
          <Field label="Oylik narx">
            <input inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} placeholder="so'm" className={fieldCls} />
          </Field>
          <Field label="Necha oy">
            <input inputMode="numeric" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} className={fieldCls} />
          </Field>
        </div>
      </Section>

      <Section title="Bosh administrator">
        <Field label="Ism familiya">
          <input value={adminName} onChange={(e) => setAdminName(e.target.value)} className={fieldCls} />
        </Field>
        <Field label="Telefon (kirish uchun)">
          <input inputMode="tel" value={adminPhone} onChange={(e) => setAdminPhone(e.target.value)} className={fieldCls} />
        </Field>
        <Field label="Parol" hint="Kamida 6 belgi. Mijozga o'zingiz yetkazasiz, keyin u o'zgartirishi mumkin.">
          <div className="flex items-center rounded-xl bg-ink/[0.06] pr-2 focus-within:ring-2 focus-within:ring-rose/40">
            <input
              type={showPw ? 'text' : 'password'}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 min-w-0 flex-1 bg-transparent px-3.5 text-[16px] text-ink outline-none"
            />
            <button type="button" onClick={() => setShowPw((v) => !v)} className="flex h-10 w-10 items-center justify-center text-warm-gray">
              {showPw ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </Field>
      </Section>

      <Section title="Modullar">
        {MODULES.map((m) => (
          <div key={m.key} className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-4 py-3">
            <span className="text-[16px] text-ink">{m.label}</span>
            <Toggle checked={modules[m.key] !== false} onChange={(v) => setModules({ ...modules, [m.key]: v })} />
          </div>
        ))}
      </Section>

      {error && <p className="text-center text-[15px] text-danger">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={!valid || pending}
        className="h-[56px] w-full rounded-2xl bg-rose text-[17px] font-semibold text-white disabled:opacity-40"
      >
        {pending ? 'Yaratilmoqda…' : 'Mijozni yaratish'}
      </button>
    </div>
  );
}
