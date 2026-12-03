import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { cookies } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser, type CurrentUser } from '@/lib/auth/get-current-user';

export const SUPER_PERMS = [
  { key: 'tenants', label: 'Bizneslar (yaratish, tahrirlash, ichiga kirish, parol)' },
  { key: 'billing', label: "Obuna, to'lovlar, promokod, daromad" },
  { key: 'support', label: 'Murojaatlar va xatolar' },
  { key: 'marketing', label: 'Marketing, arizalar, ommaviy xabar, e\'lonlar' },
  { key: 'customers', label: 'Bot mijozlari va katalog nazorati' },
] as const;
export type SuperPerm = (typeof SUPER_PERMS)[number]['key'];

const COOKIE = 'merko_sa2fa';
const TTL_H = 12;

function secret() {
  return (process.env.SUPERADMIN_2FA_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || 'merko') + ':sa2fa';
}
function sign(userId: string, exp: number) {
  return createHmac('sha256', secret()).update(`${userId}.${exp}`).digest('hex');
}

export function hasSuperPerm(u: Pick<CurrentUser, 'isSuperadmin' | 'superPerms'> | null, perm?: SuperPerm) {
  if (!u?.isSuperadmin) return false;
  if (!perm || u.superPerms == null) return true;
  return u.superPerms.includes(perm);
}

/** Bosh adminning Telegram chatlari (2FA kodi shu yerga yuboriladi). */
export async function superChats(userId: string): Promise<number[]> {
  const { data } = await createAdminClient().from('telegram_users').select('chat_id').eq('employee_id', userId).eq('is_active', true);
  return ((data ?? []) as any[]).map((r) => Number(r.chat_id));
}

/**
 * 2FA holati: 'ok' — tasdiqlangan; 'need' — kod kerak; 'no_telegram' — Telegram
 * ulanmagan (kod yuborib bo'lmaydi, ogohlantirish bilan kiritiladi).
 */
export async function twoFactorState(u: CurrentUser): Promise<'ok' | 'need' | 'no_telegram'> {
  // Favqulodda holat uchun (masalan bot ishlamasa): serverda SUPERADMIN_2FA=off.
  if (process.env.SUPERADMIN_2FA === 'off') return 'ok';
  const raw = (await cookies()).get(COOKIE)?.value ?? '';
  const [uid, expS, sig] = raw.split('.');
  const exp = Number(expS);
  if (uid === u.id && exp > Date.now() && sig) {
    const good = sign(u.id, exp);
    if (good.length === sig.length && timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return 'ok';
  }
  return (await superChats(u.id)).length ? 'need' : 'no_telegram';
}

export async function setTwoFactorCookie(userId: string) {
  const exp = Date.now() + TTL_H * 3600_000;
  (await cookies()).set(COOKIE, `${userId}.${exp}.${sign(userId, exp)}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: TTL_H * 3600,
  });
}

/** Bosh admin amallari uchun: rol + 2FA + (ixtiyoriy) ruxsat. */
export async function requireSuperAccess(perm?: SuperPerm): Promise<CurrentUser> {
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) throw new Error("Ruxsat yo'q");
  if ((await twoFactorState(u)) === 'need') throw new Error('Telegram kod bilan tasdiqlang');
  if (!hasSuperPerm(u, perm)) throw new Error("Bu bo'lim uchun ruxsatingiz yo'q");
  return u;
}
