import { test, expect } from '@playwright/test';
test('check initial UI', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 930 });
  await page.goto('/?log=1');
  await expect(page.getByRole('button', { name: 'Review TR-1815 Sam Altman' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('tbody tr')).toHaveCount(17);
  await page.setViewportSize({ width: 390, height: 920 });
  await expect(page.getByRole('button', { name: 'Open navigation' })).toBeVisible();
});
