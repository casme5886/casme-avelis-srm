import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createClient } from '@/lib/supabase/server';
import { fail, handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

/** Mijozlar (ism, telefon, bonus) — telefonda saqlanadi, internetsiz qidiriladi. */
export async function GET() {
  return handle(async () => {
    const user = await getCurrentUser();
    if (!user) return fail('Sessiya tugagan — qayta kiring', 401);
    const supabase = await createClient();
    const rows: any[] = [];
    for (let from = 0; from < 100000; from += 1000) {
      const { data, error } = await supabase
        .from('customers')
        .select('id, full_name, phone, bonus_balance')
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .range(from, from + 999);
      if (error) throw new Error(error.message);
      rows.push(...(data ?? []));
      if (!data || data.length < 1000) break;
    }
    return ok({
      customers: rows.map((c) => ({ id: c.id, name: c.full_name ?? '', phone: c.phone ?? '', bonus: Number(c.bonus_balance ?? 0) })),
    });
  });
}
