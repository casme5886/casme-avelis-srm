'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Eye, EyeOff, RefreshCw } from 'lucide-react';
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

function formatPhone(d: string) {
  const p = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  if (!p.length) return '';
  return `(${p[0]}${p[0].length === 2 ? ')' : ''}${p[1] ? ` ${p[1]}` : ''}${p[2] ? ` ${p[2]}` : ''}${p[3] ? ` ${p[3]}` : ''}`;
}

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
export function EmployeeCreateForm({ branches }: { branches: Option[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [role, setRole] = useState('kassir');
  const [branchId, setBranchId] = useState(branches.length === 1 ? branches[0].id : '');
  const [tillId, setTillId] = useState('');
  const [tills, setTills] = useState<Option[]>([]);
  const [commission, setCommission] = useState('');
  const [salary, setSalary] = useState('');
  const [perms, setPerms] = useState({ canWholesale: false, canSeeCost: false });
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
    if (phone.length !== 9) return setError(t('v_phone_bad'));
    if (password.length < 8) return setError(t('v_pass_min8'));
    if (role === 'kassir' && (!branchId || !tillId)) return setError(t('branch_till_required'));

    setSaving(true);
    try {
      const employee = await createEmployeeAction({
        fullName,
        phone: `+998${phone}`,
        password,
        role: role as any,
        branchId: needsBranchTill ? branchId || undefined : undefined,
        tillId: needsBranchTill ? tillId || undefined : undefined,
        commissionPercent: commission ? Number(commission) : undefined,
        monthlySalary: salary ? Number(salary) : undefined,
        ...(role === 'admin' ? {} : perms),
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
        <div className="flex h-14 items-center overflow-hidden rounded-2xl bg-ink/[0.05] focus-within:ring-2 focus-within:ring-rose/30">
          <span className="flex h-full items-center gap-2 border-r border-ink/10 px-4 text-[17px] text-ink/80">
            <span className="text-[18px]">🇺🇿</span> +998
          </span>
          <input
            inputMode="numeric"
            value={formatPhone(phone)}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 9))}
            placeholder="(XX) XXX XX XX"
            className="h-full min-w-0 flex-1 bg-transparent px-4 font-data text-[17px] text-ink outline-none placeholder:text-warm-gray/80"
          />
        </div>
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
          <label className="block">
            <span className="mb-1.5 block px-1 text-[14px] text-warm-gray">{t('till_label')}</span>
            <select value={tillId} onChange={(e) => setTillId(e.target.value)} disabled={!branchId} className={`${input} appearance-none disabled:opacity-50`}>
              <option value="">{t('not_selected')}</option>
              {tills.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <p className="px-1 text-[13px] text-warm-gray">{t(role === 'kassir' ? 'ne_till_required' : 'ne_till_optional')}</p>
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
          <StaffPermissionFields {...perms} onChange={setPerms} />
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
