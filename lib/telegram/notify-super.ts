import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { sendTelegramMessage } from './client';

/** Merko bosh admin(lar)iga Telegram xabari. */
export async function notifySuperadmins(text: string) {
  if (!process.env.TELEGRAM_BOT_TOKEN) return;
  try {
    const db = createAdminClient();
    const { data: admins } = await db.from('profiles').select('id').eq('is_superadmin', true);
    const ids = ((admins ?? []) as { id: string }[]).map((a) => a.id);
    if (!ids.length) return;
    const { data: chats } = await db.from('telegram_users').select('chat_id').in('employee_id', ids).eq('is_active', true);
    for (const c of (chats ?? []) as { chat_id: number }[]) await sendTelegramMessage(c.chat_id, text);
  } catch (e) {
    console.error('[notify super]', e instanceof Error ? e.message : e);
  }
}
