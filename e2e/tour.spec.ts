import { test, expect } from '@playwright/test';

test('the tour is optional, reversible and free of route calculations', async ({ page }) => {
  const checked: string[] = [];
  page.on('request', (req) => {
    if (req.url().includes('/api/routes/')) checked.push(req.url());
  });
  await page.route('https://services.arcgis.com/**', (r) => r.abort());
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const coach = page.locator('dialog.tour-layer[open]');
  await expect(button('Add trip')).toBeVisible();
  await expect(coach).toHaveCount(0);
  await button('Take a tour').click();
  await expect(coach).toContainText('Check a mileage claim');
  await page.keyboard.press('ArrowRight');
  await expect(coach).toContainText('Find the extra 17 km');
  await button('Back').click();
  await page.getByLabel('Jump to a topic').selectOption('2');
  await expect(coach).toContainText('Replay the trip day');
  await button('Explore here').click();
  await expect(coach).toHaveCount(0);
  await expect(page.locator('.incident')).toHaveCount(15);
  await button('Replay incidents').click();
  await expect(page.getByLabel('Incident timeline')).toHaveValue('1');
  await button('Pause replay').click();
  await button('Close').click();
  await page.getByRole('button', { name: /Resume tour/ }).click();
  await expect(coach).toContainText('Replay the trip day');
  await page.keyboard.press('Escape');
  await expect(coach).toHaveCount(0);
  await expect(button('Add trip')).toBeVisible();
  expect(checked).toEqual([]);
});

test('typed directions use only the requested addresses and retain the trip on review', async ({
  page,
  request,
}) => {
  const checked: unknown[] = [];
  await page.route('**/api/routes/status', (r) => r.fulfill({ json: { available: true } }));
  await page.route('**/api/routes/compare', (r) => {
    checked.push(r.request().postDataJSON());
    return r.fulfill({ json: { status: 'ok', metres: 4130, minutes: 9 } });
  });
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/');
  await button('Add trip').click();
  const pair = {
    origin: '301 Front St W, Toronto, ON',
    destination: '290 Bremner Blvd, Toronto, ON',
  };
  const from = page.getByLabel('From', { exact: true }),
    to = page.getByLabel('To', { exact: true });
  await from.fill(pair.origin);
  await to.fill(pair.destination);
  await button('Swap addresses').click();
  await expect(to).toHaveValue(pair.origin);
  await button('Swap addresses').click();
  await expect(from).toHaveValue(pair.origin);
  await page.waitForTimeout(730);
  expect(checked).toEqual([]);
  await expect(page.locator('dialog iframe')).toHaveCount(0);
  await to.press('Enter');
  const src =
    'https://www.google.com/maps?' +
    new URLSearchParams({
      saddr: pair.origin,
      daddr: pair.destination,
      dirflg: 'd',
      output: 'embed',
    });
  await expect(page.locator('dialog iframe')).toHaveAttribute('src', src);
  await expect(page.getByLabel('Planned km')).toHaveValue('4');
  expect(checked).toEqual([pair]);
  await page.getByLabel('Trip date').fill('2026-09-14');
  await page.getByLabel('Reported km').fill('9');
  await expect(page.getByRole('dialog')).toContainText('5 km over plan');
  await button('Save & review').click();
  await expect(button('Approve trip')).toBeDisabled({ timeout: 14000 });
  await expect(page.locator('dialog iframe')).toHaveAttribute('src', src);
  await expect(page.locator('dialog .map-caption a')).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/dir\//,
  );
  await expect(page.locator('dialog .building-stops')).toContainText(pair.destination);
  const id = (await page.locator('.sheet-head span').first().innerText()).match(/TR-\d{8}/)![0];
  await page.getByLabel(/Review note/).fill('Synthetic note');
  await button('Toronto traffic history').click();
  await expect(page.getByLabel('Map area')).toHaveValue('0');
  const tripDate = await page.getByLabel('Incident date').inputValue();
  await button('Previous day').click();
  await expect(page.getByLabel('Incident date')).not.toHaveValue(tripDate);
  await button('Trip day').click();
  await expect(page.getByLabel('Incident date')).toHaveValue(tripDate);
  await expect(page.getByLabel('Map area')).toHaveValue('0');
  await button('Back to trip').click();
  await expect(page.getByLabel(/Review note/)).toHaveValue('Synthetic note');
  const data = await (await request.get('/api/dashboard')).json();
  expect(data.trips.find((r: any) => r.id === id)).toMatchObject({
    route: pair.origin + ' → ' + pair.destination,
    planned: 4,
    reported: 9,
    state: 'review',
  });
  expect(checked).toEqual([pair]);
});
