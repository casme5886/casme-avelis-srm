'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';

const recent = new Map<string, number>();

/** merko.uz saytidagi ariza: bazaga yoziladi va Merko adminlariga Telegramda xabar boradi. */
export async function submitLeadAction(input: {
  name: string;
  phone: string;
  business?: string;
  businessType?: string;
  stores?: string;
  plan?: string;
  website?: string; // tuzoq maydon (botlar uchun)
}): Promise<{ ok?: true; error?: string }> {
  if (input.website) return { ok: true };
  const name = (input.name || '').trim().slice(0, 80);
  const digits = (input.phone || '').replace(/\D/g, '');
  if (name.length < 2) return { error: 'Ismingizni yozing' };
  if (digits.length < 9 || digits.length > 15) return { error: "Telefon raqamini to'g'ri yozing" };
  const phone = digits.length === 9 ? '+998' + digits : '+' + digits;

  const ip = headers().get('x-forwarded-for')?.split(',')[0]?.trim() || 'x';
  const key = ip + phone;
  const last = recent.get(key);
  if (last && Date.now() - last < 60_000) return { ok: true };
  recent.set(key, Date.now());

  const row = {
    name,
    phone,
    business: input.business?.trim().slice(0, 100) || null,
    business_type: input.businessType?.trim().slice(0, 60) || null,
    stores: input.stores?.trim().slice(0, 20) || null,
    plan: input.plan?.trim().slice(0, 20) || null,
    source: 'merko.uz',
  };
  const db = createAdminClient();
  const { error } = await db.from('leads').insert(row);
  if (error) {
    console.error('[lead]', error.message);
    return { error: "Yuborib bo'lmadi. Iltimos, qo'ng'iroq qiling." };
  }

  try {
    const { data: admins } = await db.from('profiles').select('id').eq('is_superadmin', true);
    const ids = ((admins ?? []) as { id: string }[]).map((a) => a.id);
    if (ids.length && process.env.TELEGRAM_BOT_TOKEN) {
      const { data: chats } = await db.from('telegram_users').select('chat_id').in('employee_id', ids).eq('is_active', true);
      const { sendTelegramMessage } = await import('@/lib/telegram/client');
      const esc = (s: string) => s.replace(/[<>&]/g, '');
      const text =
        `🆕 <b>Yangi ariza — merko.uz</b>\n\n👤 ${esc(name)}\n📞 ${phone}` +
        (row.business ? `\n🏪 ${esc(row.business)}` : '') +
        (row.business_type ? `\n🏷 ${esc(row.business_type)}` : '') +
        (row.stores ? `\n🔢 Do'konlar: ${esc(row.stores)}` : '') +
        (row.plan ? `\n💳 Tarif: ${esc(row.plan)}` : '');
      for (const c of (chats ?? []) as { chat_id: number }[]) await sendTelegramMessage(c.chat_id, text);
    }
  } catch (e) {
    console.error('[lead notify]', e instanceof Error ? e.message : e);
  }
  return { ok: true };
}

async function requireSuper() {
  const u = await getCurrentUser();
  if (!u?.isSuperadmin) throw new Error("Ruxsat yo'q");
}

export async function listLeadsAction() {
  await requireSuper();
  const { data } = await createAdminClient().from('leads').select('*').order('created_at', { ascending: false }).limit(300);
  return (data ?? []) as {
    id: string;
    name: string;
    phone: string;
    business: string | null;
    business_type: string | null;
    stores: string | null;
    plan: string | null;
    status: 'new' | 'contacted' | 'won' | 'lost';
    created_at: string;
  }[];
}

export async function setLeadStatusAction(id: string, status: 'new' | 'contacted' | 'won' | 'lost') {
  await requireSuper();
  await createAdminClient().from('leads').update({ status }).eq('id', id);
  revalidatePath('/superadmin/leads');
}

export async function getLeadAction(id: string) {
  await requireSuper();
  const { data } = await createAdminClient().from('leads').select('*').eq('id', id).maybeSingle();
  return data as { id: string; name: string; phone: string; business: string | null; plan: string | null } | null;
}
