import { test, expect } from '@playwright/test';

test('address choices stay local, support keyboard and submit only the selected pair', async ({
  page,
}) => {
  const initialMap =
    'https://www.google.com/maps?' +
    new URLSearchParams({
      saddr: '4310 Queen St, Niagara Falls, ON, Canada',
      daddr: '100 Queen St W, Toronto, ON, Canada',
      dirflg: 'd',
      output: 'embed',
    });
  const plans: unknown[] = [];
  const leaks: string[] = [];
  const directions: string[] = [];
  await page.route('https://www.google.com/**', (r) => r.abort());
  page.on('request', (req) => {
    const url = new URL(req.url());
    // The default City Hall pair contains “Queen” before the user types anything.
    if (url.href === initialMap && req.isNavigationRequest()) return;
    if (url.origin + url.pathname === 'https://www.google.com/maps' && req.isNavigationRequest()) {
      directions.push(req.url());
    } else if (
      req.method() === 'GET' &&
      /301.?(?:%20|\+)front|queen|290.?(?:%20|\+)bremner/i.test(req.url())
    )
      leaks.push(req.url());
  });
  await page.route('**/api/routes/status', (r) => r.fulfill({ json: { available: true } }));
  await page.route('**/api/routes/compare', (r) => {
    const body = r.request().postDataJSON();
    if (body.origin) plans.push(body);
    return r.fulfill({ json: { status: 'ok', metres: 1900, minutes: 6 } });
  });
  await page.goto('/?log=1');
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await button('Add trip').click();
  const from = page.getByRole('combobox', { name: 'From', exact: true });
  const to = page.getByRole('combobox', { name: 'To', exact: true });
  await button('Clear To').click();
  await from.fill('queen');
  const list = page.getByRole('listbox');
  await expect(list.getByRole('option')).toHaveCount(5);
  await from.press('Escape');
  await expect(list).toHaveCount(0);
  await expect(page.getByRole('dialog')).toBeVisible();
  await from.fill('290 bremner blvd');
  await expect(list.getByRole('option')).toHaveCount(1);
  await from.press('Enter');
  await expect(from).toHaveValue('290 Bremner Blvd, Toronto, ON, Canada');
  await from.fill('301 front st w');
  await expect(list.getByRole('option', { name: /301 Front St W/ })).toBeVisible();
  await from.press('ArrowDown');
  await expect(list.getByRole('option', { selected: true })).toHaveCount(1);
  await from.press('Enter');
  await expect(from).toHaveValue('301 Front St W, Toronto, ON, Canada');
  await to.fill('290 bremner');
  await expect(page.locator('dialog iframe')).toHaveCount(0);
  expect(directions).toEqual([]);
  expect(plans).toEqual([]);
  await list.getByRole('option', { name: /290 Bremner Blvd/ }).click();
  await expect(to).toHaveValue('290 Bremner Blvd, Toronto, ON, Canada');
  await expect(list).toHaveCount(0);
  const url =
    'https://www.google.com/maps?' +
    new URLSearchParams({
      saddr: await from.inputValue(),
      daddr: await to.inputValue(),
      dirflg: 'd',
      output: 'embed',
    });
  await expect(page.locator('dialog iframe')).toHaveAttribute('src', url);
  await expect(page.locator('dialog iframe')).toHaveAttribute('referrerpolicy', 'no-referrer');
  await expect(button('Calculate')).toHaveCount(0);
  await expect(page.getByLabel('Planned km')).toHaveValue('2');
  expect(plans).toEqual([{ origin: await from.inputValue(), destination: await to.inputValue() }]);
  expect(directions).toEqual([url]);
  expect(leaks).toEqual([]);
  await button('Clear From').click();
  await expect(page.locator('dialog iframe')).toHaveCount(0);
  await expect(page.getByLabel('Planned km')).toHaveValue('');
  await expect(button('Calculate')).toBeDisabled();
  await expect(from).toBeFocused();
});

test('manual entry and sample stops work on a phone when the directory fails', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 720 });
  await page.route('**/ontario-streets.json.gz', (r) => r.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Add trip', exact: true }).click();
  const from = page.getByLabel('From', { exact: true });
  await from.fill('123 abc');
  await expect(page.locator('.stop-hint')).toContainText('directory unavailable');
  await from.fill('niagara falls city');
  await page.getByRole('option', { name: /Niagara Falls City Hall/ }).click();
  await expect(from).toHaveValue('4310 Queen St, Niagara Falls, ON, Canada');
  await from.fill('301 Front St W, Toronto, ON');
  await expect(page.getByRole('button', { name: 'Calculate', exact: true })).toBeEnabled();
  expect(
    await page.getByRole('dialog').evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
});
