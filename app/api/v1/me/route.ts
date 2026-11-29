import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';
import { authenticateApi } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** Kalitni tekshirish: qaysi biznes, qanday ruxsatlar. */
export async function GET(req: NextRequest) {
  const a = await authenticateApi(req);
  if ('res' in a) return a.res;
  const { tenant, scopes } = a.ctx;
  return NextResponse.json({ data: { business: { id: tenant.id, name: tenant.name, slug: tenant.slug }, scopes } });
}
