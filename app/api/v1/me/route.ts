import { NextResponse } from 'next/server';
import { clientIp, withApi } from '@/lib/api/auth';

export const dynamic = 'force-dynamic';

/** Kalitni tekshirish: qaysi biznes, qanday ruxsatlar. */
export const GET = withApi({}, async (req, ctx) =>
  NextResponse.json({
    data: {
      business: { id: ctx.tenant.id, name: ctx.tenant.name, slug: ctx.tenant.slug, plan: ctx.tenant.plan_name, is_trial: !!ctx.tenant.is_trial },
      scopes: ctx.scopes,
      warehouse_ids: ctx.warehouseIds,
      // IP cheklovini sozlash uchun: so'rov qaysi manzildan kelgani.
      your_ip: clientIp(req) || null,
    },
  })
);
