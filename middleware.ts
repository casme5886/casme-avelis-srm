import { createServerClient, type CookieOptions } from '@supabase/ssr';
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
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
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

  // Sessiyani yangilaydi (token muddati tugagan bo'lsa yangilaydi)
  await supabase.auth.getUser();

  return response;
}

export const config = {
  matcher: [
    /*
     * Statik fayllar va rasm optimallashtirishdan tashqari barcha
     * so'rovlarga ishlaydi.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
