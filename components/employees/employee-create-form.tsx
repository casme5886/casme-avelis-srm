'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Check, Eye, EyeOff, RefreshCw } from 'lucide-react';
import { PhoneInput } from '@/components/ui/phone-input';
import { StaffPermissionFields } from '@/components/employees/staff-permission-toggles';
import { createEmployeeAction, listTillsByBranchAction } from '@/lib/actions/employees';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import type { Option } from '@/components/products/form-fields';

const ROLES: { value: string; label: TranslationKey; desc: TranslationKey }[] = [
  { value: 'kassir', label: 'role_kassir', desc: 'ne_role_kassir' },
  { value: 'menejer', label: 'role_menejer', desc: 'ne_role_menejer' },
  { value: 'omborchi', label: 'role_omborchi', desc: 'ne_role_omborchi' },
  { value: 'operator', label: 'role_operator', desc: 'ne_role_operator' },
  { value: 'admin', label: 'role_admin', desc: 'ne_role_admin' },
];

const card = 'overflow-hidden rounded-[28px] bg-surface';
const input = 'h-14 w-full rounded-2xl bg-ink/[0.05] px-4 text-[17px] text-ink outline-none placeholder:text-warm-gray/80 focus:ring-2 focus:ring-rose/30';

function genPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += abc[Math.floor(Math.random() * abc.length)];
  return s;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={card}>
      <h2 className="border-b border-ink/[0.06] px-5 py-4 text-[22px] font-bold text-ink">{title}</h2>
      <div className="space-y-3 p-4">{children}</div>
    </section>
  );
}

