'use client';

import { useState } from 'react';
import { Search, UserPlus, X } from 'lucide-react';
import { listCustomersAction, createCustomerAction } from '@/lib/actions/customers';
import { useTranslation } from '@/lib/i18n/language-context';
import { Button } from '@/components/ui/button';
import { formatNumber } from '@/lib/utils/format';
import { formatPhoneInput } from '@/lib/phone';

type SelectedCustomer = { id: string; fullName: string; phone: string; bonusBalance: number };

export function CustomerPicker({
  selected,
  onSelect,
  onClear,
}: {
  selected: SelectedCustomer | null;
  onSelect: (customer: SelectedCustomer) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [mode, setMode] = useState<'search' | 'create'>('search');

  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<{ id: string; full_name: string; phone: string; bonus_balance: number }[]>(
    []
  );
  const [isSearching, setIsSearching] = useState(false);

  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newGender, setNewGender] = useState<'erkak' | 'ayol' | ''>('');
  const [newSource, setNewSource] = useState<'online' | 'offline' | ''>('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  async function handleSearch(value: string) {
    setSearchTerm(value);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const { data } = await listCustomersAction({ searchTerm: value.trim(), pageSize: 6 });
      setResults(data);
    } catch {
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  }

  async function handleCreate() {
    setCreateError(null);
    if (!newName.trim() || !newPhone.trim()) {
      setCreateError(t('product_warehouse_required'));
      return;
    }
    setIsCreating(true);
    try {
      const result = await createCustomerAction({
        fullName: newName.trim(),
        phone: newPhone.trim(),
        gender: newGender || undefined,
        source: newSource || undefined,
      });
      if (result.warning && result.existingCustomerId) {
        onSelect({ id: result.existingCustomerId, fullName: newName.trim(), phone: newPhone.trim(), bonusBalance: 0 });
      } else if (result.customer) {
        onSelect({
          id: result.customer.id,
          fullName: result.customer.full_name,
          phone: result.customer.phone,
          bonusBalance: Number(result.customer.bonus_balance ?? 0),
        });
      }
      setIsOpen(false);
      setNewName('');
      setNewPhone('');
      setNewGender('');
      setNewSource('');
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : t('error_occurred'));
    } finally {
      setIsCreating(false);
    }
  }

  if (selected) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-ink/10 bg-porcelain px-3 py-2">
        <div className="text-sm">
          <p className="font-medium text-ink">{selected.fullName}</p>
          <p className="font-data text-xs text-warm-gray">{selected.phone}</p>
        </div>
        <div className="flex items-center gap-3">
          {selected.bonusBalance > 0 && (
            <div className="text-right">
              <p className="text-[10px] uppercase tracking-wide text-warm-gray">{t('bonus_balance_label')}</p>
              <p className="font-data text-sm font-semibold text-sage">{formatNumber(selected.bonusBalance)}</p>
            </div>
          )}
          <button
            onClick={onClear}
            aria-label={t('remove_customer')}
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-danger hover:bg-danger-soft"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    );
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => setIsOpen(true)}
        className="flex w-full items-center gap-2 rounded-lg border border-dashed border-ink/20 px-3 py-2 text-sm text-warm-gray hover:border-rose hover:text-rose"
      >
        <UserPlus size={15} />
        {t('select_or_create_customer')}
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-lg border border-ink/10 p-3">
      <div className="flex items-center justify-between">
        <div className="flex gap-1 text-xs">
          <button
            onClick={() => setMode('search')}
            className={`rounded px-2 py-1 font-medium ${mode === 'search' ? 'bg-rose text-white' : 'bg-ink/5 text-ink'}`}
          >
            {t('search')}
          </button>
          <button
            onClick={() => setMode('create')}
            className={`rounded px-2 py-1 font-medium ${mode === 'create' ? 'bg-rose text-white' : 'bg-ink/5 text-ink'}`}
          >
            {t('new_customer_short')}
          </button>
        </div>
        <button onClick={() => setIsOpen(false)} aria-label={t('cancel')} className="text-warm-gray hover:text-ink">
          <X size={14} />
        </button>
      </div>

      {mode === 'search' ? (
        <div className="space-y-2">
          <div className="relative">
            <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-warm-gray" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => handleSearch(e.target.value)}
              placeholder={t('search_by_phone_name')}
              autoFocus
              className="w-full rounded-lg border border-transparent bg-ink/[0.06] py-1.5 pl-7 pr-2 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            />
          </div>
          {isSearching && <p className="text-xs text-warm-gray">{t('searching')}</p>}
          {results.length > 0 && (
            <ul className="space-y-1">
              {results.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => {
                      onSelect({
                        id: c.id,
                        fullName: c.full_name,
                        phone: c.phone,
                        bonusBalance: Number(c.bonus_balance ?? 0),
                      });
                      setIsOpen(false);
                    }}
                    className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-rose-soft/40"
                  >
                    <span>
                      <span className="font-medium">{c.full_name}</span>{' '}
                      <span className="font-data text-xs text-warm-gray">{c.phone}</span>
                    </span>
                    {Number(c.bonus_balance) > 0 && (
                      <span className="shrink-0 font-data text-xs text-sage">{formatNumber(c.bonus_balance)}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t('customer_name_label')}
            className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
          <input
            type="tel"
            inputMode="tel"
            value={newPhone}
            onChange={(e) => setNewPhone(formatPhoneInput(e.target.value))}
            placeholder="+998 90 123 45 67"
            className="w-full rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] font-data outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newGender}
              onChange={(e) => setNewGender(e.target.value as any)}
              className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            >
              <option value="">{t('gender_label')}</option>
              <option value="erkak">{t('gender_male')}</option>
              <option value="ayol">{t('gender_female')}</option>
            </select>
            <select
              value={newSource}
              onChange={(e) => setNewSource(e.target.value as any)}
              className="rounded-lg border border-transparent bg-ink/[0.06] px-2 py-1.5 text-[13px] outline-none transition-[box-shadow,background-color] focus:bg-surface focus:ring-2 focus:ring-rose/40"
            >
              <option value="">{t('referral_source')}</option>
              <option value="online">{t('source_internet')}</option>
              <option value="offline">{t('source_offline_visit')}</option>
            </select>
          </div>
          {createError && <p className="text-xs text-red-700">{createError}</p>}
          <Button size="sm" className="w-full" onClick={handleCreate} disabled={isCreating}>
            {isCreating ? t('saving') : t('save_and_select')}
          </Button>
        </div>
      )}
    </div>
  );
}
