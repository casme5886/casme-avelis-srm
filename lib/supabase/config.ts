/**
 * Server tomonida Supabase'ga qaysi manzil orqali ulanish.
 *
 * Brauzer bazaga ochiq manzil (NEXT_PUBLIC_SUPABASE_URL, masalan https://db.merko.uz)
 * orqali ulanadi. Server esa baza bilan BIR kompyuterda turadi — har so'rovni
 * internet/Cloudflare orqali aylantirib o'tirmasligi uchun ichki manzil
 * (SUPABASE_INTERNAL_URL) berilsa, o'shandan foydalanadi. Berilmasa — ochiq manzil.
 */
export const PUBLIC_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;

export function serverSupabaseUrl(): string {
  return process.env.SUPABASE_INTERNAL_URL || PUBLIC_SUPABASE_URL;
}

/**
 * Sessiya cookie nomi ochiq manzildan olinadi (Supabase'ning standart nomi bilan bir xil),
 * shunda server ichki manzil orqali ulansa ham brauzer bilan bir xil cookie'ni o'qiydi.
 */
export const AUTH_COOKIE_NAME = `sb-${new URL(PUBLIC_SUPABASE_URL).hostname.split('.')[0]}-auth-token`;
