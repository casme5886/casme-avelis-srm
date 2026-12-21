'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';

// =====================================================================
// 💬 CHAT: biznes ↔ Merko. Har bir biznes bilan bitta suhbat — uning barcha
// murojaatlari (support_tickets) xabarlari bitta oqimda ko'rsatiladi.
// Yangi xabar ochiq murojaatga yoziladi, yo'q bo'lsa yangisi ochiladi.
// =====================================================================

export type ChatMsg = { id: string; ticket_id: string; from_merko: boolean; author_name: string | null; body: string; created_at: string; subject?: string; ai_rating?: number | null };
export type ChatThread = {
  tenant_id: string;
  tenant_name: string;
  last_body: string;
  last_at: string;
  last_from_merko: boolean;
  waiting: number; // javob kutayotgan biznes xabarlari
  open: boolean;
};

const esc = (t: string) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

async function superUser() {
  const { requireSuperAccess } = await import('@/lib/superadmin/guard');
  return requireSuperAccess('support');
}
async function tenantUser() {
  const u = await getCurrentUser();
  if (!u?.tenantId) throw new Error("Ruxsat yo'q");
  return u;
}

async function messagesOf(tenantId: string, limit = 300, ownerId: string | null = null): Promise<ChatMsg[]> {
  const db = createAdminClient();
  let tq = db.from('support_tickets').select('id, subject').eq('tenant_id', tenantId);
  // Har bir xodimning suhbati alohida: faqat o'zi ochgan murojaatlar
  if (ownerId) tq = tq.eq('created_by', ownerId);
  const { data: ts } = await tq;
  const tickets = (ts ?? []) as { id: string; subject: string }[];
  if (!tickets.length) return [];
  const { data: ms } = await db
    .from('support_messages')
    .select('id, ticket_id, from_merko, author_name, body, created_at, ai_rating')
    .in('ticket_id', tickets.map((t) => t.id))
    .order('created_at', { ascending: false })
    .limit(limit);
  const subj = new Map(tickets.map((t) => [t.id, t.subject]));
  return ((ms ?? []) as ChatMsg[]).reverse().map((m) => ({ ...m, subject: subj.get(m.ticket_id) }));
}

/** Ochiq murojaat (yo'q bo'lsa — yangisi) */
async function openTicket(tenantId: string, authorId: string | null, authorName: string, subject: string, ownerId: string | null = null): Promise<string> {
  const db = createAdminClient();
  let q = db
    .from('support_tickets')
    .select('id')
    .eq('tenant_id', tenantId)
    .neq('status', 'resolved');
  if (ownerId) q = q.eq('created_by', ownerId);
  const { data: t } = await q
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (t) return (t as any).id;
  const { data: n, error } = await db
    .from('support_tickets')
    .insert({ tenant_id: tenantId, created_by: authorId, author_name: authorName, subject, status: 'new', last_from: 'tenant' } as any)
    .select('id')
    .single();
  if (error || !n) throw new Error(error?.message ?? 'Suhbat ochilmadi');
  return (n as any).id;
}

// ---------- Merko (bosh admin) ----------
export async function listChatThreadsAction(): Promise<ChatThread[]> {
  await superUser();
  const db = createAdminClient();
  const { data: ts } = await db.from('support_tickets').select('id, tenant_id, status, last_from, updated_at').order('updated_at', { ascending: false }).limit(1000);
  const tickets = (ts ?? []) as any[];
  if (!tickets.length) return [];
  const byTenant = new Map<string, any[]>();
  for (const t of tickets) byTenant.set(t.tenant_id, [...(byTenant.get(t.tenant_id) ?? []), t]);
  const tids = [...byTenant.keys()];
  const [{ data: tn }, { data: ms }] = await Promise.all([
    db.from('tenants').select('id, name').in('id', tids),
    db.from('support_messages').select('ticket_id, from_merko, body, created_at').in('ticket_id', tickets.map((t) => t.id)).order('created_at', { ascending: false }).limit(3000),
  ]);
  const tOf = new Map(tickets.map((t) => [t.id, t.tenant_id]));
  const msgs = new Map<string, any[]>();
  for (const m of (ms ?? []) as any[]) {
    const tid = tOf.get(m.ticket_id);
    if (tid) msgs.set(tid, [...(msgs.get(tid) ?? []), m]);
  }
  const out: ChatThread[] = tids.map((tid) => {
    const list = msgs.get(tid) ?? []; // yangidan eskiga
    let waiting = 0;
    for (const m of list) {
      if (m.from_merko) break;
      waiting++;
    }
    const last = list[0];
    return {
      tenant_id: tid,
      tenant_name: ((tn ?? []) as any[]).find((x) => x.id === tid)?.name ?? '—',
      last_body: last?.body ?? '',
      last_at: last?.created_at ?? byTenant.get(tid)![0].updated_at,
      last_from_merko: !!last?.from_merko,
      waiting: byTenant.get(tid)!.some((t) => t.status !== 'resolved') ? waiting : 0,
      open: byTenant.get(tid)!.some((t) => t.status !== 'resolved'),
    };
  });
  return out.sort((a, b) => b.last_at.localeCompare(a.last_at));
}

