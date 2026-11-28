import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { NavModules } from '@/components/layout/nav-config';

/** Menyu uchun: onlayn buyurtma qabul qiladigan faol do'konlar. */
export const getNavModules = cache(async (): Promise<NavModules> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('branches').select('*').eq('is_active', true).order('created_at');
    const orderStores = ((data ?? []) as any[])
      .filter((b) => b.online_orders === true)
      .map((b) => ({ id: String(b.id), name: String(b.name) }));
    return { orderStores };
  } catch {
    return { orderStores: [] };
  }
});
