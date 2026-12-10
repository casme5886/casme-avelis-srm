'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ExternalLink, Lock, Unlock, Plus, KeyRound, LogIn, MessageCircle, UserRound } from 'lucide-react';
import { updateTenantAction, addTenantPaymentAction, resetTenantUserPasswordAction, enterTenantAsSuperadminAction, resetTenantDataAction } from '@/lib/actions/superadmin';
import { Modal } from '@/components/ui/modal';
import { PLANS, TRIAL_PLAN, TRIAL_MAX_STORES, TRIAL_DAYS, YEARLY_PAID_MONTHS, planModules, suggestedPrice } from '@/lib/tenant/plans';
import { ModulesPicker } from './modules-picker';
import { useToast } from '@/lib/hooks/use-toast';
import { confirmDialog } from '@/components/ui/confirm-dialog';
import { formatNumber } from '@/lib/utils/format';
import { Section, Field, Toggle, Segmented, fieldCls } from './tenant-form-bits';
import { formatPhoneInput } from '@/lib/phone';

type Detail = {
  tenant: {
    id: string;
    slug: string;
    name: string;
    status: 'active' | 'blocked';
    plan_name: string;
    max_stores: number;
    monthly_price: number;
    expires_at: string | null;
    modules: Record<string, boolean>;
    domains: string[];
    contact_name: string | null;
    contact_phone: string | null;
    note: string | null;
    billing_period?: 'monthly' | 'yearly';
    is_trial?: boolean;
    grace_days?: number | null;
  };
  payments: {
    id: string;
    amount: number;
    months: number;
    paid_at: string;
    note: string | null;
    promo_code?: string | null;
    discount?: number | null;
  }[];
  users: {
    id: string;
    full_name: string;
    phone: string | null;
    role: string;
    is_active: boolean;
  }[];
  stores: { id: string; name: string; is_active: boolean }[];
};

const ROLE: Record<string, string> = {
  admin: 'Admin',
  menejer: 'Menejer',
  kassir: 'Kassir',
  omborchi: 'Omborchi',
  operator: 'Operator',
};