export async function getChatAction(tenantId: string): Promise<{ tenant: { id: string; name: string; contact_phone: string | null; plan_name: string | null }; messages: ChatMsg[] }> {
  await superUser();
  const { data: t } = await createAdminClient().from('tenants').select('id, name, contact_phone, plan_name').eq('id', tenantId).maybeSingle();
  if (!t) throw new Error('Biznes topilmadi');
  return { tenant: t as any, messages: await messagesOf(tenantId) };
}

export async function sendMerkoChatAction(tenantId: string, body: string): Promise<{ error?: string }> {
  const u = await superUser();
  const text = String(body ?? '').trim().slice(0, 4000);
  if (!text) return { error: "Xabar bo'sh" };
  const db = createAdminClient();
  // Operator javobi — AI uchun namuna (AI Agent Markazi undan umumiy bilim taklif qiladi)
  try {
    const ai = await import('@/lib/support/ai-support');
    const waiting = ai.waitingForHuman(await ai.tenantMessages(tenantId));
    if (waiting.length) await ai.recordExample(tenantId, waiting, text);
    await createAdminClient().from('platform_settings').delete().eq('key', `support_draft:${tenantId}`);
  } catch {
    /* namuna saqlanmasa ham xabar ketadi */
  }
  const ticketId = await openTicket(tenantId, u.id, 'Merko', 'Merko jamoasi bilan suhbat');
  await db.from('support_messages').insert({ ticket_id: ticketId, from_merko: true, author_name: 'Merko', body: text } as any);
  await db.from('support_tickets').update({ status: 'open', last_from: 'merko', updated_at: new Date().toISOString() } as any).eq('id', ticketId);
  const { notifyAdmins } = await import('@/lib/telegram/notify');
  await notifyAdmins(`💬 <b>Merko</b>: ${esc(text.slice(0, 800))}\n\nJavob berish: Yordam → Merko bilan chat`, { tenantId, relatedType: 'support' } as any).catch(() => null);
  revalidatePath('/superadmin/support');
  return {};
}

export async function resolveChatAction(tenantId: string): Promise<{ error?: string }> {
  await superUser();
  const { error } = await createAdminClient().from('support_tickets').update({ status: 'resolved', updated_at: new Date().toISOString() } as any).eq('tenant_id', tenantId).neq('status', 'resolved');
  if (error) return { error: error.message };
  revalidatePath('/superadmin/support');
  return {};
}

// ---------- Biznes tomoni ----------
export async function getMyChatAction(scope: 'mine' | 'all' = 'mine'): Promise<ChatMsg[]> {
  const u = await tenantUser();
  // Admin xohlasa barcha xodimlarning Merko bilan yozishmalarini ko'radi
  if (scope === 'all' && u.role === 'admin') return messagesOf(u.tenantId!);
  return messagesOf(u.tenantId!, 300, u.id);
}

export async function sendMyChatAction(body: string, opts: { page?: string | null } = {}): Promise<{ error?: string }> {
  const u = await tenantUser();
  const text = String(body ?? '').trim().slice(0, 4000);
  if (!text) return { error: "Xabar bo'sh" };
  const db = createAdminClient();
  const ticketId = await openTicket(u.tenantId!, u.id, u.fullName, text.slice(0, 80), u.id);
  await db.from('support_messages').insert({ ticket_id: ticketId, from_merko: false, author_name: u.fullName, body: text } as any);
  await db.from('support_tickets').update({ status: 'open', last_from: 'tenant', updated_at: new Date().toISOString() } as any).eq('id', ticketId);
  // AI support agenti darhol javob beradi (eng ko'pi 30 soniya kutamiz; kechiksa fonda davom etadi)
  const tenantId = u.tenantId!;
  const job = import('@/lib/support/ai-support')
    .then((m) => m.onTenantMessage(tenantId, { escalated: text.startsWith('🤖 AI yordamchi hal qila olmadi'), userId: u.id, webSession: true, page: typeof opts.page === 'string' && opts.page.startsWith('/') ? opts.page.slice(0, 120) : null }))
    .catch((e) => console.error('[support-ai]', e instanceof Error ? e.message : e));
  const { data: tn } = await db.from('tenants').select('name').eq('id', tenantId).maybeSingle();
  const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
  void notifySuperadmins(`💬 <b>${esc((tn as any)?.name ?? '')}</b> · ${esc(u.fullName)}\n${esc(text.slice(0, 800))}`);
  await Promise.race([job, new Promise((r) => setTimeout(r, 30_000))]);
  revalidatePath('/help/support');
  return {};
}

