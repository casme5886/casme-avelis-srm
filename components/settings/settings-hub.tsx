'use client';

import {
  User,
  SunMoon,
  Store,
  Briefcase,
  Banknote,
  Building2,
  Blocks,
  Warehouse,
  Info,
  Monitor,
  CreditCard,
  ShieldCheck,
  ReceiptText,
  Send,
  Gift,
  KeyRound, ArrowRightLeft, Receipt, Globe } from 'lucide-react';
import { useTranslation } from '@/lib/i18n/language-context';
import { SubpageHeader, SettingsGroup, SettingsRow, initialsOf } from '@/components/settings/ios-list';
import type { AccountSummary } from '@/lib/actions/account';

/** Sozlamalar (iOS / Billz uslubidagi ro'yxat). */
export function SettingsHub({
  account,
  isAdmin,
  globalAdmin,
  isSuperadmin = false,
}: {
  account: AccountSummary | null;
  isAdmin: boolean;
  globalAdmin: boolean;
  isSuperadmin?: boolean;
}) {
  const { t } = useTranslation();
  const name = account?.fullName ?? '';
  const sub = [account?.phone, account?.branchName ?? account?.companyName].filter(Boolean).join(' • ');

  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-8 animate-fade-in">
      <SubpageHeader title={t('nav_settings')} backHref="/dashboard" />

      <SettingsGroup>
        <div className="flex items-center gap-4 px-5 py-5">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-rose text-[24px] font-semibold text-white">
            {initialsOf(name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[19px] font-bold text-ink">{name}</p>
            {sub && <p className="truncate text-[14px] text-warm-gray">{sub}</p>}
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow href="/profile" icon={<User size={24} fill="currentColor" />} title={t('profile')} subtitle={t('set_profile_sub')} />
        <SettingsRow href="/settings/telegram" icon={<Send size={24} />} title={t('set_telegram')} subtitle={t('set_telegram_sub')} />
        <SettingsRow href="/settings/interface" icon={<SunMoon size={24} />} title={t('set_interface')} subtitle={t('set_interface_sub')} />
      </SettingsGroup>

      {isAdmin && (
        <SettingsGroup>
          <SettingsRow href="/settings/company" icon={<Building2 size={24} />} title={t('set_company')} subtitle={t('set_company_sub')} />
          <SettingsRow href="/settings/online-store" icon={<Globe size={24} />} title={t('set_online_store')} subtitle={t('set_online_store_sub')} />
          <SettingsRow href="/settings/receipt" icon={<Receipt size={24} />} title={t('set_receipt')} subtitle={t('set_receipt_sub')} />
          {globalAdmin && (
            <SettingsRow href="/settings/branches" icon={<Store size={24} />} title={t('set_stores')} subtitle={t('set_stores_sub')} />
          )}
          {globalAdmin && (
            <SettingsRow href="/settings/tills" icon={<Monitor size={24} />} title={t('set_tills')} subtitle={t('set_tills_sub')} />
          )}
          <SettingsRow href="/warehouse/list" icon={<Warehouse size={24} />} title={t('nav_warehouse_list')} subtitle={t('set_warehouses_sub')} />
          <SettingsRow href="/employees" icon={<Briefcase size={24} fill="currentColor" />} title={t('set_employees')} subtitle={t('set_employees_sub')} />
          <SettingsRow href="/settings/payments" icon={<Banknote size={24} />} title={t('set_payments')} subtitle={t('set_payments_sub')} />
          <SettingsRow href="/settings/loyalty" icon={<Gift size={24} />} title={t('set_loyalty')} subtitle={t('set_loyalty_sub')} />
          <SettingsRow href="/settings/integrations" icon={<Blocks size={24} />} title={t('set_apps')} subtitle={t('set_apps_sub')} />
          <SettingsRow href="/settings/fiscal" icon={<ReceiptText size={24} />} title={t('set_fiscal')} subtitle={t('set_fiscal_sub')} />
          {globalAdmin && (
            <SettingsRow href="/settings/billz" icon={<ArrowRightLeft size={24} />} title={t('set_billz')} subtitle={t('set_billz_sub')} />
          )}
          {globalAdmin && <SettingsRow href="/settings/api" icon={<KeyRound size={24} />} title={t('set_api')} subtitle={t('set_api_sub')} />}
          {globalAdmin && (
            <SettingsRow href="/settings/subscription" icon={<CreditCard size={24} />} title={t('set_subscription')} subtitle={t('set_subscription_sub')} />
          )}
        </SettingsGroup>
      )}

      {isSuperadmin && (
        <SettingsGroup>
          <SettingsRow href="/superadmin" icon={<ShieldCheck size={24} />} title="Merko admin panel" subtitle={t('admin_panel_sub')} />
        </SettingsGroup>
      )}

      <SettingsGroup>
        <SettingsRow href="/settings/about" icon={<Info size={24} />} title={t('set_about')} subtitle={t('set_about_sub')} />
      </SettingsGroup>
    </div>
  );
}
