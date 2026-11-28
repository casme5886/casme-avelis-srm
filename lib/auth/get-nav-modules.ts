import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import type { NavModules } from '@/components/layout/nav-config';

/** Menyu uchun: onlayn buyurtma qabul qiladigan do'konlar va o'chirilgan modullar. */
export const getNavModules = cache(async (): Promise<NavModules> => {
  try {
    const supabase = await createClient();
    const [{ data }, { data: tenant }] = await Promise.all([
      supabase.from('branches').select('*').eq('is_active', true).order('created_at'),
      supabase.from('tenants').select('modules').maybeSingle(),
    ]);
    const mods = ((tenant as { modules?: Record<string, boolean> } | null)?.modules ?? {}) as Record<string, boolean>;
    const disabled = Object.entries(mods)
      .filter(([, v]) => v === false)
      .map(([k]) => k);
    const orderStores = disabled.includes('online_orders')
      ? []
      : ((data ?? []) as any[])
          .filter((b) => b.online_orders === true)
          .map((b) => ({ id: String(b.id), name: String(b.name) }));
    return { orderStores, disabled };
  } catch {
    return { orderStores: [] };
  }
});
