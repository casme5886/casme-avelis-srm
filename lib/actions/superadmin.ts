'use server';

import { tokenOrFilters } from '@/lib/search';
import { stripPhone } from '@/lib/phone';
import { z } from 'zod';
import { revalidateTag, revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { phoneToAuthEmail, isValidLoginPhone } from '@/lib/utils/phone-auth';
import { clearTenantCache, SYSTEM_TENANT_SLUG, type Tenant } from '@/lib/tenant/server';
import { provisionTenant } from '@/lib/tenant/provision';

// =====================================================================
// MERKO BOSH ADMIN PANELI — mijozlarni (tenant) boshqarish.
// Faqat is_superadmin=true foydalanuvchi. Barcha so'rovlar service-role
// orqali, shuning uchun har amal boshida qat'iy tekshiruv.
// Xatolar `{ error }` bilan qaytadi (production'da matn yashirilmasin).
// =====================================================================

async function requireSuper(perm?: import('@/lib/superadmin/guard').SuperPerm) {
  const { requireSuperAccess } = await import('@/lib/superadmin/guard');
  return requireSuperAccess(perm);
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
    db.from('tenants').select('*').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false).order('created_at'),
    db.from('branches').select('tenant_id').eq('is_active', true),
    db.from('profiles').select('tenant_id').eq('is_active', true).eq('is_superadmin', false),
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

/** Menyu belgilari: yangi murojaatlar va arizalar soni */
export async function getSuperBadgesAction(): Promise<{ support: number; leads: number }> {
  await requireSuper();
  const db = createAdminClient();
  const [t, l] = await Promise.all([
    db.from('support_tickets').select('id', { count: 'exact', head: true }).or('status.eq.new,and(status.eq.open,last_from.eq.tenant)'),
    db.from('leads').select('id', { count: 'exact', head: true }).eq('status', 'new'),
  ]);
  return { support: t.count ?? 0, leads: l.count ?? 0 };
}

const slugRe = /^[a-z0-9][a-z0-9-]{1,30}$/;
const RESERVED = ['admin', 'www', 'api', 'app', 'merko', 'mail', 'support', 'help', 'static', 'system'];

const createSchema = z.object({
  name: z.string().trim().min(2, 'Nomi kamida 2 harf'),
  slug: z.string().trim().toLowerCase().regex(slugRe, 'Manzil: faqat lotin harflari, raqam va "-"'),
  plan: z.string().min(1),
  maxStores: z.number().int().min(1).max(100),
  monthlyPrice: z.number().min(0),
  months: z.number().int().min(0).max(36),
  trial: z.boolean().optional(),
  billingPeriod: z.enum(['monthly', 'yearly']).optional(),
  leadId: z.string().uuid().optional(),
  adminName: z.string().trim().min(2, 'Admin ismi kerak'),
  adminPhone: z.string().trim(),
  adminPassword: z.string().min(6, 'Parol kamida 6 belgi'),
  contactPhone: z.string().trim().optional(),
  modules: z.record(z.boolean()).optional(),
});

export async function createTenantAction(input: z.input<typeof createSchema>): Promise<{ error?: string; id?: string }> {
  await requireSuper('tenants');
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  if (RESERVED.includes(d.slug)) return { error: 'Bu manzil band' };
  if (!isValidLoginPhone(d.adminPhone)) return { error: "Admin telefon raqami noto'g'ri" };

  const res = await provisionTenant(d);
  if ('error' in res) return { error: res.error };
  const db = createAdminClient();
  if (d.leadId) {
    await db.from('leads').update({ status: 'won', note: `Mijoz: ${d.slug}` }).eq('id', d.leadId);
    const { data: lead } = await db.from('leads').select('ref').eq('id', d.leadId).maybeSingle();
    const ref = (lead as any)?.ref as string | null;
    if (ref && ref !== d.slug) {
      const { data: refT } = await db.from('tenants').select('id').eq('slug', ref).maybeSingle();
      const newId = (res as any)?.id ?? null;
      if (refT && newId) await db.from('tenants').update({ referred_by: (refT as any).id } as any).eq('id', newId);
    }
  }

  revalidatePath('/superadmin');
  return { id: res.id };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).optional(),
  status: z.enum(['active', 'blocked']).optional(),
  plan: z.string().min(1).optional(),
  maxStores: z.number().int().min(1).max(100).optional(),
  monthlyPrice: z.number().min(0).optional(),
  billingPeriod: z.enum(['monthly', 'yearly']).optional(),
  expiresAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  modules: z.record(z.boolean()).optional(),
  domains: z.array(z.string().trim().toLowerCase()).optional(),
  contactName: z.string().optional(),
  contactPhone: z.string().optional(),
  note: z.string().optional(),
  graceDays: z.number().int().min(0).max(60).optional(),
});

export async function updateTenantAction(input: z.input<typeof updateSchema>): Promise<{ error?: string }> {
  const actor = await requireSuper('tenants');
  const parsed = updateSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (d.name !== undefined) patch.name = d.name;
  if (d.status !== undefined) patch.status = d.status;
  if (d.plan !== undefined) patch.plan_name = d.plan;
  if (d.maxStores !== undefined) patch.max_stores = d.maxStores;
  if (d.monthlyPrice !== undefined) patch.monthly_price = d.monthlyPrice;
  if (d.billingPeriod !== undefined) patch.billing_period = d.billingPeriod;
  if (d.expiresAt !== undefined) patch.expires_at = d.expiresAt;
  if (d.modules !== undefined) patch.modules = d.modules;
  if (d.domains !== undefined) patch.domains = d.domains.filter(Boolean);
  if (d.contactName !== undefined) patch.contact_name = d.contactName;
  if (d.contactPhone !== undefined) patch.contact_phone = stripPhone(d.contactPhone) || null;
  if (d.note !== undefined) patch.note = d.note;
  if (d.graceDays !== undefined) patch.grace_days = d.graceDays;
  const { error } = await createAdminClient().from('tenants').update(patch).eq('id', d.id);
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(
    actor,
    d.status === 'blocked' ? 'Biznesni blokladi' : d.status === 'active' && Object.keys(patch).length <= 2 ? 'Biznesni yoqdi' : 'Biznes sozlamalarini o\'zgartirdi',
    d.id
  );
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
  promoCode: z.string().trim().toUpperCase().max(40).optional(),
});

