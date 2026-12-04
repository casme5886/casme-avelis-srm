'use server';

import { revalidatePath } from 'next/cache';
import { createAdminClient } from '@/lib/supabase/admin';
import { getCurrentUser } from '@/lib/auth/get-current-user';

// =====================================================================
// YORDAM: murojaatlar (biznes ↔ Merko), xatolar jurnali, bosh admin
// harakatlari jurnali. Hammasi service-role orqali, har amalda qat'iy
// tekshiruv (biznes faqat o'z murojaatini ko'radi).
// =====================================================================

export type Ticket = {
  id: string;
  tenant_id: string;
  subject: string;
  status: 'new' | 'open' | 'resolved';
  last_from: 'tenant' | 'merko';
  author_name: string | null;
  created_at: string;
  updated_at: string;
  tenant_name?: string;
};
export type TicketMessage = { id: string; ticket_id: string; from_merko: boolean; author_name: string | null; body: string; created_at: string };

async function me() {
  const u = await getCurrentUser();
  if (!u) throw new Error("Ruxsat yo'q");
  return u;
}

// ---------- Biznes tomoni ----------
export async function listMyTicketsAction(): Promise<Ticket[]> {
  const u = await me();
  if (!u.tenantId) return [];
  const { data } = await createAdminClient()
    .from('support_tickets')
    .select('*')
    .eq('tenant_id', u.tenantId)
    .order('updated_at', { ascending: false })
    .limit(50);
  return (data ?? []) as Ticket[];
}

export async function getTicketAction(ticketId: string): Promise<{ ticket: Ticket; messages: TicketMessage[] } | null> {
  const u = await me();
  const db = createAdminClient();
  const { data: t } = await db.from('support_tickets').select('*').eq('id', ticketId).maybeSingle();
  if (!t) return null;
  if ((t as any).tenant_id !== u.tenantId) {
    if (!u.isSuperadmin) return null;
    await requireSuper();
  }
  const { data: m } = await db.from('support_messages').select('*').eq('ticket_id', ticketId).order('created_at');
  let tenant_name: string | undefined;
  if (u.isSuperadmin) {
    const { data: tn } = await db.from('tenants').select('name').eq('id', (t as any).tenant_id).maybeSingle();
    tenant_name = (tn as any)?.name;
  }
  return { ticket: { ...(t as Ticket), tenant_name }, messages: (m ?? []) as TicketMessage[] };
}

export async function createTicketAction(input: { subject: string; body: string }): Promise<{ id?: string; error?: string }> {
  const u = await me();
  if (!u.tenantId) return { error: "Biznes topilmadi" };
  const subject = (input.subject ?? '').trim().slice(0, 140);
  const body = (input.body ?? '').trim().slice(0, 4000);
  if (subject.length < 3 || body.length < 3) return { error: 'Mavzu va xabarni yozing' };
  const db = createAdminClient();
  const { data: t, error } = await db
    .from('support_tickets')
    .insert({ tenant_id: u.tenantId, created_by: u.id, author_name: u.fullName, subject, status: 'new', last_from: 'tenant' } as any)
    .select('id')
    .single();
  if (error || !t) return { error: error?.message ?? 'Xatolik' };
  await db.from('support_messages').insert({ ticket_id: (t as any).id, from_merko: false, author_name: u.fullName, body } as any);
  const { data: tn } = await db.from('tenants').select('name').eq('id', u.tenantId).maybeSingle();
  const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
  await notifySuperadmins(`🆘 <b>Yangi murojaat</b>\n${(tn as any)?.name ?? ''} · ${u.fullName ?? ''}\n\n<b>${esc(subject)}</b>\n${esc(body.slice(0, 600))}`);
  revalidatePath('/help/support');
  return { id: (t as any).id };
}

