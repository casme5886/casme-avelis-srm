'use client';

import { useState, Fragment } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowUpDown } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Pagination } from '@/components/ui/pagination';
import { TableScroll } from '@/components/ui/table-scroll';
import { ExportButtons } from '@/components/reports/export-buttons';
import { payCustomerDebtAction } from '@/lib/actions/customers';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatNumber, formatDate } from '@/lib/utils/format';

export function CustomerDebtReportBody({
  data,
  exportData,
  totalDebt,
  pagination,
  sortDir,
  oldestDebtDates,
  paymentMethods,
}: {
  data: any[];
  exportData: Record<string, unknown>[];
  totalDebt: number;
  pagination: { page: number; totalPages: number; total: number };
  sortDir?: string;
  oldestDebtDates: Record<string, string>;
  paymentMethods: { code: string; display_name: string }[];
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { showToast } = useToast();

  const [payingId, setPayingId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentType, setPaymentType] = useState(paymentMethods[0]?.code ?? 'naqd');
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function toggleSort() {
    const params = new URLSearchParams(window.location.search);
    params.set('sortDir', sortDir === 'asc' ? 'desc' : 'asc');
    router.push(`?${params.toString()}`);
  }

  function openPayRow(customerId: string, debtAmount: number) {
    setPayingId(customerId);
    setAmount(String(debtAmount));
    setError(null);
  }

  async function handlePay(customerId: string) {
    const amountNum = Number(amount);
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError(t('price_invalid'));
      return;
    }
    setIsPending(true);
    setError(null);
    try {
      await payCustomerDebtAction({ customerId, amount: amountNum, paymentType });
      showToast(t('debt_paid_success'), 'success');
      setPayingId(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">{t('customer_debt_title')}</h1>
          <p className="text-sm text-warm-gray">
            {t('total_debt_label')}:{' '}
            <span className="font-data font-medium text-amber">{formatNumber(totalDebt)} {t('som')}</span>
          </p>
        </div>
        <ExportButtons filename="mijozlar-qarzdorligi" data={exportData} />
      </div>

      <Card className="overflow-hidden">
        <div className="hidden md:block">
        <TableScroll>
          <table className="w-full min-w-[680px] text-sm">
            <thead className="border-b border-ink/10 bg-ink/[0.03] text-left text-xs uppercase tracking-wide text-warm-gray">
              <tr>
                <th className="px-4 py-3 font-medium">{t('customer_col')}</th>
                <th className="px-4 py-3 font-medium">{t('phone')}</th>
                <th className="px-4 py-3 font-medium">{t('debt_since_col')}</th>
                <th className="px-4 py-3 text-right font-medium">
                  <button onClick={toggleSort} className="ml-auto flex items-center gap-1 hover:text-ink">
                    {t('debt')}
                    <ArrowUpDown size={11} />
                  </button>
                </th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {data.map((c: any) => (
                <Fragment key={c.id}>
                  <tr className="border-b border-ink/5 last:border-0">
                    <td className="px-4 py-3">
                      <Link href={`/customers/${c.id}`} className="font-medium hover:text-rose hover:underline">
                        {c.full_name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 font-data text-warm-gray">{c.phone}</td>
                    <td className="px-4 py-3 text-warm-gray">
                      {oldestDebtDates[c.id] ? formatDate(oldestDebtDates[c.id]) : '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-data text-amber">
                      {formatNumber(Number(c.total_debt))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button size="sm" variant="secondary" onClick={() => openPayRow(c.id, Number(c.total_debt))}>
                        {t('pay_button')}
                      </Button>
                    </td>
                  </tr>
                  {payingId === c.id && (
                    <tr className="border-b border-ink/5 bg-rose-soft/20 last:border-0">
                      <td colSpan={5} className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <input
                            type="number"
                            min={0}
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder={t('pay_debt_amount_label')}
                            className="w-32 rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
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
                          <Button size="sm" onClick={() => handlePay(c.id)} disabled={isPending}>
                            {isPending ? t('saving') : t('save')}
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => setPayingId(null)}>
                            {t('cancel')}
                          </Button>
                          {error && <span className="text-sm text-red-700">{error}</span>}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {data.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-warm-gray">
                    {t('no_debtor_customers')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
        </div>

        {/* ✅ YANGI: mobil karta-ro'yxat — jadval o'rniga mijoz, qarz va
            "To'lash" tugmasi bilan qator (bosilganda shu yerda ochiladi). */}
        <ul className="divide-y divide-ink/5 md:hidden">
          {data.map((c: any) => (
            <li key={c.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <Link href={`/customers/${c.id}`} className="min-w-0 truncate text-sm font-semibold text-ink hover:text-rose">
                  {c.full_name}
                </Link>
                <Button size="sm" variant="secondary" onClick={() => openPayRow(c.id, Number(c.total_debt))}>
                  {t('pay_button')}
                </Button>
              </div>
              <p className="mt-0.5 font-data text-xs text-warm-gray">{c.phone}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-data text-amber">{formatNumber(Number(c.total_debt))}</span>
                {oldestDebtDates[c.id] && (
                  <span className="text-warm-gray">{formatDate(oldestDebtDates[c.id])}</span>
                )}
              </div>
              {payingId === c.id && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-rose-soft/20 p-2">
                  <input
                    type="number"
                    min={0}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder={t('pay_debt_amount_label')}
                    className="w-28 rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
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
                  <Button size="sm" onClick={() => handlePay(c.id)} disabled={isPending}>
                    {isPending ? t('saving') : t('save')}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setPayingId(null)}>
                    {t('cancel')}
                  </Button>
                  {error && <span className="text-sm text-red-700">{error}</span>}
                </div>
              )}
            </li>
          ))}
          {data.length === 0 && (
            <li className="px-4 py-8 text-center text-sm text-warm-gray">{t('no_debtor_customers')}</li>
          )}
        </ul>
        <Pagination page={pagination.page} totalPages={pagination.totalPages} total={pagination.total} />
      </Card>
    </div>
  );
}
