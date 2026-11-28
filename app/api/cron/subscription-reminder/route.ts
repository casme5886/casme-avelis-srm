import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { safeNotify, notifyAdmins } from '@/lib/telegram/notify';
import { listActiveTenants } from '@/lib/tenant/server';

/**
 * Kunlik: obuna muddati yaqinlashgan mijozlarga eslatma (7, 3, 1 kun va
 * tugagan kuni) — mijoz adminlariga, hamda Merko bosh adminiga umumiy ro'yxat.
 */
export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization');
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Ruxsat yo\'q' }, { status: 401 });
  }

  const today = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Tashkent' }));
  today.setHours(0, 0, 0, 0);
  const list: string[] = [];

  for (const t of await listActiveTenants()) {
    if (!t.expires_at) continue;
    const days = Math.round((new Date(t.expires_at + 'T00:00:00').getTime() - today.getTime()) / 86400000);
    if (![7, 3, 1, 0].includes(days)) continue;
    list.push(`• ${t.name} (${t.slug}) — ${days === 0 ? 'bugun tugaydi' : `${days} kun qoldi`}`);
    const msg =
      days === 0
        ? `⚠️ Merko obunangiz bugun tugaydi.\nIshni to'xtatmaslik uchun obunani uzaytiring.`
        : `🔔 Merko obunangiz tugashiga ${days} kun qoldi (${t.expires_at.split('-').reverse().join('.')}).\nUzaytirish uchun biz bilan bog'laning.`;
    await safeNotify(() => notifyAdmins(msg, { relatedType: 'subscription', tenantId: t.id }));
  }

  if (list.length) {
    // Bosh admin(lar)ning mijoziga — umumiy ro'yxat.
    const { data: supers } = await createAdminClient().from('profiles').select('tenant_id').eq('is_superadmin', true);
    const ids = [...new Set((supers ?? []).map((s: any) => s.tenant_id).filter(Boolean))] as string[];
    for (const id of ids) {
      await safeNotify(() => notifyAdmins(`📋 Obunasi tugayotgan mijozlar:\n${list.join('\n')}`, { relatedType: 'subscription', tenantId: id }));
    }
  }

  return NextResponse.json({ success: true, reminded: list.length });
}
