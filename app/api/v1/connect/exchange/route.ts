import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { apiError, generateKey } from '@/lib/api/auth';
import { getTenantById } from '@/lib/tenant/server';
import { MARKETHUB_APP, hashCode } from '@/lib/integrations/markethub';

export const dynamic = 'force-dynamic';

/**
 * POST /api/v1/connect/exchange { code } — MarketHub bir martalik kodni almashtirib,
 * shu biznes uchun API kalit oladi. Kod 10 daqiqa va faqat bir marta amal qiladi.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { code?: unknown };
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(code)) return apiError(400, 'invalid_code', "Ulash kodi noto'g'ri");
  const db = createAdminClient();
  const hash = hashCode(code);
  // Bir martalik: used_at bo'sh bo'lsagina belgilaymiz (bir vaqtda ikki so'rov kelsa ham bittasi o'tadi)
  const { data: row } = await db
    .from('integration_connect_codes')
    .update({ used_at: new Date().toISOString() } as any)
    .eq('code_hash', hash)
    .is('used_at', null)
    .gt('expires_at', new Date().toISOString())
    .select('tenant_id, app, created_by')
    .maybeSingle();
  if (!row || (row as any).app !== MARKETHUB_APP) return apiError(410, 'code_expired', "Ulash kodi eskirgan yoki ishlatilgan. Merko → Ilovalar'dan qayta ulang.");
  const tid = (row as any).tenant_id as string;
  const tenant = await getTenantById(tid);
  if (!tenant) return apiError(404, 'not_found', 'Biznes topilmadi');

  // Oldingi MarketHub kalitlari bekor qilinadi — har doim bitta faol kalit.
  await db.from('api_keys').update({ revoked_at: new Date().toISOString() }).eq('tenant_id', tid).eq('name', 'MarketHub').is('revoked_at', null);
  const k = generateKey();
  const { error } = await db.from('api_keys').insert({
    tenant_id: tid,
    name: 'MarketHub',
    prefix: k.prefix,
    key_hash: k.hash,
    scopes: ['read', 'write'],
    resources: ['products', 'stock', 'orders'],
    warehouse_ids: null,
    expires_at: null,
    allowed_ips: null,
    created_by: (row as any).created_by ?? null,
  } as any);
  if (error) return apiError(500, 'db_error', error.message);
  let userName = '';
  if ((row as any).created_by) {
    const { data: p } = await db.from('profiles').select('full_name').eq('id', (row as any).created_by).maybeSingle();
    userName = String((p as any)?.full_name ?? '');
  }
  return NextResponse.json({ api_key: k.key, tenant: { id: tid, name: (tenant as any).name, slug: (tenant as any).slug }, user: { name: userName } });
}