// ---------- AI support agenti (bosh admin) ----------
export async function getSupportDraftAction(tenantId: string): Promise<{ text: string; note: string } | null> {
  await superUser();
  const { getDraft } = await import('@/lib/support/ai-support');
  const d = await getDraft(tenantId);
  return d ? { text: d.text, note: d.note } : null;
}
export async function skipSupportDraftAction(tenantId: string): Promise<void> {
  await superUser();
  const { skipDraft } = await import('@/lib/support/ai-support');
  await skipDraft(tenantId);
}
export async function getAgentLinkAction(): Promise<{ linked: boolean; auto: boolean }> {
  await superUser();
  const { getSetting } = await import('@/lib/support/ai-support');
  return { linked: !!(await getSetting<string>('agent_api_token_hash', '')), auto: await getSetting<boolean>('support_ai_auto', true) };
}
/** Faqat asosiy bosh admin: AI Agent Markazi uchun yangi kalit (eskisi bekor bo'ladi). Kalit faqat bir marta ko'rsatiladi. */
export async function createAgentTokenAction(): Promise<{ token?: string; error?: string }> {
  const u = await superUser();
  if ((u as any).superPerms != null) return { error: 'Faqat asosiy bosh admin' };
  const { createAgentToken } = await import('@/lib/support/ai-support');
  return { token: await createAgentToken() };
}
export async function setSupportAiAutoAction(on: boolean): Promise<void> {
  await superUser();
  const { setSetting } = await import('@/lib/support/ai-support');
  await setSetting('support_ai_auto', !!on);
}

// ---------- Biznes: skrinshot va AI javobiga baho ----------
const IMG_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' };
/** Support chat uchun skrinshot: R2'ga taxmin qilib bo'lmaydigan nom bilan yuklanadi. */
export async function uploadSupportImageAction(form: FormData): Promise<{ url?: string; error?: string }> {
  const u = await tenantUser();
  const f = form.get('file') as File | null;
  if (!f || typeof f === 'string') return { error: 'Fayl topilmadi' };
  const ext = IMG_TYPES[f.type];
  if (!ext) return { error: 'Faqat rasm (JPG, PNG, WEBP)' };
  if (f.size > 6 * 1024 * 1024) return { error: 'Rasm 6 MB dan kichik bo‘lsin' };
  const { randomBytes } = await import('crypto');
  const path = `support/${u.tenantId}/${Date.now()}-${randomBytes(16).toString('hex')}.${ext}`;
  const { uploadToR2, getR2PublicUrl } = await import('@/lib/utils/r2-client');
  const r = await uploadToR2(path, f, { contentType: f.type, cacheControl: '31536000' });
  if (r.error) return { error: r.error };
  return { url: getR2PublicUrl(path) };
}

export async function rateAiMessageAction(messageId: string, value: 1 | -1): Promise<{ error?: string }> {
  const u = await tenantUser();
  if (value !== 1 && value !== -1) return { error: 'Noto‘g‘ri baho' };
  try {
    const { rateAiMessage } = await import('@/lib/support/ai-support');
    await rateAiMessage(u.tenantId!, String(messageId), value, u.id);
    return {};
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Xato' };
  }
}

// ---------- AI amallari: kirim / narx ro'yxati (tasdiq bilan) ----------
export async function getAiProposalAction(id: string) {
  const u = await tenantUser();
  const { getProposal } = await import('@/lib/support/ai-actions');
  const p = await getProposal(String(id), u.tenantId!);
  if (!p || p.user_id !== u.id) return null;
  return { id: p.id, kind: p.kind, items: p.items, status: p.status, result: p.result };
}
export async function confirmAiProposalAction(id: string): Promise<{ result?: string; error?: string }> {
  const u = await tenantUser();
  try {
    const { executeProposal } = await import('@/lib/support/ai-actions');
    const result = await executeProposal(String(id), u.id);
    const { sendAsMerko, AI_AUTHOR } = await import('@/lib/support/ai-support');
    await sendAsMerko(u.tenantId!, result, AI_AUTHOR, null, { keepDraft: true, notify: false, ownerId: u.id });
    return { result };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Xato' };
  }
}
export async function cancelAiProposalAction(id: string): Promise<void> {
  const u = await tenantUser();
  const { cancelProposal } = await import('@/lib/support/ai-actions');
  await cancelProposal(String(id), u.id);
}
export async function patchAiProposalItemAction(id: string, index: number, patch: { qty?: number | null; cost?: number | null; new_price?: number | null }) {
  const u = await tenantUser();
  const { patchProposalItem } = await import('@/lib/support/ai-actions');
  const p = await patchProposalItem(String(id), u.id, Number(index), patch);
  return { id: p.id, kind: p.kind, items: p.items, status: p.status, result: p.result };
}