/** To'lov qo'shish — obuna muddati shuncha oyga uzayadi. */
export async function addTenantPaymentAction(input: z.input<typeof paymentSchema>): Promise<{ error?: string; expiresAt?: string }> {
  const actor = await requireSuper('billing');
  const parsed = paymentSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('expires_at').eq('id', d.tenantId).single();
  // Promokod: foiz chegirma va/yoki bonus oy.
  let amount = d.amount;
  let months = d.months;
  let discount = 0;
  let promo: any = null;
  if (d.promoCode) {
    const { data: pc } = await db.from('promo_codes').select('*').eq('code', d.promoCode).maybeSingle();
    const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    if (!pc || !pc.is_active) return { error: 'Promokod topilmadi' };
    if (pc.expires_at && pc.expires_at < today) return { error: "Promokod muddati o'tgan" };
    if (pc.max_uses != null && pc.used >= pc.max_uses) return { error: 'Promokod limiti tugagan' };
    promo = pc;
    discount = Math.round((amount * Number(pc.percent || 0)) / 100);
    amount = amount - discount;
    months = months + Number(pc.bonus_months || 0);
  }
  const base = t?.expires_at && new Date(t.expires_at) > new Date() ? new Date(t.expires_at) : new Date();
  base.setMonth(base.getMonth() + months);
  const expiresAt = base.toISOString().slice(0, 10);

  const ins = await db
    .from('tenant_payments')
    .insert({ tenant_id: d.tenantId, amount, months, note: d.note || null, promo_code: promo?.code ?? null, discount } as any);
  if (ins.error) return { error: ins.error.message };
  if (promo) await db.from('promo_codes').update({ used: Number(promo.used) + 1 } as any).eq('id', promo.id);
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, "To'lov kiritdi", d.tenantId, `${amount} so'm, ${months} oy${promo ? `, ${promo.code}` : ''}`);
  const up = await db.from('tenants').update({ expires_at: expiresAt, status: 'active', is_trial: false }).eq('id', d.tenantId);
  if (up.error) return { error: up.error.message };
  await rewardReferral(d.tenantId).catch((e) => console.error('[referral]', e));
  clearTenantCache();
  revalidatePath(`/superadmin/${d.tenantId}`);
  revalidatePath('/superadmin');
  return { expiresAt };
}

