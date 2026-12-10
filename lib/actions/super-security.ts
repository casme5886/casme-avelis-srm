'use server';

import { createHash, randomInt } from 'crypto';
import { stripPhone } from '@/lib/phone';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { phoneToAuthEmail, isValidLoginPhone } from '@/lib/utils/phone-auth';
import { SYSTEM_TENANT_SLUG } from '@/lib/tenant/server';
import { SUPER_PERMS, setTwoFactorCookie, superChats, requireSuperAccess } from '@/lib/superadmin/guard';

const hash = (s: string) => createHash('sha256').update(s).digest('hex');

// ---------------------------------------------------------------- 2FA
export async function sendSuperOtpAction(): Promise<{ error?: string; ok?: true }> {
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) return { error: "Ruxsat yo'q" };
  const chats = await superChats(u.id);
  if (!chats.length) return { error: 'Telegram ulanmagan' };
  const db = createAdminClient();
  const { data: prev } = await db.from('superadmin_otp').select('created_at').eq('user_id', u.id).maybeSingle();
  if (prev && Date.now() - Date.parse((prev as any).created_at) < 45_000) return { error: 'Kod yaqinda yuborildi — biroz kuting' };
  const code = String(randomInt(100000, 1000000));
  await db.from('superadmin_otp').upsert({
    user_id: u.id,
    code_hash: hash(u.id + code),
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    attempts: 0,
    created_at: new Date().toISOString(),
  } as any);
  const { sendTelegramMessage } = await import('@/lib/telegram/client');
  for (const c of chats) await sendTelegramMessage(c, `🔐 Merko admin paneliga kirish kodi: <b>${code}</b>\n\n5 daqiqa amal qiladi. Agar siz kirmayotgan bo'lsangiz — parolingizni darhol o'zgartiring.`);
  return { ok: true };
}

export async function verifySuperOtpAction(code: string): Promise<{ error?: string; ok?: true }> {
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) return { error: "Ruxsat yo'q" };
  const db = createAdminClient();
  const { data: row } = await db.from('superadmin_otp').select('*').eq('user_id', u.id).maybeSingle();
  const r = row as any;
  if (!r) return { error: 'Avval kod oling' };
  if (Date.parse(r.expires_at) < Date.now()) return { error: "Kod muddati o'tgan — yangisini oling" };
  if (r.attempts >= 5) return { error: "Urinishlar tugadi — yangi kod oling" };
  if (hash(u.id + (code ?? '').replace(/\D/g, '')) !== r.code_hash) {
    await db.from('superadmin_otp').update({ attempts: r.attempts + 1 } as any).eq('user_id', u.id);
    return { error: "Kod noto'g'ri" };
  }
  await db.from('superadmin_otp').delete().eq('user_id', u.id);
  await setTwoFactorCookie(u.id);
  await (await import('@/lib/superadmin/audit')).logSuperAction(u, 'Admin panelga kirdi (Telegram kod)');
  return { ok: true };
}

// ---------------------------------------------------------------- jamoa
async function requireOwner() {
  const u = await requireSuperAccess();
  if (u.superPerms != null) throw new Error('Faqat asosiy admin');
  return u;
}

export async function listSuperTeamAction() {
  await requireOwner();
  const db = createAdminClient();
  const { data } = await db.from('profiles').select('id, full_name, phone, is_active, super_perms, created_at').eq('is_superadmin', true).order('created_at');
  const ids = ((data ?? []) as any[]).map((r) => r.id);
  const { data: tg } = ids.length ? await db.from('telegram_users').select('employee_id').in('employee_id', ids).eq('is_active', true) : { data: [] as any[] };
  return ((data ?? []) as any[]).map((r) => ({
    id: r.id as string,
    name: r.full_name as string,
    phone: (r.phone as string) ?? null,
    active: !!r.is_active,
    perms: Array.isArray(r.super_perms) ? (r.super_perms as string[]) : null,
    telegram: ((tg ?? []) as any[]).some((t) => t.employee_id === r.id),
  }));
}

export async function createSuperHelperAction(input: { name: string; phone: string; password: string; perms: string[] }): Promise<{ error?: string }> {
  const actor = await requireOwner();
  const name = (input.name ?? '').trim();
  if (name.length < 2) return { error: 'Ism kerak' };
  if (!isValidLoginPhone(input.phone)) return { error: "Telefon noto'g'ri" };
  if ((input.password ?? '').length < 8) return { error: 'Parol kamida 8 belgi' };
  const perms = (input.perms ?? []).filter((p) => SUPER_PERMS.some((s) => s.key === p));
  if (!perms.length) return { error: 'Kamida bitta ruxsat belgilang' };
  const db = createAdminClient();
  const { data: sys } = await db.from('tenants').select('id').eq('slug', SYSTEM_TENANT_SLUG).single();
  if (!sys) return { error: 'Tizim hisobi topilmadi' };
  const { data: au, error } = await db.auth.admin.createUser({
    email: phoneToAuthEmail(input.phone),
    password: input.password,
    email_confirm: true,
    user_metadata: { full_name: name },
  });
  if (error || !au?.user) return { error: /already|exists|registered/i.test(error?.message ?? '') ? 'Bu raqam band' : error?.message ?? 'Xatolik' };
  const { error: pErr } = await db.from('profiles').insert({
    id: au.user.id,
    tenant_id: (sys as any).id,
    full_name: name,
    phone: stripPhone(input.phone),
    role: 'admin',
    is_active: true,
    is_superadmin: true,
    super_perms: perms,
  } as any);
  if (pErr) {
    await db.auth.admin.deleteUser(au.user.id);
    return { error: pErr.message };
  }
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, "Yordamchi admin qo'shdi", null, `${name}: ${perms.join(', ')}`);
  revalidatePath('/superadmin/team');
  return {};
}

export async function updateSuperHelperAction(input: { id: string; perms?: string[]; active?: boolean }): Promise<{ error?: string }> {
  const actor = await requireOwner();
  if (input.id === actor.id) return { error: "O'zingizni o'zgartira olmaysiz" };
  const db = createAdminClient();
  const { data: p } = await db.from('profiles').select('super_perms, full_name').eq('id', input.id).eq('is_superadmin', true).maybeSingle();
  if (!p) return { error: 'Topilmadi' };
  if ((p as any).super_perms == null) return { error: "Asosiy adminni o'zgartirib bo'lmaydi" };
  const patch: Record<string, unknown> = {};
  if (input.perms) patch.super_perms = input.perms.filter((x) => SUPER_PERMS.some((s) => s.key === x));
  if (input.active !== undefined) patch.is_active = input.active;
  const { error } = await db.from('profiles').update(patch as any).eq('id', input.id);
  if (error) return { error: error.message };
  await (await import('@/lib/superadmin/audit')).logSuperAction(actor, input.active === false ? "Yordamchi adminni o'chirdi" : 'Yordamchi admin ruxsatlarini o\'zgartirdi', null, (p as any).full_name);
  revalidatePath('/superadmin/team');
  return {};
}
