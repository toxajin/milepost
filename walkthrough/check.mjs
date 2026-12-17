import { chromium, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { itineraries, endpoints } from './runtime/routes.js';
const publicMaps = new Set(
  Object.keys(itineraries).map((route) => {
    const { origin, destination } = endpoints(route);
    return (
      'https://www.google.com/maps?' +
      new URLSearchParams({ saddr: origin, daddr: destination, dirflg: 'd', output: 'embed' })
    );
  }),
);

const base = process.env.MILEPOST_CHECK_URL || 'http://127.0.0.1:13008';
const output = process.env.MILEPOST_CHECK_SHOTS;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
});
const result = {};
try {
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.setDefaultTimeout(11000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const shot = async (name) => {
    if (output) {
      await mkdir(output, { recursive: true });
      await page.screenshot({ path: output + '/' + name + '.png', animations: 'disabled' });
    }
  };
  const errors = [],
    unexpected = new Set(),
    blocked = [],
    city = [];
  const source =
    'https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/Traffic_Collisions_Open_Data/FeatureServer/0/query';
  const times = 'https://data.calgary.ca/resource/aeb8-fh2w.json';
  const mapUrl = 'https://www.google.com/maps/embed';
  const sampleAddresses = {
    origin: '301 Front St W, Toronto, ON, Canada',
    destination: '290 Bremner Blvd, Toronto, ON, Canada',
  };
  const directions =
    'https://www.google.com/maps?' +
    new URLSearchParams({
      saddr: sampleAddresses.origin,
      daddr: sampleAddresses.destination,
      dirflg: 'd',
      output: 'embed',
    });
  let estimates = 0;
  const frames = new Set();
  const cityTimes = [];
  // A CDN may try to inject its own analytics tag. A CSP rejection means
  // the browser blocked the attempt before it made a request to that origin.
  page.on('requestfailed', (r) => {
    if (
      new URL(r.url()).hostname === 'static.cloudflareinsights.com' &&
      new URL(r.url()).pathname.startsWith('/beacon.min.js') &&
      r.failure()?.errorText === 'csp'
    ) {
      unexpected.delete(r);
      blocked.push('analytics blocked before network');
    }
  });
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 90)));
  page.on('request', (r) => {
    const url = new URL(r.url());
    // Cross-origin Google frames own their internal requests. Check every initial
    // frame navigation against our public catalog or the selected public test pair.
    if (r.frame() !== page.mainFrame()) {
      if (r.isNavigationRequest() && r.frame().parentFrame() === page.mainFrame()) {
        const viewerRedirect =
          (r.redirectedFrom()?.url() === directions || publicMaps.has(r.redirectedFrom()?.url())) &&
          url.origin + url.pathname === mapUrl;
        if (
          (!publicMaps.has(r.url()) && r.url() !== directions && !viewerRedirect) ||
          r.method() !== 'GET' ||
          r.headers().referer ||
          r.headers().authorization ||
          r.postData()
        )
          unexpected.add(r);
        else frames.add(r.url());
      }
      return;
    }
    if (
      url.origin + url.pathname === times &&
      r.method() === 'GET' &&
      url.searchParams.get('$select') === 'road_segment,corridor,travel_time_mins,last_update' &&
      url.searchParams.get('$limit') === '250' &&
      !r.headers().referer &&
      !r.headers().authorization &&
      !r.postData() &&
      url.searchParams.size === 2
    ) {
      cityTimes.push(r);
      return;
    }
    if (
      url.origin + url.pathname === source &&
      r.method() === 'GET' &&
      url.searchParams.size === 5 &&
      url.searchParams.get('outFields') ===
        'OCC_DATE,OCC_HOUR,NEIGHBOURHOOD_158,LONG_WGS84,LAT_WGS84' &&
      url.searchParams.get('f') === 'json' &&
      url.searchParams.get('resultRecordCount') === '500' &&
      url.searchParams.get('returnGeometry') === 'false' &&
      /^OCC_DATE >= DATE '\d{4}-\d\d-\d\d' AND OCC_DATE < DATE '\d{4}-\d\d-\d\d'$/.test(
        url.searchParams.get('where'),
      ) &&
      !r.headers().referer &&
      !r.headers().authorization &&
      !r.postData() &&
      !/TR-|driver|Lisa|Sam|D-[0-9]/i.test(r.url())
    ) {
      city.push(r);
      return;
    }
    if (
      url.origin === base &&
      url.pathname === '/road-plan/estimate' &&
      !url.search &&
      r.method() === 'POST' &&
      r.headers()['x-milepost-check'] === 'route' &&
      !r.headers().authorization &&
      r.postData() === JSON.stringify(sampleAddresses)
    ) {
      estimates++;
      return;
    }
    if (url.pathname.startsWith('/road-plan/')) {
      if (
        !/^\/road-plan\/(?:\d|1[0-6])$/.test(url.pathname) ||
        url.search ||
        r.headers()['x-milepost-check'] !== 'route' ||
        r.headers().referer ||
        r.headers().authorization ||
        r.postData()
      )
        unexpected.add(r);
    }
    if (url.pathname.startsWith('/api/') || r.method() !== 'GET' || url.origin !== base)
      unexpected.add(r);
  });
  const first = await page.goto(base + '/');
  expect(first.status()).toBe(200);
  expect(new URL(page.url()).origin).toBe(base);
  expect(first.headers()['x-robots-tag']).toContain('noindex');
  expect(first.headers()['content-security-policy']).toContain(
    "connect-src 'self' " +
      source +
      ' ' +
      times +
      '; frame-src ' +
      mapUrl +
      ' https://www.google.com/maps;',
  );
  await expect(button('Take a tour')).toBeVisible();
  await expect(page.locator('dialog.tour-layer')).toHaveCount(0);
  await expect(page.locator('table')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('.case-route')).toContainText('Niagara Falls City Hall');
  await expect(page.locator('.case-route')).toContainText('Toronto City Hall');
  const map = page.locator('.case-route iframe');
  await expect(map).toHaveAttribute('title', 'Google Maps · Niagara Falls to Toronto');
  await expect(
    page.frameLocator('.case-route iframe').getByText('More options', { exact: true }).first(),
  ).toBeVisible({ timeout: 15000 });
  await expect(page.locator('.case-route .map-window')).toHaveAttribute('data-fitted', 'true');
  await shot('walkthrough-home');
  await button('Trip log').click();
  await button('Integrations').click();
  await button('Road times').click();
  await expect(page.locator('.times-source')).toContainText('City of Calgary', { timeout: 12000 });
  await expect(page.locator('.time-scroll .road-row').first()).toBeVisible({ timeout: 12000 });
  await page.getByLabel('Road corridor').selectOption('Deerfoot Trail');
  await page.getByLabel('Search road segments').fill('Airport');
  await expect(page.locator('.time-scroll')).toContainText('Airport');
  result.roadTimes = await page.locator('.time-scroll .road-row').count();
  await shot('walkthrough-times');
  await button('Close').click();
  await button('Milepost home').click();
  await button('Traffic history').click();
  await page.getByLabel('Map area').selectOption('0');
  await expect(page.locator('.incident')).toHaveCount(141, { timeout: 12000 });
  await button('Previous day').click();
  await expect(page.getByLabel('Incident date')).toHaveValue('2026-09-14');
  await expect(page.locator('.incident')).toHaveCount(147, { timeout: 12000 });
  await button('Trip day').click();
  await expect(page.locator('.incident')).toHaveCount(15, { timeout: 12000 });
  await button('Replay incidents').click();
  await expect(page.getByLabel('Incident timeline')).toHaveValue('1');
  await button('Pause replay').click();
  await page.getByLabel('Incident timeline').press('End');
  await expect(page.locator('.history-selected a')).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/search\//,
  );
  await shot('walkthrough-history');
  await expect(page.locator('.history-view .times-source')).toContainText(
    'Toronto Police Service',
    {
      timeout: 12000,
    },
  );
  expect(await page.locator('.incident').count()).toBeGreaterThan(0);
  const count = await page.locator('.incident').count();
  await page.getByLabel('Map area').selectOption('5');
  expect(await page.locator('.incident').count()).toBeGreaterThan(count);
  await button('Zoom in').click();
  await page.locator('.history-map').getByRole('button', { name: 'Fit route' }).click();
  await page.getByLabel('Map area').selectOption('1');
  await shot('walkthrough-corridor');
  await button('Review evidence').click();
  await expect(page.getByRole('dialog')).toContainText('cannot prove');
  await shot('walkthrough-reports');
  await expect(page.locator('.city-reports a').first()).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/search\//,
  );
  await page.keyboard.press('Escape');
  await button('Traffic history').click();
  const live = page.waitForResponse(
    (r) =>
      r.url().startsWith(source) &&
      new URL(r.url()).searchParams.get('where')?.includes('2026-09-30'),
  );
  await button('Sep 30').click();
  expect((await live).status()).toBe(200);
  await expect(page.locator('.history-view .times-source')).toContainText(
    'Toronto Police Service',
    {
      timeout: 12000,
    },
  );
  result.traffic = { tripDay: count, sept30: 'verified', requests: city.length };
  await button('Close').click();
  await button('Trip log').click();
  await expect(page.locator('tbody tr')).toHaveCount(17);
  await shot('walkthrough-log');
  await button('Finance export').click();
  await expect(page.locator('.approved-row')).toHaveCount(11);
  await shot('walkthrough-finance');
  await button('Close').click();
  await button('Milepost home').click();
  await button('Take a tour').click();
  const coach = page.locator('dialog.tour-layer[open]');
  for (let i = 0; i < 11; i++) {
    await expect(coach.locator('.coach-top span')).toHaveText(i + 1 + ' / 11');
    if (i === 3) await shot('walkthrough-tour');
    if (i !== 10) await coach.locator('.coach-next').click();
  }
  await button('Start guided demo').click();
  result.tour = '11 user-initiated stops';
  await expect(button('Import sample trips')).toBeInViewport();
  await shot('walkthrough-start');
  await button('Import sample trips').click();
  await page.getByRole('radio', { name: /South/ }).check();
  await expect(button('Approve trip')).toBeDisabled();
  await page.getByRole('radio', { name: /North/ }).check();
  await expect(page.locator('.story iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to Hamilton',
  );
  await page
    .frameLocator('.story iframe')
    .getByText('More options', { exact: true })
    .first()
    .waitFor({ timeout: 15000 });
  await shot('walkthrough-match');
  await button('Approve trip').click();
  await button('Use dispatch note').click();
  await page
    .frameLocator('.story iframe')
    .getByText('More options', { exact: true })
    .first()
    .waitFor({ timeout: 15000 });
  await shot('walkthrough-distance');
  await button('Approve trip').click();
  await button('Run two imports').click();
  await expect(page.getByText('Zero duplicates.')).toBeVisible();
  await expect(page.getByText('3 unchanged')).toHaveCount(2);
  await expect(page.getByText('$1,421.88 CAD approved')).toBeVisible();
  await shot('walkthrough-results');
  const file = page.waitForEvent('download');
  await button('Download approved CSV').click();
  expect((await file).suggestedFilename()).toBe('milepost-finance.csv');
  await button('Inspect both jobs').click();
  await expect(page.locator('dialog .revision')).toHaveCount(6);
  await shot('walkthrough-receipts');
  await page.keyboard.press('Escape');
  await button('Open trip log').click();
  await expect(page.locator('tbody tr')).toHaveCount(19);
  result.guest = '17 → 19 · 2 replays · 0 duplicates';
  await button('Integrations').click();
  await button('Manage rate').click();
  await button('Apply recorded rate').click();
  await expect(page.locator('.toast')).toContainText('1.4470');
  await button('MCP tools').click();
  await button('Preview response').click();
  await expect(page.locator('pre')).toContainText('TR-1816');
  await expect(page.locator('pre')).not.toContainText('Sam');
  await page.keyboard.press('Escape');
  await button('Sign in').click();
  await button('Use demo account').click();
  await expect(button('Jordan E.')).toBeVisible();
  await button('Activity').click();
  await expect(page.locator('.event').first()).toContainText('Jordan Ellis');
  await button('Jordan E.').click();
  await button('Sign out').click();
  await expect(button('Sign in')).toBeVisible();
  result.profile = 'optional demo sign-in and sign-out';
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(17);
  await button('Milepost home').click();
  await expect(page.locator('.case-route')).toContainText('Niagara Falls City Hall');
  await button('Add trip').click();
  await page.getByLabel('Sample route').selectOption('Toronto to St. Catharines');
  const planned = page.getByLabel('Planned km');
  await expect(planned).toBeEnabled({ timeout: 12000 });
  if (base === 'http://127.0.0.1:13008') {
    await expect(planned).toHaveValue('');
    await expect(page.locator('.plan-line')).toContainText('Manual planning');
    await planned.fill('124');
    result.plan = 'manual without credentials';
  } else {
    await expect(page.locator('.plan-line .google-credit')).toHaveText('Google Maps');
    expect(Number(await planned.inputValue())).toBeGreaterThan(80);
    expect(Number(await planned.inputValue())).toBeLessThan(185);
    result.plan = 'live server-calculated distance';
  }
  await page.getByLabel('Reported km').fill(String(Number(await planned.inputValue()) + 36));
  await expect(page.locator('dialog')).toContainText('36 km over plan');
  await expect(page.locator('dialog iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to St. Catharines',
  );
  await page
    .frameLocator('dialog iframe')
    .getByText('More options', { exact: true })
    .first()
    .waitFor({ timeout: 15000 });
  await shot('walkthrough-add');
  await button('Save & review').click();
  await expect(button('Approve trip')).toBeDisabled();
  await expect(page.locator('dialog iframe')).toHaveAttribute(
    'title',
    'Google Maps · Toronto to St. Catharines',
  );
  await page.getByLabel(/Review note/).fill('Synthetic dispatch confirmation');
  await page
    .frameLocator('dialog iframe')
    .getByText('More options', { exact: true })
    .first()
    .waitFor({ timeout: 15000 });
  await shot('walkthrough-review');
  await button('Approve trip').click();
  await expect(page.locator('tbody tr')).toHaveCount(18);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(17);
  result.addTrip = 'mapped, saved, reviewed, approved, reset in tab';
  await button('Milepost home').click();
  await expect(page.locator('.case-route')).toContainText('Niagara Falls City Hall');
  for (const width of [1024, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    if (width === 390) {
      await page
        .frameLocator('.case-route iframe')
        .getByText('More options', { exact: true })
        .first()
        .waitFor({ timeout: 15000 });
      await page.locator('.case-actions .link').blur();
      await page.waitForTimeout(650); // allow the cross-origin map tiles to paint after resize
      await shot('walkthrough-phone');
    }
    await button('Add trip').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('iframe')).toBeVisible();
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.keyboard.press('Escape');
  }
  await page.setViewportSize({ width: 1366, height: 768 });
  await button('Add trip').click();
  const from = page.getByLabel('From', { exact: true });
  await button('Clear To').click();
  await from.fill('301 front st w');
  const match = page.getByRole('listbox').getByRole('option', { name: /301 Front St W/ });
  await expect(match).toBeVisible();
  await match.click();
  await expect(from).toHaveValue(sampleAddresses.origin);
  const to = page.getByLabel('To', { exact: true });
  await to.fill('290 bremner');
  await expect(page.locator('dialog iframe')).toHaveCount(0);
  expect(estimates).toBe(0);
  const routeResponse = page.waitForResponse((r) => r.url() === base + '/road-plan/estimate');
  await page
    .getByRole('listbox')
    .getByRole('option', { name: /290 Bremner Blvd/ })
    .click();
  await expect(to).toHaveValue(sampleAddresses.destination);
  result.addressSearch = 'Selected two Toronto addresses and mapped automatically';
  const checkDirections = async () => {
    await expect(page.locator('dialog iframe')).toHaveAttribute('src', directions);
    await expect(
      page.frameLocator('dialog iframe').getByText('More options', { exact: true }).first(),
    ).toBeVisible({ timeout: 15000 });
  };
  await checkDirections();
  expect((await routeResponse).status()).toBe(200);
  expect(estimates).toBe(1);
  await expect(planned).toBeEnabled();
  if (base === 'http://127.0.0.1:13008') {
    await expect(page.locator('.plan-line')).toContainText('Manual planning');
    await planned.fill('5');
  } else {
    await expect(page.locator('.plan-line .google-credit')).toHaveText('Google Maps');
    const estimate = Number(await planned.inputValue());
    expect(estimate).toBeGreaterThan(0);
    expect(estimate).toBeLessThan(15);
    result.customPlanKm = estimate;
  }
  await page.getByLabel('Reported km').fill(String(Number(await planned.inputValue()) + 12));
  await shot('walkthrough-custom');
  await button('Save & review').click();
  await checkDirections();
  await expect(page.locator('.building-stops')).toContainText(sampleAddresses.destination);
  await shot('walkthrough-custom-review');
  await expect(button('Approve trip')).toBeDisabled();
  await page.getByLabel(/Review note/).fill('Fictional return leg confirmed');
  await button('Toronto traffic history').click();
  await expect(page.getByLabel('Map area')).toHaveValue('0');
  await button('Back to trip').click();
  await expect(page.getByLabel(/Review note/)).toHaveValue('Fictional return leg confirmed');
  await button('Approve trip').click();
  await expect(page.locator('tbody tr')).toHaveCount(18);
  await page.reload();
  await expect(page.locator('tbody tr')).toHaveCount(17);
  result.addresses = 'entered, calculated, reviewed with city archive, approved, reset';
  await page.goto(base + '/?guide=1');
  await expect(button('Import sample trips')).toBeVisible();
  await button('Import sample trips').click();
  await expect(page.getByRole('radio', { name: /North/ })).toBeVisible();
  await page.goto(base + '/?architecture=1');
  await expect(page.getByRole('dialog')).toContainText('browser memory');
  result.viewport = '1366, 1024, 390, 320';
  for (const path of [
    '/api/dashboard',
    '/api/jobs/1',
    '/api/tools/review_summary',
    '/api/reset',
    '/api/routes/status',
    '/api/routes/compare',
    '/.env',
    '/code-map.html',
  ]) {
    const res = await page.request.get(base + path, { maxRedirects: 0 });
    expect([403, 404]).toContain(res.status());
  }
  for (const path of [
    '/road-plan/0',
    '/road-plan/99',
    '/road-plan/0?destination=other',
    '/routes.env',
    '/route-meter/001.used',
    '/runtime/routes.js',
  ]) {
    const res = await page.request.get(base + path, { maxRedirects: 0 });
    expect([403, 404]).toContain(res.status());
  }
  const post = await page.request.post(base + '/api/jobs/import', { data: {}, maxRedirects: 0 });
  expect([403, 405]).toContain(post.status());
  const apiHeaders = {
    Origin: base,
    'Sec-Fetch-Site': 'same-origin',
    'X-Milepost-Check': 'route',
    'Content-Type': 'application/json',
  };
  for (const [headers, body, code] of [
    [{ ...apiHeaders, Origin: 'https://example.org' }, sampleAddresses, 403],
    [apiHeaders, { ...sampleAddresses, name: 'Synthetic' }, 400],
    [apiHeaders, { ...sampleAddresses, origin: 'https://example.org/' }, 400],
    [apiHeaders, { ...sampleAddresses, origin: 'x'.repeat(1100) }, 413],
  ]) {
    const checked = await page.request.post(base + '/road-plan/estimate', {
      headers,
      data: body,
      maxRedirects: 0,
    });
    expect(checked.status()).toBe(code);
  }
  result.private = 'no API, source or reset access';
  expect(errors).toEqual([]);
  expect([...unexpected].map((r) => new URL(r.url()).pathname)).toEqual([]);
  result.blockedExternalAttempts = blocked.length;
  expect(frames.size).toBeGreaterThanOrEqual(3);
  expect(cityTimes.length).toBeGreaterThan(0);
  result.network = {
    googleMapNavigations: frames.size,
    cityTravelTimes: cityTimes.length,
    mode: 'Static assets, sample and two-address estimates, City GETs and approved Google iframe URLs only',
  };
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
