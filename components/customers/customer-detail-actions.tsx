'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { payCustomerDebtAction, deleteCustomerAction } from '@/lib/actions/customers';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import type { UserRole } from '@/lib/auth/get-current-user';
import { formatNumber } from '@/lib/utils/format';

const LOCALE_MAP = { uz: 'uz-UZ', ru: 'ru-RU', en: 'en-US' } as const;

export function CustomerDetailActions({
  customerId,
  totalDebt,
  userRole,
  paymentMethods,
}: {
  customerId: string;
  totalDebt: number;
  userRole: UserRole;
  paymentMethods: { code: string; display_name: string }[];
}) {
  const router = useRouter();
  const { t, language } = useTranslation();
  const locale = LOCALE_MAP[language];
  const [amount, setAmount] = useState('');
  const [paymentType, setPaymentType] = useState(paymentMethods[0]?.code ?? 'naqd');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const canManageDebt = ['admin', 'menejer', 'kassir', 'operator'].includes(userRole);
  const canArchive = userRole === 'admin' || userRole === 'menejer';

  async function handlePayDebt() {
    setError(null);
    setSuccess(null);
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError(t('enter_valid_amount'));
      return;
    }

    setIsPending(true);
    try {
      const result = await payCustomerDebtAction({ customerId, amount: amt, paymentType });
      setSuccess(
        `${formatNumber(result.out_amount_applied)} so'm ${t('accepted_label')}. ${t('remaining_debt_label')}: ${formatNumber(result.out_remaining_customer_debt)} ${t('som')}`
      );
      setAmount('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  async function handleArchive() {
    if (!await confirmDialog(t('confirm_archive_customer'))) return;
    try {
      await deleteCustomerAction(customerId);
      router.push('/customers');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('archive_error'));
    }
  }

  return (
    <div className="space-y-4">
      {canManageDebt && totalDebt > 0 && (
        <div>
          <p className="mb-2 text-sm font-medium">{t('pay_debt_title')}</p>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={`${t('max_short_amount')} ${formatNumber(totalDebt)}`}
              className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
            <select
              value={paymentType}
              onChange={(e) => setPaymentType(e.target.value)}
              className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            >
              {paymentMethods.map((pm) => (
                <option key={pm.code} value={pm.code}>
                  {pm.display_name}
                </option>
              ))}
            </select>
          </div>
          {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
          {success && <p className="mt-1 text-xs text-sage">{success}</p>}
          <Button size="sm" className="mt-2" onClick={handlePayDebt} disabled={isPending}>
            {t('accept_payment_button')}
          </Button>
        </div>
      )}

      {canArchive && (
        <div className="border-t border-ink/10 pt-4">
          <Button size="sm" variant="danger" onClick={handleArchive}>
            {t('archive_customer_button')}
          </Button>
        </div>
      )}
    </div>
  );
}
