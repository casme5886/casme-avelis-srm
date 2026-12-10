import 'server-only';
import { stripPhone } from '@/lib/phone';
import { createAdminClient } from '@/lib/supabase/admin';
import { phoneToAuthEmail } from '@/lib/utils/phone-auth';
import { clearTenantCache } from '@/lib/tenant/server';
import { TRIAL_DAYS } from '@/lib/tenant/plans';

export type ProvisionInput = {
  name: string;
  slug: string;
  plan: string;
  maxStores: number;
  monthlyPrice: number;
  months: number;
  trial?: boolean;
  billingPeriod?: 'monthly' | 'yearly';
  adminName: string;
  adminPhone: string;
  adminPassword: string;
  /** Demo kabi biznes: bosh administrator yaratilmaydi. */
  skipAdmin?: boolean;
  contactPhone?: string;
  modules?: Record<string, boolean>;
};

/**
 * Yangi biznes (tenant) ochish: sozlamalar, do'kon, ombor, kassa, to'lov
 * usullari, chegirma limitlari va bosh administrator. Xato bo'lsa yarim
 * yaratilgan biznes o'chiriladi. Ruxsat tekshiruvi CHAQIRUVCHIDA.
 */
export async function provisionTenant(d: ProvisionInput): Promise<{ id: string; userId: string } | { error: string; code?: 'slug' | 'phone' }> {
  const db = createAdminClient();
  const { data: exists } = await db.from('tenants').select('id').eq('slug', d.slug).maybeSingle();
  if (exists) return { error: 'Bu manzil (subdomen) band', code: 'slug' };

  const expires = new Date();
  if (d.trial) expires.setDate(expires.getDate() + TRIAL_DAYS);
  else expires.setMonth(expires.getMonth() + d.months);
  const { data: tenant, error: tErr } = await db
    .from('tenants')
    .insert({
      slug: d.slug,
      name: d.name,
      plan_name: d.plan,
      max_stores: d.maxStores,
      monthly_price: d.monthlyPrice,
      expires_at: d.trial || d.months > 0 ? expires.toISOString().slice(0, 10) : null,
      is_trial: !!d.trial,
      billing_period: d.billingPeriod ?? 'monthly',
      contact_name: d.adminName,
      contact_phone: stripPhone(d.contactPhone || d.adminPhone),
      modules: d.modules ?? {},
    })
    .select('id')
    .single();
  if (tErr || !tenant) return { error: tErr?.message ?? 'Mijoz yaratilmadi' };

  const tdb = createAdminClient(tenant.id);
  const fail = async (msg: string) => {
    // Yarim yaratilgan mijozni qoldirmaymiz (avval bog'liq yozuvlar).
    for (const t of ['profiles', 'role_discount_limits', 'payment_methods', 'tills', 'warehouses', 'branches', 'company_settings']) {
      await db.from(t).delete().eq('tenant_id', tenant.id);
    }
    await db.from('tenants').delete().eq('id', tenant.id);
    return { error: msg };
  };

  // 1) Kompaniya sozlamalari, do'kon, ombor, kassa
  const cs = await tdb.from('company_settings').insert({ id: true, company_name: d.name, default_currency: 'UZS' });
  if (cs.error) {
    const retry = await tdb.from('company_settings').insert({ id: true, company_name: d.name });
    if (retry.error) return fail(`Sozlamalar: ${retry.error.message}`);
  }
  const { data: branch, error: bErr } = await tdb.from('branches').insert({ name: d.name, is_active: true }).select('id').single();
  if (bErr || !branch) return fail(`Do'kon: ${bErr?.message}`);
  const wh = await tdb.from('warehouses').insert({ name: d.name, branch_id: branch.id, is_active: true });
  if (wh.error) return fail(`Ombor: ${wh.error.message}`);
  const till = await tdb.from('tills').insert({ name: 'Kassa-1', branch_id: branch.id, is_active: true });
  if (till.error) return fail(`Kassa: ${till.error.message}`);

  // 2) Standart to'lov usullari va chegirma limitlari
  await tdb.from('payment_methods').insert([
    { code: 'naqd', display_name: 'Naqd', sort_order: 1, is_enabled: true },
    { code: 'karta', display_name: 'Plastik karta', sort_order: 2, is_enabled: true },
  ]);
  await tdb.from('role_discount_limits').insert([
    { role: 'kassir', max_discount_percent: 10 },
    { role: 'menejer', max_discount_percent: 20 },
    { role: 'admin', max_discount_percent: null },
    { role: 'omborchi', max_discount_percent: 0 },
    { role: 'operator', max_discount_percent: 0 },
  ]);

  if (d.skipAdmin) {
    clearTenantCache();
    return { id: tenant.id, userId: '' };
  }

  // 3) Mijozning bosh administratori
  const { data: authUser, error: aErr } = await db.auth.admin.createUser({
    email: phoneToAuthEmail(d.adminPhone),
    password: d.adminPassword,
    email_confirm: true,
    user_metadata: { full_name: d.adminName },
  });
  if (aErr || !authUser?.user) {
    const r = await fail(`Admin: ${aErr?.message ?? 'yaratilmadi'}`);
    return /already|registered|exists/i.test(aErr?.message ?? '') ? { ...r, code: 'phone' as const } : r;
  }
  const pr = await tdb.from('profiles').insert({
    id: authUser.user.id,
    full_name: d.adminName,
    phone: stripPhone(d.adminPhone),
    role: 'admin',
    is_active: true,
  });
  if (pr.error) {
    await db.auth.admin.deleteUser(authUser.user.id);
    return fail(`Admin profili: ${pr.error.message}`);
  }


  clearTenantCache();
  return { id: tenant.id, userId: authUser.user.id };
}
