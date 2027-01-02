'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, Loader2 } from 'lucide-react';
import { updateEmployeeAction } from '@/lib/actions/employees';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatPhoneInput, stripPhone } from '@/lib/phone';

const FIELD =
  'h-12 w-full rounded-2xl border border-transparent bg-ink/[0.05] px-4 text-[16px] text-ink outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40';

function Lbl({ children }: { children: React.ReactNode }) {
  return <span className="mb-1.5 block text-[13px] font-medium text-warm-gray">{children}</span>;
}

export function EmployeeBasicInfoForm({
  employeeId,
  fullName,
  phone,
  commissionPercent,
  monthlySalary,
}: {
  employeeId: string;
  fullName: string;
  phone: string | null;
  commissionPercent: number;
  monthlySalary: number;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ph, setPh] = useState(phone ? formatPhoneInput(phone) : '');
  const [salary, setSalary] = useState(monthlySalary ? monthlySalary.toLocaleString('ru-RU') : '');

  async function handleSubmit(formData: FormData) {
    setError(null);
    setSuccess(false);
    setBusy(true);
    try {
      await updateEmployeeAction({
        employeeId,
        fullName: formData.get('fullName') as string,
        phone: stripPhone(ph) || undefined,
        commissionPercent: Number(String(formData.get('commissionPercent') ?? '0').replace(',', '.')) || 0,
        monthlySalary: Number(salary.replace(/\D/g, '')) || 0,
      });
      setSuccess(true);
      setTimeout(() => setSuccess(false), 2500);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <label className="block">
        <Lbl>
          {t('full_name_label')} <span className="text-rose">*</span>
        </Lbl>
        <input name="fullName" defaultValue={fullName} required className={FIELD} />
      </label>
      <label className="block">
        <Lbl>{t('phone')}</Lbl>
        <input value={ph} onChange={(e) => setPh(formatPhoneInput(e.target.value))} inputMode="tel" placeholder="+998 90 123 45 67" className={FIELD + ' font-data'} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">
          <Lbl>{t('commission_percent_label')}</Lbl>
          <div className="relative">
            <input name="commissionPercent" defaultValue={commissionPercent || ''} placeholder="0" inputMode="decimal" className={FIELD + ' pr-10 font-data'} />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-warm-gray">%</span>
          </div>
        </label>
        <label className="block">
          <Lbl>{t('monthly_salary_label')}</Lbl>
          <div className="relative">
            <input
              value={salary}
              onChange={(e) => {
                const n = e.target.value.replace(/\D/g, '');
                setSalary(n ? Number(n).toLocaleString('ru-RU') : '');
              }}
              placeholder="0"
              inputMode="numeric"
              className={FIELD + ' pr-14 font-data'}
            />
            <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[13px] font-semibold text-warm-gray">so&apos;m</span>
          </div>
        </label>
      </div>
      {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-[14px] text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[16px] font-semibold text-white transition-colors disabled:opacity-60 ${success ? 'bg-sage' : 'bg-rose'}`}
      >
        {busy ? <Loader2 size={18} className="animate-spin" /> : success ? <Check size={18} /> : null}
        {busy ? t('saving') : success ? t('saved') : t('save')}
      </button>
    </form>
  );
}
