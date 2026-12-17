import { expect, test } from '@playwright/test';

test('shows the path from sample preview to the technical walkthrough', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await expect(button('Traffic history')).toBeInViewport();
  await button('Traffic history').click();
  await button('Review evidence').click();
  await button('See CSV correction').click();
  await expect(page.getByLabel(/CSV preview/)).toHaveValue(/TR-1816/);
  await button('Close').click();
  await button('How it works').click();
  await expect(page.getByRole('dialog')).toContainText('NestJS');
  await button('Demo guide').click();
  await button('Match driver').click();
  await page.getByRole('radio', { name: /South/ }).check();
  await expect(button('Approve trip')).toBeDisabled();
  await page.getByRole('radio', { name: /North/ }).check();
  await expect(button('Approve trip')).toBeEnabled();
  await page.keyboard.press('Escape');
  await button('Trip log').click();
  await button('Drivers').click();
  await page.getByRole('button', { name: /Lisa Su.*View trips/ }).click();
  await expect(page.locator('tbody tr')).toHaveCount(2);
  await expect(page.locator('tbody')).not.toContainText('Sam Altman');
});
