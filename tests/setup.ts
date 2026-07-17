import '@testing-library/jest-dom/vitest';
import { vi, beforeEach } from 'vitest';

/**
 * Barcha testlar uchun umumiy muhit sozlamalari. `server-only`
 * paketi Vitest'ning Node muhitida (Next.js bundler emas) xato
 * qaytaradi — shuning uchun testlar davomida jim ravishda
 * "mock"lanadi (bu paket faqat build-vaqtidagi himoya, runtime
 * mantiqqa ta'sir qilmaydi).
 */
vi.mock('server-only', () => ({}));

// Har bir test uchun environment variable'larni oldindan aniq holatga
// keltiramiz — testlar orasida "sizib qolish" bo'lmasligi uchun.
beforeEach(() => {
  vi.unstubAllEnvs();
});
