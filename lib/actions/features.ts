'use server';

import { createClient } from '@/lib/supabase/server';

/** «Original» belgisi shu do'konda yoqilganmi (hozircha faqat Avelis). */
export async function originalFeatureEnabled(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.from('company_settings').select('feature_original').limit(1).maybeSingle();
    return (data as { feature_original?: boolean } | null)?.feature_original === true;
  } catch {
    return false;
  }
}