export async function getTenantDetailAction(id: string) {
  await requireSuper('tenants');
  const db = createAdminClient();
  const [t, pays, users, stores] = await Promise.all([
    db.from('tenants').select('*').eq('id', id).maybeSingle(),
    db.from('tenant_payments').select('*').eq('tenant_id', id).order('paid_at', { ascending: false }),
    db.from('profiles').select('id, full_name, phone, role, is_active').eq('tenant_id', id).eq('is_superadmin', false).order('full_name'),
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
  await requireSuper('marketing');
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
  await requireSuper('marketing');
  const { error } = await createAdminClient().from('learn_videos').delete().eq('id', id);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/videos');
  revalidatePath('/learn');
  return {};
}

/** Mijoz xodimining parolini yangilash (bosh admin o'zi kiritadi). */
export async function resetTenantUserPasswordAction(input: { userId: string; password: string }): Promise<{ error?: string }> {
  const actor = await requireSuper('tenants');
  if (!/^[0-9a-f-]{36}$/.test(input.userId)) return { error: "Ma'lumot noto'g'ri" };
  if ((input.password ?? '').length < 6) return { error: 'Parol kamida 6 belgi' };
  const db = createAdminClient();
  const { error } = await db.auth.admin.updateUserById(input.userId, { password: input.password });
  if (!error) {
    const { data: pr } = await db.from('profiles').select('tenant_id, full_name').eq('id', input.userId).maybeSingle();
    await (await import('@/lib/superadmin/audit')).logSuperAction(actor, 'Parolni tikladi', (pr as any)?.tenant_id, (pr as any)?.full_name ?? undefined);
  }
  return error ? { error: error.message } : {};
}

// ------------------------------------------------------------ daromad
export async function getRevenueAction() {
  await requireSuper('billing');
  const db = createAdminClient();
  const from = new Date();
  from.setMonth(from.getMonth() - 11, 1);
  const fromStr = from.toISOString().slice(0, 10);
  const [{ data: tenants }, { data: pays }] = await Promise.all([
    db.from('tenants').select('id, name, slug, status, plan_name, monthly_price, expires_at, is_trial, contact_phone, created_at').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false),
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
  setup: { key: string; label: string; done: boolean }[];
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
  const { data: tenants } = await db.from('tenants').select('id, name, slug, status, plan_name, is_trial, contact_phone, created_at').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false).order('created_at');
  const [{ data: orders }, { data: profiles }, users, { data: cs }, { data: tg }] = await Promise.all([
    db.from('orders').select('tenant_id, created_at').gte('created_at', since30).eq('status', 'completed'),
    db.from('profiles').select('id, tenant_id').eq('is_active', true).eq('is_superadmin', false),
    db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    db.from('company_settings').select('tenant_id, company_logo_url, company_phone, company_address'),
    db.from('telegram_users').select('tenant_id').eq('is_active', true),
  ]);
  const lastSign = new Map<string, string>();
  for (const u of users.data?.users ?? []) if (u.last_sign_in_at) lastSign.set(u.id, u.last_sign_in_at);

  const rows = await Promise.all(
    ((tenants ?? []) as any[]).map(async (t): Promise<ActivityRow> => {
      const [p, c, lastOrder, stock] = await Promise.all([
        db.from('products').select('id', { count: 'exact', head: true }).eq('tenant_id', t.id),
        db.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', t.id).is('deleted_at', null),
        db.from('orders').select('created_at').eq('tenant_id', t.id).eq('status', 'completed').order('created_at', { ascending: false }).limit(1),
        db.from('warehouse_stock').select('product_id', { count: 'exact', head: true }).eq('tenant_id', t.id).gt('total_quantity', 0),
      ]);
      const co = ((cs ?? []) as any[]).find((r) => r.tenant_id === t.id) ?? {};
      const o = ((orders ?? []) as any[]).filter((r) => r.tenant_id === t.id);
      const staff = ((profiles ?? []) as any[]).filter((r) => r.tenant_id === t.id);
      const lastLogin = staff.map((s) => lastSign.get(s.id)).filter(Boolean).sort().pop() ?? null;
      const lastOrderAt = (lastOrder.data?.[0] as any)?.created_at ?? null;
      const lastActive = [lastLogin, lastOrderAt].filter(Boolean).sort().pop() ?? null;
      const idleDays = lastActive ? Math.floor((Date.now() - Date.parse(lastActive)) / 86400000) : null;
      const setup = [
        { key: 'company', label: "Kompaniya ma'lumotlari (logo, telefon)", done: !!(co.company_logo_url || co.company_phone) },
        { key: 'products', label: "Mahsulot qo'shilgan", done: (p.count ?? 0) > 0 },
        { key: 'stock', label: 'Qoldiq (kirim) kiritilgan', done: (stock.count ?? 0) > 0 },
        { key: 'staff', label: "Xodim qo'shilgan", done: staff.length > 1 },
        { key: 'sale', label: 'Birinchi savdo qilingan', done: !!lastOrderAt },
        { key: 'telegram', label: 'Telegram bot ulangan', done: ((tg ?? []) as any[]).some((r) => r.tenant_id === t.id) },
      ];
      return {
        setup,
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
  await requireSuper('marketing');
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
    kind?: string | null;
    starts_at?: string | null;
    until_at?: string | null;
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
  /** Texnik ishlar: boshlanish va tugash vaqti (ISO) */
  kind?: 'general' | 'maintenance';
  startsAt?: string;
  untilAt?: string;
}): Promise<{ error?: string }> {
  await requireSuper('marketing');
  if (input.kind === 'maintenance') {
    const a = new Date(input.startsAt || ''), b = new Date(input.untilAt || '');
    if (isNaN(+a) || isNaN(+b)) return { error: 'Boshlanish va tugash vaqtini tanlang' };
    if (+b <= +a) return { error: 'Tugash vaqti boshlanishdan keyin bo\'lsin' };
    if (+b < Date.now()) return { error: 'Tugash vaqti o\'tib ketgan' };
    const row = {
      kind: 'maintenance',
      title: (input.title || '').trim().slice(0, 120) || 'Texnik ishlar',
      body: input.body?.trim().slice(0, 600) || null,
      level: 'warning',
      link_url: null,
      link_text: null,
      starts_at: a.toISOString(),
      until_at: b.toISOString(),
      ends_at: new Date(+b + 5 * 3600e3).toISOString().slice(0, 10),
      is_active: input.isActive,
    };
    const db = createAdminClient();
    const { error } = input.id ? await db.from('announcements').update(row).eq('id', input.id) : await db.from('announcements').insert(row);
  revalidateTag('announcements');
    if (error) return { error: error.message };
    revalidatePath('/superadmin/announcements');
    return {};
  }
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
  revalidateTag('announcements');
  if (error) return { error: error.message };
  revalidatePath('/superadmin/announcements');
  return {};
}

export async function deleteAnnouncementAction(id: string) {
  await requireSuper('marketing');
  await createAdminClient().from('announcements').delete().eq('id', id);
  revalidateTag('announcements');
  revalidatePath('/superadmin/announcements');
}

// =====================================================================
// Bosh admin biror biznesning SRM'iga kirishi (yordam / tekshirish uchun).
// Profil vaqtincha o'sha biznesga bog'lanadi; "Admin panelga qaytish"
// bilan yashirin tizim hisobiga qaytadi. Biznes xodimlari ro'yxatida
// bosh admin ko'rinmaydi.
// =====================================================================
export async function enterTenantAsSuperadminAction(tenantId: string): Promise<{ error?: string }> {
  const u = await requireSuper('tenants');
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('id, slug').eq('id', tenantId).maybeSingle();
  if (!t || (t as { slug: string }).slug === SYSTEM_TENANT_SLUG) return { error: 'Biznes topilmadi' };
  const { error } = await db.from('profiles').update({ tenant_id: tenantId, branch_id: null, till_id: null }).eq('id', u.id);
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(u, 'Biznes ichiga kirdi', tenantId);
  revalidatePath('/', 'layout');
  return {};
}

export async function exitTenantToAdminAction(): Promise<{ error?: string }> {
  // Biznesdan chiqish 2FA'siz ham ishlaydi (ichkarida qolib ketmaslik uchun).
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) return { error: "Ruxsat yo'q" };
  const db = createAdminClient();
  const { data: sys } = await db.from('tenants').select('id').eq('slug', SYSTEM_TENANT_SLUG).maybeSingle();
  if (!sys) return { error: 'Tizim hisobi topilmadi' };
  const { error } = await db.from('profiles').update({ tenant_id: (sys as { id: string }).id, branch_id: null, till_id: null }).eq('id', u.id);
  if (error) return { error: error.message };
  revalidatePath('/', 'layout');
  return {};
}

// =====================================================================
// Demo SRM (faqat bosh admin uchun).
// =====================================================================
export async function getDemoAction() {
  await requireSuper();
  const { getDemoTenant } = await import('@/lib/tenant/demo');
  return getDemoTenant();
}

export async function rebuildDemoAction(): Promise<{ error?: string }> {
  const u = await requireSuper();
  const { rebuildDemo } = await import('@/lib/tenant/demo');
  const r = await rebuildDemo(u.id);
  if ('error' in r) return { error: r.error };
  revalidatePath('/superadmin');
  return {};
}


// =====================================================================
// OBUNA: muddati yaqin / o'tgan bizneslar, eslatma, promokodlar, chek
// =====================================================================
export type BillingRow = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  price: number;
  period: string;
  expires: string | null;
  daysLeft: number | null;
  trial: boolean;
  status: string;
  access: 'ok' | 'limited' | 'blocked' | 'expired';
  contactName: string | null;
  contactPhone: string | null;
  lastReminder: string | null;
  lastPayment: string | null;
};

export async function getBillingAction(): Promise<BillingRow[]> {
  await requireSuper('billing');
  const db = createAdminClient();
  const { tenantAccess } = await import('@/lib/tenant/server');
  const [{ data: tenants }, { data: rem }, { data: pays }] = await Promise.all([
    db.from('tenants').select('*').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false),
    db.from('billing_reminders').select('tenant_id, sent_at').order('sent_at', { ascending: false }).limit(500),
    db.from('tenant_payments').select('tenant_id, paid_at').order('paid_at', { ascending: false }).limit(1000),
  ]);
  const today = Date.parse(new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10));
  return ((tenants ?? []) as any[]).map((t) => ({
    id: t.id,
    name: t.name,
    slug: t.slug,
    plan: t.plan_name,
    price: Number(t.monthly_price ?? 0) * ((t.billing_period ?? 'monthly') === 'yearly' ? 12 : 1),
    period: t.billing_period ?? 'monthly',
    expires: t.expires_at,
    daysLeft: t.expires_at ? Math.round((Date.parse(t.expires_at) - today) / 86400000) : null,
    trial: !!t.is_trial,
    status: t.status,
    access: tenantAccess(t),
    contactName: t.contact_name,
    contactPhone: t.contact_phone,
    lastReminder: ((rem ?? []) as any[]).find((r) => r.tenant_id === t.id)?.sent_at ?? null,
    lastPayment: ((pays ?? []) as any[]).find((r) => r.tenant_id === t.id)?.paid_at ?? null,
  }));
}

/** Biznes adminlariga Telegram orqali to'lov eslatmasi. */
export async function sendBillingReminderAction(tenantId: string): Promise<{ error?: string; sent?: number }> {
  await requireSuper('billing');
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('id, name, expires_at, is_trial').eq('id', tenantId).single();
  if (!t) return { error: 'Topilmadi' };
  const { data: admins } = await db.from('profiles').select('id').eq('tenant_id', tenantId).eq('role', 'admin').eq('is_active', true);
  const ids = ((admins ?? []) as any[]).map((a) => a.id);
  if (!ids.length) return { error: "Biznesda faol admin yo'q" };
  const { data: links } = await db.from('telegram_users').select('chat_id').in('employee_id', ids).eq('is_active', true);
  const chats = ((links ?? []) as any[]).map((l) => Number(l.chat_id));
  if (!chats.length) return { error: 'Adminlar Telegram botga ulanmagan' };
  const date = t.expires_at ? String(t.expires_at).split('-').reverse().join('.') : '';
  const msg = `🔔 <b>To'lov eslatmasi</b>\n\nMerko ${t.is_trial ? 'sinov muddati' : 'obunasi'} ${date ? `<b>${date}</b> da tugaydi` : 'tugayapti'}. Ishni to'xtatmaslik uchun to'lovni amalga oshiring.\n\nSavollar bo'lsa: ${process.env.SUPPORT_PHONE || '+998979494499'}`;
  const { sendTelegramMessage } = await import('@/lib/telegram/client');
  let sent = 0;
  for (const c of chats) {
    const r = await sendTelegramMessage(c, msg);
    if (r.ok) sent++;
  }
  await db.from('billing_reminders').insert({ tenant_id: tenantId } as any);
  revalidatePath('/superadmin/billing');
  return { sent };
}

export type PromoRow = {
  id: string;
  code: string;
  percent: number;
  bonus_months: number;
  max_uses: number | null;
  used: number;
  expires_at: string | null;
  note: string | null;
  is_active: boolean;
};

export async function listPromoCodesAction(): Promise<PromoRow[]> {
  await requireSuper('billing');
  const { data } = await createAdminClient().from('promo_codes').select('*').order('created_at', { ascending: false });
  return (data ?? []) as PromoRow[];
}

export async function savePromoCodeAction(input: {
  id?: string;
  code: string;
  percent: number;
  bonusMonths: number;
  maxUses: number | null;
  expiresAt: string | null;
  note?: string;
  isActive?: boolean;
}): Promise<{ error?: string }> {
  await requireSuper('billing');
  const code = (input.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3) return { error: 'Kod kamida 3 belgi (lotin harf/raqam)' };
  const row = {
    code,
    percent: Math.max(0, Math.min(100, Math.round(input.percent || 0))),
    bonus_months: Math.max(0, Math.min(24, Math.round(input.bonusMonths || 0))),
    max_uses: input.maxUses && input.maxUses > 0 ? Math.round(input.maxUses) : null,
    expires_at: input.expiresAt || null,
    note: input.note?.trim() || null,
    is_active: input.isActive ?? true,
  };
  if (!row.percent && !row.bonus_months) return { error: 'Chegirma foizi yoki bonus oy kiriting' };
  const db = createAdminClient();
  const q = input.id ? db.from('promo_codes').update(row as any).eq('id', input.id) : db.from('promo_codes').insert(row as any);
  const { error } = await q;
  if (error) return { error: error.message.includes('duplicate') ? 'Bunday kod bor' : error.message };
  revalidatePath('/superadmin/billing');
  return {};
}

export async function deletePromoCodeAction(id: string): Promise<{ error?: string }> {
  await requireSuper('billing');
  const { error } = await createAdminClient().from('promo_codes').delete().eq('id', id);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/billing');
  return {};
}

export async function getPaymentReceiptAction(paymentId: string) {
  await requireSuper('billing');
  const db = createAdminClient();
  const { data: p } = await db.from('tenant_payments').select('*').eq('id', paymentId).maybeSingle();
  if (!p) return null;
  const { data: t } = await db.from('tenants').select('name, slug, plan_name, contact_name, contact_phone').eq('id', (p as any).tenant_id).single();
  return { payment: p as any, tenant: t as any };
}


/** Biznes kartasi: oxirgi 30 kun kunlik savdo va asosiy ko'rsatkichlar. */
export async function getTenantStatsAction(tenantId: string) {
  await requireSuper('tenants');
  const db = createAdminClient();
  const since = new Date(Date.now() - 29 * 86400000);
  since.setUTCHours(0, 0, 0, 0);
  const [{ data: orders }, prods, custs, staff, stores] = await Promise.all([
    db.from('orders').select('total_amount, created_at').eq('tenant_id', tenantId).eq('status', 'completed').gte('created_at', since.toISOString()),
    db.from('products').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId),
    db.from('customers').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).is('deleted_at', null),
    db.from('profiles').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('is_active', true),
    db.from('branches').select('id', { count: 'exact', head: true }).eq('tenant_id', tenantId).eq('is_active', true),
  ]);
  const days: { date: string; total: number; count: number }[] = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10);
    days.push({ date: d, total: 0, count: 0 });
  }
  for (const o of (orders ?? []) as any[]) {
    const d = new Date(Date.parse(o.created_at) + 5 * 3600000).toISOString().slice(0, 10);
    const row = days.find((x) => x.date === d);
    if (row) {
      row.total += Number(o.total_amount);
      row.count += 1;
    }
  }
  return {
    days,
    total30: days.reduce((s, d) => s + d.total, 0),
    orders30: days.reduce((s, d) => s + d.count, 0),
    products: prods.count ?? 0,
    customers: custs.count ?? 0,
    staff: staff.count ?? 0,
    stores: stores.count ?? 0,
  };
}


