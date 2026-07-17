import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyManagers } from '@/lib/telegram/notify';
import { lowStockTemplate } from '@/lib/telegram/templates';

/**
 * Kunlik cron orqali chaqiriladi (Vercel Cron yoki tashqi scheduler).
 * `check_low_stock()` SECURITY DEFINER funksiyasini ishga tushiradi —
 * bu funksiya kam qoldiqli mahsulotlar uchun `notifications` yozadi.
 *
 * Service-role client ishlatiladi (bu yerda ASOSLANGAN — cron so'rovida
 * foydalanuvchi sessiyasi umuman yo'q, xuddi webhook'lardagi kabi).
 * CRON_SECRET header orqali himoyalangan — tasodifiy tashqi chaqiruvlar
 * bloklanadi.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase.rpc('check_low_stock');

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // ✅ TELEGRAM BILDIRISHNOMA — check_low_stock() allaqachon
  // MUVAFFAQIYATLI bajarildi (yuqorida) va `notifications` jadvaliga
  // yozdi. Telegram xabari uchun bir xil ma'lumotni (v_low_stock —
  // getLowStockAction/bot /low_stock buyrug'i bilan BIR XIL view)
  // qayta o'qiymiz. safeNotify() — Telegram muvaffaqiyatsiz bo'lsa ham
  // cron javobi (200) baribir qaytadi.
  const { data: lowStockItems } = await supabase.from('v_low_stock').select('*');

  if (lowStockItems && lowStockItems.length > 0) {
    await safeNotify(() =>
      notifyManagers(
        lowStockTemplate(
          lowStockItems.map((row: any) => ({
            name: row.name_i18n?.uz ?? row.sku,
            sku: row.sku,
            quantity: row.total_quantity,
            minQuantity: row.min_quantity,
          }))
        ),
        { relatedType: 'low_stock' }
      )
    );
  }

  return NextResponse.json({ success: true, checkedAt: new Date().toISOString() });
}
