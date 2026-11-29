'use server';

import { createAdminClient } from '@/lib/supabase/admin';
import { requireAuth } from '@/lib/auth/require-role';

let botUsername: string | null = null;

async function getBotUsername(): Promise<string | null> {
  if (botUsername) return botUsername;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return null;
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/getMe`, { cache: 'no-store' });
    const j = (await r.json()) as { ok: boolean; result?: { username?: string } };
    botUsername = j.ok ? (j.result?.username ?? null) : null;
  } catch {
    botUsername = null;
  }
  return botUsername;
}

/** Joriy xodimning Telegram bog'lanish holati. */
export async function getMyTelegramStatusAction(): Promise<{ configured: boolean; linked: boolean; username: string | null; bot: string | null }> {
  const user = await requireAuth();
  const bot = await getBotUsername();
  const { data } = await createAdminClient(user.tenantId)
    .from('telegram_users')
    .select('username')
    .eq('employee_id', user.id)
    .eq('is_active', true)
    .maybeSingle();
  return { configured: !!bot, linked: !!data, username: (data as { username?: string } | null)?.username ?? null, bot };
}

/** Bir martalik havola (15 daqiqa): t.me/<bot>?start=<token> */
export async function createMyTelegramLinkAction(): Promise<{ url?: string; error?: string }> {
  const user = await requireAuth();
  const bot = await getBotUsername();
  if (!bot) return { error: 'Telegram bot hali sozlanmagan' };
  const { data, error } = await createAdminClient(user.tenantId)
    .from('telegram_link_tokens')
    .insert({ employee_id: user.id, created_by: user.id })
    .select('token')
    .single();
  if (error || !data) return { error: error?.message ?? 'Havola yaratilmadi' };
  return { url: `https://t.me/${bot}?start=${data.token}` };
}
