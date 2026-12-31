'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createExpenseAction } from '@/lib/actions/commerce';
import { useToast } from '@/lib/hooks/use-toast';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function ExpenseCreateForm({ categories }: { categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const { showToast } = useToast();
  const { t } = useTranslation();

  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);
    const amountNum = Number(amount);
    if (!categoryId) {
      setError(t('expense_category_label'));
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0) {
      setError(t('price_invalid'));
      return;
    }

    setIsSubmitting(true);
    try {
      await createExpenseAction({
        categoryId,
        amount: amountNum,
        expenseDate,
        description: description || undefined,
      });
      showToast(t('expense_created_success'), 'success');
      router.push('/reports/expenses');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="max-w-lg">
      <CardContent className="space-y-4 pt-6">
        <div>
          <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('expense_category_label')}</label>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('expense_amount_label')}</label>
            <input
              type="number"
              min={0}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
              autoFocus
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('expense_date_label')}</label>
            <input
              type="date"
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-[14px] font-medium text-ink">{t('expense_description_label')}</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5 py-2.5.5 text-[15px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
        </div>

        {error && <p className="text-sm text-red-700">{error}</p>}

        <Button className="w-full" onClick={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? t('saving') : t('add_expense_button')}
        </Button>
      </CardContent>
    </Card>
  );
}
