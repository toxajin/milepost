import { test, expect } from '@playwright/test';
test('change the map, submit a new route to the worker and open the same trip for review', async ({
  page,
  request,
}) => {
  const before = (await (await request.get('/api/dashboard')).json()).trips.length;
  await page.route('**/api/routes/status', (r) => r.fulfill({ json: { available: true } }));
  await page.route('**/api/routes/compare', (r) =>
    r.fulfill({ json: { status: 'ok', metres: 124700, minutes: 82 } }),
  );
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Add trip').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('iframe')).toHaveAttribute(
    'title',
    'Google Maps · Niagara Falls to Toronto',
  );
  await button('Next route').click();
  await expect(dialog.locator('iframe')).not.toHaveAttribute(
    'title',
    'Google Maps · Niagara Falls to Toronto',
  );
  await page.getByLabel('Sample route').selectOption('Toronto to St. Catharines');
  await expect(dialog.locator('iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to St. Catharines',
  );
  await page.getByLabel('Reported km').fill('0');
  await expect(button('Save & review')).toBeDisabled();
  await expect(page.getByLabel('Planned km')).toHaveValue('125');
  await expect(dialog).toContainText('124.7 km');
  await expect(dialog).toContainText('Toronto City Hall');
  await expect(dialog).toContainText('St. Catharines City Hall');
  await page.getByLabel('Reported km').fill('161');
  await expect(dialog).toContainText('36 km over plan');
  await button('Save & review').click();
  await expect(button('Approve trip')).toBeDisabled({ timeout: 14000 });
  await expect(dialog.locator('iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to St. Catharines',
  );
  const id = (await dialog.locator('.sheet-head span').innerText()).match(/TR-\d{8}/)![0];
  await page.getByLabel(/Review note/).fill('Synthetic example with an extra stop.');
  await button('Approve trip').click();
  await expect(dialog).not.toBeVisible();
  const after = (await (await request.get('/api/dashboard')).json()).trips;
  expect(after.length).toBe(before + 1);
  expect(after.find((r: any) => r.id === id)).toMatchObject({
    route: 'Toronto to St. Catharines',
    planned: 125,
    reported: 161,
    state: 'approved',
  });
  await page.getByRole('textbox', { name: 'Search trips' }).fill(id);
  await page.locator('tbody tr button').click();
  await expect(dialog.locator('iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to St. Catharines',
  );
});

test('road time failure stays visibly dated and custom route text stays local', async ({
  page,
}) => {
  await page.route('https://data.calgary.ca/**', (r) => r.abort());
  await page.goto('/');
  const btn = (name: string) => page.getByRole('button', { name, exact: true });
  await btn('Trip log').click();
  await btn('Integrations').click();
  await btn('Road times').click();
  await expect(page.getByRole('dialog')).toContainText('Offline · Saved city data');
  await page.getByLabel('Road corridor').selectOption('Deerfoot Trail');
  await page.getByLabel('Search road segments').fill('Airport');
  await expect(page.locator('.times-fresh')).toContainText('Dec 16, 2026');
  await page.getByLabel('Direction', { exact: true }).selectOption('South');
  await expect(page.locator('.time-scroll tbody tr').first()).toContainText('South');
  await page.getByRole('button', { name: 'Drive time' }).click();
  const values = await page.locator('.duration strong').allTextContents();
  const minutes = values.map((v) => parseInt(v));
  expect(minutes).toEqual([...minutes].sort((a, b) => b - a));
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(page.locator('.time-scroll tbody tr')).toHaveCount(68);
  for (const width of [1366, 1024, 801, 781, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const overflow = await page
      .locator('.time-scroll, .time-scroll td')
      .evaluateAll((nodes) =>
        nodes
          .filter((node) => node.scrollWidth > node.clientWidth + 1)
          .map((node) => node.className),
      );
    expect(overflow, 'Road sections fit at ' + width + 'px').toEqual([]);
    const close = (await page.locator('.times-dialog .close').boundingBox())!;
    const update = (await page.locator('.times-fresh').boundingBox())!;
    expect(update.x + update.width <= close.x || update.y >= close.y + close.height).toBeTruthy();
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.keyboard.press('Escape');
  await page.route('**/api/dashboard', async (r) => {
    const res = await r.fetch();
    const data = await res.json();
    data.trips.find((t: any) => t.id === 'TR-1815').route = 'Private destination example';
    data.trips.find((t: any) => t.id === 'TR-1814').route =
      '301 Front St W, Toronto, ON → 290 Bremner Blvd, Toronto, ON';
    await r.fulfill({ response: res, json: data });
  });
  await page.goto('/?log=1');
  await btn('Review TR-1815 Sam Altman').click();
  await expect(page.getByRole('dialog')).toContainText('Custom CSV destinations stay private');
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Review TR-1814/ }).click();
  await expect(btn('Show map')).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await btn('Show map').click();
  await expect(page.locator('dialog iframe')).toHaveAttribute('src', /saddr=301\+Front\+St/);
});

test('a limited provider never supplies a made-up plan or wipes a typed report', async ({
  page,
}) => {
  await page.route('**/api/routes/status', (r) => r.fulfill({ json: { available: true } }));
  await page.route('**/api/routes/compare', (r) => r.fulfill({ status: 429, json: {} }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Add trip', exact: true }).click();
  await page.getByLabel('Reported km').fill('48');
  await expect(page.locator('.plan-line')).toContainText('Route limit reached');
  await expect(page.getByLabel('Planned km')).toHaveValue('');
  await expect(page.getByLabel('Reported km')).toHaveValue('48');
  await page.getByLabel('Planned km').fill('50');
  await expect(page.getByRole('dialog')).toContainText('2 km under plan');
});
