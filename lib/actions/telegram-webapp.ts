'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { verifyInitData } from '@/lib/telegram/webapp';
import { getCustomerSummary, getMyQrDataUrl, getCustomerReceipt } from '@/lib/telegram/customers';

/**
 * Telegram Mini App orqali xodimni parolsiz tizimga kiritish:
 * initData tekshiriladi → chat bog'langan xodim topiladi → bir martalik
 * kirish kaliti (magic link token) qaytariladi, brauzer uni sessiyaga
 * almashtiradi.
 */
export async function tgStaffLoginAction(initData: string): Promise<{ tokenHash?: string; customer?: boolean; error?: string }> {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return { error: "Telegram ma'lumoti tasdiqlanmadi. Botni qayta oching." };
  const db = createAdminClient();
  const { data: link } = await db
    .from('telegram_users')
    .select('employee_id, profiles!inner(is_active)')
    .eq('chat_id', tgUser.id)
    .eq('is_active', true)
    .maybeSingle();
  const employeeId = (link as any)?.employee_id as string | undefined;
  if (!employeeId || (link as any)?.profiles?.is_active === false) return { customer: true };

  const { data: u, error: uErr } = await db.auth.admin.getUserById(employeeId);
  if (uErr || !u?.user?.email) return { error: 'Xodim hisobi topilmadi' };
  const { data, error } = await db.auth.admin.generateLink({ type: 'magiclink', email: u.user.email });
  if (error || !data?.properties?.hashed_token) return { error: error?.message ?? 'Kirish kaliti yaratilmadi' };
  return { tokenHash: data.properties.hashed_token };
}

/** Mijoz kabineti (Mini App): bonus, qarz va xaridlar. */
export async function tgCustomerPortalAction(initData: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser)
    return { error: "Telegram ma'lumoti tasdiqlanmadi", stores: [] as Awaited<ReturnType<typeof getCustomerSummary>>, name: '', qr: null as Awaited<ReturnType<typeof getMyQrDataUrl>> };
  const [stores, qr] = await Promise.all([getCustomerSummary(tgUser.id), getMyQrDataUrl(tgUser.id)]);
  return { stores, name: qr?.name || tgUser.first_name || '', qr };
}

/** Mijoz kabineti: bitta xarid cheki. */
export async function tgCustomerReceiptAction(initData: string, orderId: string) {
  const tgUser = verifyInitData(initData);
  if (!tgUser) return null;
  return getCustomerReceipt(tgUser.id, orderId);
}
