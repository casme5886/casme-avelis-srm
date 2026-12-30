import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import * as ai from '@/lib/support/ai-support';

// 🛟 AI Agent Markazi (Sardorning agentlar serveri) uchun: support chatlar holati, AI loyihalari,
// operator namunalari va AI savollari. Kalit: Bosh admin → Yordam → «AI Agent Markazi» bo'limida yaratiladi.
export const dynamic = 'force-dynamic';

async function guard(req: Request) {
  const token = req.headers.get('x-agent-token');
  return ai.checkAgentToken(token);
}
const dayStart = () => { const d = new Date(Date.now() + 5 * 3600_000); d.setUTCHours(0, 0, 0, 0); return new Date(d.getTime() - 5 * 3600_000).toISOString(); };

export async function GET(req: Request) {
  if (!(await guard(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const url = new URL(req.url);
  if (url.searchParams.get('ping')) return NextResponse.json({ ok: true });
  const db = createAdminClient();
  const since7 = new Date(Date.now() - 7 * 86400_000).toISOString();
  const today = dayStart();

  // Javob kutayotgan suhbatlar
  const { data: open } = await db.from('support_tickets').select('tenant_id').neq('status', 'resolved').order('updated_at', { ascending: false }).limit(200);
  const tenantIds = [...new Set(((open ?? []) as any[]).map((t) => t.tenant_id))];
  const { data: tn } = tenantIds.length ? await db.from('tenants').select('id, name').in('id', tenantIds) : { data: [] as any[] };
  const threads: any[] = [];
  for (const tid of tenantIds.slice(0, 60)) {
    const msgs = await ai.tenantMessages(tid, 12);
    const draft = await ai.getDraft(tid);
    const waiting = ai.waitingForHuman(msgs);
    // Operator kerak: AI loyiha qoldirgan yoki biznes xabariga hali hech kim (AI ham) javob bermagan
    if (!waiting.length || (!draft && msgs[msgs.length - 1]?.from_merko)) continue;
    threads.push({
      tenant_id: tid, tenant_name: ((tn ?? []) as any[]).find((x) => x.id === tid)?.name ?? '—',
      waiting_text: waiting.map((m) => m.body.replace(ai.IMG_RE, (_x, u) => `[rasm: ${u}]`)).join('\n').slice(0, 3000), last_at: waiting[waiting.length - 1].created_at, last_msg_id: waiting[waiting.length - 1].id,
      messages: msgs.map((m) => ({ from_merko: m.from_merko, author: m.author_name, body: m.body.slice(0, 1500), at: m.created_at })),
      draft,
    });
  }

  const [{ count: aiToday }, { count: escToday }, { data: q7 }] = await Promise.all([
    db.from('support_ai_log').select('id', { count: 'exact', head: true }).gte('created_at', today),
    db.from('support_ai_log').select('id', { count: 'exact', head: true }).gte('created_at', today).eq('escalated', true),
    db.from('support_ai_log').select('question, escalated, role, created_at').gte('created_at', since7).order('created_at', { ascending: false }).limit(400),
  ]);
  const { count: merkoToday } = await db.from('support_messages').select('id', { count: 'exact', head: true }).eq('from_merko', true).gte('created_at', today);
  // AI sifati (7 kun): support chatdagi AI javoblari, operatorga o'tganlari va 👍/👎
  const [{ count: chat7 }, { count: chatEsc7 }, { count: up7 }, { count: down7 }] = await Promise.all([
    db.from('support_ai_log').select('id', { count: 'exact', head: true }).gte('created_at', since7).eq('role', 'chat'),
    db.from('support_ai_log').select('id', { count: 'exact', head: true }).gte('created_at', since7).eq('role', 'chat').eq('escalated', true),
    db.from('support_messages').select('id', { count: 'exact', head: true }).gte('created_at', since7).eq('ai_rating', 1),
    db.from('support_messages').select('id', { count: 'exact', head: true }).gte('created_at', since7).eq('ai_rating', -1),
  ]);
  const resolved7 = chat7 ? Math.round((100 * ((chat7 ?? 0) - (chatEsc7 ?? 0) - (down7 ?? 0))) / chat7) : null;

  return NextResponse.json({
    at: new Date().toISOString(),
    stats: { ai_today: aiToday ?? 0, escalated_today: escToday ?? 0, ai_7d: (q7 ?? []).length, waiting: threads.length, auto_today: await ai.autoToday(), merko_replies_today: merkoToday ?? 0, resolved_pct_7d: resolved7 !== null ? Math.max(0, resolved7) : null, thumbs_up_7d: up7 ?? 0, thumbs_down_7d: down7 ?? 0 },
    auto: await ai.getSetting<boolean>('support_ai_auto', true),
    threads: threads.sort((a, b) => a.last_at.localeCompare(b.last_at)),
    examples: await ai.getSetting<ai.SupportExample[]>('ai_support_examples', []),
    learned: await ai.getSetting<string[]>('ai_support_learned', []),
    questions7d: ((q7 ?? []) as any[]).map((r) => ({ q: String(r.question).slice(0, 400), escalated: r.escalated, role: r.role, at: r.created_at })),
  });
}

export async function POST(req: Request) {
  if (!(await guard(req))) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  try {
    switch (b?.action) {
      case 'reply': {
        const tid = String(b.tenant_id ?? '');
        const waiting = ai.waitingForHuman(await ai.tenantMessages(tid, 12));
        if (!waiting.length) return NextResponse.json({ error: 'Bu suhbatga allaqachon javob berilgan' }, { status: 409 });
        if (b.last_msg_id && waiting[waiting.length - 1].id !== b.last_msg_id) return NextResponse.json({ error: 'Biznes yangi xabar yozdi — loyihani qayta ko‘ring' }, { status: 409 });
        await ai.recordExample(tid, waiting, String(b.text ?? ''));
        await ai.sendAsMerko(tid, String(b.text ?? ''), 'Merko');
        return NextResponse.json({ ok: true });
      }
      case 'skip': await ai.skipDraft(String(b.tenant_id ?? '')); return NextResponse.json({ ok: true });
      case 'notify': {
        // Merko IT: tuzatilgan muammo haqida shikoyat qilgan biznesga xabar (Sardor tasdiqlagan matn)
        const tid = String(b.tenant_id ?? ''), text = String(b.text ?? '').trim().slice(0, 1500);
        if (!tid || !text) throw new Error("tenant_id va text kerak");
        await ai.sendAsMerko(tid, text, 'Merko');
        return NextResponse.json({ ok: true });
      }
      case 'redraft': await ai.onTenantMessage(String(b.tenant_id ?? ''), { escalated: true }); return NextResponse.json({ ok: true });
      case 'learn': {
        const text = String(b.text ?? '').trim().slice(0, 600);
        if (!text) throw new Error("Bo'sh");
        const list = await ai.getSetting<string[]>('ai_support_learned', []);
        if (!list.includes(text)) list.push(text);
        await ai.setSetting('ai_support_learned', list.slice(-120));
        return NextResponse.json({ ok: true, count: list.length });
      }
      case 'unlearn': {
        const list = await ai.getSetting<string[]>('ai_support_learned', []);
        const i = Number(b.index);
        if (i >= 0 && i < list.length) list.splice(i, 1);
        await ai.setSetting('ai_support_learned', list);
        return NextResponse.json({ ok: true, count: list.length });
      }
      case 'examples_done': {
        const ids = new Set<string>((Array.isArray(b.ids) ? b.ids : []).map(String));
        const list = await ai.getSetting<ai.SupportExample[]>('ai_support_examples', []);
        await ai.setSetting('ai_support_examples', list.filter((x) => !ids.has(x.id)));
        return NextResponse.json({ ok: true });
      }
      case 'auto': await ai.setSetting('support_ai_auto', !!b.on); return NextResponse.json({ ok: true });
      default: throw new Error("Noma'lum amal");
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Xato' }, { status: 400 });
  }
}
