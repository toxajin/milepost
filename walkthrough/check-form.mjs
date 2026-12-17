import { webkit, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

// Guest only. Intercept map frames and route calculations, so the suite needs
// neither a provider key nor metered calls. All edits stay in a new tab.
const base = process.env.MILEPOST_CHECK_URL || 'http://127.0.0.1:13008';
const shots = process.env.MILEPOST_CHECK_SHOTS;
const browser = await webkit.launch({ executablePath: process.env.MILEPOST_WEBKIT });
try {
  if (shots) await mkdir(shots, { recursive: true });
  for (const [width, height] of [
    [834, 1050],
    [820, 892],
    [768, 960],
    [390, 760],
    [320, 640],
    [1366, 768],
  ]) {
    const mobile = width <= 1024;
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: mobile,
      hasTouch: mobile,
      deviceScaleFactor: 1,
    });
    page.setDefaultTimeout(9000);
    const errors = [];
    const typed = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('https://www.google.com/**', (r) => r.abort());
    await page.route('https://data.calgary.ca/**', (r) => r.abort());
    await page.route('**/road-plan/**', (r) => {
      if (r.request().method() === 'POST') typed.push(r.request().postDataJSON());
      return r.fulfill({ json: { status: 'ok', metres: 1900, minutes: 6 } });
    });
    const dialog = page.locator('dialog.mapped[open]');
    const field = (name) => page.getByLabel(name, { exact: true });
    const btn = (name) => page.getByRole('button', { name, exact: true });
    const shot = async (name) => {
      if (shots) await page.screenshot({ path: shots + '/' + width + '-' + name + '.png' });
    };
    const fit = async () => {
      const bad = await dialog.evaluate((el) => {
        const bounds = el.getBoundingClientRect();
        return [el, ...el.querySelectorAll('input,select,textarea,button')]
          .filter((node) => {
            const r = node.getBoundingClientRect();
            if (!r.width) return false;
            const label = node.closest('.input-pair label')?.getBoundingClientRect();
            return (
              r.left < bounds.left - 1 ||
              r.right > bounds.right + 1 ||
              (label && (r.left < label.left - 1 || r.right > label.right + 1)) ||
              (node === el && node.scrollWidth > node.clientWidth + 1)
            );
          })
          .map((node) => node.getAttribute('aria-label') || node.type || node.localName);
      });
      expect(bad, 'Controls fit at ' + width).toEqual([]);
    };
    await page.goto(base + '/?log=1', { waitUntil: 'domcontentloaded' });
    await btn('Add trip').click();
    await expect(dialog).toContainText('Refresh to reset');
    await btn('Next route').click();
    await btn('Previous route').click();
    await field('Sample route').selectOption('Toronto to St. Catharines');
    await expect(dialog.locator('iframe')).toHaveAttribute(
      'title',
      'Google Maps · Toronto to St. Catharines',
    );
    await fit();
    const from = field('From'),
      to = field('To');
    await btn('Clear To').click();
    await from.fill('301 front st w');
    const library = page.getByRole('listbox').getByRole('option', { name: /301 Front St W/ });
    await expect(library).toBeVisible();
    await shot('suggest');
    if (mobile) await library.tap();
    else await library.click();
    await expect(from).toHaveValue('301 Front St W, Toronto, ON, Canada');
    await to.fill('290 bremner');
    await expect(page.getByRole('listbox')).toContainText('290 Bremner Blvd');
    await expect(dialog.locator('iframe')).toHaveCount(0);
    await to.press('ArrowDown');
    await to.press('Enter');
    await expect(to).toHaveValue('290 Bremner Blvd, Toronto, ON, Canada');
    const assertMap = async () => {
      const params = new URLSearchParams({
        saddr: await from.inputValue(),
        daddr: await to.inputValue(),
        dirflg: 'd',
        output: 'embed',
      });
      const url = 'https://www.google.com/maps?' + params;
      await expect(dialog.locator('iframe')).toHaveAttribute('src', url);
      return url;
    };
    await assertMap();
    await btn('Swap addresses').click();
    await expect(to).toHaveValue(/301 Front St/);
    await assertMap();
    await btn('Swap addresses').click();
    const finalMap = await assertMap();
    const plan = field('Planned km'),
      reported = field('Reported km');
    await expect(plan).toHaveValue('2');
    expect(typed).toEqual([
      { origin: await from.inputValue(), destination: await to.inputValue() },
    ]);
    const date = field('Trip date'),
      driver = page.getByRole('combobox', { name: 'Driver', exact: true });
    await driver.selectOption('Grace Hopper');
    await expect(date).toHaveAttribute('type', 'date');
    await date.click();
    await date.fill('1999-12-30');
    await expect(dialog.getByRole('alert')).toBeVisible();
    await expect(btn('Save & review')).toBeDisabled();
    await date.fill('2026-09-14');
    await expect(date).toHaveValue('2026-09-14');
    await expect(driver).toHaveValue('Grace Hopper');
    if (width > 360) {
      const a = await driver.boundingBox(),
        b = await date.boundingBox();
      for (const dimension of ['width', 'height', 'y']) {
        expect(
          Math.abs(a[dimension] - b[dimension]),
          dimension + ' at ' + width,
        ).toBeLessThanOrEqual(1);
      }
    }
    await plan.fill('0');
    await reported.fill('5');
    await expect(btn('Save & review')).toBeDisabled();
    await plan.fill('3');
    await reported.fill('2501');
    await expect(btn('Save & review')).toBeDisabled();
    await reported.fill('5');
    await expect(dialog).toContainText('2 km over plan');
    await fit();
    await shot('fields');
    // A shortened viewport exercises scrolling. The OS keyboard is external to Playwright.
    await page.setViewportSize({ width, height: Math.min(465, Math.floor(height * 0.55)) });
    await expect
      .poll(() =>
        reported.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = el.closest('dialog').getBoundingClientRect();
          return (
            r.top >= top.top &&
            r.bottom <= top.bottom &&
            document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el
          );
        }),
      )
      .toBe(true);
    await shot('short');
    await btn('Save & review').scrollIntoViewIfNeeded();
    await btn('Save & review').click();
    await expect(dialog).toContainText('Grace Hopper');
    await expect(dialog.locator('iframe')).toHaveAttribute('src', finalMap);
    await expect(dialog).toContainText('290 Bremner Blvd');
    await expect(btn('Approve trip')).toBeDisabled();
    await page.getByLabel(/Review note/).fill('Fictional extra stop.');
    await fit();
    await btn('Approve trip').click();
    await expect(dialog).toHaveCount(0);
    await page.setViewportSize({ width, height });
    await expect(page.locator('tbody tr')).toHaveCount(18);
    expect(errors).toEqual([]);
    await page.close();
    console.log('WebKit form passed', width, height);
  }
} finally {
  await browser.close();
}
