import { createClient as createSupabaseClient } from '@supabase/supabase-js';
import { serverSupabaseUrl } from '@/lib/supabase/config';

/**
 * SERVICE-ROLE client — RLS'NI TO'LIQ BYPASS QILADI.
 *
 * ⚠️ FAQAT quyidagi ikki holatda ishlatilsin:
 *   1) Tashqi webhook Route Handler'lari (Casme/Avelis) — chunki bu
 *      so'rovlarda Supabase Auth sessiyasi (foydalanuvchi) UMUMAN yo'q,
 *      lekin biznes talabi bo'yicha order yaratish kerak.
 *   2) Cron job Route Handler'lari (low-stock/expiring-batches) — xuddi
 *      shu sabab: hech qanday foydalanuvchi sessiyasi yo'q.
 *
 * HECH QACHON Server Action yoki oddiy API Route'da foydalanuvchi
 * so'rovi uchun ishlatilmasin — bu RLS orqali o'rnatilgan barcha
 * rol-cheklovlarini butunlay chetlab o'tadi.
 *
 * SUPABASE_SERVICE_ROLE_KEY faqat serverda, .env.local (yoki Vercel
 * env vars)da saqlansin — hech qachon NEXT_PUBLIC_ prefiksi bilan emas.
 *
 * ⚠️ ATAYLAB `<Database>` generic'siz — `lib/supabase/client.ts`dagi
 * izohga qarang.
 */
export function createAdminClient(tenantId?: string | null) {
  return createSupabaseClient(
    serverSupabaseUrl(),
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
      // Ko'p mijozli tizim: yangi yozuvlar shu mijozga tegishli bo'ladi
      // (bazadagi current_tenant_id() shu sarlavhani o'qiydi).
      global: tenantId ? { headers: { 'x-tenant-id': tenantId } } : undefined,
    }
  );
}
