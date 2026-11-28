import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { NavModules } from '@/components/layout/nav-config';

/** Kompaniya uchun yoqilgan qo'shimcha modullar (menyuda ko'rsatish uchun). */
export const getNavModules = cache(async (): Promise<NavModules> => {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('company_settings').select('*').limit(1).maybeSingle();
    const row = (data ?? {}) as Record<string, unknown>;
    return { web_orders: row.module_web_orders === true };
  } catch {
    return { web_orders: false };
  }
});
