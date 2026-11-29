'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { phoneToAuthEmail, isValidLoginPhone } from '@/lib/utils/phone-auth';
import { clearTenantCache, type Tenant } from '@/lib/tenant/server';
import { TRIAL_DAYS } from '@/lib/tenant/plans';

// =====================================================================
// MERKO BOSH ADMIN PANELI — mijozlarni (tenant) boshqarish.
// Faqat is_superadmin=true foydalanuvchi. Barcha so'rovlar service-role
// orqali, shuning uchun har amal boshida qat'iy tekshiruv.
// Xatolar `{ error }` bilan qaytadi (production'da matn yashirilmasin).
// =====================================================================

async function requireSuper() {
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) throw new Error('Ruxsat yo\'q');
  return u;
}

export type TenantRow = Tenant & {
  monthly_price: number;
  stores: number;
  users: number;
  orders30: number;
  revenue30: number;
  lastOrderAt: string | null;
};

export async function getSuperOverviewAction(): Promise<{
  tenants: TenantRow[];
  paidThisMonth: number;
}> {
  await requireSuper();
  const db = createAdminClient();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const monthStart = new Date();
  monthStart.setDate(1);

  const [tenants, branches, profiles, orders, payments] = await Promise.all([
    db.from('tenants').select('*').order('created_at'),
    db.from('branches').select('tenant_id').eq('is_active', true),
    db.from('profiles').select('tenant_id').eq('is_active', true),
    db.from('orders').select('tenant_id, total_amount, created_at').gte('created_at', since).eq('status', 'completed'),
    db.from('tenant_payments').select('amount, paid_at').gte('paid_at', monthStart.toISOString().slice(0, 10)),
  ]);

  const count = (rows: any[] | null, id: string) => (rows ?? []).filter((r) => r.tenant_id === id).length;
  const rows: TenantRow[] = ((tenants.data ?? []) as any[]).map((t) => {
    const o = (orders.data ?? []).filter((r: any) => r.tenant_id === t.id);
    return {
      ...t,
      monthly_price: Number(t.monthly_price ?? 0),
      stores: count(branches.data, t.id),
      users: count(profiles.data, t.id),
      orders30: o.length,
      revenue30: o.reduce((s: number, r: any) => s + Number(r.total_amount), 0),
      lastOrderAt: o.map((r: any) => r.created_at).sort().pop() ?? null,
    };
  });
  return {
    tenants: rows,
    paidThisMonth: (payments.data ?? []).reduce((s: number, p: any) => s + Number(p.amount), 0),
  };
}

const slugRe = /^[a-z0-9][a-z0-9-]{1,30}$/;
const RESERVED = ['admin', 'www', 'api', 'app', 'merko', 'mail', 'support', 'help', 'static'];

const createSchema = z.object({
  name: z.string().trim().min(2, 'Nomi kamida 2 harf'),
  slug: z.string().trim().toLowerCase().regex(slugRe, 'Manzil: faqat lotin harflari, raqam va "-"'),
  plan: z.string().min(1),
  maxStores: z.number().int().min(1).max(100),
  monthlyPrice: z.number().min(0),
  months: z.number().int().min(0).max(36),
  trial: z.boolean().optional(),
  leadId: z.string().uuid().optional(),
  adminName: z.string().trim().min(2, 'Admin ismi kerak'),
  adminPhone: z.string().trim(),
  adminPassword: z.string().min(6, 'Parol kamida 6 belgi'),
  contactPhone: z.string().trim().optional(),
  modules: z.record(z.boolean()).optional(),
});

