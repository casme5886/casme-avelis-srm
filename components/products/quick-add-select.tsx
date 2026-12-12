'use client';

import { useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { PickerField, type PickerManage } from '@/components/ui/picker-field';
import { promptDialog } from '@/components/ui/confirm-dialog';
import type { Option } from './form-fields';

/**
 * Tanlash maydoni + yonida "+" — shu joyning o'zida yangi variant
 * (kategoriya/brend/yetkazib beruvchi) yaratadi. Tanlash pastdan chiqadigan
 * varaqda (qidiruv bilan), "+" esa zamonaviy kiritish oynasini ochadi.
 */
export function QuickAddSelect({
  label,
  name,
  options: initialOptions,
  defaultValue,
  onCreate,
  manage,
}: {
  label: string;
  name: string;
  options: Option[];
  defaultValue?: string;
  onCreate: (name: string) => Promise<Option>;
  manage?: PickerManage;
}) {
  const { t } = useTranslation();
  const [options, setOptions] = useState(initialOptions);
  const [selected, setSelected] = useState(defaultValue ?? '');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function createNamed(n: string) {
    const created = await onCreate(n);
    setOptions((prev) => [...prev, created]);
    setSelected(created.id);
    return created;
  }

  async function handleQuickAdd() {
    const n = await promptDialog({ title: t('pr_new').replace('{label}', label) });
    if (!n) return;
    setError(null);
    setIsCreating(true);
    try {
      await createNamed(n);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div>
      <div className="flex items-end gap-1.5">
        <div className="min-w-0 flex-1">
          <PickerField label={label} name={name} options={options} value={selected} onChange={setSelected} onCreate={createNamed} manage={manage} />
        </div>
        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={isCreating}
          title={t('add_new')}
          aria-label={t('add_new')}
          className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-xl border border-ink/10 bg-surface text-rose transition-colors hover:border-rose hover:bg-rose-soft disabled:pointer-events-none disabled:opacity-50"
        >
          {isCreating ? <Loader2 size={17} className="animate-spin" /> : <Plus size={19} />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
