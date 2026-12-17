import { expect, test } from '@playwright/test';

test('review a duplicate, verify an audit event and inspect MCP', async ({ page, request }) => {
  await page.goto('/?log=1');
  const review = page.getByRole('button', { name: 'Review TR-1815 Sam Altman' });
  await expect(review).toBeVisible();
  const data = await (await request.get('/api/dashboard')).json();
  const change = data.trips.find((r: { id: string }) => r.id === 'TR-1815').change;
  expect(
    (await request.post('/api/trips/TR-1815', { data: { action: 'approve', change } })).status(),
  ).toBe(400);
  await review.click();
  await expect(page.locator('.source-record')).toContainText('North team · Driver D-218');
  const approve = page.getByRole('button', { name: 'Approve trip' });
  await expect(approve).toBeDisabled();
  await page.getByRole('radio', { name: /North/ }).check();
  await approve.click();
  await expect(page.locator('dialog')).not.toBeVisible();
  await expect(page.locator('tr').filter({ has: review })).toContainText('Approved');
  expect(
    (await request.post('/api/trips/TR-1815', { data: { action: 'reopen', change } })).status(),
  ).toBe(409);
  await page.getByRole('button', { name: 'Activity' }).click();
  await expect(page.locator('.event').first()).toContainText('D-218');
  await page.getByRole('button', { name: 'MCP tools' }).click();
  await page.getByRole('button', { name: 'Run tool' }).click();
  await expect(page.locator('pre')).toContainText('TR-1814');
  await expect(page.locator('pre')).not.toContainText('TR-1815');
  await expect(page.locator('pre')).not.toContainText('Lisa');
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('button', { name: /Mileage review/ }).click();
  await review.click();
  await page.getByRole('button', { name: 'Reopen trip' }).click();
  await expect(page.locator('dialog')).not.toBeVisible();
  await review.click();
  await expect(approve).toBeDisabled();
  await expect(page.getByRole('radio')).toHaveCount(2);
});
test('review a variance and safely replay an import', async ({ page, request }) => {
  await page.goto('/?log=1');
  await page.getByRole('button', { name: 'Review TR-1814 Lisa Su' }).click();
  const approve = page.getByRole('button', { name: 'Approve trip' });
  await expect(approve).toBeDisabled();
  await page.getByLabel(/Review note/).fill('Checked the dispatch report.');
  await expect(approve).toBeEnabled();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  for (const message of ['2 new · 1 updated', '3 unchanged']) {
    await page.getByRole('button', { name: 'Import CSV' }).click();
    await page.getByRole('button', { name: 'Load sample' }).click();
    await page.getByRole('button', { name: 'Run import' }).click();
    await expect(page.locator('.toast')).toContainText(message, { timeout: 13000 });
    await expect(page.getByRole('status', { name: 'Latest run' })).toContainText(message);
    await expect(page.getByRole('status', { name: 'Latest run' })).toContainText('completed');
  }
  const data = await (await request.get('/api/dashboard')).json();
  expect(data.trips).toHaveLength(19);
  expect(data.trips.find((t: { id: string }) => t.id === 'TR-1814')).toMatchObject({
    version: 2,
    state: 'ready',
    planned: 146,
  });
  expect((await request.post('/api/jobs/import', { data: { csv: 'a,b\n1,2' } })).status()).toBe(
    400,
  );
});
test('phone layout, filter and export', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?log=1');
  await page.getByRole('textbox', { name: 'Search trips' }).fill('TR-1810');
  await expect(page.locator('tbody tr')).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    390,
  );
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export visible rows' }).click();
  expect((await download).suggestedFilename()).toBe('milepost-review.csv');
});

test('guided decisions and two concurrent imports protect approved totals', async ({page,request})=>{
  await page.goto('/?guide=1');
  const button=(name:string)=>page.getByRole('button',{name,exact:true});
  await expect(page.locator('.tour-steps')).toBeVisible();
  await button('Import sample trips').click();
  await page.getByRole('radio',{name:/North/}).check();
  await button('Approve trip').click();
  await button('Use dispatch note').click();
  await button('Approve trip').click();
  await expect(button('Run two imports')).toBeVisible();
  const before=(await (await request.get('/api/dashboard')).json()).trips;
  await button('Run two imports').click();
  await expect(page.getByText('Zero duplicates.')).toBeVisible();
  await button('Inspect both jobs').click();
  await expect(page.locator('dialog .revision')).toHaveCount(6);
  const receipts=await page.locator('dialog h3').allTextContents();
  expect(new Set(receipts).size).toBe(2);
  const after=(await (await request.get('/api/dashboard')).json()).trips;
  expect(after).toEqual(before);
  expect(after).toHaveLength(19);
});
