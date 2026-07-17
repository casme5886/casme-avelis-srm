import { test as base, type Page } from '@playwright/test';

export type TestRole = 'admin' | 'menejer' | 'kassir';

const CREDENTIALS: Record<TestRole, { email: string; passwordEnv: string }> = {
  admin: { email: 'admin@casme.uz', passwordEnv: 'E2E_ADMIN_PASSWORD' },
  menejer: { email: 'menejer@casme.uz', passwordEnv: 'E2E_MENEJER_PASSWORD' },
  kassir: { email: 'kassir@casme.uz', passwordEnv: 'E2E_KASSIR_PASSWORD' },
};

/** `/login` sahifasidan berilgan rol bilan kirish — barcha spec fayllarida qayta ishlatiladi. */
export async function loginAs(page: Page, role: TestRole): Promise<void> {
  const { email, passwordEnv } = CREDENTIALS[role];
  const password = process.env[passwordEnv];

  if (!password) {
    throw new Error(
      `${passwordEnv} muhit o'zgaruvchisi topilmadi. tests/e2e/README.md'dagi sozlash bosqichlarini bajaring.`
    );
  }

  await page.goto('/login');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/parol/i).fill(password);
  await page.getByRole('button', { name: /kirish/i }).click();
  await page.waitForURL('**/dashboard', { timeout: 15_000 });
}

/** Playwright'ning standart `test`ini — rol bo'yicha oldindan-login qilingan `page` fixture bilan kengaytiradi. */
export const test = base;
export { base as playwrightTest };
