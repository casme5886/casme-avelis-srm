import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentUser } from '@/lib/auth/get-current-user';
import { createAdminClient } from '@/lib/supabase/admin';
import { readReceipt } from '@/lib/shop-orders/receipts';

/** 🧾 Bot buyurtmasi chekini ko'rsatadi — faqat shu biznes xodimiga (chek ochiq internetda yo'q). */
export async function GET(req: NextRequest) {
  const user = await getCurrentUser();
  if (!user?.tenantId || !['admin', 'menejer', 'operator', 'kassir'].includes(user.role)) return new NextResponse('Forbidden', { status: 403 });
  const id = req.nextUrl.searchParams.get('o') ?? '';
  const i = Math.max(0, Math.min(2, Number(req.nextUrl.searchParams.get('i') ?? 0) | 0));
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 });
  const { data } = await createAdminClient(user.tenantId)
    .from('shop_orders')
    .select('receipt_path, receipt_paths')
    .eq('id', id)
    .eq('tenant_id', user.tenantId)
    .maybeSingle();
  const row = data as { receipt_path: string | null; receipt_paths: string[] | null } | null;
  const paths = row?.receipt_paths?.length ? row.receipt_paths : row?.receipt_path ? [row.receipt_path] : [];
  const path = paths[i];
  if (!path) return new NextResponse('Not found', { status: 404 });
  const file = await readReceipt(path);
  if (!file) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: { 'content-type': file.mime, 'cache-control': 'private, max-age=3600' },
  });
}