export async function createTenantAction(input: z.input<typeof createSchema>): Promise<{ error?: string; id?: string }> {
  await requireSuper();
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  if (RESERVED.includes(d.slug)) return { error: 'Bu manzil band' };
  if (!isValidLoginPhone(d.adminPhone)) return { error: "Admin telefon raqami noto'g'ri" };

  const db = createAdminClient();
  const { data: exists } = await db.from('tenants').select('id').eq('slug', d.slug).maybeSingle();
  if (exists) return { error: 'Bu manzil (subdomen) band' };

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
      contact_name: d.adminName,
      contact_phone: d.contactPhone || d.adminPhone,
      modules: d.modules ?? {},
    })
    .select('id')
    .single();
  if (tErr || !tenant) return { error: tErr?.message ?? 'Mijoz yaratilmadi' };

  const tdb = createAdminClient(tenant.id);
  const fail = async (msg: string) => {
    // Yarim yaratilgan mijozni qoldirmaymiz.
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

  // 3) Mijozning bosh administratori
  const { data: authUser, error: aErr } = await db.auth.admin.createUser({
    email: phoneToAuthEmail(d.adminPhone),
    password: d.adminPassword,
    email_confirm: true,
    user_metadata: { full_name: d.adminName },
  });
  if (aErr || !authUser?.user) return fail(`Admin: ${aErr?.message ?? 'yaratilmadi'}`);
  const pr = await tdb.from('profiles').insert({
    id: authUser.user.id,
    full_name: d.adminName,
    phone: d.adminPhone,
    role: 'admin',
    is_active: true,
  });
  if (pr.error) {
    await db.auth.admin.deleteUser(authUser.user.id);
    return fail(`Admin profili: ${pr.error.message}`);
  }

  if (d.leadId) await db.from('leads').update({ status: 'won', note: `Mijoz: ${d.slug}` }).eq('id', d.leadId);

  clearTenantCache();
  revalidatePath('/superadmin');
  return { id: tenant.id };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).optional(),
  status: z.enum(['active', 'blocked']).optional(),
  plan: z.string().min(1).optional(),
  maxStores: z.number().int().min(1).max(100).optional(),
  monthlyPrice: z.number().min(0).optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  modules: z.record(z.boolean()).optional(),
  domains: z.array(z.string().trim().toLowerCase()).optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  note: z.string().optional(),
});

export async function updateTenantAction(input: z.input<typeof updateSchema>): Promise<{ error?: string }> {
  await requireSuper();
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.status !== undefined) patch.status = d.status;
  if (d.plan !== undefined) patch.plan_name = d.plan;
  if (d.maxStores !== undefined) patch.max_stores = d.maxStores;
  if (d.monthlyPrice !== undefined) patch.monthly_price = d.monthlyPrice;
  if (d.expiresAt !== undefined) patch.expires_at = d.expiresAt;
  if (d.modules !== undefined) patch.modules = d.modules;
  if (d.domains !== undefined) patch.domains = d.domains.filter(Boolean);
  if (d.contactName !== undefined) patch.contact_name = d.contactName;
  if (d.contactPhone !== undefined) patch.contact_phone = d.contactPhone;
  if (d.note !== undefined) patch.note = d.note;
  const { error } = await createAdminClient().from('tenants').update(patch).eq('id', d.id);
  if (error) return { error: error.message };
  clearTenantCache();
  revalidatePath('/superadmin');
  revalidatePath(`/superadmin/${d.id}`);
  return {};
}

const paymentSchema = z.object({
  tenantId: z.string().uuid(),
  amount: z.number().min(0),
  months: z.number().int().min(1).max(36),
  note: z.string().optional(),
});

/** To'lov qo'shish — obuna muddati shuncha oyga uzayadi. */
export async function addTenantPaymentAction(input: z.input<typeof paymentSchema>): Promise<{ error?: string; expiresAt?: string }> {
  await requireSuper();
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('expires_at').eq('id', d.tenantId).single();
  const base = t?.expires_at && new Date(t.expires_at) > new Date() ? new Date(t.expires_at) : new Date();
  base.setMonth(base.getMonth() + d.months);
  const expiresAt = base.toISOString().slice(0, 10);

  const ins = await db.from('tenant_payments').insert({ tenant_id: d.tenantId, amount: d.amount, months: d.months, note: d.note || null });
  if (ins.error) return { error: ins.error.message };
  const up = await db.from('tenants').update({ expires_at: expiresAt, status: 'active', is_trial: false }).eq('id', d.tenantId);
  if (up.error) return { error: up.error.message };
  clearTenantCache();
  revalidatePath(`/superadmin/${d.tenantId}`);
  revalidatePath('/superadmin');
  return { expiresAt };
}

export async function getTenantDetailAction(id: string) {
  await requireSuper();
  const db = createAdminClient();
  const [t, pays, users, stores] = await Promise.all([
    db.from('tenants').select('*').eq('id', id).maybeSingle(),
    db.from('tenant_payments').select('*').eq('tenant_id', id).order('paid_at', { ascending: false }),
    db.from('profiles').select('id, full_name, phone, role, is_active').eq('tenant_id', id).order('full_name'),
    db.from('branches').select('id, name, is_active').eq('tenant_id', id).order('created_at'),
  ]);
  return {
    tenant: t.data as (Tenant & { monthly_price: number }) | null,
    payments: (pays.data ?? []) as { id: string; amount: number; months: number; paid_at: string; note: string | null }[],
    users: (users.data ?? []) as { id: string; full_name: string; phone: string | null; role: string; is_active: boolean }[],
    stores: (stores.data ?? []) as { id: string; name: string; is_active: boolean }[],
  };
}

