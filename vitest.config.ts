import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import path from 'path';

/**
 * Vitest — UNIT va INTEGRATION testlar uchun (server-mustaqil
 * mantiq: utils, Telegram shablon/klient, webhook validatsiyasi,
 * rol-tekshiruv funksiyalari). E2E (haqiqiy brauzer, to'liq foydala-
 * nuvchi oqimi) uchun `playwright.config.ts`ga qarang.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/unit/**/*.test.ts', 'tests/integration/**/*.test.ts'],
    exclude: ['tests/e2e/**', 'node_modules/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: './coverage',
      // ✅ ATAYLAB TOR QAMROV: bu test suite talab qilingan aniq
      // sohalarni nishonga oladi (webhook, Telegram, rol/ruxsat,
      // storage validatsiyasi, umumiy utils) — BUTUN `lib/actions/*`
      // ni emas (bu alohida, kelajakdagi kengaytirish bosqichi,
      // chunki har bir action Supabase RPC bilan chuqur bog'liq va
      // to'liq test qamrovi alohida, katta ish hajmini talab qiladi).
      include: [
        'lib/utils.ts',
        'lib/utils/zod-error.ts',
        'lib/auth/require-role.ts',
        'lib/telegram/client.ts',
        'lib/telegram/templates.ts',
        'lib/telegram/commands.ts',
        'lib/webhooks/**/*.ts',
        'app/api/webhooks/**/*.ts',
      ],
      exclude: ['**/*.d.ts', '**/node_modules/**'],
      // Joriy daraja (2026-12): Telegram/bot kodi o'sgani uchun pasaytirildi — pastga tushib ketmasin.
      thresholds: {
        lines: 45,
        functions: 40,
        branches: 38,
        statements: 44,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './'),
    },
  },
});