// =====================================================================
// MERKO MIJOZLARI (bot) va ONLAYN KATALOG NAZORATI
// =====================================================================
export async function getBotStatsAction() {
  await requireSuper('customers');
  const db = createAdminClient();
  const since = new Date(Date.now() - 29 * 86400000);
  since.setUTCHours(0, 0, 0, 0);
  const [{ data: profiles }, { data: links }, { data: tenants }, { data: bonus }, { data: custs }] = await Promise.all([
    db.from('tg_profiles').select('step, lang, gender, created_at').limit(100000),
    db.from('customer_telegram').select('tenant_id, chat_id').limit(100000),
    db.from('tenants').select('id, name').neq('slug', SYSTEM_TENANT_SLUG),
    db.from('customer_bonus_history').select('type, amount, created_at').gte('created_at', since.toISOString()).limit(100000),
    db.from('customers').select('bonus_balance').gt('bonus_balance', 0).limit(100000),
  ]);
  const P = (profiles ?? []) as any[];
  const done = P.filter((p) => p.step === 'done');
  const days: { date: string; n: number }[] = [];
  for (let i = 0; i < 30; i++) days.push({ date: new Date(since.getTime() + i * 86400000).toISOString().slice(0, 10), n: 0 });
  for (const p of done) {
    const d = new Date(Date.parse(p.created_at) + 5 * 3600000).toISOString().slice(0, 10);
    const r = days.find((x) => x.date === d);
    if (r) r.n++;
  }
  const L = (links ?? []) as any[];
  const byTenant = new Map<string, Set<number>>();
  for (const l of L) {
    if (!byTenant.has(l.tenant_id)) byTenant.set(l.tenant_id, new Set());
    byTenant.get(l.tenant_id)!.add(Number(l.chat_id));
  }
  const top = Array.from(byTenant.entries())
    .map(([id, s]) => ({ id, name: ((tenants ?? []) as any[]).find((t) => t.id === id)?.name ?? '—', customers: s.size }))
    .sort((a, b) => b.customers - a.customers)
    .slice(0, 10);
  const B = (bonus ?? []) as any[];
  const earned = B.filter((b) => b.type === 'earn' || b.type === 'cashback').reduce((s, b) => s + Number(b.amount), 0);
  const spent = B.filter((b) => b.type !== 'earn' && b.type !== 'cashback').reduce((s, b) => s + Math.abs(Number(b.amount)), 0);
  const week = Date.now() - 7 * 86400000;
  return {
    registered: done.length,
    inProgress: P.length - done.length,
    newWeek: done.filter((p) => Date.parse(p.created_at) >= week).length,
    linkedChats: new Set(L.map((l) => Number(l.chat_id))).size,
    lang: { uz: done.filter((p) => (p.lang ?? 'uz') === 'uz').length, ru: done.filter((p) => p.lang === 'ru').length },
    gender: { male: done.filter((p) => p.gender === 'erkak').length, female: done.filter((p) => p.gender === 'ayol').length },
    days,
    top,
    bonus: { earned30: earned, spent30: spent, balance: ((custs ?? []) as any[]).reduce((s, c) => s + Number(c.bonus_balance), 0) },
  };
}

