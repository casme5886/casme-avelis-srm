'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { appUrl } from '@/lib/config/app-url';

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
  ref?: string;
}): Promise<{ ok?: true; error?: string }> {
  if (input.website) return { ok: true };
  const name = (input.name || '').trim().slice(0, 80);
  const digits = (input.phone || '').replace(/\D/g, '');
  if (name.length < 2) return { error: 'Ismingizni yozing' };
  if (digits.length < 9 || digits.length > 15) return { error: "Telefon raqamini to'g'ri yozing" };
  const phone = digits.length === 9 ? '+998' + digits : '+' + digits;

  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() || 'x';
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
    ref: (input.ref || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 31) || null,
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
        (row.plan ? `\n💳 Tarif: ${esc(row.plan)}` : '') +
        `\n\n👉 ${appUrl()}/superadmin/leads`;
      for (const c of (chats ?? []) as { chat_id: number }[]) await sendTelegramMessage(c.chat_id, text);
    }
  } catch (e) {
    console.error('[lead notify]', e instanceof Error ? e.message : e);
  }
  return { ok: true };
}

async function requireSuper() {
  const { requireSuperAccess } = await import('@/lib/superadmin/guard');
  return requireSuperAccess('marketing');
}

export type LeadStatus = 'new' | 'contacted' | 'won' | 'lost';
export type Lead = {
  id: string;
  name: string;
  phone: string;
  business: string | null;
  business_type: string | null;
  stores: string | null;
  plan: string | null;
  source: string | null;
  status: LeadStatus;
  note: string | null;
  next_call_at: string | null;
  lost_reason: string | null;
  created_at: string;
  updated_at: string;
};
export type LeadNote = { id: string; lead_id: string; text: string; kind: 'note' | 'status' | 'call'; author: string | null; created_at: string };

const STATUS_LABEL: Record<LeadStatus, string> = { new: 'Yangi', contacted: "Bog'lanildi", won: "Mijoz bo'ldi", lost: 'Rad etdi' };

export async function listLeadsAction(): Promise<{ leads: Lead[]; notes: LeadNote[] }> {
  await requireSuper();
  const db = createAdminClient();
  const { data } = await db.from('leads').select('*').order('created_at', { ascending: false }).limit(500);
  const leads = (data ?? []) as Lead[];
  if (!leads.length) return { leads, notes: [] };
  const { data: allNotes } = await db
    .from('lead_notes')
    .select('*')
    .in('lead_id', leads.map((l) => l.id))
    .order('created_at', { ascending: false })
    .limit(2000);
  return { leads, notes: (allNotes ?? []) as LeadNote[] };
}

export async function updateLeadAction(input: {
  id: string;
  status?: LeadStatus;
  nextCallAt?: string | null;
  lostReason?: string | null;
}): Promise<{ error?: string }> {
  const u = await requireSuper();
  const db = createAdminClient();
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (input.status) patch.status = input.status;
  if (input.nextCallAt !== undefined) patch.next_call_at = input.nextCallAt || null;
  if (input.lostReason !== undefined) patch.lost_reason = input.lostReason?.trim() || null;
  if (input.status === 'won' || input.status === 'lost') patch.next_call_at = null;
  const { error } = await db.from('leads').update(patch).eq('id', input.id);
  if (error) return { error: error.message };
  const events: string[] = [];
  if (input.status) events.push(`Holat: ${STATUS_LABEL[input.status]}${input.status === 'lost' && input.lostReason ? ` — ${input.lostReason}` : ''}`);
  if (input.nextCallAt) events.push(`Keyingi qo'ng'iroq: ${input.nextCallAt.split('-').reverse().join('.')}`);
  if (events.length) await db.from('lead_notes').insert({ lead_id: input.id, text: events.join('; '), kind: 'status', author: u.fullName ?? null });
  revalidatePath('/superadmin/leads');
  return {};
}

export async function addLeadNoteAction(input: { id: string; text: string; kind?: 'note' | 'call' }): Promise<{ error?: string }> {
  const u = await requireSuper();
  const text = input.text.trim().slice(0, 1000);
  if (!text) return { error: 'Izoh yozing' };
  const db = createAdminClient();
  const { error } = await db.from('lead_notes').insert({ lead_id: input.id, text, kind: input.kind ?? 'note', author: u.fullName ?? null });
  if (error) return { error: error.message };
  await db.from('leads').update({ updated_at: new Date().toISOString() }).eq('id', input.id);
  revalidatePath('/superadmin/leads');
  return {};
}

/** Qo'ng'iroq yoki tanish orqali kelgan arizani qo'lda qo'shish. */
export async function createLeadManualAction(input: {
  name: string;
  phone: string;
  business?: string;
  businessType?: string;
  plan?: string;
  note?: string;
}): Promise<{ error?: string }> {
  const u = await requireSuper();
  const name = input.name.trim();
  const digits = input.phone.replace(/\D/g, '');
  if (name.length < 2) return { error: 'Ismni yozing' };
  if (digits.length < 9) return { error: "Telefon noto'g'ri" };
  const phone = digits.length === 9 ? '+998' + digits : '+' + digits;
  const db = createAdminClient();
  const { data, error } = await db
    .from('leads')
    .insert({
      name,
      phone,
      business: input.business?.trim() || null,
      business_type: input.businessType || null,
      plan: input.plan || null,
      source: 'manual',
    })
    .select('id')
    .single();
  if (error) return { error: error.message };
  if (input.note?.trim()) await db.from('lead_notes').insert({ lead_id: (data as any).id, text: input.note.trim(), author: u.fullName ?? null });
  revalidatePath('/superadmin/leads');
  return {};
}

export async function setLeadStatusAction(id: string, status: LeadStatus) {
  await updateLeadAction({ id, status });
}

export async function getLeadAction(id: string) {
  await requireSuper();
  const { data } = await createAdminClient().from('leads').select('*').eq('id', id).maybeSingle();
  return data as { id: string; name: string; phone: string; business: string | null; plan: string | null } | null;
}
