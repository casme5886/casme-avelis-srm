'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import { createTenantAction } from '@/lib/actions/superadmin';
import { PLANS, TRIAL_DAYS, TRIAL_PLAN, TRIAL_MAX_STORES, YEARLY_PAID_MONTHS, planModules, suggestedPrice } from '@/lib/tenant/plans';
import { ModulesPicker } from './modules-picker';
import { useToast } from '@/lib/hooks/use-toast';
import { Section, Field, Toggle, Segmented, fieldCls, slugify } from './tenant-form-bits';
import { formatPhoneInput } from '@/lib/phone';

export type NewTenantPrefill = {
  business?: string;
  name?: string;
  phone?: string;
  plan?: string;
  leadId?: string;
};

export function NewTenantForm({ baseDomain, prefill = {} }: { baseDomain: string; prefill?: NewTenantPrefill }) {
  const initialPlan = PLANS.find((p) => p.name === prefill.plan) ?? PLANS[0];
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const [name, setName] = useState(prefill.business ?? '');
  const [trial, setTrial] = useState(false);
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [plan, setPlan] = useState<string>(initialPlan.name);
  const [maxStores, setMaxStores] = useState<number>(initialPlan.maxStores);
  const [price, setPrice] = useState(String(initialPlan.price));
  const [months, setMonths] = useState('1');
  const [adminName, setAdminName] = useState(prefill.name ?? '');
  const [adminPhone, setAdminPhone] = useState(prefill.phone || '+998');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [modules, setModules] = useState<Record<string, boolean>>(() => planModules(initialPlan.name));
  const [priceTouched, setPriceTouched] = useState(false);
  const [period, setPeriod] = useState<'monthly' | 'yearly'>('monthly');
  const noPlan = plan === TRIAL_PLAN;

  function applyPlan(v: string, per: 'monthly' | 'yearly') {
    setPlan(v);
    setMaxStores(v === TRIAL_PLAN ? TRIAL_MAX_STORES : (PLANS.find((p) => p.name === v)?.maxStores ?? 1));
    const mods = planModules(v);
    setModules(mods);
    setPrice(String(suggestedPrice(v, mods, per)));
    setPriceTouched(false);
    setTrial(v === TRIAL_PLAN);
  }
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
        monthlyPrice: noPlan ? 0 : period === 'yearly' ? Math.round((Number(price) || 0) / 12) : Number(price) || 0,
        months: (Number(months) || 0) * (period === 'yearly' ? 12 : 1),
        trial: trial || noPlan,
        billingPeriod: period,
        leadId: prefill.leadId,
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
      {prefill.leadId && <p className="text-[14px] text-warm-gray">Arizadan to'ldirildi — saqlangach ariza «Mijoz bo'ldi» deb belgilanadi.</p>}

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
          options={[{ value: TRIAL_PLAN, label: 'Tarifsiz sinov' }, ...PLANS.map((p) => ({ value: p.name, label: p.name }))]}
          onChange={(v) => applyPlan(v, period)}
        />
        {noPlan ? (
          <p className="rounded-xl bg-rose/[0.08] px-4 py-3 text-[14px] text-ink/75">
            {TRIAL_DAYS} kun Pro tarifidagi barcha imkoniyatlar ochiq, {TRIAL_MAX_STORES} tagacha do&apos;kon, kassa va xodim cheklanmagan. Mijoz tarifni tanlab to&apos;lagach, shu sahifada tarifini
            belgilaysiz.
          </p>
        ) : (
          <>
            <Segmented
              value={period}
              options={[
                { value: 'monthly', label: 'Oylik' },
                { value: 'yearly', label: `Yillik (${12 - YEARLY_PAID_MONTHS} oy bepul)` },
              ]}
              onChange={(v) => {
                const per = v as 'monthly' | 'yearly';
                setPeriod(per);
                setPrice(String(suggestedPrice(plan, modules, per)));
                setPriceTouched(false);
              }}
            />
            <div className="grid grid-cols-3 gap-2.5">
              <Field label="Do'konlar">
                <input
                  inputMode="numeric"
                  value={maxStores}
                  onChange={(e) => setMaxStores(Math.max(1, Number(e.target.value.replace(/\D/g, '')) || 1))}
                  className={fieldCls}
                />
              </Field>
              <Field label={period === 'yearly' ? 'Yillik narx' : 'Oylik narx'}>
                <input
                  inputMode="numeric"
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value.replace(/\D/g, ''));
                    setPriceTouched(true);
                  }}
                  placeholder="so'm"
                  className={fieldCls}
                />
              </Field>
              <Field label={period === 'yearly' ? 'Necha yil' : 'Necha oy'}>
                <input
                  inputMode="numeric"
                  value={months}
                  disabled={trial}
                  onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))}
                  className={`${fieldCls} disabled:opacity-40`}
                />
              </Field>
            </div>
            {!trial && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] text-warm-gray">Muddat:</span>
                {(period === 'yearly' ? ['1', '2', '3'] : ['1', '3', '6', '12']).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMonths(m)}
                    className={`h-9 rounded-full px-4 text-[14px] font-semibold ${months === m ? 'bg-rose text-white' : 'bg-ink/[0.06] text-ink/70'}`}
                  >
                    {m} {period === 'yearly' ? 'yil' : 'oy'}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center justify-between gap-3 rounded-xl bg-ink/[0.04] px-4 py-3">
              <span>
                <span className="block text-[16px] text-ink">{TRIAL_DAYS} kunlik bepul sinov</span>
                <span className="text-[13px] text-warm-gray">
                  {trial
                    ? `Yoqilgan: muddat ${TRIAL_DAYS} kun, «Necha oy» hisobga olinmaydi`
                    : "Yoqilsa, tanlangan tarif bilan avval " + TRIAL_DAYS + " kun bepul beriladi"}
                </span>
              </span>
              <Toggle checked={trial} onChange={setTrial} />
            </div>
          </>
        )}
      </Section>

      <Section title="Bosh administrator">
        <Field label="Ism familiya">
          <input value={adminName} onChange={(e) => setAdminName(e.target.value)} className={fieldCls} />
        </Field>
        <Field label="Telefon (kirish uchun)">
          <input type="tel" inputMode="tel" value={adminPhone} onChange={(e) => setAdminPhone(formatPhoneInput(e.target.value))} placeholder="+998 90 123 45 67" className={fieldCls} />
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

      <Section title="Imkoniyatlar">
        <ModulesPicker
          plan={plan}
          modules={modules}
          onChange={(m) => {
            setModules(m);
            if (!priceTouched) setPrice(String(suggestedPrice(plan, m, period)));
          }}
        />
        {!noPlan && (
          <p className="px-1 text-[13px] text-warm-gray">
            Tavsiya etilgan narx: {suggestedPrice(plan, modules, period).toLocaleString('ru-RU')} so&apos;m / {period === 'yearly' ? 'yil' : 'oy'}
            {Number(price) !== suggestedPrice(plan, modules, period) && (
              <button
                type="button"
                onClick={() => {
                  setPrice(String(suggestedPrice(plan, modules, period)));
                  setPriceTouched(false);
                }}
                className="ml-2 font-semibold text-rose"
              >
                Qo&apos;llash
              </button>
            )}
          </p>
        )}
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