// ------------------------------------------------------- O'quv videolari
export async function listLearnVideosAction() {
  const { data } = await createAdminClient().from('learn_videos').select('*').order('sort').order('created_at');
  return (data ?? []) as { id: string; title: string; youtube_id: string; sort: number }[];
}

function youtubeId(input: string): string | null {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export async function addLearnVideoAction(input: { title: string; url: string }): Promise<{ error?: string }> {
  await requireSuper();
  const id = youtubeId(input.url);
  if (!id) return { error: "YouTube havolasi noto'g'ri" };
  if (input.title.trim().length < 2) return { error: 'Sarlavha kerak' };
  const { error } = await createAdminClient().from('learn_videos').insert({ title: input.title.trim(), youtube_id: id, sort: Date.now() % 100000 });
  if (error) return { error: error.message };
  revalidatePath('/superadmin/videos');
  revalidatePath('/learn');
  return {};
}

export async function deleteLearnVideoAction(id: string): Promise<{ error?: string }> {
  await requireSuper();
  const { error } = await createAdminClient().from('learn_videos').delete().eq('id', id);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/videos');
  revalidatePath('/learn');
  return {};
}

/** Mijoz xodimining parolini yangilash (bosh admin o'zi kiritadi). */
export async function resetTenantUserPasswordAction(input: { userId: string; password: string }): Promise<{ error?: string }> {
  await requireSuper();
  if (!/^[0-9a-f-]{36}$/.test(input.userId)) return { error: "Ma'lumot noto'g'ri" };
  if ((input.password ?? '').length < 6) return { error: 'Parol kamida 6 belgi' };
  const { error } = await createAdminClient().auth.admin.updateUserById(input.userId, { password: input.password });
  return error ? { error: error.message } : {};
}

// ------------------------------------------------------------ daromad
export async function getRevenueAction() {
  await requireSuper();
  const db = createAdminClient();
  const from = new Date();
  from.setMonth(from.getMonth() - 11, 1);
  const fromStr = from.toISOString().slice(0, 10);
  const [{ data: tenants }, { data: pays }] = await Promise.all([
    db.from('tenants').select('id, name, slug, status, plan_name, monthly_price, expires_at, is_trial, contact_phone, created_at'),
    db.from('tenant_payments').select('tenant_id, amount, months, paid_at').gte('paid_at', fromStr).order('paid_at'),
  ]);
  const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
  const daysTo = (d: string | null) => (d ? Math.round((Date.parse(d) - Date.parse(today)) / 86400000) : null);
  const list = ((tenants ?? []) as any[]).map((t) => ({ ...t, monthly_price: Number(t.monthly_price || 0), days: daysTo(t.expires_at) }));
  const isActive = (t: any) => t.status === 'active' && (t.days === null || t.days >= 0);
  const paying = list.filter((t) => isActive(t) && !t.is_trial && t.monthly_price > 0);

  const months: { key: string; label: string; total: number }[] = [];
  const MN = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
  for (let i = 0; i < 12; i++) {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    months.push({ key, label: `${MN[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`, total: 0 });
  }
  for (const p of (pays ?? []) as any[]) {
    const m = months.find((x) => x.key === String(p.paid_at).slice(0, 7));
    if (m) m.total += Number(p.amount);
  }

  const plans = new Map<string, { count: number; mrr: number }>();
  for (const t of paying) {
    const e = plans.get(t.plan_name) ?? { count: 0, mrr: 0 };
    e.count += 1;
    e.mrr += t.monthly_price;
    plans.set(t.plan_name, e);
  }
  const mrr = paying.reduce((s, t) => s + t.monthly_price, 0);
  return {
    mrr,
    arpu: paying.length ? Math.round(mrr / paying.length) : 0,
    paying: paying.length,
    trials: list.filter((t) => isActive(t) && t.is_trial).length,
    months,
    yearTotal: months.reduce((s, m) => s + m.total, 0),
    plans: [...plans.entries()].map(([name, v]) => ({ name, ...v })),
    expiring: list.filter((t) => t.status === 'active' && t.days !== null && t.days >= 0 && t.days <= 7).sort((a, b) => a.days - b.days),
    expired: list.filter((t) => t.status === 'active' && t.days !== null && t.days < 0).sort((a, b) => b.days - a.days),
  };
}

// ------------------------------------------------------------ faollik
export type ActivityRow = {
  id: string;
  name: string;
  plan_name: string;
  is_trial: boolean;
  contact_phone: string | null;
  products: number;
  customers: number;
  staff: number;
  orders7: number;
  orders30: number;
  lastLogin: string | null;
  lastOrderAt: string | null;
  idleDays: number | null;
  health: 'never' | 'active' | 'slow' | 'stopped';
};
export async function getActivityAction() {
  await requireSuper();
  const db = createAdminClient();
  const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: tenants } = await db.from('tenants').select('id, name, slug, status, plan_name, is_trial, contact_phone, created_at').order('created_at');
  const [{ data: orders }, { data: profiles }, users] = await Promise.all([
    db.from('orders').select('tenant_id, created_at').gte('created_at', since30).eq('status', 'completed'),
    db.from('profiles').select('id, tenant_id').eq('is_active', true),
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  const lastSign = new Map<string, string>();
  for (const u of users.data?.users ?? []) if (u.last_sign_in_at) lastSign.set(u.id, u.last_sign_in_at);

  const rows = await Promise.all(
    ((tenants ?? []) as any[]).map(async (t): Promise<ActivityRow> => {
      const [p, c, lastOrder] = await Promise.all([
        db.from('products').select('id', { count: 'exact', head: true }).eq('tenant_id', t.id),
        db.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', t.id).is('deleted_at', null),
        db.from('orders').select('created_at').eq('tenant_id', t.id).eq('status', 'completed').order('created_at', { ascending: false }).limit(1),
      ]);
      const o = ((orders ?? []) as any[]).filter((r) => r.tenant_id === t.id);
      const staff = ((profiles ?? []) as any[]).filter((r) => r.tenant_id === t.id);
      const lastLogin = staff.map((s) => lastSign.get(s.id)).filter(Boolean).sort().pop() ?? null;
      const lastOrderAt = (lastOrder.data?.[0] as any)?.created_at ?? null;
      const lastActive = [lastLogin, lastOrderAt].filter(Boolean).sort().pop() ?? null;
      const idleDays = lastActive ? Math.floor((Date.now() - Date.parse(lastActive)) / 86400000) : null;
      return {
        products: p.count ?? 0,
        customers: c.count ?? 0,
        staff: staff.length,
        orders7: o.filter((r) => r.created_at >= since7).length,
        orders30: o.length,
        lastLogin,
        lastOrderAt,
        idleDays,
        health: (idleDays === null ? 'never' : idleDays <= 3 ? 'active' : idleDays <= 13 ? 'slow' : 'stopped') as 'never' | 'active' | 'slow' | 'stopped',
        id: t.id as string,
        name: t.name as string,
        plan_name: t.plan_name as string,
        is_trial: !!t.is_trial,
        contact_phone: (t.contact_phone as string | null) ?? null,
      };
    })
  );
  return rows;
}

// ------------------------------------------------------------ e'lonlar
export async function listAnnouncementsAction() {
  await requireSuper();
  const { data } = await createAdminClient().from('announcements').select('*').order('created_at', { ascending: false }).limit(50);
  return (data ?? []) as {
    id: string;
    title: string;
    body: string | null;
    level: 'info' | 'success' | 'warning';
    link_url: string | null;
    link_text: string | null;
    ends_at: string | null;
    is_active: boolean;
    created_at: string;
  }[];
}

export async function saveAnnouncementAction(input: {
  id?: string;
  title: string;
  body?: string;
  level: 'info' | 'success' | 'warning';
  linkUrl?: string;
  linkText?: string;
  endsAt?: string;
  isActive: boolean;
}): Promise<{ error?: string }> {
  await requireSuper();
  const title = input.title.trim();
  if (title.length < 3) return { error: 'Sarlavha yozing' };
  if (input.linkUrl && !/^https?:\/\//.test(input.linkUrl)) return { error: 'Havola https:// bilan boshlansin' };
  const row = {
    title: title.slice(0, 120),
    body: input.body?.trim().slice(0, 600) || null,
    level: input.level,
    link_url: input.linkUrl?.trim() || null,
    link_text: input.linkText?.trim().slice(0, 40) || null,
    ends_at: input.endsAt || null,
    is_active: input.isActive,
  };
  const db = createAdminClient();
  const { error } = input.id ? await db.from('announcements').update(row).eq('id', input.id) : await db.from('announcements').insert(row);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/announcements');
  return {};
}

export async function deleteAnnouncementAction(id: string) {
  await requireSuper();
  await createAdminClient().from('announcements').delete().eq('id', id);
  revalidatePath('/superadmin/announcements');
}
