'use client';

import { Check } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { SubpageHeader, SettingsGroup, SettingsRow } from '@/components/settings/ios-list';
import type { AccountSummary } from '@/lib/actions/account';

/**
 * Do'konni almashtirish. Hozircha xodim o'z filialiga biriktirilgan
 * (filialsiz admin — barcha do'konlarni ko'radi); bir nechta do'konga
 * biriktirish keyinroq qo'shiladi.
 */
export function StoreSwitchView({ account }: { account: AccountSummary | null }) {
  const { t } = useTranslation();
  const allStores = !account?.branchId;
  return (
    <div className="mx-auto max-w-2xl space-y-3 animate-fade-in">
      <SubpageHeader title={t('acc_switch_store')} />
      <SettingsGroup>
        {allStores && (
          <SettingsRow title={t('acc_all_stores')} right={<Check size={22} className="text-rose" />} />
        )}
        {(account?.branches ?? []).map((b) => (
          <SettingsRow
            key={b.id}
            title={b.name}
            right={!allStores && b.id === account?.branchId ? <Check size={22} className="text-rose" /> : <span />}
          />
        ))}
      </SettingsGroup>
      <p className="px-4 text-[13px] text-warm-gray">{t('acc_store_hint')}</p>
    </div>
  );
}
