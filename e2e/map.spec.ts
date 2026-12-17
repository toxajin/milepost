import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('the saved map remains interactive and an outage never fabricates current reports', async ({
  page,
}) => {
  await page.route('https://services.arcgis.com/**', (route) => route.abort());
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Traffic history').click();
  await expect(page.locator('.history-view .times-source')).toContainText('Offline');
  await expect(page.locator('table')).toHaveCount(0);
  await expect(page.locator('.incident')).toHaveCount(15);
  const map = page.locator('.network');
  const bounds = await map.getAttribute('viewBox');
  await map.hover();
  await page.mouse.wheel(0, -200);
  await expect(map).not.toHaveAttribute('viewBox', bounds!);
  await page.locator('.history-map').getByRole('button', { name: 'Fit route' }).click();
  await expect(map).toHaveAttribute('viewBox', bounds!);
  await button('Zoom in').click();
  await expect(map).not.toHaveAttribute('viewBox', bounds!);
  await page.locator('.history-map').getByRole('button', { name: 'Fit route' }).click();
  await expect(map).toHaveAttribute('viewBox', bounds!);
  await page.locator('.incident[aria-pressed="true"]').click();
  await expect(map).not.toHaveAttribute('viewBox', bounds!);
  await expect(page.locator('.history-count')).toContainText('15 reports');
  await page.getByLabel('Map area').selectOption('5');
  await expect(page.locator('.incident')).not.toHaveCount(15);
  await button('Review evidence').click();
  await expect(page.getByRole('dialog')).toContainText('cannot prove');
  await page.keyboard.press('Escape');
  await button('Traffic history').click();
  await button('Sep 30').click();
  await expect(page.locator('.history-view .times-source')).toContainText('unavailable');
  await expect(page.locator('.incident')).toHaveCount(0);
  await button('Trip day').click();
  await expect(page.locator('.history-view .times-source')).toContainText('Offline');
});

test('desktop table keeps whole sortable labels, mobile provides a visible sort control', async ({
  page,
}) => {
  await page.goto('/?log=1');
  await expect(page.locator('thead')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [2490, 1366, 1101, 1024, 801]) {
    await page.setViewportSize({ width, height: 820 });
    const wrapped = await page.locator('th button span').evaluateAll((labels) =>
      labels
        .filter((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size !== 1;
        })
        .map((el) => el.textContent),
    );
    expect(wrapped).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
  }
  await page.getByRole('button', { name: 'Distance' }).click();
  await expect(page.locator('th[aria-sort]')).toHaveAttribute('aria-sort', 'descending');
  await page.setViewportSize({ width: 320, height: 700 });
  await page.getByLabel('Sort trips').selectOption('day-desc');
  await expect(page.locator('thead')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('finance CSV omits names, notes and every unapproved trip', async ({ page, request }) => {
  await page.goto('/?log=1');
  await page.getByRole('button', { name: 'Finance export' }).click();
  const ready = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download approved CSV' }).click();
  const file = await ready;
  expect(file.suggestedFilename()).toBe('milepost-finance.csv');
  const content = await readFile(await file.path(), 'utf8');
  const data = await (await request.get('/api/dashboard')).json();
  const expected = data.trips
    .filter((r: any) => r.state === 'approved' && r.driverId)
    .map((r: any) => [r.id, r.driverId, r.day, r.reported, (r.amount / 100).toFixed(2)].join(','));
  expect(content.split(/\r?\n/)).toEqual([
    'trip_id,driver_id,day,reported_km,estimated_cad',
    ...expected,
  ]);
});
