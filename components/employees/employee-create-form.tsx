'use client';

import { StaffPermissionFields } from '@/components/employees/staff-permission-toggles';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { z } from 'zod';
import { createEmployeeAction, listTillsByBranchAction } from '@/lib/actions/employees';
import { isValidLoginPhone } from '@/lib/utils/phone-auth';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Field, SelectField, type Option } from '@/components/products/form-fields';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

const formSchema = z.object({
  // ✅ Endi EMAIL emas, TELEFON RAQAMI orqali kirish tizimi ishlatiladi.
  phone: z.string().refine(isValidLoginPhone, 'v_phone_bad'),
  password: z.string().min(8, 'v_pass_min8'),
  fullName: z.string().min(2, 'v_name_min2'),
});

export function EmployeeCreateForm({ branches }: { branches: Option[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [role, setRole] = useState('kassir');
  const [branchId, setBranchId] = useState('');
  const [tillId, setTillId] = useState('');
  const [tills, setTills] = useState<Option[]>([]);
  const [commissionPercent, setCommissionPercent] = useState('');
  const [monthlySalary, setMonthlySalary] = useState('');
  const [perms, setPerms] = useState({ canWholesale: false, canSeeCost: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ✅ TUZATILDI: POS'ga kira oladigan rollar (admin, menejer, kassir —
  // nav-config.ts'dagi '/pos' ruxsatiga mos) uchun ham kassa (till)
  // tanlash imkoni ochiladi — avval faqat "kassir" uchun ko'rinardi,
  // shuning uchun admin yaratilganda POS'ga kira olmasdi.
  const needsBranchTill = role === 'kassir' || role === 'admin' || role === 'menejer';

  useEffect(() => {
    // ✅ SENIOR REVIEW FIX: race condition oldini olish — foydalanuvchi
    // filialni tez-tez almashtirsa, ESKI so'rov javobi YANGI tanlovdan
    // keyin kelib, noto'g'ri kassalar ro'yxatini ko'rsatishi mumkin edi.
    // `cancelled` flag orqali faqat ENG OXIRGI so'rov natijasi qabul
    // qilinadi.
    let cancelled = false;

    if (!branchId) {
      setTills([]);
      return;
    }

    listTillsByBranchAction(branchId)
      .then((result) => {
        if (!cancelled) setTills(result);
      })
      .catch(() => {
        if (!cancelled) setTills([]);
      });

    return () => {
      cancelled = true;
    };
  }, [branchId]);

  async function handleSubmit(formData: FormData) {
    setSubmitError(null);
    setErrors({});

    const raw = {
      phone: formData.get('phone') as string,
      password: formData.get('password') as string,
      fullName: formData.get('fullName') as string,
    };

    const parsed = formSchema.safeParse(raw);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      parsed.error.errors.forEach((e) => (fieldErrors[e.path[0] as string] = t(e.message as TranslationKey)));
      setErrors(fieldErrors);
      return;
    }

    // ✅ Faqat "kassir" uchun MAJBURIY (ularning ishi butunlay POS'ga
    // bog'liq) — admin/menejer uchun IXTIYORIY (ular POS'ni faqat
    // ba'zida ishlatishi mumkin, majburlash noto'g'ri bo'lardi).
    if (role === 'kassir' && (!branchId || !tillId)) {
      setSubmitError(t('branch_till_required'));
      return;
    }

    setIsSubmitting(true);
    try {
      const employee = await createEmployeeAction({
        ...parsed.data,
        role: role as any,
        branchId: branchId || undefined,
        tillId: tillId || undefined,
        commissionPercent: commissionPercent ? Number(commissionPercent) : undefined,
        monthlySalary: monthlySalary ? Number(monthlySalary) : undefined,
        ...(role === 'admin' ? {} : perms),
      });
      router.push(`/employees/${employee.id}`);
    } catch (e) {
      setSubmitError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field
          label={t('phone')}
          name="phone"
          type="tel"
          error={errors.phone}
          hint={t('login_via_phone_hint')}
          required
        />
        <Field
          label={t('temp_password')}
          name="password"
          type="password"
          error={errors.password}
          hint={t('min_8_chars')}
          required
        />
      </div>

      <div>
        <Field label={t('full_name_label')} name="fullName" error={errors.fullName} required />
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium text-ink">{t('role')}</label>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
        >
          {(Object.keys(ROLE_KEY) as (keyof typeof ROLE_KEY)[]).map((value) => (
            <option key={value} value={value}>
              {t(ROLE_KEY[value])}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Field
          label={t('commission_percent_label')}
          name="commissionPercent"
          type="number"
          value={commissionPercent}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setCommissionPercent(e.target.value)}
          hint={t('hint_optional')}
        />
        <Field
          label={t('monthly_salary_label')}
          name="monthlySalary"
          type="number"
          value={monthlySalary}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setMonthlySalary(e.target.value)}
          hint={t('hint_optional')}
        />
      </div>

      {role !== 'admin' && <StaffPermissionFields {...perms} onChange={setPerms} />}

      {needsBranchTill && (
        <div className="grid grid-cols-2 gap-4 rounded bg-amber-soft p-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">{t('branch_label')}</label>
            <select
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setTillId('');
              }}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
            >
              <option value="">{t('not_selected')}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-ink">{t('till_label')}</label>
            <select
              value={tillId}
              onChange={(e) => setTillId(e.target.value)}
              disabled={!branchId}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose disabled:bg-ink/5"
            >
              <option value="">{t('not_selected')}</option>
              {tills.map((till) => (
                <option key={till.id} value={till.id}>
                  {till.name}
                </option>
              ))}
            </select>
          </div>
          <p className="col-span-2 text-xs text-amber">{t('till_note')}</p>
        </div>
      )}

      {submitError && <p className="text-sm text-red-700">{submitError}</p>}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('creating_employee') : t('create_employee_button')}
        </Button>
      </div>
    </form>
  );
}
