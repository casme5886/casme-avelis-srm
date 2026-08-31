'use client';

import { useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import type { Option } from './form-fields';

/**
 * SelectField'ning kengaytirilgan varianti — yonida "+" tugmasi bilan,
 * shu joyning o'zida yangi variant (kategoriya/brend/yetkazib beruvchi)
 * yaratish imkonini beradi. Yaratilgan variant darhol ro'yxatga
 * qo'shiladi va avtomatik tanlanadi — sahifani qayta yuklash shart emas.
 */
export function QuickAddSelect({
  label,
  name,
  options: initialOptions,
  defaultValue,
  onCreate,
}: {
  label: string;
  name: string;
  options: Option[];
  defaultValue?: string;
  onCreate: (name: string) => Promise<Option>;
}) {
  const { t } = useTranslation();
  const [options, setOptions] = useState(initialOptions);
  const [selected, setSelected] = useState(defaultValue ?? '');
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleQuickAdd() {
    const name = window.prompt(t('enter_new_name'));
    if (!name || !name.trim()) return;

    setError(null);
    setIsCreating(true);
    try {
      const created = await onCreate(name.trim());
      setOptions((prev) => [...prev, created]);
      setSelected(created.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsCreating(false);
    }
  }

  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="flex gap-1.5">
        <select
          id={name}
          name={name}
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="w-full rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/40"
        >
          <option value="">{t('not_selected')}</option>
          {options.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleQuickAdd}
          disabled={isCreating}
          title={t('add_new')}
          className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg border border-ink/10 bg-surface text-ink transition-colors hover:border-rose hover:bg-rose-soft hover:text-rose disabled:pointer-events-none disabled:opacity-50"
        >
          {isCreating ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
