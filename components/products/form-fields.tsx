'use client';

import { useTranslation } from '@/lib/i18n/language-context';

export type Option = { id: string; name: string };

export function Field({
  label,
  name,
  type = 'text',
  defaultValue,
  value,
  onChange,
  error,
  required,
  hint,
  disabled,
}: {
  label: string;
  name: string;
  type?: string;
  defaultValue?: string | number;
  /** Ixtiyoriy — berilsa, input "controlled" rejimda ishlaydi (masalan
   * jonli hisob-kitob uchun). Berilmasa, avvalgidek `defaultValue` bilan
   * oddiy "uncontrolled" input bo'lib qoladi — mavjud barcha
   * chaqiruvchilar (Employees, Customers, Suppliers va h.k.) o'zgarishsiz
   * ishlayveradi. */
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
  required?: boolean;
  hint?: string;
  disabled?: boolean;
}) {
  const isControlled = value !== undefined;

  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-ink">
        {label} {required && <span className="text-rose">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        step={type === 'number' ? '0.01' : undefined}
        {...(isControlled ? { value, onChange } : { defaultValue })}
        disabled={disabled}
        className="w-full rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 text-sm font-data outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/40 disabled:bg-ink/5 disabled:text-warm-gray"
      />
      {hint && !error && <p className="mt-1 text-xs text-warm-gray">{hint}</p>}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}

export function SelectField({
  label,
  name,
  options,
  defaultValue,
}: {
  label: string;
  name: string;
  options: Option[];
  defaultValue?: string;
}) {
  const { t } = useTranslation();

  return (
    <div>
      <label htmlFor={name} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <select
        id={name}
        name={name}
        defaultValue={defaultValue ?? ''}
        className="w-full rounded-lg border border-ink/10 bg-surface px-3.5 py-2.5 text-sm outline-none transition-colors focus:border-rose focus:ring-4 focus:ring-rose-soft/40"
      >
        <option value="">{t('not_selected')}</option>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </select>
    </div>
  );
}
