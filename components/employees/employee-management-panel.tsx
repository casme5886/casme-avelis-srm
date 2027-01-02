'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  updateEmployeeRoleAction,
  deactivateEmployeeAction,
  reactivateEmployeeAction,
  assignBranchTillAction,
  resetEmployeePasswordAction,
  resetEmployeePinAction,
  listTillsByBranchAction,
  enablePhoneLoginAction,
} from '@/lib/actions/employees';
import { useTranslation } from '@/lib/i18n/language-context';
import type { TranslationKey } from '@/lib/i18n/translations';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Option } from '@/components/products/form-fields';

const ROLE_KEY: Record<string, TranslationKey> = {
  admin: 'role_admin',
  menejer: 'role_menejer',
  omborchi: 'role_omborchi',
  kassir: 'role_kassir',
  operator: 'role_operator',
};

type Props = {
  employeeId: string;
  currentRole: string;
  isActive: boolean;
  currentBranchId: string | null;
  currentTillId: string | null;
  employeePhone: string | null;
  branches: Option[];
  isSelf: boolean;
  useTills?: boolean;
};

export function EmployeeManagementPanel({
  employeeId,
  currentRole,
  isActive,
  currentBranchId,
  currentTillId,
  employeePhone,
  branches,
  isSelf,
  useTills = true,
}: Props) {
  return (
    <div className="space-y-6">
      <RoleSection employeeId={employeeId} currentRole={currentRole} isSelf={isSelf} />
      <BranchTillSection
        employeeId={employeeId}
        currentBranchId={currentBranchId}
        currentTillId={currentTillId}
        branches={branches}
        useTills={useTills}
      />
      <ActivationSection employeeId={employeeId} isActive={isActive} isSelf={isSelf} />
      <PasswordResetSection employeeId={employeeId} />
      <PhoneLoginSection employeeId={employeeId} employeePhone={employeePhone} />
      <PinResetSection employeeId={employeeId} />
    </div>
  );
}

