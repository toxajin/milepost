import { expect, test } from '@playwright/test';

test('another tab updates the visible log without losing a filter or draft', async ({ page, request }) => {
  await page.goto('/?log=1');
  const filter = page.getByRole('textbox', { name: 'Search trips' });
  await filter.fill('TR-1810');
  const row = page.locator('tbody tr');
  await expect(row).toHaveCount(1);
  const decide = async (action: 'approve' | 'reopen') => {
    const { trips } = await (await request.get('/api/dashboard')).json();
    const trip = trips.find((t: {id:string}) => t.id === 'TR-1810');
    const result = await request.post('api/trips/TR-1810', {
      data: { action, change: trip.change, driverId: trip.driverId, note:'Synthetic dispatch check' },
    });
    expect(result.status()).toBe(200);
  };
  await decide('approve');
  await expect(row).toContainText('Approved', { timeout: 9500 });
  await expect(filter).toHaveValue('TR-1810');
  await decide('reopen');
  await expect(row).toContainText('41 km under plan', { timeout: 9500 });
  await row.getByRole('button').click();
  const note = page.getByLabel(/Review note/);
  await note.fill('Unsaved review');
  await decide('approve');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(note).toHaveValue('Unsaved review');
  await page.keyboard.press('Escape');
  await expect(row).toContainText('Approved', { timeout: 9500 });
  await decide('reopen');
});
