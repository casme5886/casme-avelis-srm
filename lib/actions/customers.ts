'use server';

import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { sanitizeSearchTerm } from '@/lib/utils';

const phoneRegex = /^\+?[0-9]{9,15}$/;

// =====================================================================
// ZOD SXEMALARI
// =====================================================================

const listCustomersSchema = z.object({
  searchTerm: z.string().optional(),
  source: z.enum(['casme', 'avelis', 'offline', 'boshqa']).optional(),
  tierId: z.string().uuid().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
  sortBy: z.enum(['name', 'debt', 'bonus']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

const createCustomerSchema = z.object({
  fullName: z.string().min(2, 'ism kamida 2 belgi bo\'lishi kerak'),
  phone: z.string().regex(phoneRegex, 'telefon raqami noto\'g\'ri formatda'),
  address: z.string().optional(),
  // ✅ 'online' qo'shildi — POS'dan yangi mijoz yaratishda "Internet"
  // manbasini belgilash uchun. Mavjud qiymatlar ('casme','avelis',
  // 'offline','boshqa') o'zgarishsiz qoldi.
  source: z.enum(['casme', 'avelis', 'offline', 'online', 'boshqa']).optional(),
  // ✅ YANGI: ixtiyoriy, faqat POS'dan mijoz yaratishda ishlatiladi.
  gender: z.enum(['erkak', 'ayol']).optional(),
  birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  extraPhones: z.array(z.string().regex(phoneRegex, 'qo\'shimcha raqam noto\'g\'ri')).max(5).optional(),
});

const updateCustomerSchema = z.object({
  customerId: z.string().uuid(),
  fullName: z.string().min(2).optional(),
  phone: z.string().regex(phoneRegex).optional(),
  address: z.string().optional(),
  tierId: z.string().uuid().nullable().optional(),
});

// =====================================================================
// O'QISH — PAGINATION + FILTER + SEARCH
// RISK: 🟢 Past — RLS "customers_select" barcha authenticated'ga ochiq.
// =====================================================================

export async function listCustomersAction(input: z.input<typeof listCustomersSchema> = {}) {
  await requireAuth();

  const parsed = listCustomersSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const sortColumn = d.sortBy === 'debt' ? 'total_debt' : d.sortBy === 'bonus' ? 'bonus_balance' : d.sortBy === 'name' ? 'full_name' : 'created_at';
  let query = supabase
    .from('customers')
    .select('*, loyalty_tiers(name)', { count: 'exact' })
    .is('deleted_at', null)
    .order(sortColumn, { ascending: d.sortBy ? d.sortDir !== 'desc' : false });

  if (d.searchTerm) {
    const safe = sanitizeSearchTerm(d.searchTerm);
    query = query.or(`full_name.ilike.%${safe}%,phone.ilike.%${safe}%`);
  }
  if (d.source) query = query.eq('source', d.source);
  if (d.tierId) query = query.eq('tier_id', d.tierId);

  const from = (d.page - 1) * d.pageSize;
  const to = from + d.pageSize - 1;
  query = query.range(from, to);

  const { data, error, count } = await query;
  if (error) throw new Error(error.message);

  return {
    data,
    pagination: {
      page: d.page,
      pageSize: d.pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / d.pageSize),
    },
  };
}

export async function getCustomerByIdAction(customerId: string) {
  await requireAuth();

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('customers')
    .select('*, loyalty_tiers(name, bonus_multiplier, cashback_percent)')
    .eq('id', customerId)
    .single();

  if (error) throw new Error('Mijoz topilmadi');
  return data;
}

export async function listLoyaltyTiersAction() {
  await requireAuth();
  const supabase = await createClient();

  const { data, error } = await supabase.from('loyalty_tiers').select('id, name').order('min_spend');
  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// YOZISH
// RISK: 🟢 Past — RLS "customers_write"/"customers_update":
// admin, menejer, kassir, operator.
// =====================================================================

export async function createCustomerAction(input: z.input<typeof createCustomerSchema>) {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsed = createCustomerSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const data = parsed.data;

  const supabase = await createClient();

  const { data: existing } = await supabase
    .from('customers')
    .select('id, full_name')
    .eq('phone', data.phone)
    .is('deleted_at', null)
    .maybeSingle();

  if (existing) {
    return {
      warning: `Bu telefon raqami bilan mijoz allaqachon mavjud: ${existing.full_name}`,
      existingCustomerId: existing.id,
      customer: null,
    };
  }

  const { data: customer, error } = await supabase
    .from('customers')
    .insert({
      full_name: data.fullName,
      phone: data.phone,
      address: data.address ?? null,
      source: data.source ?? null,
      gender: data.gender ?? null,
      ...(data.birthDate ? { birth_date: data.birthDate } : {}),
      ...(data.extraPhones?.length ? { extra_phones: data.extraPhones } : {}),
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'customers',
    record_id: customer.id,
    action: 'insert',
    new_data: { full_name: data.fullName, phone: data.phone, source: data.source ?? null },
    user_id: user.id,
  });

  revalidatePath('/customers');
  return { warning: null, existingCustomerId: null, customer };
}

export async function updateCustomerAction(input: z.input<typeof updateCustomerSchema>) {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsed = updateCustomerSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { customerId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.fullName !== undefined) updatePayload.full_name = rest.fullName;
  if (rest.phone !== undefined) updatePayload.phone = rest.phone;
  if (rest.address !== undefined) updatePayload.address = rest.address;
  if (rest.tierId !== undefined) updatePayload.tier_id = rest.tierId;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('customers')
    .update(updatePayload)
    .eq('id', customerId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'customers',
    record_id: customerId,
    action: 'update',
    new_data: { changed_fields: Object.keys(updatePayload) },
    user_id: user.id,
  });

  revalidatePath('/customers');
  revalidatePath(`/customers/${customerId}`);
  return data;
}

/**
 * SOFT DELETE (arxivlash) — 011-patchdan keyin DB darajasida hard
 * DELETE umuman taqiqlangan (RLS'da policy yo'q). FAQAT admin/menejer
 * arxivlashi mumkin — oddiy tahrirlash (kassir/operator) huquqidan
 * TORROQ, chunki mijozni butunlay yashirish jiddiyroq amal.
 *
 * ⚠️ App-darajasidagi cheklov: RLS "customers_update" barcha 4 rolga
 * UPDATE ruxsat beradi (column-darajasida emas, qator-darajasida),
 * ya'ni nazariy jihatdan kassir/operator ham to'g'ridan-to'g'ri
 * `deleted_at`ni o'zgartira oladi RLS orqali. Bu action FAQAT
 * requireRole(['admin','menejer']) bilan cheklaydi — ilova darajasidagi
 * qo'shimcha qatlam. To'liq DB-darajasidagi yechim uchun column-level
 * GRANT yoki trigger kerak bo'lardi (hozircha ortiqcha murakkablik
 * deb topilib qo'shilmadi).
 */
export async function deleteCustomerAction(customerId: string) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from('customers')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', customerId);

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'customers',
    record_id: customerId,
    action: 'archive',
    new_data: null,
    user_id: user.id,
  });

  revalidatePath('/customers');
}