function RoleSection({
  employeeId,
  currentRole,
  isSelf,
}: {
  employeeId: string;
  currentRole: string;
  isSelf: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [role, setRole] = useState(currentRole);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    setIsPending(true);
    try {
      await updateEmployeeRoleAction({ employeeId, newRole: role as any });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('role')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <select
          value={role}
          onChange={(e) => setRole(e.target.value)}
          disabled={isSelf}
          className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 disabled:bg-ink/5"
        >
          {(Object.keys(ROLE_KEY) as (keyof typeof ROLE_KEY)[]).map((value) => (
            <option key={value} value={value}>
              {t(ROLE_KEY[value])}
            </option>
          ))}
        </select>
        {isSelf && <p className="text-xs text-warm-gray">{t('self_role_protection')}</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {!isSelf && (
          <Button size="sm" onClick={handleSubmit} disabled={isPending || role === currentRole}>
            {t('change_role_button')}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function BranchTillSection({
  employeeId,
  currentBranchId,
  currentTillId,
  branches,
  useTills = true,
}: {
  employeeId: string;
  currentBranchId: string | null;
  currentTillId: string | null;
  branches: Option[];
  useTills?: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [branchId, setBranchId] = useState(currentBranchId ?? '');
  const [tillId, setTillId] = useState(currentTillId ?? '');
  const [tills, setTills] = useState<Option[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    // ✅ SENIOR REVIEW FIX: race condition oldini olish (employee-create-
    // form.tsx'dagi bilan bir xil naqsh — izoh uchun o'sha faylga qarang).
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

  async function handleSubmit() {
    setError(null);
    setIsPending(true);
    try {
      await assignBranchTillAction({
        employeeId,
        branchId: branchId || null,
        tillId: useTills ? tillId || null : null,
      });
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{useTills ? t('branch_and_till') : t('branch_label')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('branch_label')}</label>
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setTillId('');
            }}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            <option value="">{t('not_assigned')}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
        {useTills && (<div>
          <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('till_label')}</label>
          <select
            value={tillId}
            onChange={(e) => setTillId(e.target.value)}
            disabled={!branchId}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 disabled:bg-ink/5"
          >
            <option value="">{t('not_assigned')}</option>
            {tills.map((till) => (
              <option key={till.id} value={till.id}>
                {till.name}
              </option>
            ))}
          </select>
        </div>)}
        <p className="text-xs text-warm-gray">{useTills ? "Kassa faqat tanlangan filialga tegishli bo'lishi mumkin." : "Kassalar o'chirilgan — xodim shu filialda o'z nomidan savdo qiladi."}</p>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <Button size="sm" onClick={handleSubmit} disabled={isPending}>
          {t('save')}
        </Button>
      </CardContent>
    </Card>
  );
}

function ActivationSection({
  employeeId,
  isActive,
  isSelf,
}: {
  employeeId: string;
  isActive: boolean;
  isSelf: boolean;
}) {
  const router = useRouter();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  async function handleToggle() {
    if (isActive && !await confirmDialog(t('confirm_deactivate'))) return;
    setError(null);
    setIsPending(true);
    try {
      if (isActive) {
        await deactivateEmployeeAction(employeeId);
      } else {
        await reactivateEmployeeAction(employeeId);
      }
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('status_section')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {isSelf ? (
          <p className="text-sm text-warm-gray">{t('self_deactivate_protection')}</p>
        ) : (
          <>
            {error && <p className="text-sm text-red-700">{error}</p>}
            <Button
              size="sm"
              variant={isActive ? 'danger' : 'primary'}
              onClick={handleToggle}
              disabled={isPending}
            >
              {isActive ? t('deactivate_button') : t('activate')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function PasswordResetSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSuccess(false);
    if (newPassword.length < 8) {
      setError(t('password_too_short'));
      return;
    }
    setIsPending(true);
    try {
      await resetEmployeePasswordAction({ employeeId, newPassword });
      setSuccess(true);
      setNewPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('reset_password')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder={t('new_password_placeholder')}
          className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        {success && <p className="text-sm text-sage">{t('password_reset_success')}</p>}
        <Button size="sm" variant="secondary" onClick={handleSubmit} disabled={isPending}>
          {t('set_password_button')}
        </Button>
      </CardContent>
    </Card>
  );
}

function PhoneLoginSection({ employeeId, employeePhone }: { employeeId: string; employeePhone: string | null }) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSuccess(false);
    setIsPending(true);
    try {
      await enablePhoneLoginAction({ employeeId });
      setSuccess(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('login_identifier_label')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {employeePhone ? (
          <p className="text-xs text-warm-gray">{employeePhone}</p>
        ) : (
          <p className="text-xs text-red-700">{t('phone_required_for_login')}</p>
        )}
        {error && <p className="text-sm text-red-700">{error}</p>}
        {success && <p className="text-sm text-sage">{t('phone_login_enabled_success')}</p>}
        <Button size="sm" variant="secondary" onClick={handleSubmit} disabled={isPending || !employeePhone}>
          {t('enable_phone_login_button')}
        </Button>
      </CardContent>
    </Card>
  );
}

function PinResetSection({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    setError(null);
    setSuccess(false);
    if (!/^[0-9]{4,6}$/.test(newPin)) {
      setError(t('pin_invalid'));
      return;
    }
    setIsPending(true);
    try {
      await resetEmployeePinAction({ employeeId, newPin });
      setSuccess(true);
      setNewPin('');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('reset_pin')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        <p className="text-xs text-warm-gray">{t('pin_reset_hint')}</p>
        <input
          type="text"
          inputMode="numeric"
          value={newPin}
          onChange={(e) => setNewPin(e.target.value)}
          placeholder={t('pin_4_6_placeholder')}
          maxLength={6}
          className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        {success && <p className="text-sm text-sage">{t('pin_set_success')}</p>}
        <Button size="sm" variant="secondary" onClick={handleSubmit} disabled={isPending}>
          {t('set_pin_button')}
        </Button>
      </CardContent>
    </Card>
  );
}
