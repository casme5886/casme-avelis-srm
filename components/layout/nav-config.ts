import type { BottomGlyph } from './bottom-nav-glyphs';
import type { UserRole } from '@/lib/auth/get-current-user';
import type { LucideIcon } from 'lucide-react';
import type { TranslationKey } from '@/lib/i18n/translations';
import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Store,
  Box,
  Warehouse,
  ArrowLeftRight,
  PackagePlus,
  ClipboardList,
  Truck,
  Users,
  Tag,
  Gift,
  Undo2,
  AlertTriangle,
  TrendingUp,
  PackageSearch,
  DollarSign,
  Receipt,
  CreditCard,
  Award,
  Calculator,
  History,
  Landmark,
  UserCog,
  Settings,
  LayoutGrid,
  Menu,
  FileSpreadsheet,
} from 'lucide-react';

export type NavItem = {
  href: string;
  labelKey: TranslationKey;
  roles: UserRole[];
  icon: LucideIcon;
};

/** Onlayn buyurtma qabul qiladigan do'konlar — menyuda «Buyurtmalar» guruhi. */
export type NavModules = { orderStores: { id: string; name: string }[]; disabled?: string[] };

/** Mijoz uchun o'chirilishi mumkin bo'lgan modul → menyu manzili. */
export const MODULE_HREFS: Record<string, string[]> = {
  promotions: ['/promotions'],
  gift_cards: ['/gift-cards'],
  accounting: ['/accounting'],
};

export function moduleHiddenHrefs(modules?: NavModules): string[] {
  return (modules?.disabled ?? []).flatMap((m) => MODULE_HREFS[m] ?? []);
}

export const ORDER_ROLES: UserRole[] = ['admin', 'menejer', 'operator', 'omborchi'];

export type NavGroup = {
  labelKey: TranslationKey | null;
  items: NavItem[];
};

export const NAV: NavGroup[] = [
  {
    labelKey: null,
    items: [
      { href: '/dashboard', labelKey: 'nav_dashboard', icon: LayoutDashboard, roles: ['admin', 'menejer', 'omborchi', 'kassir', 'operator'] },
      { href: '/pos', labelKey: 'nav_pos', icon: ShoppingCart, roles: ['admin', 'menejer', 'kassir'] },
    ],
  },
  {
    labelKey: 'group_products',
    items: [
      { href: '/products', labelKey: 'nav_products', icon: Box, roles: ['admin', 'menejer', 'omborchi', 'kassir', 'operator'] },
      { href: '/warehouse/stock', labelKey: 'nav_warehouse_stock', icon: Warehouse, roles: ['admin', 'menejer', 'omborchi', 'kassir', 'operator'] },
      { href: '/warehouse/list', labelKey: 'nav_warehouse_list', icon: Warehouse, roles: ['admin'] },
      { href: '/warehouse/receive', labelKey: 'nav_warehouse_receive', icon: PackagePlus, roles: ['admin', 'omborchi'] },
      { href: '/warehouse/movements', labelKey: 'nav_warehouse_movements', icon: ArrowLeftRight, roles: ['admin', 'omborchi'] },
      { href: '/warehouse/inventory', labelKey: 'nav_inventory', icon: ClipboardList, roles: ['admin', 'omborchi'] },
      { href: '/suppliers', labelKey: 'nav_suppliers', icon: Truck, roles: ['admin', 'omborchi', 'menejer'] },
      { href: '/import', labelKey: 'nav_import', icon: FileSpreadsheet, roles: ['admin', 'menejer'] },
    ],
  },
  {
    labelKey: 'group_sales_tools',
    items: [
      { href: '/customers', labelKey: 'nav_customers', icon: Users, roles: ['admin', 'menejer', 'kassir', 'operator'] },
      { href: '/promotions', labelKey: 'nav_promotions', icon: Tag, roles: ['admin', 'menejer'] },
      { href: '/gift-cards', labelKey: 'nav_gift_cards', icon: Gift, roles: ['admin', 'menejer'] },
      { href: '/returns', labelKey: 'nav_returns', icon: Undo2, roles: ['admin', 'menejer', 'kassir', 'omborchi'] },
      { href: '/defects', labelKey: 'nav_defects', icon: AlertTriangle, roles: ['admin', 'omborchi', 'menejer'] },
    ],
  },
  {
    labelKey: 'group_reports',
    items: [
      { href: '/reports', labelKey: 'nav_reports_overview', icon: LayoutGrid, roles: ['admin', 'menejer'] },
      { href: '/transactions', labelKey: 'nav_transactions', icon: Receipt, roles: ['admin', 'menejer'] },
      { href: '/reports/sales', labelKey: 'nav_reports_sales', icon: TrendingUp, roles: ['admin', 'menejer'] },
      { href: '/reports/inventory', labelKey: 'nav_reports_inventory', icon: PackageSearch, roles: ['admin', 'menejer', 'omborchi'] },
      { href: '/reports/profit-loss', labelKey: 'nav_reports_profit_loss', icon: DollarSign, roles: ['admin', 'menejer'] },
      { href: '/reports/expenses', labelKey: 'nav_reports_expenses', icon: Receipt, roles: ['admin', 'menejer'] },
      { href: '/reports/customer-debt', labelKey: 'nav_reports_customer_debt', icon: CreditCard, roles: ['admin', 'menejer'] },
      { href: '/reports/employee-performance', labelKey: 'nav_reports_employee_performance', icon: Award, roles: ['admin', 'menejer'] },
      { href: '/reports/cashier', labelKey: 'nav_reports_cashier', icon: Calculator, roles: ['admin', 'menejer'] },
      { href: '/reports/warehouse', labelKey: 'nav_reports_warehouse', icon: History, roles: ['admin', 'menejer', 'omborchi'] },
    ],
  },
  {
    labelKey: 'group_management',
    items: [
      { href: '/accounting', labelKey: 'nav_accounting', icon: Landmark, roles: ['admin'] },
      { href: '/employees', labelKey: 'nav_employees', icon: UserCog, roles: ['admin'] },
      { href: '/settings', labelKey: 'nav_settings', icon: Settings, roles: ['admin'] },
    ],
  },
];


