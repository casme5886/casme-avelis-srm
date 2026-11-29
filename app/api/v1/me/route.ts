import { NextResponse } from 'next/server';
import { withApi } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** Kalitni tekshirish: qaysi biznes, qanday ruxsatlar. */
export const GET = withApi({}, async (_req, ctx) =>
  NextResponse.json({
    data: {
      business: { id: ctx.tenant.id, name: ctx.tenant.name, slug: ctx.tenant.slug },
      scopes: ctx.scopes,
      warehouse_ids: ctx.warehouseIds,
    },
  })
);
