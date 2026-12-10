'use server';

import { tokenOrFilters } from '@/lib/search';
import { stripPhone } from '@/lib/phone';
import { formatZodError } from '@/lib/utils/zod-error';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { requireRole, requireAuth } from '@/lib/auth/require-role';
import { revalidatePath } from 'next/cache';
import { sanitizeSearchTerm } from '@/lib/utils';

// =====================================================================
// ZOD SXEMALARI
// =====================================================================

const listSuppliersSchema = z.object({
  searchTerm: z.string().optional(),
  page: z.number().int().positive().default(1),
  pageSize: z.number().int().positive().max(100).default(20),
  includeArchived: z.boolean().optional(),
  sortBy: z.enum(['name', 'debt']).optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
});

const createSupplierSchema = z.object({
  name: z.string().min(2, 'nom kamida 2 belgi bo\'lishi kerak'),
  phone: z.string().optional(),
  address: z.string().optional(),
});

const updateSupplierSchema = z.object({
  supplierId: z.string().uuid(),
  name: z.string().min(2).optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
});

// =====================================================================
// O'QISH
// RISK: 🟢 Past. RLS "suppliers_select": admin, omborchi, menejer
// (kassir/operator YO'Q — ta'minot ma'lumoti ularga tegishli emas).
// =====================================================================

export async function listSuppliersAction(input: z.input<typeof listSuppliersSchema> = {}) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const parsed = listSuppliersSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  let query = supabase
    .from('suppliers')
    .select('*', { count: 'exact' });

  // ✅ YANGI: arxivlanganlarni ko'rish (ixtiyoriy) va saralash —
  // standart xatti-harakat (faqat faol, nom bo'yicha) o'zgarmagan.
  if (!d.includeArchived) {
    query = query.is('deleted_at', null);
  } else {
    query = query.not('deleted_at', 'is', null);
  }
  query = query.order(d.sortBy === 'debt' ? 'total_debt' : 'name', {
    ascending: d.sortDir !== 'desc',
  });

  if (d.searchTerm) {
    for (const f of tokenOrFilters(sanitizeSearchTerm(d.searchTerm), ['name', 'phone'])) query = query.or(f);
  }

  const from = (d.page - 1) * d.pageSize;
  query = query.range(from, from + d.pageSize - 1);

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

export async function getSupplierByIdAction(supplierId: string) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const parsed = z.string().uuid().safeParse(supplierId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('suppliers')
    .select('*')
    .eq('id', supplierId)
    .single();

  if (error) throw new Error('Yetkazib beruvchi topilmadi');
  return data;
}

/** RISK: 🟢 Past — FAQAT O'QISH. `v_supplier_performance` view'i
 * (005-modul) — on-time %, o'rtacha yetkazish muddati. */
export async function getSupplierPerformanceAction(supplierId: string) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('v_supplier_performance')
    .select('*')
    .eq('supplier_id', supplierId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data;
}

export async function getSupplierPurchaseOrdersAction(supplierId: string) {
  await requireRole(['admin', 'omborchi', 'menejer']);

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('purchase_orders')
    .select('*, purchase_order_items(count)')
    .eq('supplier_id', supplierId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data;
}

// =====================================================================
// YOZISH
// RISK: 🟢 Past. RLS "suppliers_write"/"suppliers_update": admin, omborchi.
// =====================================================================

export async function createSupplierAction(input: z.input<typeof createSupplierSchema>) {
  const user = await requireRole(['admin', 'omborchi']);

  const parsed = createSupplierSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const d = parsed.data;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('suppliers')
    .insert({ name: d.name, phone: d.phone ? stripPhone(d.phone) : null, address: d.address ?? null })
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'suppliers',
    record_id: data.id,
    action: 'insert',
    new_data: { name: d.name },
    user_id: user.id,
  });

  revalidatePath('/suppliers');
  return data;
}

