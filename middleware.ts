import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { AUTH_COOKIE_NAME, serverSupabaseUrl } from '@/lib/supabase/config';
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Bu middleware FAQAT Supabase sessiyasini (JWT) yangilab turadi —
 * bu Supabase SSR'ning standart, majburiy talabi.
 *
 * ATAYLAB rol-asoslangan yo'naltirish/bloklash BU YERDA YO'Q — chunki
 * loyihada rol tekshiruvi har bir Server Action/Route Handler ICHIDA,
 * aniq va alohida (`requireRole()` orqali) amalga oshirilishi
 * tanlangan. Markaziy middleware'da rol tekshirish qo'shilsa, ikkita
 * "haqiqat manbai" paydo bo'lardi (middleware + har bir action) — bu
 * kelishmovchilik xavfini oshiradi.
 */
export async function middleware(request: NextRequest) {
  // Rasm optimallashtirgich ishlatilmaydi; Next 14'dagi zaifliklar tufayli butunlay yopiq.
  if (request.nextUrl.pathname.startsWith('/_next/image')) {
    return new NextResponse(null, { status: 404 });
  }
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    serverSupabaseUrl(),
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: { name: AUTH_COOKIE_NAME },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // Sessiyani yangilaydi (token muddati tugagan bo'lsa yangilaydi).
  // ✅ TEZLIK: getUser() har so'rovda Auth serverga borardi; getSession() esa
  // cookie'dagi tokenni o'qiydi va faqat muddati tugaganda yangilaydi.
  // Xavfsizlik shu bilan pasaymaydi: middleware ruxsat bermaydi/bermaydi
  // ham — foydalanuvchi har sahifada getCurrentUser() (getUser) va har
  // Server Action'da requireRole() orqali haqiqiy tekshiriladi.
  await supabase.auth.getSession();

  return response;
}

export const config = {
  matcher: [
    /*
     * Statik fayllar va rasm optimallashtirishdan tashqari barcha
     * so'rovlarga ishlaydi.
     */
    '/((?!_next/static|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|wasm)$).*)',
  ],
};