/** Yangi xodim (Billz uslubi): to'liq ekranli forma, bo'limlarga ajratilgan. */
export function EmployeeCreateForm({ branches, useTills = true }: { branches: Option[]; useTills?: boolean }) {
  const router = useRouter();
  const { t } = useTranslation();
  // AI yordamchi tugmasi formani to'ldirib ochishi mumkin: ?first=&last=&role=
  const sp = useSearchParams();
  const [firstName, setFirstName] = useState(() => (sp.get('first') ?? '').slice(0, 60));
  const [lastName, setLastName] = useState(() => (sp.get('last') ?? '').slice(0, 60));
  const [phone, setPhone] = useState({ full: '', valid: false });
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [role, setRole] = useState(() => (['admin', 'menejer', 'kassir', 'omborchi', 'operator'].includes(sp.get('role') ?? '') ? sp.get('role')! : 'kassir'));
  const [branchId, setBranchId] = useState(branches.length === 1 ? branches[0].id : '');
  const [tillId, setTillId] = useState('');
  const [tills, setTills] = useState<Option[]>([]);
  const [commission, setCommission] = useState('');
  const [salary, setSalary] = useState('');
  const [perms, setPerms] = useState({ canWholesale: false, canSeeCost: false, canManageShift: false, canWriteOff: false });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const needsBranchTill = role === 'kassir' || role === 'admin' || role === 'menejer';

  useEffect(() => {
    let cancelled = false;
    setTills([]);
    if (!branchId) return;
    listTillsByBranchAction(branchId)
      .then((r) => {
        if (cancelled) return;
        setTills(r);
        if (r.length === 1) setTillId(r[0].id);
      })
      .catch(() => !cancelled && setTills([]));
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  async function save() {
    setError(null);
    const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
    if (fullName.length < 2) return setError(t('v_name_min2'));
    if (!phone.valid) return setError(t('v_phone_bad'));
    if (password.length < 8) return setError(t('v_pass_min8'));
    if (role === 'kassir' && (!branchId || (useTills && !tillId))) return setError(useTills ? t('branch_till_required') : 'Filialni tanlang');

    setSaving(true);
    try {
      const employee = await createEmployeeAction({
        fullName,
        phone: phone.full,
        password,
        role: role as any,
        branchId: needsBranchTill ? branchId || undefined : undefined,
        tillId: needsBranchTill && useTills ? tillId || undefined : undefined,
        commissionPercent: commission ? Number(commission) : undefined,
        monthlySalary: salary ? Number(salary) : undefined,
        ...(role === 'admin' ? { canManageShift: perms.canManageShift, canWriteOff: perms.canWriteOff } : perms),
      });
      router.replace(`/employees/${employee.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
      setSaving(false);
    }
  }

  return (
    <div className="-mx-4 -mt-4 space-y-3 pb-32 sm:mx-auto sm:mt-0 sm:max-w-xl">
      <div
        data-own-header
        className="sticky top-0 z-20 flex items-center justify-between rounded-b-[24px] bg-surface px-5 pb-4 sm:rounded-[24px]"
        style={{ paddingTop: 'max(env(safe-area-inset-top), 1rem)' }}
      >
        <button type="button" onClick={() => router.back()} className="text-[17px] text-ink/70">
          {t('cancel')}
        </button>
        <p className="text-[18px] font-semibold text-ink">{t('add_employee')}</p>
        <button type="button" onClick={save} disabled={saving} className="text-[17px] font-semibold text-rose disabled:opacity-50">
          {t('save')}
        </button>
      </div>

      <Section title={t('ne_main')}>
        <div className="grid grid-cols-2 gap-3">
          <input value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder={t('ne_first_name')} className={input} />
          <input value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder={t('ne_last_name')} className={input} />
        </div>
        <PhoneInput onChange={setPhone} title={t('ne_country_code')} closeLabel={t('close')} />
        <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.05] focus-within:ring-2 focus-within:ring-rose/30">
          <input
            type={showPass ? 'text' : 'password'}
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('temp_password')}
            className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] text-ink outline-none placeholder:text-warm-gray/80"
          />
          <button type="button" onClick={() => setShowPass((v) => !v)} className="flex h-full w-12 items-center justify-center text-warm-gray" aria-label="show">
            {showPass ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setPassword(genPassword());
              setShowPass(true);
            }}
            className="mr-2 flex h-10 items-center gap-1.5 rounded-xl bg-surface px-3 text-[14px] font-semibold text-rose"
          >
            <RefreshCw size={15} /> {t('ne_generate')}
          </button>
        </div>
        <p className="px-1 text-[13px] text-warm-gray">{t('login_via_phone_hint')}</p>
      </Section>

      <Section title={t('ne_role')}>
        <div className="space-y-2">
          {ROLES.map((r) => {
            const active = role === r.value;
            return (
              <button
                key={r.value}
                type="button"
                onClick={() => setRole(r.value)}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
                  active ? 'border-rose bg-rose/[0.05]' : 'border-transparent bg-ink/[0.04]'
                }`}
              >
                <span className="min-w-0 flex-1">
                  <span className={`block text-[17px] font-semibold ${active ? 'text-rose' : 'text-ink'}`}>{t(r.label)}</span>
                  <span className="block text-[13px] leading-snug text-warm-gray">{t(r.desc)}</span>
                </span>
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${active ? 'bg-rose text-white' : 'border-2 border-ink/15'}`}>
                  {active && <Check size={15} strokeWidth={3} />}
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      {needsBranchTill && (
        <Section title={t('ne_workplace')}>
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] text-warm-gray">{t('branch_label')}</span>
            <select
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setTillId('');
              }}
              className={`${input} appearance-none`}
            >
              <option value="">{t('not_selected')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          {useTills && (<label className="block">
            <span className="mb-1.5 block px-1 text-[14px] text-warm-gray">{t('till_label')}</span>
            <select value={tillId} onChange={(e) => setTillId(e.target.value)} disabled={!branchId} className={`${input} appearance-none disabled:opacity-50`}>
              <option value="">{t('not_selected')}</option>
              {tills.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>)}
          <p className="px-1 text-[13px] text-warm-gray">{useTills ? t(role === 'kassir' ? 'ne_till_required' : 'ne_till_optional') : "Kassalar o'chirilgan — xodim Sotuv bo'limida o'z nomidan savdo qiladi, kassa tanlash shart emas."}</p>
        </Section>
      )}

      <Section title={t('ne_salary')}>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex h-14 items-center rounded-2xl bg-ink/[0.05] pr-4">
            <input
              inputMode="decimal"
              value={commission}
              onChange={(e) => setCommission(e.target.value.replace(/[^\d.]/g, ''))}
              placeholder={t('ne_kpi')}
              className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] outline-none placeholder:text-warm-gray/80"
            />
            <span className="text-warm-gray">%</span>
          </div>
          <div className="flex h-14 items-center rounded-2xl bg-ink/[0.05] pr-4">
            <input
              inputMode="numeric"
              value={salary ? Number(salary).toLocaleString('ru-RU') : ''}
              onChange={(e) => setSalary(e.target.value.replace(/\D/g, ''))}
              placeholder={t('monthly_salary_label')}
              className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] outline-none placeholder:text-warm-gray/80"
            />
            <span className="text-[14px] text-warm-gray">UZS</span>
          </div>
        </div>
        <p className="px-1 text-[13px] text-warm-gray">{t('ne_salary_hint')}</p>
      </Section>

      {role !== 'admin' && (
        <Section title={t('perm_section')}>
          <StaffPermissionFields {...perms} onChange={setPerms} onlyShift={role === 'admin'} />
        </Section>
      )}

      {error && <p className="mx-3 rounded-2xl bg-red-50 px-4 py-3 text-[15px] text-red-700 sm:mx-0">{error}</p>}

      <div className="px-3 sm:px-0">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="h-14 w-full rounded-2xl bg-rose text-[17px] font-semibold text-white shadow-[0_6px_20px_rgba(0,0,0,0.10)] disabled:opacity-60"
        >
          {saving ? t('loading') : t('ne_create')}
        </button>
      </div>
    </div>
  );
}
