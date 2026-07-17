import { defineConfig, devices } from '@playwright/test';

/**
 * E2E testlar — HAQIQIY brauzerda, to'liq foydalanuvchi oqimini
 * sinaydi (login → navigatsiya → CRUD). Bular ishlashi uchun:
 *   1) `npm run dev` (yoki build+start) serveri ishga tushgan bo'lishi,
 *   2) `.env.test.local`da HAQIQIY (staging/test) Supabase loyihasiga
 *      ulanish + oldindan seed qilingan test foydalanuvchilar bo'lishi
 *      SHART (bu fayl ularni yaratmaydi — `tests/e2e/README.md`ga
 *      qarang).
 *
 * CI muhitida `webServer` avtomatik `npm run build && npm run start`ni
 * ishga tushiradi va tayyor bo'lguncha kutadi.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [['html', { open: 'never' }], ['github']] : [['html']],

  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },

  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['iPhone 13'] } },
  ],

  webServer: process.env.CI
    ? {
        command: 'npm run build && npm run start',
        url: 'http://localhost:3000',
        timeout: 180_000,
        reuseExistingServer: false,
      }
    : {
        command: 'npm run dev',
        url: 'http://localhost:3000',
        timeout: 60_000,
        reuseExistingServer: true,
      },
});
