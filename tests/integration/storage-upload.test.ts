import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * `uploadProductImageAction()`ning HAQIQIY validatsiya mantig'ini
 * (format/hajm cheklovi, rol tekshiruvi) sinaydi — faqat Supabase
 * CLIENT'i (tarmoq/DB) mock qilinadi, biznes qoidaning o'zi
 * O'ZGARTIRILMAGAN, real kod orqali ishlaydi.
 */
vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn(async () => ({ data: null, error: null })),
    })),
  })),
}));

vi.mock('@/lib/auth/require-role', async () => {
  const actual = await vi.importActual<typeof import('@/lib/auth/require-role')>(
    '@/lib/auth/require-role'
  );
  return {
    ...actual,
    requireRole: vi.fn(async () => ({ id: 'admin-1', role: 'admin', fullName: 'Admin', branchId: null, tillId: null })),
    requireAuth: vi.fn(async () => ({ id: 'admin-1', role: 'admin', fullName: 'Admin', branchId: null, tillId: null })),
  };
});

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

function makeFile(name: string, type: string, sizeBytes: number): File {
  const buffer = new Uint8Array(sizeBytes);
  return new File([buffer], name, { type });
}

function makeFormData(overrides: Partial<Record<'original' | 'thumbSmall' | 'thumbMedium' | 'thumbLarge', File>> = {}) {
  const fd = new FormData();
  const defaults = {
    original: makeFile('o.jpg', 'image/jpeg', 1000),
    thumbSmall: makeFile('s.jpg', 'image/jpeg', 100),
    thumbMedium: makeFile('m.jpg', 'image/jpeg', 200),
    thumbLarge: makeFile('l.jpg', 'image/jpeg', 500),
  };
  const merged = { ...defaults, ...overrides };
  for (const [key, file] of Object.entries(merged)) fd.set(key, file);
  return fd;
}

const validMeta = {
  width: 800,
  height: 800,
  contentHash: 'a'.repeat(64), // sxema aynan 64 belgi talab qiladi (SHA-256 hex)
  blurDataUrl: '',
};

describe('uploadProductImageAction — fayl validatsiyasi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('ruxsat etilmagan format (masalan PDF) — rad etadi', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = makeFormData({ original: makeFile('o.pdf', 'application/pdf', 1000) });

    await expect(uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)).rejects.toThrow(
      'Ruxsat etilmagan format'
    );
  });

  it('1.5MB dan katta original fayl — rad etadi', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const tooBig = 1.6 * 1024 * 1024;
    const fd = makeFormData({ original: makeFile('o.jpg', 'image/jpeg', tooBig) });

    await expect(uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)).rejects.toThrow(
      '1.5MB'
    );
  });

  it('1.5MB dan KICHIK fayl — hajm bo\'yicha rad etilmaydi', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = makeFormData({ original: makeFile('o.jpg', 'image/jpeg', 1.4 * 1024 * 1024) });

    await expect(
      uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)
    ).rejects.not.toThrow('1.5MB');
  });

  it('barcha 4 variant (original+3 thumbnail) yuborilmasa — rad etadi', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = new FormData();
    fd.set('original', makeFile('o.jpg', 'image/jpeg', 1000));

    await expect(uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)).rejects.toThrow(
      'Barcha rasm variantlari'
    );
  });

  it('noto\'g\'ri productId (UUID emas) — rad etadi', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = makeFormData();

    await expect(uploadProductImageAction('not-a-uuid', fd, validMeta)).rejects.toThrow();
  });

  it('menejer bo\'lmagan/admin bo\'lmagan rol — requireRole orqali rad etiladi', async () => {
    const { requireRole, ForbiddenError } = await import('@/lib/auth/require-role');
    vi.mocked(requireRole).mockRejectedValueOnce(new ForbiddenError(['admin', 'menejer'], 'kassir'));

    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = makeFormData();

    await expect(uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)).rejects.toThrow(
      ForbiddenError
    );
  });

  it('SVG format ham qabul qilinadi (ALLOWED_TYPES ro\'yxatida)', async () => {
    const { uploadProductImageAction } = await import('@/lib/actions/product-images');
    const fd = makeFormData({ original: makeFile('o.svg', 'image/svg+xml', 1000) });

    await expect(
      uploadProductImageAction('11111111-1111-1111-1111-111111111111', fd, validMeta)
    ).rejects.not.toThrow('Ruxsat etilmagan format');
  });
});
