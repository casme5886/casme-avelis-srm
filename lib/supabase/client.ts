import { createBrowserClient } from '@supabase/ssr';

/**
 * Brauzer (Client Component) tomonida ishlatiladigan Supabase client.
 * RLS orqali ishlaydi — foydalanuvchi faqat o'z rolига ruxsat etilgan
 * qatorlarni ko'radi/o'zgartiradi.
 *
 * FAQAT o'qish uchun ideal (masalan real-time subscription, forma
 * validatsiyasidan oldin ma'lumot olish). Yozish amallari uchun Server
 * Action ishlatilishi tavsiya etiladi (bu yerda ham ishlaydi, lekin
 * xavfsizlik va tranzaksiya nazorati uchun Server Action afzal).
 *
 * ⚠️ ATAYLAB `<Database>` generic'siz: `lib/types/database.types.ts`
 * endi HAQIQIY generatsiya qilingan (barcha jadval/ustun turlari
 * to'g'ri), lekin unda `Relationships` massivlari ATAYLAB bo'sh (`[]`)
 * qoldirilgan — 62 jadval uchun to'liq FK-relationship xaritasini
 * qo'lda yozish alohida, keyingi bosqich. Supabase-js'ning
 * `.select('*, customers(full_name)')` kabi EMBEDDED (join) so'rovlari
 * xuddi shu `Relationships` massiviga tayanib TypeScript darajasida
 * tekshiriladi — u yo'q bo'lsa, generic qo'shish bunday so'rovlarni
 * `never` turiga aylantirib, kodni buzadi. Shuning uchun `<Database>`
 * hozircha faqat ANIQ joylarda (masalan `Database['public']['Enums']`)
 * qo'lda ishlatiladi, client darajasida emas.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
