import type { SupabaseClient } from '@supabase/supabase-js';
import type { CurrentUser } from '@/lib/auth/get-current-user';
import { assertOwnBranch } from '@/lib/auth/require-role';

/**
 * ✅ FILIAL CHEKLOVI uchun umumiy yordamchilar — bir nechta domenlarda
 * (ombor, hisobotlar) ishlatiladi. ATAYLAB oddiy util fayl sifatida
 * (server action EMAS) — 'use server' fayldan eksport qilingan har
 * qanday async funksiya potentsial ravishda mijozga chaqiriladigan
 * action'ga aylanishi mumkin, bu yerda esa faqat ICHKI (server-only)
 * yordamchi kerak.
 */

/** Berilgan `warehouseId` chaqiruvchining o'z filialiga tegishli
 * ekanligini tekshiradi (global foydalanuvchi uchun har doim o'tadi). */
export async function assertOwnWarehouse(
  supabase: SupabaseClient,
  user: CurrentUser,
  warehouseId: string
): Promise<void> {
  if (user.branchId === null) return;
  const { data: warehouse } = await supabase
    .from('warehouses')
    .select('branch_id')
    .eq('id', warehouseId)
    .single();
  assertOwnBranch(user, warehouse?.branch_id ?? null);
}

/** Berilgan filialga tegishli barcha ombor ID'lari. */
export async function getWarehouseIdsForBranch(supabase: SupabaseClient, branchId: string): Promise<string[]> {
  const { data } = await supabase.from('warehouses').select('id').eq('branch_id', branchId);
  return (data ?? []).map((w: { id: string }) => w.id);
}

/** Filialga tegishli barcha kassa (till) ID'lari — kassir hisoboti
 * kabi smena/kassa asosidagi hisobotlarni cheklash uchun. */
export async function getTillIdsForBranch(supabase: SupabaseClient, branchId: string): Promise<string[]> {
  const { data } = await supabase.from('tills').select('id').eq('branch_id', branchId);
  return (data ?? []).map((t: { id: string }) => t.id);
}

/** `.in()` chaqiruviga xavfsiz qiymat — ro'yxat bo'sh bo'lsa, hech
 * qachon mos kelmaydigan soxta UUID qaytaradi (bo'sh massiv `.in()`da
 * "hammasi" kabi talqin qilinishining oldini oladi). */
export function safeInList(ids: string[]): string[] {
  return ids.length > 0 ? ids : ['00000000-0000-0000-0000-000000000000'];
}