export async function listCatalogStoresAction() {
  await requireSuper('customers');
  const db = createAdminClient();
  const [{ data: tenants }, { data: cs }] = await Promise.all([
    db.from('tenants').select('id, name, slug, catalog_banned, status').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false).order('name'),
    db.from('company_settings').select('tenant_id, catalog_public, company_logo_url, store_category'),
  ]);
  return ((tenants ?? []) as any[]).map((t) => {
    const c = ((cs ?? []) as any[]).find((x) => x.tenant_id === t.id) ?? {};
    return {
      id: t.id as string,
      name: t.name as string,
      slug: t.slug as string,
      banned: !!t.catalog_banned,
      ownerOn: c.catalog_public !== false,
      logo: (c.company_logo_url as string) ?? null,
      category: (c.store_category as string) ?? null,
    };
  });
}

export async function setCatalogBannedAction(tenantId: string, banned: boolean): Promise<{ error?: string }> {
  const actor = await requireSuper('customers');
  const { error } = await createAdminClient().from('tenants').update({ catalog_banned: banned } as any).eq('id', tenantId);
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, banned ? "Do'konni katalogdan olib tashladi" : "Do'konni katalogga qaytardi", tenantId);
  revalidatePath('/superadmin/customers');
  return {};
}

export async function searchCatalogProductsAction(q: string) {
  await requireSuper('customers');
  const term = (q ?? '').trim().replace(/[%,()]/g, ' ').slice(0, 60);
  const db = createAdminClient();
  let query = db
    .from('products')
    .select('id, tenant_id, name_i18n, sale_price, online_hidden, moderation_hidden')
    .is('deleted_at', null)
    .eq('is_variant_parent', false)
    .order('created_at', { ascending: false })
    .limit(60);
  if (term) for (const f of tokenOrFilters(term, ['name_i18n->>uz', 'sku', 'barcode'])) query = query.or(f);
  else query = query.eq('moderation_hidden', true);
  const { data } = await query;
  const rows = (data ?? []) as any[];
  const ids = Array.from(new Set(rows.map((r) => r.tenant_id)));
  const [{ data: tn }, covers] = await Promise.all([
    ids.length ? db.from('tenants').select('id, name').in('id', ids) : Promise.resolve({ data: [] as any[] }),
    (async () => {
      const { data: imgs } = rows.length
        ? await db
            .from('product_images')
            .select('product_id, storage_path, path_thumb_small, is_cover, display_order')
            .in('product_id', rows.map((r) => r.id))
            .is('deleted_at', null)
        : { data: [] as any[] };
      const { getR2PublicUrl } = await import('@/lib/utils/r2-client');
      const m = new Map<string, string>();
      for (const i of ((imgs ?? []) as any[]).sort((a, b) => Number(b.is_cover) - Number(a.is_cover) || a.display_order - b.display_order))
        if (!m.has(i.product_id)) m.set(i.product_id, getR2PublicUrl(i.path_thumb_small || i.storage_path));
      return m;
    })(),
  ]);
  return rows.map((r) => ({
    id: r.id as string,
    name: (r.name_i18n?.uz as string) ?? '—',
    price: Number(r.sale_price),
    store: ((tn ?? []) as any[]).find((t) => t.id === r.tenant_id)?.name ?? '',
    tenantId: r.tenant_id as string,
    image: covers.get(r.id) ?? null,
    hidden: !!r.moderation_hidden,
  }));
}

