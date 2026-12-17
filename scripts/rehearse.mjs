import { chromium, expect } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || '/usr/bin/google-chrome',
});
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const base = process.env.MILEPOST_BASE_URL || 'http://127.0.0.1:3000';
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error('Run only on isolated loopback.');
await mkdir('evidence', { recursive: true });
const button = (name) => page.getByRole('button', { name, exact: true });
const initial = await (await fetch(base + '/api/dashboard')).json();
if (initial.trips.length !== 17) throw new Error('Reset the synthetic demo before rehearsal.');
await page.goto(base + '/?log=1');
await expect(page.getByRole('button', { name: 'Review TR-1815 Sam Altman' })).toBeVisible();
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: 'evidence/Milepost-laptop.png' });
async function importSample(message) {
  const accepted = page.waitForResponse(
    (r) => r.url().endsWith('/api/jobs/import') && r.request().method() === 'POST',
  );
  if (message.includes('unchanged')) await button('Replay import').click();
  else {
    await button('Import CSV').click();
    await button('Load sample').click();
    await button('Run import').click();
  }
  expect((await accepted).status()).toBe(202);
  await expect(page.getByRole('status', { name: 'Latest run' })).toContainText(message);
}
await importSample('2 new · 1 updated');
await button('Job details').click();
await expect(page.locator('dialog')).toContainText('POST /api/jobs/import → 202');
await expect(page.locator('.revision')).toHaveCount(3);
await expect(page.locator('.revision').first()).toContainText('updated');
await page.screenshot({ path: 'evidence/Milepost-job.png' });
await button('Close').click();
await button('Match Sam Altman').click();
await page.screenshot({ path: 'evidence/Milepost-review.png' });
await page.getByRole('radio', { name: /South/ }).check();
await expect(button('Approve trip')).toBeDisabled();
const wrong = await page.request.post(base + '/api/trips/TR-1815', {
  data: {
    action: 'approve',
    change: initial.trips.find((t) => t.id === 'TR-1815').change,
    driverId: 'D-122',
  },
});
expect(wrong.status()).toBe(400);
await expect(page.getByRole('button', { name: 'Approve trip' })).toBeDisabled();
await expect(page.locator('.source-record')).toContainText('North team · Driver D-218');
await page.getByRole('radio', { name: /North/ }).check();
await page.getByRole('button', { name: 'Approve trip' }).click();
await expect(page.locator('dialog')).not.toBeVisible();
await button('Review Ada Lovelace').click();
await expect(page.getByRole('button', { name: 'Approve trip' })).toBeDisabled();
await button('Use dispatch note').click();
await expect(page.getByLabel(/Review note/)).toHaveValue(/41 km early/);
await page.getByRole('button', { name: 'Approve trip' }).click();
await expect(page.locator('dialog')).not.toBeVisible();
await page.getByRole('textbox', { name: 'Search trips' }).fill('');
await importSample('3 unchanged');
const after = await (await fetch(base + '/api/dashboard')).json();
expect(after.trips).toHaveLength(19);
expect(new Set(after.trips.map((t) => t.id)).size).toBe(19);
expect(after.trips.find((t) => t.id === 'TR-1815')).toMatchObject({
  state: 'approved',
  driverId: 'D-218',
});
expect(after.trips.find((t) => t.id === 'TR-1810').state).toBe('approved');
await page.screenshot({ path: 'evidence/Milepost-replay.png' });
await button('Job details').click();
await expect(page.locator('.revision').filter({ hasText: 'unchanged' })).toHaveCount(3);
await button('Close').click();
await page.getByRole('button', { name: 'Activity', exact: true }).click();
await expect(page.locator('.event').filter({ hasText: 'TR-1815 approved' })).toContainText('D-218');
await expect(page.locator('.event').filter({ hasText: 'TR-1810 approved' })).toContainText(
  '41 km early',
);
await page.getByRole('button', { name: 'MCP tools', exact: true }).click();
await page.getByRole('button', { name: 'Run tool' }).click();
await expect(page.locator('pre')).toContainText('TR-1816');
await expect(page.locator('pre')).not.toContainText('Sam');
await expect(page.locator('pre')).not.toContainText('cancelled');
await page.getByRole('button', { name: 'Close', exact: true }).click();
const robots = await fetch(base + '/robots.txt');
expect(await robots.text()).toContain('Disallow: /');
const root = await fetch(base);
expect(root.headers.get('x-robots-tag')).toBe('noindex, nofollow');
expect(errors).toEqual([]);
const result = {
  checkedAt: new Date().toISOString(),
  viewport: '1366x768',
  flow: 'import → explicit driver resolution → required discrepancy note → replay',
  created: 2,
  updated: 1,
  replayUnchanged: 3,
  totalTrips: 19,
  uniqueIds: 19,
  driverDecision: 'TR-1815 → D-218',
  varianceDecision: 'TR-1810 approved with note',
  mcpReadOnly: true,
  noindex: true,
  pageErrors: errors,
};
await writeFile('evidence/rehearsal.json', JSON.stringify(result, null, 2));
console.log(result);
await browser.close();
