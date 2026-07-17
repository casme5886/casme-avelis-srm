import { test, expect } from '@playwright/test';
import { loginAs } from './fixtures';

test.describe('Products', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, 'admin');
    await page.goto('/products');
  });

  test('KPI kartalar ko\'rinadi', async ({ page }) => {
    await expect(page.getByText('Jami mahsulotlar')).toBeVisible();
    await expect(page.getByText('Kam qolgan')).toBeVisible();
    await expect(page.getByText('Arxivlangan')).toBeVisible();
  });

  test('qidiruv ro\'yxatni filtrlaydi', async ({ page }) => {
    const searchBox = page.getByPlaceholder(/qidirish/i);
    await searchBox.fill('mavjud-bolmagan-mahsulot-xxxyyy');
    await expect(page.getByText(/mahsulot topilmadi/i)).toBeVisible({ timeout: 5_000 });
  });

  test('mahsulot qatoriga bosish Quick View drawer\'ni ochadi', async ({ page }) => {
    const firstRow = page.locator('tbody tr').first();
    await firstRow.click();

    await expect(page.getByRole('dialog')).toBeVisible({ timeout: 5_000 });
  });

  test('Quick View drawer Escape bilan yopiladi', async ({ page }) => {
    const firstRow = page.locator('tbody tr').first();
    await firstRow.click();
    await expect(page.getByRole('dialog')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
});
