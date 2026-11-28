import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { AUTH_COOKIE_NAME, serverSupabaseUrl } from '@/lib/supabase/config';
import { cookies } from 'next/headers';

/**
 * Server Component / Server Action ichida ishlatiladigan Supabase client.
 * Cookie orqali foydalanuvchi sessiyasini o'qiydi — RLS shu sessiya
 * asosida ishlaydi (auth.uid() = joriy foydalanuvchi).
 *
 * BU CLIENT RLS'NI BYPASS QILMAYDI. Agar RLS SECURITY DEFINER RPC
 * chaqirilsa (masalan create_pos_sale), RPC o'zi ichida DEFINER
 * bo'lgani uchun bypass qiladi — lekin bu clientning o'zi oddiy
 * SELECT/INSERT/UPDATE'da har doim RLS'ga bo'ysunadi.
 *
 * ⚠️ ATAYLAB `<Database>` generic'siz — `lib/supabase/client.ts`dagi
 * izohga qarang (real generatsiya qilingan tur mavjud, lekin
 * `Relationships` massivlari bo'sh — embedded select'lar buzilib
 * qolmasligi uchun generic hozircha qo'llanilmagan).
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    serverSupabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: AUTH_COOKIE_NAME },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Server Component ichida chaqirilsa (faqat o'qish konteksti)
            // cookie yozib bo'lmaydi — bu middleware orqali session
            // yangilanishi bilan hal qilinadi, shuning uchun xato e'tiborsiz
            // qoldiriladi (Supabase SSR hujjatlaridagi rasmiy naqsh).
          }
        },
      },
    }
  );
}
