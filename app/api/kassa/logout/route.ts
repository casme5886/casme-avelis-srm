import { createClient } from '@/lib/supabase/server';
import { handle, ok } from '@/lib/kassa/http';

export const dynamic = 'force-dynamic';

export async function POST() {
  return handle(async () => {
    const supabase = await createClient();
    await supabase.auth.signOut();
    return ok(true);
  });
}
