import { createClient } from '@/lib/supabase/server';
import { isValidLoginPhone, phoneToAuthEmail } from '@/lib/utils/phone-auth';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

/** Telefon + parol bilan kirish. Javobdagi Set-Cookie — ilova sessiyasi. */
export async function POST(req: Request) {
  return handle(async () => {
    const body = (await req.json().catch(() => ({}))) as { phone?: string; password?: string };
    const phone = String(body.phone ?? '').trim();
    const password = String(body.password ?? '');
    if (!isValidLoginPhone(phone) || password.length < 4) return fail("Telefon yoki parol noto'g'ri");
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email: phoneToAuthEmail(phone), password });
    if (error || !data.user) return fail("Telefon yoki parol noto'g'ri", 401);
    const { data: p } = await supabase.from('profiles').select('full_name, role, is_active').eq('id', data.user.id).maybeSingle();
    if (!p || !(p as any).is_active) {
      await supabase.auth.signOut();
      return fail('Hisob faol emas', 403);
    }
    if (!['admin', 'menejer', 'kassir'].includes((p as any).role)) {
      await supabase.auth.signOut();
      return fail("Kassa uchun ruxsat yo'q (faqat admin, menejer, kassir)", 403);
    }
    return ok({ name: (p as any).full_name, role: (p as any).role });
  });
}