export async function replyTicketAction(ticketId: string, body: string, asMerko = false): Promise<{ error?: string }> {
  const u = await me();
  const text = (body ?? '').trim().slice(0, 4000);
  if (!text) return { error: 'Xabar bo\'sh' };
  const db = createAdminClient();
  const { data: t } = await db.from('support_tickets').select('id, tenant_id, subject').eq('id', ticketId).maybeSingle();
  if (!t) return { error: 'Topilmadi' };
  const fromMerko = !!u.isSuperadmin && (asMerko || (t as any).tenant_id !== u.tenantId);
  if (fromMerko) await requireSuper();
  if (!fromMerko && (t as any).tenant_id !== u.tenantId) return { error: "Ruxsat yo'q" };
  await db.from('support_messages').insert({ ticket_id: ticketId, from_merko: fromMerko, author_name: fromMerko ? 'Merko' : u.fullName, body: text } as any);
  await db
    .from('support_tickets')
    .update({ status: fromMerko ? 'open' : 'open', last_from: fromMerko ? 'merko' : 'tenant', updated_at: new Date().toISOString() } as any)
    .eq('id', ticketId);
  if (fromMerko) {
    const { notifyAdmins } = await import('@/lib/telegram/notify');
    await notifyAdmins(`💬 <b>Merko javob berdi</b>: ${esc((t as any).subject)}\n\n${esc(text.slice(0, 800))}\n\nYordam → Murojaatlar bo'limida ko'ring.`, {
      tenantId: (t as any).tenant_id,
      relatedType: 'support',
    } as any).catch(() => null);
  } else {
    const { notifySuperadmins } = await import('@/lib/telegram/notify-super');
    await notifySuperadmins(`💬 Murojaatga javob: <b>${esc((t as any).subject)}</b>\n${u.fullName ?? ''}: ${esc(text.slice(0, 600))}`);
  }
  revalidatePath('/help/support');
  revalidatePath('/superadmin/support');
  return {};
}

// ---------- Bosh admin tomoni ----------
async function requireSuper() {
  const { requireSuperAccess } = await import('@/lib/superadmin/guard');
  return requireSuperAccess('support');
}

export async function listAllTicketsAction(): Promise<Ticket[]> {
  await requireSuper();
  const db = createAdminClient();
  const { data } = await db.from('support_tickets').select('*').order('updated_at', { ascending: false }).limit(200);
  const rows = (data ?? []) as Ticket[];
  const ids = Array.from(new Set(rows.map((r) => r.tenant_id)));
  const { data: tn } = ids.length ? await db.from('tenants').select('id, name').in('id', ids) : { data: [] as any[] };
  return rows.map((r) => ({ ...r, tenant_name: ((tn ?? []) as any[]).find((x) => x.id === r.tenant_id)?.name ?? '' }));
}

export async function setTicketStatusAction(ticketId: string, status: 'new' | 'open' | 'resolved'): Promise<{ error?: string }> {
  await requireSuper();
  const { error } = await createAdminClient().from('support_tickets').update({ status, updated_at: new Date().toISOString() } as any).eq('id', ticketId);
  if (error) return { error: error.message };
  revalidatePath('/superadmin/support');
  return {};
}

export async function listAppErrorsAction() {
  await requireSuper();
  const db = createAdminClient();
  const { data } = await db.from('app_errors').select('*').order('created_at', { ascending: false }).limit(200);
  const rows = (data ?? []) as any[];
  const ids = Array.from(new Set(rows.map((r) => r.tenant_id).filter(Boolean)));
  const { data: tn } = ids.length ? await db.from('tenants').select('id, name').in('id', ids) : { data: [] as any[] };
  return rows.map((r) => ({ ...r, tenant_name: ((tn ?? []) as any[]).find((x) => x.id === r.tenant_id)?.name ?? '' })) as {
    id: string;
    tenant_name: string;
    path: string | null;
    message: string | null;
    digest: string | null;
    user_agent: string | null;
    created_at: string;
  }[];
}

/** Xatolarni tozalash (hammasi yoki tanlangan id'lar) */
export async function clearAppErrorsAction(ids?: string[]): Promise<{ error?: string }> {
  await requireSuper();
  const db = createAdminClient();
  const q = ids && ids.length ? db.from('app_errors').delete().in('id', ids.slice(0, 500)) : db.from('app_errors').delete().gte('created_at', '1970-01-01');
  const { error } = await q;
  if (error) return { error: error.message };
  revalidatePath('/superadmin/support');
  return {};
}

export async function listSuperAuditAction() {
  await requireSuper();
  const db = createAdminClient();
  const { data } = await db.from('superadmin_audit').select('*').order('created_at', { ascending: false }).limit(300);
  const rows = (data ?? []) as any[];
  const ids = Array.from(new Set(rows.map((r) => r.tenant_id).filter(Boolean)));
  const { data: tn } = ids.length ? await db.from('tenants').select('id, name').in('id', ids) : { data: [] as any[] };
  return rows.map((r) => ({ ...r, tenant_name: ((tn ?? []) as any[]).find((x) => x.id === r.tenant_id)?.name ?? '' })) as {
    id: string;
    actor_name: string | null;
    tenant_name: string;
    action: string;
    details: string | null;
    created_at: string;
  }[];
}

function esc(s: string) {
  return s.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' })[c]!);
}
