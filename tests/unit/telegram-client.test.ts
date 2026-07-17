import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('sendTelegramMessage — retry/rate-limit/xato-normalizatsiya', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'test-token');
    vi.resetModules(); // har bir testda client.ts'ni "toza" import qilish uchun
  });

  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('429 (rate limit) — retry_after kutadi, keyin qayta uradi va muvaffaqiyatga erishadi', async () => {
    let callCount = 0;
    global.fetch = vi.fn(async () => {
      callCount++;
      if (callCount === 1) {
        return {
          json: async () => ({
            ok: false,
            error_code: 429,
            description: 'Too Many Requests',
            parameters: { retry_after: 1 },
          }),
        } as Response;
      }
      return { json: async () => ({ ok: true, result: { message_id: 1, chat: { id: 1 } } }) } as Response;
    });

    const { sendTelegramMessage } = await import('@/lib/telegram/client');
    const start = Date.now();
    const result = await sendTelegramMessage(111, 'salom');
    const elapsed = Date.now() - start;

    expect(result.ok).toBe(true);
    expect(callCount).toBe(2);
    expect(elapsed).toBeGreaterThanOrEqual(950); // ~1000ms kutish
  });

  it('400 (chat topilmadi) — QAYTA URINMAYDI, darhol final xato qaytaradi', async () => {
    let callCount = 0;
    global.fetch = vi.fn(async () => {
      callCount++;
      return {
        json: async () => ({ ok: false, error_code: 400, description: 'Bad Request: chat not found' }),
      } as Response;
    });

    const { sendTelegramMessage } = await import('@/lib/telegram/client');
    const result = await sendTelegramMessage(999, 'salom');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(400);
      expect(result.error.isRetryable).toBe(false);
    }
    expect(callCount).toBe(1);
  });

  it('tarmoq xatosi — retry qiladi, ikkinchi urinishda muvaffaqiyatga erishadi', async () => {
    let callCount = 0;
    global.fetch = vi.fn(async () => {
      callCount++;
      if (callCount < 2) throw new Error('network fail');
      return { json: async () => ({ ok: true, result: { message_id: 1, chat: { id: 1 } } }) } as Response;
    });

    const { sendTelegramMessage } = await import('@/lib/telegram/client');
    const result = await sendTelegramMessage(1, 'salom');

    expect(result.ok).toBe(true);
    expect(callCount).toBe(2);
  });

  it('uzluksiz 500 xato — MAX_ATTEMPTS (3) dan keyin to\'xtaydi', async () => {
    let callCount = 0;
    global.fetch = vi.fn(async () => {
      callCount++;
      return { json: async () => ({ ok: false, error_code: 500, description: 'Internal Server Error' }) } as Response;
    });

    const { sendTelegramMessage } = await import('@/lib/telegram/client');
    const result = await sendTelegramMessage(1, 'salom');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.isRetryable).toBe(true);
    }
    expect(callCount).toBe(3);
  });

  it('TELEGRAM_BOT_TOKEN sozlanmagan bo\'lsa aniq xato tashlaydi', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', '');
    global.fetch = vi.fn();

    const { sendTelegramMessage } = await import('@/lib/telegram/client');
    await expect(sendTelegramMessage(1, 'salom')).rejects.toThrow('TELEGRAM_BOT_TOKEN');
  });
});
