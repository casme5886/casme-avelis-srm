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

// React `cache` faqat server (RSC) muhitida bor — Node testlarida oddiy o'tkazgich.
vi.mock('react', async (orig) => {
  const actual = await orig<typeof import('react')>();
  return { ...actual, cache: actual.cache ?? (<T,>(fn: T) => fn) };
});

// Supabase manzili modul yuklanishida o'qiladi — testlar uchun soxta qiymat.
process.env.NEXT_PUBLIC_SUPABASE_URL ||= 'https://db.example.com';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||= 'test-anon';

// Har bir test uchun environment variable'larni oldindan aniq holatga
// keltiramiz — testlar orasida "sizib qolish" bo'lmasligi uchun.
beforeEach(() => {
  vi.unstubAllEnvs();
});
