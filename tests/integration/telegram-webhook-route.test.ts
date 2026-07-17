import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockHandleTelegramUpdate = vi.fn(async () => {});

vi.mock('@/lib/telegram/commands', () => ({
  handleTelegramUpdate: mockHandleTelegramUpdate,
}));

function makeRequest(body: unknown, secretHeader: string | null): NextRequest {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (secretHeader !== null) headers.set('x-telegram-bot-api-secret-token', secretHeader);
  return new NextRequest('https://test.local/api/webhooks/telegram', {
    method: 'POST',
    body: JSON.stringify(body),
    headers,
  });
}

const SECRET = 'telegram-test-secret';

describe('POST /api/webhooks/telegram', () => {
  beforeEach(() => {
    vi.stubEnv('TELEGRAM_WEBHOOK_SECRET', SECRET);
    mockHandleTelegramUpdate.mockClear();
  });

  it('to\'g\'ri secret token bilan — 200 va update qayta ishlanadi', async () => {
    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const update = {
      update_id: 1,
      message: { text: '/help', chat: { id: 123 }, from: { username: 'test' } },
    };
    const req = makeRequest(update, SECRET);

    const response = await POST(req);
    const json = await response.json();

    expect(response.status).toBe(200);
    expect(json.ok).toBe(true);
    expect(mockHandleTelegramUpdate).toHaveBeenCalledWith({
      chatId: 123,
      text: '/help',
      username: 'test',
      firstName: undefined,
      lastName: undefined,
    });
  });

  it('noto\'g\'ri secret token — 401, update QAYTA ISHLANMAYDI', async () => {
    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const req = makeRequest({ update_id: 1 }, 'notogri-token');

    const response = await POST(req);

    expect(response.status).toBe(401);
    expect(mockHandleTelegramUpdate).not.toHaveBeenCalled();
  });

  it('secret token umuman yo\'q — 401', async () => {
    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const req = makeRequest({ update_id: 1 }, null);

    const response = await POST(req);
    expect(response.status).toBe(401);
  });

  it('matnsiz update (masalan callback_query) — 200, lekin e\'tiborsiz qoldiriladi', async () => {
    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const update = { update_id: 2, callback_query: { id: 'cb1' } };
    const req = makeRequest(update, SECRET);

    const response = await POST(req);

    expect(response.status).toBe(200);
    expect(mockHandleTelegramUpdate).not.toHaveBeenCalled();
  });

  it('buzilgan JSON — 200 qaytaradi (Telegram qayta yubormasin uchun), lekin ishlanmaydi', async () => {
    const headers = new Headers({ 'content-type': 'application/json', 'x-telegram-bot-api-secret-token': SECRET });
    const req = new NextRequest('https://test.local/api/webhooks/telegram', {
      method: 'POST',
      body: '{ buzilgan',
      headers,
    });

    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const response = await POST(req);

    expect(response.status).toBe(200);
    expect(mockHandleTelegramUpdate).not.toHaveBeenCalled();
  });

  it('handleTelegramUpdate xato tashlasa ham — 200 qaytaradi (webhook qulamaydi)', async () => {
    mockHandleTelegramUpdate.mockRejectedValueOnce(new Error('kutilmagan xato'));
    const { POST } = await import('@/app/api/webhooks/telegram/route');
    const update = { update_id: 3, message: { text: '/help', chat: { id: 1 } } };
    const req = makeRequest(update, SECRET);

    const response = await POST(req);
    expect(response.status).toBe(200);
  });
});
