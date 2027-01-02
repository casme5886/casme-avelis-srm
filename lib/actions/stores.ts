'use server';

import { z } from 'zod';
import { stripPhone } from '@/lib/phone';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { requireGlobalAdmin } from '@/lib/auth/require-role';

// =====================================================================
// DO'KONLAR (filiallar) — tarif bo'yicha cheklangan.
// Har mijoz kamida 1 ta do'kon bilan ishlaydi; qo'shimcha do'kon uchun
// alohida to'lov olinadi (company_settings.max_stores).
// Xatolar `throw` emas, `{ error }` bilan qaytadi (production'da matn yashirilmasin).
// =====================================================================

export type StoreRow = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  is_active: boolean;
  online_orders: boolean;
  tills: number;
};

export type StoresOverview = {
  stores: StoreRow[];
  planName: string;
  maxStores: number;
};

export async function getStoresOverviewAction(): Promise<StoresOverview> {
  await requireGlobalAdmin();
  const supabase = await createClient();
  const [branches, tills, settings] = await Promise.all([
    supabase.from('branches').select('*').order('created_at'),
    supabase.from('tills').select('branch_id').eq('is_active', true).is('owner_profile_id', null),
    supabase.from('tenants').select('plan_name, max_stores').maybeSingle(),
  ]);
  const tillCount = new Map<string, number>();
  (tills.data ?? []).forEach((t: any) => tillCount.set(t.branch_id, (tillCount.get(t.branch_id) ?? 0) + 1));
  const s = (settings.data ?? {}) as any;
  return {
    stores: ((branches.data ?? []) as any[]).map((b) => ({
      id: b.id,
      name: b.name,
      address: b.address,
      phone: b.phone,
      is_active: b.is_active,
      online_orders: b.online_orders === true,
      tills: tillCount.get(b.id) ?? 0,
    })),
    planName: s.plan_name ?? 'Start',
    maxStores: Number(s.max_stores ?? 1),
  };
}

const createStoreSchema = z.object({
  name: z.string().trim().min(2, "Do'kon nomi kamida 2 harf"),
  address: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
});

export async function createStoreAction(
  input: z.input<typeof createStoreSchema>
): Promise<{ error?: string; limit?: boolean }> {
  await requireGlobalAdmin();
  const parsed = createStoreSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Ma'lumot noto'g'ri" };
  const d = parsed.data;

  const overview = await getStoresOverviewAction();
  const activeCount = overview.stores.filter((s) => s.is_active).length;
  if (activeCount >= overview.maxStores) return { limit: true };

  const supabase = await createClient();
  const { data: branch, error: bErr } = await supabase
    .from('branches')
    .insert({ name: d.name, address: d.address || null, phone: d.phone ? stripPhone(d.phone) : null, is_active: true })
    .select('id')
    .single();
  if (bErr || !branch) return { error: bErr?.message ?? "Do'kon yaratilmadi" };

  // Har yangi do'konga o'z ombori va bitta kassasi — darhol ishlashga tayyor bo'lsin.
  const [wh, till] = await Promise.all([
    supabase.from('warehouses').insert({ name: d.name, branch_id: branch.id, is_active: true }),
    supabase.from('tills').insert({ name: 'Kassa-1', branch_id: branch.id, is_active: true }),
  ]);
  if (wh.error) return { error: `Ombor yaratilmadi: ${wh.error.message}` };
  if (till.error) return { error: `Kassa yaratilmadi: ${till.error.message}` };

  revalidatePath('/settings/branches');
  revalidatePath('/settings/tills');
  return {};
}

const updateStoreSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(2).optional(),
  address: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(30).optional(),
  isActive: z.boolean().optional(),
  onlineOrders: z.boolean().optional(),
});

export async function updateStoreAction(input: z.input<typeof updateStoreSchema>): Promise<{ error?: string; limit?: boolean }> {
  await requireGlobalAdmin();
  const parsed = updateStoreSchema.safeParse(input);
  if (!parsed.success) return { error: "Ma'lumot noto'g'ri" };
  const d = parsed.data;

  if (d.isActive === true) {
    const overview = await getStoresOverviewAction();
    const activeCount = overview.stores.filter((s) => s.is_active).length;
    if (activeCount >= overview.maxStores) return { limit: true };
  }

  const patch: Record<string, unknown> = {};
  if (d.name !== undefined) patch.name = d.name;
  if (d.address !== undefined) patch.address = d.address || null;
  if (d.phone !== undefined) patch.phone = d.phone || null;
  if (d.isActive !== undefined) patch.is_active = d.isActive;
  if (d.onlineOrders !== undefined) patch.online_orders = d.onlineOrders;

  const supabase = await createClient();
  const { data, error } = await supabase.from('branches').update(patch).eq('id', d.id).select('id');
  if (error) return { error: error.message };
  if (!data?.length) return { error: "Saqlanmadi (ruxsat yo'q)" };
  revalidatePath('/settings/branches');
  revalidatePath('/settings/tills');
  revalidatePath('/pos');
  revalidatePath('/', 'layout');
  return {};
}