export async function setProductModerationAction(productId: string, hidden: boolean): Promise<{ error?: string }> {
  const actor = await requireSuper('customers');
  const db = createAdminClient();
  const { data: p, error } = await db.from('products').update({ moderation_hidden: hidden } as any).eq('id', productId).select('tenant_id, name_i18n').maybeSingle();
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(
    actor,
    hidden ? 'Mahsulotni katalogdan yashirdi' : 'Mahsulotni katalogga qaytardi',
    (p as any)?.tenant_id,
    (p as any)?.name_i18n?.uz
  );
  return {};
}


// =====================================================================
// MARKETING: taklif dasturi, ommaviy xabar, lidlar voronkasi
// =====================================================================
async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const { data } = await createAdminClient().from('platform_settings').select('value').eq('key', key).maybeSingle();
  return ((data as any)?.value as T) ?? fallback;
}

function addMonths(iso: string | null, n: number) {
  const base = iso && new Date(iso) > new Date() ? new Date(iso) : new Date();
  base.setMonth(base.getMonth() + n);
  return base.toISOString().slice(0, 10);
}

/** Taklif qilingan biznes birinchi marta to'laganda — ikkalasiga bonus oy. */
async function rewardReferral(tenantId: string) {
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('id, name, referred_by, referral_rewarded, expires_at').eq('id', tenantId).single();
  if (!t || !(t as any).referred_by || (t as any).referral_rewarded) return;
  const months = Number(await getSetting<number>('referral_bonus_months', 1)) || 0;
  if (months <= 0) return;
  const { data: r } = await db.from('tenants').select('id, name, expires_at').eq('id', (t as any).referred_by).single();
  if (!r) return;
  await db.from('tenants').update({ expires_at: addMonths((t as any).expires_at, months), referral_rewarded: true } as any).eq('id', tenantId);
  await db.from('tenants').update({ expires_at: addMonths((r as any).expires_at, months) } as any).eq('id', (r as any).id);
  clearTenantCache();
  const { notifyAdmins } = await import('@/lib/telegram/notify');
  await notifyAdmins(`🎁 <b>Taklif bonusi!</b>\n«${(t as any).name}» sizning taklifingiz bilan Merko'ga qo'shildi. Obunangizga <b>${months} oy</b> bepul qo'shildi.`, {
    tenantId: (r as any).id,
    relatedType: 'subscription',
  } as any).catch(() => null);
}

export async function getMarketingAction() {
  await requireSuper('marketing');
  const db = createAdminClient();
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const [{ data: tenants }, { data: leads }, { data: pays }, { data: casts }, bonus] = await Promise.all([
    db.from('tenants').select('id, name, slug, plan_name, is_trial, status, expires_at, referred_by, referral_rewarded, created_at').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false),
    db.from('leads').select('status, source, created_at').gte('created_at', since),
    db.from('tenant_payments').select('tenant_id'),
    db.from('broadcasts').select('*').order('created_at', { ascending: false }).limit(20),
    getSetting<number>('referral_bonus_months', 1),
  ]);
  const T = (tenants ?? []) as any[];
  const paid = new Set(((pays ?? []) as any[]).map((p) => p.tenant_id));
  const L = (leads ?? []) as any[];
  const T90 = T.filter((t) => t.created_at >= since);
  const funnel = [
    { key: 'leads', label: 'Arizalar', n: L.length },
    { key: 'contacted', label: "Bog'lanildi", n: L.filter((l) => l.status !== 'new').length },
    { key: 'won', label: 'Hisob ochildi', n: Math.max(L.filter((l) => l.status === 'won').length, T90.length) },
    { key: 'paid', label: "Pullik bo'ldi", n: T90.filter((t) => paid.has(t.id)).length },
  ];
  const sources = Object.entries(
    L.reduce((m: Record<string, number>, l) => ((m[l.source || 'boshqa'] = (m[l.source || 'boshqa'] ?? 0) + 1), m), {})
  ).sort((a, b) => (b[1] as number) - (a[1] as number));
  const referrals = T.filter((t) => t.referred_by).map((t) => ({
    id: t.id as string,
    name: t.name as string,
    referrer: T.find((x) => x.id === t.referred_by)?.name ?? '—',
    referrerId: t.referred_by as string,
    rewarded: !!t.referral_rewarded,
    paid: paid.has(t.id),
    created_at: t.created_at as string,
  }));
  return {
    funnel,
    lost: L.filter((l) => l.status === 'lost').length,
    sources: sources as [string, number][],
    referrals,
    bonusMonths: Number(bonus) || 0,
    tenants: T.map((t) => ({ id: t.id as string, name: t.name as string, slug: t.slug as string, plan: t.plan_name as string })),
    broadcasts: (casts ?? []) as { id: string; text: string; audience: string; recipients: number; sent: number; created_at: string }[],
    audienceCounts: {
      all: T.filter((t) => t.status === 'active').length,
      paid: T.filter((t) => t.status === 'active' && !t.is_trial).length,
      trial: T.filter((t) => t.status === 'active' && t.is_trial).length,
      expiring: T.filter((t) => t.status === 'active' && t.expires_at && (Date.parse(t.expires_at) - Date.now()) / 86400000 <= 10).length,
    },
  };
}

export async function setReferralBonusAction(months: number): Promise<{ error?: string }> {
  await requireSuper('marketing');
  const v = Math.max(0, Math.min(12, Math.round(months || 0)));
  const { error } = await createAdminClient().from('platform_settings').upsert({ key: 'referral_bonus_months', value: v as any, updated_at: new Date().toISOString() } as any);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/marketing');
  return {};
}

