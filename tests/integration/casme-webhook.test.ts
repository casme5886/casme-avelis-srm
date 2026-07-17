import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { createHmac } from 'crypto';

/**
 * `/api/webhooks/casme` route'ining HAQIQIY kodini (signature
 * tekshiruvi, JSON parsing, SKU validatsiyasi, idempotentlik-gate,
 * audit-loglash) sinaydi — faqat Supabase (tarmoq/DB) va Telegram
 * notify qatlami mock qilinadi.
 */
type AuditLogInsert = {
  table_name: string;
  action: string;
  new_data: { source: string; error: string; payload: unknown; timestamp: string; request_id: string };
};
const mockInsertAuditLog = vi.fn(async (_row: AuditLogInsert) => ({ error: null }));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'audit_logs') {
        return { insert: mockInsertAuditLog };
      }
      if (table === 'products') {
        return {
          select: vi.fn().mockReturnThis(),
          in: vi.fn(async () => ({
            data: [{ id: 'prod-1', sku: 'SKU-1' }],
            error: null,
          })),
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
          maybeSingle: vi.fn(async () => ({ data: null, error: null })), // "yangi order" holati
        };
      }
      return { select: vi.fn().mockReturnThis() };
    }),
    rpc: vi.fn(async () => ({
      data: [{ out_order_id: 'order-1', out_order_number: 'CASME-000001', out_total_amount: 100000 }],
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

const SECRET = 'casme-test-secret';

function sign(body: string): string {
  return createHmac('sha256', SECRET).update(body).digest('hex');
}

function makeRequest(body: string, signature: string | null): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (signature) headers.set('x-casme-signature', signature);
  return new NextRequest('https://test.local/api/webhooks/casme', {
    method: 'POST',
    body,
    headers,
  });
}

const validPayload = JSON.stringify({
  order_id: 'CASME-EXT-1',
  items: [{ product_sku: 'SKU-1', quantity: 2 }],
  customer: { full_name: 'Test Mijoz', phone: '+998901234567' },
});

describe('POST /api/webhooks/casme', () => {
  beforeEach(() => {
    vi.stubEnv('CASME_WEBHOOK_SECRET', SECRET);
    mockInsertAuditLog.mockClear();
  });

  it('to\'g\'ri imzo bilan — 201 va order yaratiladi', async () => {
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const req = makeRequest(validPayload, sign(validPayload));

    const response = await POST(req);
    const json = await response.json();

    expect(response.status).toBe(201);
    expect(json.order.out_order_number).toBe('CASME-000001');
  });

  it('noto\'g\'ri imzo — 401 va audit_logs yozuvi', async () => {
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const req = makeRequest(validPayload, 'notogri-imzo');

    const response = await POST(req);

    expect(response.status).toBe(401);
    expect(mockInsertAuditLog).toHaveBeenCalledTimes(1);
    const auditCall = mockInsertAuditLog.mock.calls[0][0];
    expect(auditCall.table_name).toBe('casme_webhook');
    expect(auditCall.action).toBe('webhook_error');
    expect(auditCall.new_data.source).toBe('casme');
  });

  it('imzo umuman yo\'q — 401', async () => {
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const req = makeRequest(validPayload, null);

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('buzilgan JSON — 400 va audit_logs yozuvi', async () => {
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const brokenJson = '{ invalid json ][';
    const req = makeRequest(brokenJson, sign(brokenJson));

    const response = await POST(req);

    expect(response.status).toBe(400);
    expect(mockInsertAuditLog).toHaveBeenCalledTimes(1);
  });

  it('mavjud bo\'lmagan SKU — 422 va aniq xato xabari', async () => {
    const payloadWithBadSku = JSON.stringify({
      order_id: 'CASME-EXT-2',
      items: [{ product_sku: 'YOQ-SKU', quantity: 1 }],
      customer: { full_name: 'Test', phone: '+998900000000' },
    });
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const req = makeRequest(payloadWithBadSku, sign(payloadWithBadSku));

    const response = await POST(req);
    const json = await response.json();

    expect(response.status).toBe(422);
    expect(json.error).toContain('YOQ-SKU');
    expect(mockInsertAuditLog).toHaveBeenCalledTimes(1);
  });

  it('har bir audit yozuvida request_id va timestamp mavjud', async () => {
    const { POST } = await import('@/app/api/webhooks/casme/route');
    const req = makeRequest(validPayload, 'notogri');
    await POST(req);

    const auditCall = mockInsertAuditLog.mock.calls[0][0];
    expect(auditCall.new_data.request_id).toBeTruthy();
    expect(auditCall.new_data.timestamp).toBeTruthy();
  });
});