export async function restoreCustomerAction(customerId: string) {
  const user = await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from('customers')
    .update({ deleted_at: null })
    .eq('id', customerId);

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'customers',
    record_id: customerId,
    action: 'restore',
    new_data: null,
    user_id: user.id,
  });

  revalidatePath('/customers');
}

// =====================================================================
// QARZ / BONUS TARIXI
// =====================================================================

export async function getCustomerDebtHistoryAction(customerId: string) {
  await requireAuth();

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('debts')
    .select('*, orders(order_number, channel, created_at)')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

export async function getCustomerDebtReconciliationAction(customerId: string) {
  await requireRole(['admin', 'menejer']);

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_customer_debt_check')
    .select('*')
    .eq('customer_id', customerId)
    .single();

  if (error) throw new Error(error.message);
  return data;
}

export async function getCustomerBonusHistoryAction(customerId: string) {
  await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsed = z.string().uuid().safeParse(customerId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('customer_bonus_history')
    .select('*, orders(order_number, channel)')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

/**
 * pay_customer_debt() RPC (008_api_foundation_patches.sql) uchun
 * Server Action ulanmasi.
 */
const payDebtSchema = z.object({
  customerId: z.string().uuid(),
  amount: z.number().positive(),
  paymentType: z.string().min(1, 'to\'lov turi tanlanishi shart'),
  debtId: z.string().uuid().optional(),
});

export async function payCustomerDebtAction(input: z.input<typeof payDebtSchema>) {
  const user = await requireRole(['admin', 'menejer', 'kassir', 'operator']);

  const parsed = payDebtSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase.rpc('pay_customer_debt', {
    p_customer_id: parsed.data.customerId,
    p_amount: parsed.data.amount,
    p_payment_type: parsed.data.paymentType,
    p_processed_by: user.id,
    p_debt_id: parsed.data.debtId ?? null,
  });

  if (error) throw new Error(error.message);

  revalidatePath(`/customers/${parsed.data.customerId}`);
  return data[0];
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat o'qish) — bir nechta mijoz uchun jami
// xarid summasi, buyurtmalar soni va oxirgi xarid sanasini bir yo'la
// olish (Mijozlar ro'yxati uchun).
// =====================================================================
export async function getCustomerPurchaseStatsAction(customerIds: string[]) {
  await requireAuth();
  if (customerIds.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('orders')
    .select('customer_id, total_amount, created_at')
    .in('customer_id', customerIds)
    .eq('status', 'completed');

  if (error) throw new Error(error.message);

  const stats: Record<string, { totalSpent: number; orderCount: number; lastPurchaseAt: string | null }> = {};
  (data ?? []).forEach((row) => {
    if (!row.customer_id) return;
    const current = stats[row.customer_id] ?? { totalSpent: 0, orderCount: 0, lastPurchaseAt: null };
    current.totalSpent += Number(row.total_amount);
    current.orderCount += 1;
    if (!current.lastPurchaseAt || row.created_at > current.lastPurchaseAt) {
      current.lastPurchaseAt = row.created_at;
    }
    stats[row.customer_id] = current;
  });

  return stats;
}
