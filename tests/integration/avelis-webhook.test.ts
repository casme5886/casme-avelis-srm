import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createHmac } from 'crypto';

type AuditLogInsert = {
  table_name: string;
  action: string;
  new_data: { source: string; error: string; payload: unknown; timestamp: string; request_id: string };
};
const mockInsertAuditLog = vi.fn(async (_row: AuditLogInsert) => ({ error: null }));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') return { insert: mockInsertAuditLog };
      if (table === 'products') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn(async () => ({ data: [{ id: 'prod-1', sku: 'SKU-1' }], error: null })),
        };
      }
      if (table === 'customers') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn(async () => ({ data: { id: 'cust-1' }, error: null })),
        };
      }
      if (table === 'external_order_map') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn(async () => ({ data: null, error: null })),
        };
      }
      return { select: vi.fn().mockReturnThis() };
    }),
    rpc: vi.fn(async () => ({
      data: [{ out_order_id: 'order-1', out_order_number: 'AVELIS-000001', out_total_amount: 75000 }],
      error: null,
    })),
  })),
}));

vi.mock('@/lib/telegram/notify', () => ({
  safeNotify: vi.fn(async (fn: () => Promise<unknown>) => {
    await fn();
  }),
  notifyAdmins: vi.fn(async () => ({ totalRecipients: 0, sent: 0, failed: 0 })),
}));

const SECRET = 'avelis-test-secret';

function sign(body: string): string {
  return createHmac('sha256', SECRET).update(body).digest('hex');
}

function makeRequest(body: string, signature: string | null): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (signature) headers.set('x-avelis-signature', signature);
  return new NextRequest('https://test.local/api/webhooks/avelis', { method: 'POST', body, headers });
}

const validPayload = JSON.stringify({
  order_id: 'AVELIS-EXT-1',
  items: [{ product_sku: 'SKU-1', quantity: 1 }],
  customer: { full_name: 'Avelis Mijoz', phone: '+998907654321' },
});

describe('POST /api/webhooks/avelis', () => {
  beforeEach(() => {
    vi.stubEnv('AVELIS_WEBHOOK_SECRET', SECRET);
    mockInsertAuditLog.mockClear();
  });

  it('to\'g\'ri imzo bilan — 201 va order yaratiladi', async () => {
    const { POST } = await import('@/app/api/webhooks/avelis/route');
    const req = makeRequest(validPayload, sign(validPayload));

    const response = await POST(req);
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json.order.out_order_number).toBe('AVELIS-000001');
  });

  it('noto\'g\'ri imzo — 401 va audit_logs yozuvi (source=avelis)', async () => {
    const { POST } = await import('@/app/api/webhooks/avelis/route');
    const req = makeRequest(validPayload, 'notogri-imzo');

    const response = await POST(req);

    expect(response.status).toBe(401);
    const auditCall = mockInsertAuditLog.mock.calls[0][0];
    expect(auditCall.table_name).toBe('avelis_webhook');
    expect(auditCall.new_data.source).toBe('avelis');
  });

  it('Casme imzosi bilan Avelis endpointiga kirishga urinish — rad etiladi (kalitlar mustaqil)', async () => {
    const casmeSecretSign = createHmac('sha256', 'casme-test-secret').update(validPayload).digest('hex');
    const { POST } = await import('@/app/api/webhooks/avelis/route');
    const req = makeRequest(validPayload, casmeSecretSign);

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('buzilgan JSON — 400', async () => {
    const { POST } = await import('@/app/api/webhooks/avelis/route');
    const broken = '{{{';
    const req = makeRequest(broken, sign(broken));

    const response = await POST(req);
    expect(response.status).toBe(400);
  });

  it('mavjud bo\'lmagan SKU — 422', async () => {
    const payload = JSON.stringify({
      order_id: 'AVELIS-EXT-2',
      items: [{ product_sku: 'NOTOGRI-SKU', quantity: 1 }],
      customer: { full_name: 'Test', phone: '+998900000000' },
    });
    const { POST } = await import('@/app/api/webhooks/avelis/route');
    const req = makeRequest(payload, sign(payload));

    const response = await POST(req);
    expect(response.status).toBe(422);
  });
});
