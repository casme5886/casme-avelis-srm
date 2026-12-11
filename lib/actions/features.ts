'use server';

import { createClient } from '@/lib/supabase/server';
import { getCurrentUser } from '@/lib/auth/get-current-user';

/** «Original» belgisi shu do'konda yoqilganmi (hozircha faqat Avelis) va joriy xodim
 *  uni ko'ra oladimi — faqat bosh admin va tan narxni ko'ra oladigan xodimlar. */
export async function originalFeatureEnabled(): Promise<boolean> {
  try {
    const me = await getCurrentUser();
    if (!me || !(me.canSeeCost || me.isSuperadmin)) return false;
    const supabase = await createClient();
    const { data } = await supabase.from('company_settings').select('feature_original').limit(1).maybeSingle();
    return (data as { feature_original?: boolean } | null)?.feature_original === true;
  } catch {
    return false;
  }
}
