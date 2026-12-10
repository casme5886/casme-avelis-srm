// Tariflar va yoqib/o'chiriladigan modullar (bosh admin paneli va menyu uchun).

export const PLANS = [
  { name: 'Start', maxStores: 1, maxTills: 1, maxUsers: 3, price: 149_000 },
  { name: 'Biznes', maxStores: 3, maxTills: 5, maxUsers: 10, price: 299_000 },
  { name: 'Pro', maxStores: 10, maxTills: null, maxUsers: null, price: 549_000 },
] as const;

/** Tarif tanlanmagan bepul sinov: hamma imkoniyat ochiq, narx yo'q. */
export const TRIAL_PLAN = 'Sinov';
export const TRIAL_MAX_STORES = 10; // Pro tarifidek

/** Tarif limitidan ortiq har bir do'kon uchun oylik to'lov. */
export const EXTRA_STORE_PRICE = 99_000;
/** Bepul sinov muddati (kun) — barcha yangi mijozlar uchun 3 oy, Pro imkoniyatlari bilan. */
export const TRIAL_DAYS = 90;
/** Sinov muddati matnda: "3 oy". */
export const TRIAL_LABEL = '3 oy';
/** Yillik to'lovda necha oy to'lanadi (12 o'rniga). */
export const YEARLY_PAID_MONTHS = 10;

type PlanName = (typeof PLANS)[number]['name'];

/**
 * Yoqib/o'chiriladigan modullar. `plans` — qaysi tariflarga kiradi;
 * `addon` — tarifga kirmasa, alohida yoqilganda oylik qo'shimcha narx.
 * Bazada yo'q kalit — yoqilgan hisoblanadi (eski mijozlar uchun).
 */
export const MODULES: { key: string; label: string; plans: PlanName[]; addon: number }[] = [
  { key: 'loyalty', label: 'Bonus va mijoz darajalari', plans: ['Start', 'Biznes', 'Pro'], addon: 0 },
  { key: 'telegram', label: 'Telegram bot (chek, bonus)', plans: ['Start', 'Biznes', 'Pro'], addon: 0 },
  { key: 'loyalty_cards', label: 'Sodiqlik kartalari', plans: ['Biznes', 'Pro'], addon: 39_000 },
  { key: 'promotions', label: 'Promo-kod va aksiyalar', plans: ['Biznes', 'Pro'], addon: 39_000 },
  { key: 'gift_cards', label: "Sovg'a kartalari", plans: ['Biznes', 'Pro'], addon: 29_000 },
  { key: 'online_orders', label: 'Onlayn buyurtmalar', plans: ['Biznes', 'Pro'], addon: 49_000 },
  { key: 'daily_reports', label: 'Kunlik hisobot Telegramga', plans: ['Biznes', 'Pro'], addon: 19_000 },
  { key: 'accounting', label: 'Buxgalteriya, xarajatlar', plans: ['Pro'], addon: 59_000 },
  { key: 'fiscal', label: 'Fiskal (onlayn-NKM) ulanishi', plans: ['Pro'], addon: 79_000 },
  { key: 'api', label: 'API (tashqi tizimlarga ulanish)', plans: ['Pro'], addon: 49_000 },
  { key: 'priority_support', label: 'Ustuvor yordam', plans: ['Pro'], addon: 49_000 },
];

export function moduleInPlan(key: string, plan: string): boolean {
  if (plan === TRIAL_PLAN) return true;
  return !!MODULES.find((m) => m.key === key)?.plans.includes(plan as PlanName);
}

/** Tarif tanlanganda modullarning boshlang'ich holati. */
export function planModules(plan: string): Record<string, boolean> {
  if (plan === TRIAL_PLAN) return Object.fromEntries(MODULES.map((m) => [m.key, true]));
  return Object.fromEntries(MODULES.map((m) => [m.key, m.plans.includes(plan as PlanName)]));
}

/** Modul yoqilganmi (kalit yo'q bo'lsa — yoqilgan). */
export function moduleOn(modules: Record<string, boolean> | null | undefined, key: string): boolean {
  return modules?.[key] !== false;
}

/** Tavsiya etilgan oylik narx: tarif + tarifdan tashqari yoqilgan qo'shimchalar. */
export function suggestedPrice(plan: string, modules: Record<string, boolean>, period: 'monthly' | 'yearly' = 'monthly'): number {
  if (plan === TRIAL_PLAN) return 0;
  const monthly = suggestedMonthly(plan, modules);
  return period === 'yearly' ? monthly * YEARLY_PAID_MONTHS : monthly;
}

function suggestedMonthly(plan: string, modules: Record<string, boolean>): number {
  const base = PLANS.find((p) => p.name === plan)?.price ?? 0;
  return base + MODULES.filter((m) => moduleOn(modules, m.key) && !m.plans.includes(plan as PlanName)).reduce((s, m) => s + m.addon, 0);
}
