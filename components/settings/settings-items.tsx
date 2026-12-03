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
  KeyRound,
  ArrowRightLeft,
  Receipt,
  Globe,
  type LucideIcon,
} from 'lucide-react';

export type SettingsFlags = { isAdmin: boolean; globalAdmin: boolean; isSuperadmin: boolean };
export type SettingsItem = { href: string; icon: LucideIcon; fill?: boolean; title: string; subtitle: string };

/** Sozlamalar bo'limlari — mobil ro'yxat ham, kompyuterdagi chap menyu ham shu yerdan. */
export function settingsGroups(t: (k: string) => string, f: SettingsFlags): { key: string; title?: string; items: SettingsItem[] }[] {
  const groups: { key: string; title?: string; items: SettingsItem[] }[] = [
    {
      key: 'me',
      title: t('profile'),
      items: [
        { href: '/profile', icon: User, fill: true, title: t('profile'), subtitle: t('set_profile_sub') },
        { href: '/settings/telegram', icon: Send, title: t('set_telegram'), subtitle: t('set_telegram_sub') },
        { href: '/settings/interface', icon: SunMoon, title: t('set_interface'), subtitle: t('set_interface_sub') },
      ],
    },
  ];
  if (f.isAdmin) {
    const items: (SettingsItem | false)[] = [
      { href: '/settings/company', icon: Building2, title: t('set_company'), subtitle: t('set_company_sub') },
      { href: '/settings/online-store', icon: Globe, title: t('set_online_store'), subtitle: t('set_online_store_sub') },
      { href: '/settings/receipt', icon: Receipt, title: t('set_receipt'), subtitle: t('set_receipt_sub') },
      f.globalAdmin && { href: '/settings/branches', icon: Store, title: t('set_stores'), subtitle: t('set_stores_sub') },
      f.globalAdmin && { href: '/settings/tills', icon: Monitor, title: t('set_tills'), subtitle: t('set_tills_sub') },
      { href: '/warehouse/list', icon: Warehouse, title: t('nav_warehouse_list'), subtitle: t('set_warehouses_sub') },
      { href: '/employees', icon: Briefcase, fill: true, title: t('set_employees'), subtitle: t('set_employees_sub') },
      { href: '/settings/payments', icon: Banknote, title: t('set_payments'), subtitle: t('set_payments_sub') },
      { href: '/settings/loyalty', icon: Gift, title: t('set_loyalty'), subtitle: t('set_loyalty_sub') },
      { href: '/settings/integrations', icon: Blocks, title: t('set_apps'), subtitle: t('set_apps_sub') },
      { href: '/settings/fiscal', icon: ReceiptText, title: t('set_fiscal'), subtitle: t('set_fiscal_sub') },
      f.globalAdmin && { href: '/settings/billz', icon: ArrowRightLeft, title: t('set_billz'), subtitle: t('set_billz_sub') },
      f.globalAdmin && { href: '/settings/api', icon: KeyRound, title: t('set_api'), subtitle: t('set_api_sub') },
      f.globalAdmin && { href: '/settings/subscription', icon: CreditCard, title: t('set_subscription'), subtitle: t('set_subscription_sub') },
    ];
    groups.push({ key: 'business', title: t('set_company'), items: items.filter(Boolean) as SettingsItem[] });
  }
  if (f.isSuperadmin)
    groups.push({ key: 'super', items: [{ href: '/superadmin', icon: ShieldCheck, title: 'Merko admin panel', subtitle: t('admin_panel_sub') }] });
  groups.push({ key: 'about', items: [{ href: '/settings/about', icon: Info, title: t('set_about'), subtitle: t('set_about_sub') }] });
  return groups;
}
