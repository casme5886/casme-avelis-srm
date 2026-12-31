'use client';

import { PickerField } from '@/components/ui/picker-field';
import { useTranslation } from '@/lib/i18n/language-context';
import { formatPhoneInput, formatPhoneOnInput } from '@/lib/phone';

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
  phone,
}: {
  label: string;
  name: string;
  /** Telefon maydoni: yozayotganda «+998 90 123 45 67» ko'rinishiga keltiradi. */
  phone?: boolean;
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
      <label htmlFor={name} className="mb-1.5 block text-[14px] font-medium text-ink">
        {label} {required && <span className="text-rose">*</span>}
      </label>
      <input
        id={name}
        name={name}
        type={phone ? 'tel' : type}
        step={type === 'number' ? '0.01' : undefined}
        {...(phone ? { inputMode: 'tel' as const, autoComplete: 'tel', onInput: formatPhoneOnInput, placeholder: '+998 90 123 45 67' } : {})}
        {...(isControlled
          ? { value: phone ? formatPhoneInput(value ?? '') : value, onChange }
          : { defaultValue: phone && typeof defaultValue === 'string' ? formatPhoneInput(defaultValue) : defaultValue })}
        disabled={disabled}
        className="w-full rounded-xl border border-transparent bg-ink/[0.06] px-3.5.5 py-2.5.5 text-[15px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40 focus:ring-4 focus:ring-rose-soft/40 disabled:bg-ink/5 disabled:text-warm-gray"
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
  return <PickerField label={label} name={name} options={options} defaultValue={defaultValue} />;
}
