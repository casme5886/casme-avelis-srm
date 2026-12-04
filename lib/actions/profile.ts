'use server';

import { revalidatePath } from 'next/cache';
import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { serverSupabaseUrl } from '@/lib/supabase/config';
import { uploadToR2, getR2PublicUrl } from '@/lib/utils/r2-client';

type Res = { ok?: true; error?: string; url?: string };

async function me() {
  const user = await getCurrentUser();
  if (!user) throw new Error('Tizimga kiring');
  return user;
}

/** Profil sahifasi uchun: ism, telefon, rasm, bosh administratormi */
export async function getMyProfileAction() {
  const user = await me();
  const db = createAdminClient();
  const { data } = await db.from('profiles').select('full_name, phone, avatar_url, role, tenant_id, created_at').eq('id', user.id).single();
  let isOwner = false;
  if (user.tenantId && user.role === 'admin' && !user.isSuperadmin) {
    const { data: first } = await db
      .from('profiles')
      .select('id')
      .eq('tenant_id', user.tenantId)
      .eq('role', 'admin')
      .or('is_superadmin.is.null,is_superadmin.eq.false')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle();
    isOwner = (first as any)?.id === user.id;
  }
  return {
    fullName: (data as any)?.full_name ?? user.fullName,
    phone: (data as any)?.phone ?? null,
    avatarUrl: (data as any)?.avatar_url ?? null,
    role: user.role,
    isOwner,
    isSuperadmin: user.isSuperadmin,
  };
}

export async function updateMyNameAction(first: string, last: string): Promise<Res> {
  const user = await me();
  const f = String(first ?? '').trim().slice(0, 60);
  const l = String(last ?? '').trim().slice(0, 60);
  if (!f) return { error: 'Ismni kiriting' };
  const full = [f, l].filter(Boolean).join(' ');
  const { error } = await createAdminClient().from('profiles').update({ full_name: full }).eq('id', user.id);
  if (error) return { error: error.message };
  revalidatePath('/', 'layout');
  return { ok: true };
}

export async function changeMyPasswordAction(current: string, next: string): Promise<Res> {
  const user = await me();
  if (String(next ?? '').length < 8 || !/\d/.test(next) || !/[A-Za-zА-Яа-яЁё]/.test(next)) return { error: "Parol kamida 8 ta belgi, raqam va harfdan iborat bo'lsin" };
  if (current === next) return { error: 'Yangi parol eskisidan farq qilsin' };
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  const email = auth.user?.email;
  if (!email) return { error: 'Hisob topilmadi' };
  // Joriy parolni tekshirish — alohida (sessiya saqlamaydigan) mijoz bilan
  const probe = createSupabaseClient(serverSupabaseUrl(), process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error: bad } = await probe.auth.signInWithPassword({ email, password: current });
  if (bad) return { error: "Joriy parol noto'g'ri" };
  await probe.auth.signOut().catch(() => {});
  const { error } = await createAdminClient().auth.admin.updateUserById(user.id, { password: next });
  if (error) return { error: error.message };
  return { ok: true };
}

const AVATAR_TYPES = ['image/webp', 'image/jpeg', 'image/png'];
export async function uploadMyAvatarAction(formData: FormData): Promise<Res> {
  const user = await me();
  const file = formData.get('file') as File | null;
  if (!file) return { error: 'Rasm tanlanmadi' };
  if (!AVATAR_TYPES.includes(file.type)) return { error: 'Faqat JPG, PNG yoki WEBP' };
  if (file.size > 1.5 * 1024 * 1024) return { error: 'Rasm 1,5 MB dan oshmasin' };
  const path = `avatars/${user.id}/${Date.now()}.${file.type === 'image/png' ? 'png' : file.type === 'image/jpeg' ? 'jpg' : 'webp'}`;
  const up = await uploadToR2(path, file, { contentType: file.type, cacheControl: 'public, max-age=31536000, immutable' });
  if (up.error) return { error: up.error };
  const url = getR2PublicUrl(path);
  const { error } = await createAdminClient().from('profiles').update({ avatar_url: url }).eq('id', user.id);
  if (error) return { error: error.message };
  revalidatePath('/', 'layout');
  return { ok: true, url };
}