export async function updateSupplierAction(input: z.input<typeof updateSupplierSchema>) {
  const user = await requireRole(['admin', 'omborchi']);

  const parsed = updateSupplierSchema.safeParse(input);
  if (!parsed.success) throw formatZodError(parsed.error);
  const { supplierId, ...rest } = parsed.data;

  const updatePayload: Record<string, unknown> = {};
  if (rest.name !== undefined) updatePayload.name = rest.name;
  if (rest.phone !== undefined) updatePayload.phone = rest.phone ? stripPhone(rest.phone) : rest.phone;
  if (rest.address !== undefined) updatePayload.address = rest.address;

  const supabase = await createClient();

  const { data, error } = await supabase
    .from('suppliers')
    .update(updatePayload)
    .eq('id', supplierId)
    .select()
    .single();

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'suppliers',
    record_id: supplierId,
    action: 'update',
    new_data: { changed_fields: Object.keys(updatePayload) },
    user_id: user.id,
  });

  revalidatePath('/suppliers');
  revalidatePath(`/suppliers/${supplierId}`);
  return data;
}

/**
 * SOFT DELETE — RLS'da "suppliers_delete" policy UMUMAN yo'q (007-modul),
 * demak hard DELETE allaqachon DB darajasida bloklangan (products/
 * customers'dagi kabi alohida patch kerak emas edi — bu jadval boshidan
 * to'g'ri loyihalangan edi).
 */
export async function archiveSupplierAction(supplierId: string) {
  const user = await requireRole(['admin', 'omborchi']);

  const parsed = z.string().uuid().safeParse(supplierId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase
    .from('suppliers')
    .update({ deleted_at: new Date().toISOString() })
    .eq('id', supplierId);

  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'suppliers',
    record_id: supplierId,
    action: 'archive',
    new_data: null,
    user_id: user.id,
  });

  revalidatePath('/suppliers');
}

// =====================================================================
// ✅ YANGI QO'SHILDI (faqat qo'shimcha, mavjudlarga tegilmagan)
// =====================================================================

export async function restoreSupplierAction(supplierId: string) {
  const user = await requireRole(['admin', 'omborchi']);

  const parsed = z.string().uuid().safeParse(supplierId);
  if (!parsed.success) throw formatZodError(parsed.error);

  const supabase = await createClient();

  const { error } = await supabase.from('suppliers').update({ deleted_at: null }).eq('id', supplierId);
  if (error) throw new Error(error.message);

  await supabase.from('audit_logs').insert({
    table_name: 'suppliers',
    record_id: supplierId,
    action: 'restore',
    new_data: null,
    user_id: user.id,
  });

  revalidatePath('/suppliers');
}

/** Har bir yetkazib beruvchi uchun ta'minlaydigan mahsulotlar soni (product.primary_supplier_id). */
export async function getSupplierProductCountsAction(supplierIds: string[]) {
  await requireRole(['admin', 'omborchi', 'menejer']);
  if (supplierIds.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('products')
    .select('primary_supplier_id')
    .in('primary_supplier_id', supplierIds)
    .is('deleted_at', null);

  if (error) throw new Error(error.message);

  const counts: Record<string, number> = {};
  (data ?? []).forEach((row) => {
    if (row.primary_supplier_id) counts[row.primary_supplier_id] = (counts[row.primary_supplier_id] ?? 0) + 1;
  });
  return counts;
}

/** Bir nechta yetkazib beruvchi uchun yetkazib berish samaradorligini bir yo'la olish (v_supplier_performance). */
export async function getSupplierPerformanceMapAction(supplierIds: string[]) {
  await requireRole(['admin', 'omborchi', 'menejer']);
  if (supplierIds.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('v_supplier_performance')
    .select('supplier_id, on_time_percent, avg_lead_time_days, total_received_orders')
    .in('supplier_id', supplierIds);

  if (error) throw new Error(error.message);

  const result: Record<string, { onTimePercent: number | null; avgLeadTimeDays: number | null; totalOrders: number }> =
    {};
  (data ?? []).forEach((row: any) => {
    result[row.supplier_id] = {
      onTimePercent: row.on_time_percent !== null ? Number(row.on_time_percent) : null,
      avgLeadTimeDays: row.avg_lead_time_days !== null ? Number(row.avg_lead_time_days) : null,
      totalOrders: Number(row.total_received_orders ?? 0),
    };
  });
  return result;
}