export async function setReferrerAction(tenantId: string, referrerId: string | null): Promise<{ error?: string }> {
  const actor = await requireSuper('marketing');
  if (referrerId === tenantId) return { error: "O'zini o'zi taklif qila olmaydi" };
  const { error } = await createAdminClient().from('tenants').update({ referred_by: referrerId } as any).eq('id', tenantId);
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, 'Taklif qiluvchini belgiladi', tenantId);
  revalidatePath('/superadmin/marketing');
  return {};
}

/** Biznes adminlariga Telegram orqali ommaviy xabar. */
export async function sendBroadcastAction(input: { text: string; audience: 'all' | 'paid' | 'trial' | 'expiring' | 'selected'; tenantIds?: string[] }): Promise<{ error?: string; sent?: number; recipients?: number }> {
  const actor = await requireSuper('marketing');
  const text = (input.text ?? '').trim().slice(0, 3500);
  if (text.length < 5) return { error: 'Xabar juda qisqa' };
  const db = createAdminClient();
  const { data: tenants } = await db.from('tenants').select('id, is_trial, status, expires_at').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false).eq('status', 'active');
  let ids = ((tenants ?? []) as any[])
    .filter((t) =>
      input.audience === 'paid'
        ? !t.is_trial
        : input.audience === 'trial'
          ? t.is_trial
          : input.audience === 'expiring'
            ? t.expires_at && (Date.parse(t.expires_at) - Date.now()) / 86400000 <= 10
            : true
    )
    .map((t) => t.id as string);
  if (input.audience === 'selected') ids = ids.filter((id) => (input.tenantIds ?? []).includes(id));
  if (!ids.length) return { error: 'Qabul qiluvchi yo\'q' };
  const { data: admins } = await db.from('profiles').select('id').in('tenant_id', ids).eq('role', 'admin').eq('is_active', true);
  const adminIds = ((admins ?? []) as any[]).map((a) => a.id);
  const { data: links } = adminIds.length ? await db.from('telegram_users').select('chat_id').in('employee_id', adminIds).eq('is_active', true) : { data: [] as any[] };
  const chats = Array.from(new Set(((links ?? []) as any[]).map((l) => Number(l.chat_id))));
  const { sendTelegramMessage } = await import('@/lib/telegram/client');
  let sent = 0;
  for (const c of chats) {
    const r = await sendTelegramMessage(c, `📢 <b>Merko</b>\n\n${text.replace(/[<>&]/g, (ch) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[ch]!)}`);
    if (r.ok) sent++;
    await new Promise((res) => setTimeout(res, 60));
  }
  await db.from('broadcasts').insert({ text, audience: input.audience, recipients: chats.length, sent, created_by: actor.fullName ?? null } as any);
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, 'Ommaviy xabar yubordi', null, `${sent}/${chats.length} · ${input.audience}`);
  revalidatePath('/superadmin/marketing');
  return { sent, recipients: chats.length };
}


/** Biznes ma'lumotlarini to'liq tozalash (sozlamalar, tuzilma, adminlar va obuna qoladi). */
export async function resetTenantDataAction(tenantId: string, confirmSlug: string): Promise<{ error?: string; staffRemoved?: number }> {
  const actor = await requireSuper('tenants');
  if (actor.superPerms != null) return { error: 'Faqat asosiy admin' };
  const db = createAdminClient();
  const { data: t } = await db.from('tenants').select('id, slug, name').eq('id', tenantId).maybeSingle();
  if (!t) return { error: 'Topilmadi' };
  if ((confirmSlug ?? '').trim().toLowerCase() !== (t as any).slug) return { error: 'Tasdiqlash uchun manzilni aniq yozing' };
  const { data, error } = await db.rpc('reset_tenant_data' as any, { p_tenant: tenantId } as any);
  if (error) return { error: error.message };
  clearTenantCache();
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, "Biznes ma'lumotlarini tozaladi", tenantId, (t as any).name);
  revalidatePath(`/superadmin/${tenantId}`);
  return { staffRemoved: Array.isArray(data) ? data.length : 0 };
}

// =====================================================================
// 🛍 XARIDORLAR: barcha bizneslarning mijozlari (bitta ro'yxatda)
// =====================================================================
export type ShopperRow = {
  id: string; // ochish uchun: birinchi qo'shilgan yozuv
  full_name: string; // yagona ism: botdagi ism, bo'lmasa birinchi do'kon yozgan ism
  phone: string | null;
  tenant_id: string;
  tenant_name: string;
  stores_list: { id: string; name: string }[]; // shu odam mijoz bo'lgan do'konlar
  created_at: string;
  bonus_balance: number;
  total_debt: number;
  gender: string | null;
  bot: boolean;
  orders: number;
  spent: number;
  last_at: string | null;
  stores: number;
};

const tailOf9 = (p: string | null | undefined) => String(p ?? '').replace(/\D/g, '').slice(-9);

/** PostgREST 1000 qator chegarasini aylanib, hammasini sahifalab o'qiydi */
async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null }>, cap = 200000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < cap; from += 1000) {
    const { data } = await build(from, from + 999);
    const chunk = data ?? [];
    out.push(...chunk);
    if (chunk.length < 1000) break;
  }
  return out;
}

