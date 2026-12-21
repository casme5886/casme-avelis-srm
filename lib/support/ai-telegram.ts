import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { appUrl } from '@/lib/config/app-url';
import { AI_AUTHOR, IMG_RE, onTenantMessage, tenantMessages } from './ai-support';

// Xodimlar Telegram botida oddiy matn yozsa (buyruq emas) — savol Merko support chatiga tushadi,
// AI darhol javob beradi va javob shu Telegram chatiga qaytadi. Operator kerak bo'lsa — loyiha tayyorlanadi.
const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** AI javobini Telegram HTML'iga moslaydi: havolalar va amal tugmalari ilova manziliga. */
function toTelegram(body: string): string {
  const base = appUrl();
  let out = esc(body.replace(IMG_RE, '[rasm]'));
  out = out.replace(/\[\[PROPOSAL:[0-9a-f-]{36}\]\]/g, `\n📋 Ro'yxat tayyor — <a href="${base}/help/support">ilovada tekshirib tasdiqlang</a>`);
  out = out.replace(/\[\[ACTION:([^|\]]{1,40})\|(\/[^\]\s]{0,300})\]\]/g, (_a, label, url) => `\n👉 <a href="${base}${url}">${label}</a>`);
  out = out.replace(/\[([^\]]{1,80})\]\((\/[^\s)]{0,200})\)/g, (_a, label, url) => `<a href="${base}${url}">${label}</a>`);
  out = out.replace(/\*\*([^*]{1,200})\*\*/g, '<b>$1</b>');
  return out;
}

export async function askFromTelegram(chatId: number, text: string): Promise<string | null> {
  const db = createAdminClient();
  const { data } = await db
    .from('telegram_users')
    .select('employee_id, profiles!inner(full_name, role, is_active, tenant_id, is_superadmin)')
    .eq('chat_id', chatId)
    .eq('is_active', true)
    .maybeSingle();
  const p = (data as any)?.profiles;
  if (!p?.is_active || p.is_superadmin || !p.tenant_id) return null;
  const body = text.trim().slice(0, 2000);
  if (!body) return null;

  // Ochiq murojaatga yozamiz (yo'q bo'lsa — yangisi)
  const { data: t } = await db.from('support_tickets').select('id').eq('tenant_id', p.tenant_id).eq('created_by', (data as any).employee_id).neq('status', 'resolved').order('updated_at', { ascending: false }).limit(1).maybeSingle();
  let ticketId = (t as any)?.id as string | undefined;
  if (!ticketId) {
    const { data: n } = await db.from('support_tickets').insert({ tenant_id: p.tenant_id, created_by: (data as any).employee_id, author_name: p.full_name, subject: body.slice(0, 80), status: 'new', last_from: 'tenant' } as any).select('id').single();
    ticketId = (n as any)?.id;
  }
  if (!ticketId) return null;
  const { data: msg } = await db.from('support_messages').insert({ ticket_id: ticketId, from_merko: false, author_name: `${p.full_name} (Telegram)`, body } as any).select('id, created_at').single();
  await db.from('support_tickets').update({ status: 'open', last_from: 'tenant', updated_at: new Date().toISOString() } as any).eq('id', ticketId);

  await onTenantMessage(p.tenant_id, { userId: (data as any).employee_id, page: 'Telegram bot' });
  const after = (msg as any)?.created_at ?? new Date(0).toISOString();
  const reply = (await tenantMessages(p.tenant_id, 6, (data as any).employee_id)).reverse().find((m) => m.from_merko && m.author_name === AI_AUTHOR && m.created_at > after);
  if (!reply) return '✅ Savolingiz Merko jamoasiga yuborildi — tez orada javob beramiz.';
  return `🤖 <b>Merko AI</b>\n${toTelegram(reply.body)}\n\n<i>Davomini shu yerda yozishingiz yoki ilovada «Merko bilan chat»da ko'rishingiz mumkin.</i>`;
}
