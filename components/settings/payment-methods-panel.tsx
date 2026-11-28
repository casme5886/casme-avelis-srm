'use client';

import { confirmDialog } from '@/components/ui/confirm-dialog';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  createPaymentMethodAction,
  updatePaymentMethodAction,
  deletePaymentMethodAction,
} from '@/lib/actions/payment-methods';
import { useTranslation } from '@/lib/i18n/language-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

type PaymentMethod = {
  id: string;
  code: string;
  display_name: string;
  is_enabled: boolean;
};

/** "Humo Karta" → "humo_karta". Admin faqat o'qiladigan nomni kiritadi
 * — texnik kodni tizim o'zi yasaydi, shuning uchun admin "Kod"
 * degan tushunarsiz maydonni to'ldirishga majbur bo'lmaydi. */
function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яʻʼ\s]/gi, '')
    .replace(/\s+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

export function PaymentMethodsPanel({ methods: initial }: { methods: PaymentMethod[] }) {
  const router = useRouter();
  const { t } = useTranslation();
  const [methods, setMethods] = useState(initial);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const generatedCode = useMemo(() => slugify(newName), [newName]);
  const isDuplicate = methods.some((m) => m.code === generatedCode);

  async function handleToggle(method: PaymentMethod) {
    setError(null);
    const newEnabled = !method.is_enabled;
    setMethods((prev) => prev.map((m) => (m.id === method.id ? { ...m, is_enabled: newEnabled } : m)));
    try {
      await updatePaymentMethodAction({ id: method.id, isEnabled: newEnabled });
      router.refresh();
    } catch (e) {
      setMethods((prev) => prev.map((m) => (m.id === method.id ? { ...m, is_enabled: method.is_enabled } : m)));
      setError(e instanceof Error ? e.message : t('error_occurred'));
    }
  }

  async function handleDelete(method: PaymentMethod) {
    if (!await confirmDialog(`"${method.display_name}"?`)) return;
    setError(null);
    try {
      await deletePaymentMethodAction(method.id);
      setMethods((prev) => prev.filter((m) => m.id !== method.id));
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    }
  }

  async function handleAdd() {
    setError(null);
    if (!newName.trim() || !generatedCode || isDuplicate) return;
    setIsPending(true);
    try {
      const created = await createPaymentMethodAction({
        code: generatedCode,
        displayName: newName.trim(),
      });
      setMethods((prev) => [...prev, created as PaymentMethod]);
      setNewName('');
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-warm-gray">{t('payment_methods_desc')}</p>

      <div className="space-y-2">
        {methods.map((m) => (
          <div key={m.id} className="flex items-center justify-between rounded border border-ink/10 p-3">
            <div className="flex items-center gap-2">
              <span className="font-medium">{m.display_name}</span>
              <Badge tone="neutral">{m.code}</Badge>
              <Badge tone={m.is_enabled ? 'positive' : 'neutral'}>
                {m.is_enabled ? t('enabled') : t('disabled')}
              </Badge>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" onClick={() => handleToggle(m)}>
                {m.is_enabled ? t('disable_button') : t('enable_button')}
              </Button>
              <Button size="sm" variant="danger" onClick={() => handleDelete(m)}>
                {t('delete_button')}
              </Button>
            </div>
          </div>
        ))}
        {methods.length === 0 && <p className="text-sm text-warm-gray">{t('all_codes_added')}</p>}
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <div className="rounded bg-porcelain p-3">
        <p className="mb-2 text-sm font-medium">{t('add_payment_method')}</p>
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex-1">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={t('payment_display_name')}
              className="w-full rounded border border-ink/10 bg-white px-3 py-2 text-sm outline-none focus:border-rose"
            />
            {newName.trim() && (
              <p className="mt-1 text-xs text-warm-gray">
                {t('payment_code_label')}: <span className="font-data">{generatedCode || '—'}</span>
                {isDuplicate && <span className="ml-2 text-red-700">({t('all_codes_added')})</span>}
              </p>
            )}
          </div>
          <Button
            size="sm"
            onClick={handleAdd}
            disabled={isPending || !newName.trim() || !generatedCode || isDuplicate}
          >
            {t('add_new')}
          </Button>
        </div>
      </div>
    </div>
  );
}