export type BottomNavItem = {
  href: string;
  labelKey: TranslationKey;
  icon: LucideIcon;
  /** Bo'yalgan (filled) ikonka — bo'lsa, `icon` o'rniga chiziladi. */
  glyph?: BottomGlyph;
};

/**
 * Mobil pastki tab-navigatsiya (Billz uslubida): har bir rol uchun
 * eng ko'p ishlatiladigan 4 ta bo'lim + doim mavjud "Menyu" tugmasi
 * (to'liq NAV ro'yxatini ochadi — pastki varaq/BottomSheet sifatida).
 */
const BOTTOM_NAV_BY_ROLE: Record<UserRole, BottomNavItem[]> = {
  admin: [
    { href: '/dashboard', labelKey: 'bnav_home', icon: LayoutDashboard, glyph: 'home' },
    { href: '/products', labelKey: 'bnav_catalog', icon: Box, glyph: 'catalog' },
    { href: '/pos', labelKey: 'bnav_sale', icon: ShoppingCart, glyph: 'sale' },
    { href: '/transactions', labelKey: 'bnav_transactions', icon: Receipt, glyph: 'transactions' },
  ],
  menejer: [
    { href: '/dashboard', labelKey: 'bnav_home', icon: LayoutDashboard, glyph: 'home' },
    { href: '/products', labelKey: 'bnav_catalog', icon: Box, glyph: 'catalog' },
    { href: '/pos', labelKey: 'bnav_sale', icon: ShoppingCart, glyph: 'sale' },
    { href: '/transactions', labelKey: 'bnav_transactions', icon: Receipt, glyph: 'transactions' },
  ],
  kassir: [
    { href: '/dashboard', labelKey: 'bnav_home', icon: LayoutDashboard, glyph: 'home' },
    { href: '/pos', labelKey: 'bnav_sale', icon: ShoppingCart, glyph: 'sale' },
    { href: '/customers', labelKey: 'nav_customers', icon: Users },
    { href: '/returns', labelKey: 'nav_returns', icon: Undo2 },
  ],
  omborchi: [
    { href: '/dashboard', labelKey: 'bnav_home', icon: LayoutDashboard, glyph: 'home' },
    { href: '/products', labelKey: 'bnav_catalog', icon: Box, glyph: 'catalog' },
    { href: '/warehouse/stock', labelKey: 'nav_warehouse_stock', icon: Warehouse },
    { href: '/suppliers', labelKey: 'nav_suppliers', icon: Truck },
  ],
  operator: [
    { href: '/dashboard', labelKey: 'bnav_home', icon: LayoutDashboard, glyph: 'home' },
    { href: '/products', labelKey: 'bnav_catalog', icon: Box, glyph: 'catalog' },
    { href: '/customers', labelKey: 'nav_customers', icon: Users },
    { href: '/returns', labelKey: 'nav_returns', icon: Undo2 },
  ],
};

export const MORE_NAV_ICON = Menu;

export function getBottomNavItems(role: UserRole): BottomNavItem[] {
  return BOTTOM_NAV_BY_ROLE[role] ?? BOTTOM_NAV_BY_ROLE.operator;
}
