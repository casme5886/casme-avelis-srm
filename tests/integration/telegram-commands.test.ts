import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * `dispatchTelegramCommand()`ning HAQIQIY yo'naltirish/ruxsat mantig'ini
 * sinaydi: bog'lanish tekshiruvi, rol-ruxsat, buyruq-yo'naltirish.
 * Faqat Supabase (DB) mock qilinadi.
 */
type MockUserRow = { employee_id: string; is_active: boolean; profiles: { full_name: string; role: string; is_active: boolean } } | null;

let telegramUserRow: MockUserRow = null;

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    from: vi.fn((table: string) => {
      if (table === 'telegram_users') {
        return {
          select: vi.fn().mockReturnThis(),
          eq: vi.fn().mockReturnThis(),
          maybeSingle: vi.fn(async () => ({ data: telegramUserRow, error: null })),
          update: vi.fn(() => ({
            eq: vi.fn(() => Promise.resolve({ error: null })),
          })),
        };
      }
      if (table === 'v_low_stock') {
        return { select: vi.fn(() => ({ eq: vi.fn(async () => ({ data: [], error: null })) })) };
      }
      return {
        select: vi.fn().mockReturnThis(),
        gte: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockReturnThis(),
        limit: vi.fn(async () => ({ data: [], error: null })),
        not: vi.fn().mockReturnThis(),
        lte: vi.fn().mockReturnThis(),
        gt: vi.fn().mockReturnThis(),
      };
    }),
    rpc: vi.fn(async () => ({ data: [{ success: false, message: 'Token yaroqsiz' }], error: null })),
  })),
}));

vi.mock('@/lib/telegram/client', () => ({
  sendTelegramMessage: vi.fn(async () => ({ ok: true, result: { message_id: 1 } })),
}));

describe('dispatchTelegramCommand', () => {
  beforeEach(() => {
    telegramUserRow = null;
    vi.clearAllMocks();
  });

  it('/start (token\'siz) — umumiy salomlashuv qaytaradi', async () => {
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 111, text: '/start' });

    expect(reply).toContain('Xush kelibsiz');
  });

  it('bog\'lanmagan chat — har qanday boshqa buyruqqa "bog\'lanmagan" javobini beradi', async () => {
    telegramUserRow = null;
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 222, text: '/help' });

    expect(reply).toBe('Telegram hisobingiz tizimga bog\'lanmagan.');
  });

  it('bog\'langan, lekin kassir roli — ruxsatsiz javob beradi', async () => {
    telegramUserRow = {
      employee_id: 'emp-1',
      is_active: true,
      profiles: { full_name: 'Kassir Ism', role: 'kassir', is_active: true },
    };
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 333, text: '/today_sales' });

    expect(reply).toBe('Sizda ushbu buyruq uchun ruxsat yo\'q.');
  });

  it('bog\'langan admin — /help buyrug\'iga buyruqlar ro\'yxatini qaytaradi', async () => {
    telegramUserRow = {
      employee_id: 'emp-2',
      is_active: true,
      profiles: { full_name: 'Admin Ism', role: 'admin', is_active: true },
    };
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 444, text: '/help' });

    expect(reply).toContain('/today_sales');
    expect(reply).toContain('/low_stock');
  });

  it('bog\'langan menejer — /low_stock ruxsat etiladi (bo\'sh ro\'yxat bilan)', async () => {
    telegramUserRow = {
      employee_id: 'emp-3',
      is_active: true,
      profiles: { full_name: 'Menejer', role: 'menejer', is_active: true },
    };
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 555, text: '/low_stock' });

    expect(reply).not.toBe('Sizda ushbu buyruq uchun ruxsat yo\'q.');
    expect(reply).not.toBe('Telegram hisobingiz tizimga bog\'lanmagan.');
  });

  it('noma\'lum buyruq — tushunarli xabar qaytaradi', async () => {
    telegramUserRow = {
      employee_id: 'emp-4',
      is_active: true,
      profiles: { full_name: 'Admin', role: 'admin', is_active: true },
    };
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 666, text: '/notogri_buyruq' });

    expect(reply).toContain('Noma\'lum buyruq');
  });

  it('is_active=false profil — bog\'lanmagan sifatida ko\'riladi', async () => {
    telegramUserRow = {
      employee_id: 'emp-5',
      is_active: true,
      profiles: { full_name: 'Ishdan bo\'shatilgan', role: 'admin', is_active: false },
    };
    const { dispatchTelegramCommand } = await import('@/lib/telegram/commands');
    const reply = await dispatchTelegramCommand({ chatId: 777, text: '/help' });

    expect(reply).toBe('Telegram hisobingiz tizimga bog\'lanmagan.');
  });
});
