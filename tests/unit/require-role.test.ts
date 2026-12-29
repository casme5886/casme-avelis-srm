import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { CurrentUser } from '@/lib/auth/get-current-user';

/**
 * `requireRole()`/`requireAuth()` — HAR BIR Server Action'ning
 * birinchi qatoridagi xavfsizlik tekshiruvi. Bu testlar ularning
 * MANTIG'INI (kim o'tadi, kim rad etiladi) `getCurrentUser()`ni
 * mock qilib, HAQIQIY Supabase sessiyasiz tekshiradi.
 *
 * Manba kod (`lib/auth/require-role.ts`) O'ZGARTIRILMAGAN — faqat
 * uning bog'liqligi (`getCurrentUser`) shu test faylida almashtirilgan.
 */
vi.mock('@/lib/auth/get-current-user', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/get-current-user')>(
    '@/lib/auth/get-current-user'
  );
  return { ...actual, getCurrentUser: vi.fn() };
});

const admin: CurrentUser = { id: 'u1', role: 'admin', fullName: 'Admin', branchId: null, tillId: null, tenantId: null, isSuperadmin: false, superPerms: null, canWholesale: false, canSeeCost: false, canManageShift: false, canWriteOff: false };
const kassir: CurrentUser = { id: 'u2', role: 'kassir', fullName: 'Kassir', branchId: 'b1', tillId: 't1', tenantId: null, isSuperadmin: false, superPerms: null, canWholesale: false, canSeeCost: false, canManageShift: false, canWriteOff: false };

describe('requireRole', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('ruxsat etilgan rol bilan foydalanuvchini qaytaradi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(admin);

    const { requireRole } = await import('@/lib/auth/require-role');
    const result = await requireRole(['admin', 'menejer']);

    expect(result).toEqual(admin);
  });

  it('ruxsat etilmagan rolda ForbiddenError tashlaydi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(kassir);

    const { requireRole, ForbiddenError } = await import('@/lib/auth/require-role');

    await expect(requireRole(['admin'])).rejects.toThrow(ForbiddenError);
    await expect(requireRole(['admin'])).rejects.toThrow(/kassir/); // xato xabarida rol ko'rsatiladi
  });

  it('tizimga kirmagan (null) foydalanuvchida UnauthorizedError tashlaydi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const { requireRole, UnauthorizedError } = await import('@/lib/auth/require-role');

    await expect(requireRole(['admin'])).rejects.toThrow(UnauthorizedError);
  });

  it('bir nechta ruxsat etilgan roldan BIRI mos kelsa o\'tkazadi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(kassir);

    const { requireRole } = await import('@/lib/auth/require-role');
    const result = await requireRole(['admin', 'menejer', 'kassir']);

    expect(result.role).toBe('kassir');
  });
});

describe('requireAuth', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('har qanday tizimga kirgan foydalanuvchini (rolidan qat\'i nazar) qaytaradi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(kassir);

    const { requireAuth } = await import('@/lib/auth/require-role');
    const result = await requireAuth();

    expect(result.id).toBe('u2');
  });

  it('tizimga kirmagan foydalanuvchida UnauthorizedError tashlaydi', async () => {
    const { getCurrentUser } = await import('@/lib/auth/get-current-user');
    vi.mocked(getCurrentUser).mockResolvedValue(null);

    const { requireAuth, UnauthorizedError } = await import('@/lib/auth/require-role');

    await expect(requireAuth()).rejects.toThrow(UnauthorizedError);
  });
});