export async function listShoppersAction(input: { q?: string; tenantId?: string; bot?: 'all' | 'linked' | 'unlinked'; page?: number }): Promise<{
  rows: ShopperRow[];
  total: number;
  stats: { customers: number; people: number; linked: number; botUsers: number; new7: number };
  tenants: { id: string; name: string }[];
}> {
  await requireSuper('customers');
  const db = createAdminClient();
  const page = Math.max(0, Number(input.page ?? 0));
  const PER = 50;
  const since7 = new Date(Date.now() - 7 * 86400000).toISOString();

  const [{ data: tenants }, all, links, bots] = await Promise.all([
    db.from('tenants').select('id, name').neq('slug', SYSTEM_TENANT_SLUG).eq('is_demo', false).order('name'),
    fetchAll<any>((f, t) => db.from('customers').select('id, full_name, phone, tenant_id, created_at, bonus_balance, total_debt, gender').is('deleted_at', null).order('created_at', { ascending: true }).range(f, t)),
    fetchAll<any>((f, t) => db.from('customer_telegram').select('customer_id').range(f, t)),
    fetchAll<any>((f, t) => db.from('tg_profiles').select('phone, full_name, step').range(f, t)),
  ]);
  const tName = new Map(((tenants ?? []) as any[]).map((t) => [t.id, t.name]));
  const linked = new Set(links.map((l) => l.customer_id));
  const botName = new Map<string, string>();
  let botUsers = 0;
  for (const b of bots) {
    if (b.step !== 'done') continue;
    botUsers++;
    const t = tailOf9(b.phone);
    if (t.length >= 9 && b.full_name) botName.set(t, String(b.full_name));
  }

  // Bir xil raqam = bitta odam
  type G = { key: string; tail: string; members: any[] };
  const groups = new Map<string, G>();
  for (const c of all) {
    const t = tailOf9(c.phone);
    const key = t.length >= 9 ? t : `id:${c.id}`;
    let g = groups.get(key);
    if (!g) groups.set(key, (g = { key, tail: t.length >= 9 ? t : '', members: [] }));
    g.members.push(c); // created_at bo'yicha o'sib boradi
  }
  const nameOf = (g: G) => (g.tail && botName.get(g.tail)) || g.members[0].full_name || '—';
  const isBot = (g: G) => g.members.some((m) => linked.has(m.id)) || (!!g.tail && botName.has(g.tail));
  const lastAdded = (g: G) => g.members[g.members.length - 1].created_at as string;

  const q = String(input.q ?? '').trim().toLowerCase().slice(0, 60);
  const digits = q.replace(/\D/g, '');
  let list = Array.from(groups.values());
  if (q) {
    list = list.filter((g) =>
      digits.length >= 4
        ? g.members.some((m) => String(m.phone ?? '').replace(/\D/g, '').includes(digits.slice(-9)))
        : nameOf(g).toLowerCase().includes(q) || g.members.some((m) => String(m.full_name ?? '').toLowerCase().includes(q)),
    );
  }
  if (input.tenantId) list = list.filter((g) => g.members.some((m) => m.tenant_id === input.tenantId));
  if (input.bot === 'linked') list = list.filter(isBot);
  if (input.bot === 'unlinked') list = list.filter((g) => !isBot(g));
  list.sort((a, b) => (lastAdded(a) < lastAdded(b) ? 1 : lastAdded(a) > lastAdded(b) ? -1 : 0));
  const slice = list.slice(page * PER, page * PER + PER);

  const ids = slice.flatMap((g) => g.members.map((m) => m.id));
  const { data: ords } = ids.length
    ? await db.from('orders').select('customer_id, total_amount, created_at').in('customer_id', ids).eq('status', 'completed').limit(20000)
    : { data: [] as any[] };
  const agg = new Map<string, { n: number; s: number; last: string | null }>();
  for (const o of (ords ?? []) as any[]) {
    const a = agg.get(o.customer_id) ?? { n: 0, s: 0, last: null };
    a.n++;
    a.s += Number(o.total_amount || 0);
    if (!a.last || o.created_at > a.last) a.last = o.created_at;
    agg.set(o.customer_id, a);
  }

  const rows: ShopperRow[] = slice.map((g) => {
    const first = g.members[0];
    const seen = new Set<string>();
    const stores_list = g.members
      .filter((m) => (seen.has(m.tenant_id) ? false : (seen.add(m.tenant_id), true)))
      .map((m) => ({ id: m.tenant_id, name: tName.get(m.tenant_id) ?? '—' }));
    let n = 0, s = 0, last: string | null = null;
    for (const m of g.members) {
      const a = agg.get(m.id);
      if (!a) continue;
      n += a.n;
      s += a.s;
      if (a.last && (!last || a.last > last)) last = a.last;
    }
    return {
      id: first.id,
      full_name: nameOf(g),
      phone: first.phone,
      tenant_id: first.tenant_id,
      tenant_name: stores_list[0]?.name ?? '—',
      stores_list,
      created_at: first.created_at,
      bonus_balance: g.members.reduce((x, m) => x + Number(m.bonus_balance || 0), 0),
      total_debt: g.members.reduce((x, m) => x + Number(m.total_debt || 0), 0),
      gender: first.gender,
      bot: isBot(g),
      orders: n,
      spent: s,
      last_at: last,
      stores: stores_list.length,
    };
  });

  const allGroups = Array.from(groups.values());
  return {
    rows,
    total: list.length,
    stats: {
      customers: all.length,
      people: allGroups.length,
      linked: allGroups.filter(isBot).length,
      botUsers,
      new7: allGroups.filter((g) => g.members[0].created_at >= since7).length,
    },
    tenants: ((tenants ?? []) as any[]).map((t) => ({ id: t.id, name: t.name })),
  };
}

/** Bitta xaridor: ma'lumoti, bot profili, shu raqam boshqa qaysi do'konlarda mijoz, oxirgi xaridlar */
export async function getShopperAction(id: string) {
  await requireSuper('customers');
  const db = createAdminClient();
  const { data: c } = await db.from('customers').select('*').eq('id', id).maybeSingle();
  if (!c) throw new Error('Topilmadi');
  const tail = String((c as any).phone ?? '').replace(/\D/g, '').slice(-9);
  const [{ data: same }, { data: tg }, { data: ords }, { data: tn }] = await Promise.all([
    tail.length >= 7 ? db.from('customers').select('id, tenant_id, full_name, created_at, bonus_balance').like('phone', `%${tail}`).is('deleted_at', null) : Promise.resolve({ data: [] as any[] }),
    tail.length >= 7 ? db.from('tg_profiles').select('chat_id, full_name, gender, birth_date, username, step, lang, created_at').like('phone', `%${tail}`).limit(1) : Promise.resolve({ data: [] as any[] }),
    db.from('orders').select('order_number, total_amount, created_at, channel, tenant_id').eq('customer_id', id).eq('status', 'completed').order('created_at', { ascending: false }).limit(10),
    db.from('tenants').select('id, name'),
  ]);
  const name = new Map(((tn ?? []) as any[]).map((t) => [t.id, t.name]));
  const botP = ((tg ?? []) as any[])[0];
  const firstRec = ((same ?? []) as any[]).slice().sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)))[0];
  const display = (botP?.step === 'done' && botP?.full_name) || firstRec?.full_name || (c as any).full_name;
  return {
    customer: { ...(c as any), full_name: display, tenant_name: name.get((c as any).tenant_id) ?? '—' },
    stores: ((same ?? []) as any[]).map((s) => ({ ...s, tenant_name: name.get(s.tenant_id) ?? '—' })),
    bot: ((tg ?? []) as any[])[0] ?? null,
    orders: (ords ?? []) as any[],
  };
}