export function TenantDetail({ data, baseDomain }: { data: Detail; baseDomain: string }) {
  const router = useRouter();
  const { showToast } = useToast();
  const [pending, start] = useTransition();
  const t = data.tenant;

  const [name, setName] = useState(t.name);
  const [plan, setPlan] = useState(t.plan_name);
  const [maxStores, setMaxStores] = useState(t.max_stores);
  const [period, setPeriod] = useState<'monthly' | 'yearly'>(t.billing_period ?? 'monthly');
  const monthly0 = Math.round(Number(t.monthly_price || 0));
  const [price, setPrice] = useState(String(period === 'yearly' ? monthly0 * 12 : monthly0));

  const [expires, setExpires] = useState(t.expires_at ?? '');
  const [modules, setModules] = useState<Record<string, boolean>>(t.modules ?? {});
  const [domains, setDomains] = useState((t.domains ?? []).join(', '));
  const [contactName, setContactName] = useState(t.contact_name ?? '');
  const [contactPhone, setContactPhone] = useState(t.contact_phone ?? '');
  const [note, setNote] = useState(t.note ?? '');

  const [payAmount, setPayAmount] = useState(String((t.billing_period ?? 'monthly') === 'yearly' ? monthly0 * 12 : monthly0));
  const [payMonths, setPayMonths] = useState((t.billing_period ?? 'monthly') === 'yearly' ? '12' : '1');
  const [payNote, setPayNote] = useState('');
  const [payPromo, setPayPromo] = useState('');
  const [grace, setGrace] = useState(String(t.grace_days ?? 7));
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSlug, setResetSlug] = useState('');

  const [pwFor, setPwFor] = useState<{ id: string; name: string } | null>(null);
  const [newPw, setNewPw] = useState('');

  const url = `https://${t.slug}.${baseDomain}`;
  const activeStores = data.stores.filter((s) => s.is_active).length;

  function run(fn: () => Promise<{ error?: string }>, ok: string) {
    start(async () => {
      const r = await fn();
      if (r.error) showToast(r.error, 'error');
      else {
        showToast(ok, 'success');
        router.refresh();
      }
    });
  }

  function save() {
    run(
      () =>
        updateTenantAction({
          id: t.id,
          name,
          plan,
          maxStores,
          monthlyPrice: plan === TRIAL_PLAN ? 0 : period === 'yearly' ? Math.round((Number(price) || 0) / 12) : Number(price) || 0,
          billingPeriod: period,
          expiresAt: expires || null,
          modules,
          domains: domains
            .split(',')
            .map((d) => d.trim())
            .filter(Boolean),
          contactName,
          contactPhone,
          note,
          graceDays: Math.max(0, Math.min(60, Number(grace) || 0)),
        }),
      'Saqlandi',
    );
  }

  async function toggleBlock() {
    const blocking = t.status === 'active';
    const ok = await confirmDialog(blocking ? `"${t.name}" bloklansinmi? Uning xodimlari tizimga kira olmaydi.` : `"${t.name}" qayta yoqilsinmi?`, {
      title: blocking ? 'Bloklash' : 'Yoqish',
      confirmText: blocking ? 'Bloklash' : 'Yoqish',
      destructive: blocking,
    });
    if (ok)
      run(
        () =>
          updateTenantAction({
            id: t.id,
            status: blocking ? 'blocked' : 'active',
          }),
        blocking ? 'Bloklandi' : 'Yoqildi',
      );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-[28px] font-bold tracking-tight text-ink">{t.name}</h1>
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[15px] text-rose">
            {t.slug}.{baseDomain} <ExternalLink size={14} />
          </a>
        </div>
        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await enterTenantAsSuperadminAction(t.id);
              if (r.error) return showToast(r.error, 'error');
              window.location.href = '/dashboard';
            })
          }
          className="flex h-11 items-center gap-2 rounded-full bg-rose px-4 text-[15px] font-semibold text-white"
        >
          <LogIn size={17} /> SRM&apos;ga kirish
        </button>
        <Link href={`/superadmin/support?chat=${t.id}`} className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[15px] font-semibold text-ink">
          <MessageCircle size={17} /> Chat
        </Link>
        <Link href={`/superadmin/shoppers?tenant=${t.id}`} className="flex h-11 items-center gap-2 rounded-full bg-ink/[0.06] px-4 text-[15px] font-semibold text-ink">
          <UserRound size={17} /> Xaridorlar
        </Link>
        <button
          type="button"
          onClick={toggleBlock}
          disabled={pending}
          className={`flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-semibold ${
            t.status === 'active' ? 'bg-danger/[0.1] text-danger' : 'bg-sage/[0.12] text-sage'
          }`}
        >
          {t.status === 'active' ? <Lock size={17} /> : <Unlock size={17} />}
          {t.status === 'active' ? 'Bloklash' : 'Yoqish'}
        </button>
        </div>
      </div>

      <Section title="Obuna — to'lov qo'shish">
        <p className="px-1 text-[14px] text-warm-gray">
          Hozirgi muddat: <b className="text-ink">{t.expires_at ? t.expires_at.split('-').reverse().join('.') : 'cheksiz'}</b>. To'lov qo'shilsa, muddat shuncha
          oyga uzayadi va mijoz faollashadi.
        </p>
        <div className="grid grid-cols-3 gap-2.5">
          <Field label="Summa">
            <input inputMode="numeric" value={payAmount} onChange={(e) => setPayAmount(e.target.value.replace(/\D/g, ''))} className={fieldCls} />
          </Field>
          <Field label="Oy">
            <input inputMode="numeric" value={payMonths} onChange={(e) => setPayMonths(e.target.value.replace(/\D/g, ''))} className={fieldCls} />
          </Field>
          <Field label="Izoh">
            <input value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Click, naqd…" className={fieldCls} />
          </Field>
        </div>
        <Field label="Promokod (ixtiyoriy)">
          <input value={payPromo} onChange={(e) => setPayPromo(e.target.value.toUpperCase())} placeholder="MERKO50" className={`${fieldCls} font-data uppercase`} />
        </Field>
        <button
          type="button"
          disabled={pending || !(Number(payMonths) > 0)}
          onClick={() =>
            run(
              () =>
                addTenantPaymentAction({
                  tenantId: t.id,
                  amount: Number(payAmount) || 0,
                  months: Number(payMonths) || 1,
                  note: payNote,
                  promoCode: payPromo.trim() || undefined,
                }),
              "To'lov qo'shildi",
            )
          }
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
        >
          <Plus size={19} />
          To'lovni qo'shish
        </button>
        {data.payments.length > 0 && (
          <div className="overflow-hidden rounded-xl bg-ink/[0.04]">
            {data.payments.map((p, i) => (
              <div key={p.id} className={`flex items-center justify-between px-4 py-2.5 text-[15px] ${i ? 'border-t border-ink/[0.06]' : ''}`}>
                <span className="text-ink/80">
                  {p.paid_at.split('-').reverse().join('.')} · {p.months} oy
                  {p.note ? ` · ${p.note}` : ''}
                  {p.promo_code ? ` · 🎟 ${p.promo_code}` : ''}
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold text-ink">{formatNumber(p.amount)}</span>
                  <a href={`/superadmin/receipt/${p.id}`} target="_blank" rel="noreferrer" className="text-[13px] font-semibold text-rose">
                    Chek
                  </a>
                </span>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section
        title="Sozlamalar"
        footer={
          <div className="border-t border-ink/[0.06] p-4">
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="h-12 w-full rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
            >
              {pending ? 'Saqlanmoqda…' : 'Saqlash'}
            </button>
          </div>
        }
      >
        <Field label="Nomi">
          <input value={name} onChange={(e) => setName(e.target.value)} className={fieldCls} />
        </Field>
        <Segmented
          value={plan}
          options={[{ value: TRIAL_PLAN, label: 'Tarifsiz sinov' }, ...PLANS.map((p) => ({ value: p.name, label: p.name }))]}
          onChange={(v) => {
            setPlan(v);
            setMaxStores(v === TRIAL_PLAN ? TRIAL_MAX_STORES : (PLANS.find((p) => p.name === v)?.maxStores ?? maxStores));
            const mods = planModules(v);
            setModules(mods);
            setPrice(String(suggestedPrice(v, mods, period)));
          }}
        />
        {plan === TRIAL_PLAN ? (
          <p className="rounded-xl bg-rose/[0.08] px-4 py-3 text-[14px] text-ink/75">
            Tarifsiz sinov: Pro tarifidagi barcha imkoniyatlar ochiq. To&apos;lov kelgach tarifni tanlang — sinov muddati {TRIAL_DAYS} kun.
          </p>
        ) : (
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
              setPayMonths(per === 'yearly' ? '12' : '1');
            }}
          />
        )}
        <div className="grid grid-cols-3 gap-2.5">
          <Field label={`Do'kon (${activeStores} faol)`}>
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
              disabled={plan === TRIAL_PLAN}
              onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))}
              className={`${fieldCls} disabled:opacity-40`}
            />
          </Field>
          <Field label="Muddati">
            <input type="date" value={expires} onChange={(e) => setExpires(e.target.value)} className={fieldCls} />
          </Field>
        </div>
        <Field label="Qisman bloklash (kun)" hint="Muddat o'tgach shuncha kun faqat ko'rish rejimi (sotuv yopiq), keyin to'liq bloklanadi. 0 — darhol to'liq.">
          <input inputMode="numeric" value={grace} onChange={(e) => setGrace(e.target.value.replace(/\D/g, '').slice(0, 2))} className={fieldCls} />
        </Field>
        <Field label="O'z domenlari" hint="Vergul bilan: kassa.dokon.uz, pos.mening.uz">
          <input value={domains} onChange={(e) => setDomains(e.target.value)} className={fieldCls} />
        </Field>
        <div className="grid grid-cols-2 gap-2.5">
          <Field label="Mas'ul shaxs">
            <input value={contactName} onChange={(e) => setContactName(e.target.value)} className={fieldCls} />
          </Field>
          <Field label="Telefon">
            <input type="tel" inputMode="tel" value={formatPhoneInput(contactPhone)} onChange={(e) => setContactPhone(formatPhoneInput(e.target.value))} className={fieldCls} />
          </Field>
        </div>
        <Field label="Izoh">
          <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className={`${fieldCls} h-auto py-3`} />
        </Field>
        <ModulesPicker plan={plan} modules={modules} onChange={setModules} />
        <p className="px-1 text-[13px] text-warm-gray">
          Tavsiya etilgan narx: {formatNumber(suggestedPrice(plan, modules, period))} so&apos;m / {period === 'yearly' ? 'yil' : 'oy'}
          {Number(price) !== suggestedPrice(plan, modules, period) && (
            <button type="button" onClick={() => setPrice(String(suggestedPrice(plan, modules, period)))} className="ml-2 font-semibold text-rose">
              Narxga qo&apos;llash
            </button>
          )}
          <span className="block">O&apos;zgarishlar «Saqlash» bosilganda kuchga kiradi.</span>
        </p>
      </Section>

      <Section title={`Xodimlar (${data.users.length})`}>
        <div className="overflow-hidden rounded-xl bg-ink/[0.04]">
          {data.users.map((u, i) => (
            <div key={u.id} className={`flex items-center justify-between px-4 py-2.5 ${i ? 'border-t border-ink/[0.06]' : ''}`}>
              <div className="min-w-0">
                <p className={`truncate text-[15px] ${u.is_active ? 'text-ink' : 'text-warm-gray line-through'}`}>{u.full_name}</p>
                <p className="text-[13px] text-warm-gray">{u.phone}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-medium text-ink/60">{ROLE[u.role] ?? u.role}</span>
                <button
                  type="button"
                  title="Parolni yangilash"
                  onClick={() => {
                    setNewPw('');
                    setPwFor({ id: u.id, name: u.full_name });
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-rose/[0.1] text-rose"
                >
                  <KeyRound size={16} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title={`Do'konlar (${activeStores}/${t.max_stores})`}>
        <div className="flex flex-wrap gap-2">
          {data.stores.map((s) => (
            <span key={s.id} className={`rounded-full px-3 py-1.5 text-[14px] ${s.is_active ? 'bg-rose/[0.1] text-rose' : 'bg-ink/[0.06] text-warm-gray'}`}>
              {s.name}
            </span>
          ))}
        </div>
      </Section>
      <section className="overflow-hidden rounded-[24px] border-2 border-danger/25 bg-surface">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <div className="min-w-0 flex-1">
            <p className="text-[17px] font-bold text-danger">Ma&apos;lumotlarni tozalash</p>
            <p className="text-[13px] leading-snug text-warm-gray">
              Biznes yangidek bo&apos;ladi: mahsulotlar, qoldiq, sotuvlar, qaytarishlar, mijozlar, xarajatlar va xodimlar (admindan boshqa) o&apos;chadi. Sozlamalar,
              do&apos;kon/ombor/kassa, admin akkaunti va obuna qoladi. Ortga qaytarib bo&apos;lmaydi.
            </p>
          </div>
          <button type="button" onClick={() => setResetOpen(true)} className="h-11 rounded-full bg-danger px-5 text-[14px] font-semibold text-white">
            Tozalash…
          </button>
        </div>
      </section>
      <Modal isOpen={resetOpen} onClose={() => setResetOpen(false)} title="Ma'lumotlarni tozalash" size="sm">
        <div className="space-y-3">
          <p className="text-[15px] text-ink">
            <b>{t.name}</b> biznesining barcha ma&apos;lumotlari o&apos;chiriladi. Tasdiqlash uchun manzilni yozing: <b className="font-data">{t.slug}</b>
          </p>
          <input value={resetSlug} onChange={(e) => setResetSlug(e.target.value)} placeholder={t.slug} autoComplete="off" className={`${fieldCls} font-data`} />
          <button
            type="button"
            disabled={pending || resetSlug.trim().toLowerCase() !== t.slug}
            onClick={() => {
              run(() => resetTenantDataAction(t.id, resetSlug), "Ma'lumotlar tozalandi — biznes yangidek");
              setResetOpen(false);
              setResetSlug('');
            }}
            className="h-12 w-full rounded-xl bg-danger text-[16px] font-semibold text-white disabled:opacity-40"
          >
            Ha, hammasini o&apos;chirish
          </button>
        </div>
      </Modal>
      <Modal isOpen={!!pwFor} onClose={() => setPwFor(null)} title="Yangi parol" size="sm">
        <div className="space-y-3">
          <p className="text-[15px] text-warm-gray">{pwFor?.name}</p>
          <input type="text" autoComplete="off" value={newPw} onChange={(e) => setNewPw(e.target.value)} placeholder="Kamida 6 belgi" className={fieldCls} />
          <button
            type="button"
            disabled={pending || newPw.length < 6}
            onClick={() => {
              const target = pwFor;
              if (!target) return;
              run(
                () =>
                  resetTenantUserPasswordAction({
                    userId: target.id,
                    password: newPw,
                  }),
                'Parol yangilandi',
              );
              setPwFor(null);
            }}
            className="h-12 w-full rounded-xl bg-rose text-[16px] font-semibold text-white disabled:opacity-40"
          >
            Saqlash
          </button>
        </div>
      </Modal>
    </div>
  );
}