export async function removeMyAvatarAction(): Promise<Res> {
  const user = await me();
  const { error } = await createAdminClient().from('profiles').update({ avatar_url: null }).eq('id', user.id);
  if (error) return { error: error.message };
  revalidatePath('/', 'layout');
  return { ok: true };
}

const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Superadminga xabar: Telegram + qo'llab-quvvatlash murojaati (admin panelda ko'rinadi) */
async function tellSuperadmins(user: { id: string; fullName: string; tenantId: string | null }, subject: string, body: string) {
  const db = createAdminClient();
  const { data: tn } = user.tenantId ? await db.from('tenants').select('name').eq('id', user.tenantId).maybeSingle() : { data: null };
  const { data: pr } = await db.from('profiles').select('phone, role').eq('id', user.id).maybeSingle();
  const biz = (tn as any)?.name ?? '—';
  if (user.tenantId) {
    const { data: t } = await db
      .from('support_tickets')
      .insert({ tenant_id: user.tenantId, created_by: user.id, author_name: user.fullName, subject: `🗑 ${subject}`, status: 'new', last_from: 'tenant' } as any)
      .select('id')
      .single();
    if (t) await db.from('support_messages').insert({ ticket_id: (t as any).id, from_merko: false, author_name: user.fullName, body } as any);
  }
  const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
  await notifySuperadmins(`🗑 <b>${esc(subject)}</b>
🏪 ${esc(biz)}
👤 ${esc(user.fullName)} · ${esc((pr as any)?.role ?? '')}${(pr as any)?.phone ? ` · ${esc((pr as any).phone)}` : ''}

${esc(body.slice(0, 600))}`);
}

/** Bosh administrator: hisob/biznesni o'chirish so'rovi superadminga yuboriladi */
export async function requestAccountDeletionAction(reason: string): Promise<Res> {
  const user = await me();
  const r = String(reason ?? '').trim().slice(0, 1000);
  await tellSuperadmins(user, "Hisobni o'chirish so'rovi", `Bosh administrator hisobini (biznesni) o'chirishni so'radi.
Sabab: ${r || 'ko\'rsatilmagan'}`);
  return { ok: true };
}

/** Hisobni o'chirish: xodim hisobi o'chiriladi (bloklanadi). Bosh administrator va superadmin o'chira olmaydi. */
export async function deleteMyAccountAction(confirmText: string): Promise<Res> {
  const user = await me();
  const ct = String(confirmText ?? '').trim().replace(/[ʻʼ‘’`]/g, "'").toUpperCase();
  if (!/^O'?CHIRISH$/.test(ct)) {
    return { error: "Tasdiqlash uchun O'CHIRISH deb yozing" };
  }
  const prof = await getMyProfileAction();
  if (prof.isSuperadmin) return { error: "Superadmin hisobini bu yerdan o'chirib bo'lmaydi" };
  if (prof.isOwner) return { error: "Bosh administrator hisobini o'chirib bo'lmaydi. Biznesni yopish uchun Merko qo'llab-quvvatlash xizmatiga yozing." };
  const db = createAdminClient();
  const { error } = await db.from('profiles').update({ is_active: false }).eq('id', user.id);
  if (error) return { error: error.message };
  await db.auth.admin.updateUserById(user.id, { ban_duration: '876000h' }).catch(() => null);
  await tellSuperadmins(user, "Xodim hisobini o'chirdi", "Xodim o'z hisobini profil sahifasidan o'chirdi (bloklandi). Kerak bo'lsa, Xodimlar bo'limidan qayta faollashtiriladi.").catch(() => null);
  const supabase = await createClient();
  await supabase.auth.signOut().catch(() => null);
  return { ok: true };
}
