import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  parseTraffic,
  feedUrl,
  fallback,
  windowBounds,
  torontoDay,
  CITY_API,
  archiveDate,
  readTraffic,
} from '../../web/lib/traffic';
import saved from '../../web/lib/traffic-snapshot.json';

describe('Toronto collision archive', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it('separates citywide and corridor reports without inventing pin locations', () => {
    expect(fallback.total).toBe(141);
    expect(fallback.partial).toBe(true);
    expect(fallback.reports.filter((r) => r.km <= 1)).toHaveLength(15);
    expect(fallback.reports.filter((r) => r.km <= 5)).toHaveLength(48);
    expect(new Set(fallback.reports.map((r) => r.key)).size).toBe(fallback.total);
  });
  it('aligns Toronto midnight and daylight saving boundaries', () => {
    const [start, end] = windowBounds('trip');
    expect(torontoDay(start! - 1)).toBe('2026-09-14');
    expect(torontoDay(start!)).toBe('2026-09-15');
    expect(torontoDay(end!)).toBe('2026-09-16');
    for (const [date, hours] of [
      ['2026-03-08', 23],
      ['2025-11-02', 25],
    ] as const) {
      const [a, b] = windowBounds(date);
      expect(b! - a!).toBe(hours * 3600000);
    }
  });
  it('requests only a calendar day and five anonymous columns', () => {
    const url = new URL(feedUrl('trip'));
    expect(url.origin + url.pathname).toBe(CITY_API);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      where: "OCC_DATE >= DATE '2026-09-15' AND OCC_DATE < DATE '2026-09-16'",
      outFields: 'OCC_DATE,OCC_HOUR,NEIGHBOURHOOD_158,LONG_WGS84,LAT_WGS84',
      returnGeometry: 'false',
      resultRecordCount: '500',
      f: 'json',
    });
    expect(feedUrl('latest')).toBe(feedUrl('2026-09-30'));
  });
  it('rejects invalid dates and dates outside verified coverage', () => {
    for (const day of [
      '2013-12-31',
      '2026-09-31',
      '2026-10-01',
      '2026-02-29',
      '2026-09-15 OR 1=1',
    ]) {
      expect(archiveDate(day)).toBe(false);
      expect(() => feedUrl(day as 'trip')).toThrow();
    }
  });
  it('rejects oversized feeds, invalid hours, wrong dates and invalid coordinates', () => {
    for (const input of [
      null,
      Array(501).fill(saved[0]),
      [{ ...saved[0], OCC_HOUR: '24' }],
      [{ ...saved[0], LAT_WGS84: 0 }],
      [{ ...saved[0], OCC_DATE: 1 }],
    ]) {
      expect(() => parseTraffic(input, 'trip', 0)).toThrow();
    }
    expect(parseTraffic([], 'trip', 0).reports).toEqual([]);
  });
  it('handles provider errors, missing positions and truncated results', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error: {} }))
      .mockResolvedValueOnce(
        Response.json({ features: [{ attributes: saved[0] }], exceededTransferLimit: true }),
      );
    vi.stubGlobal('fetch', f);
    const signal = new AbortController().signal;
    await expect(readTraffic('trip', signal)).rejects.toThrow();
    await expect(readTraffic('trip', signal)).resolves.toMatchObject({ total: 1, partial: true });
    expect(f).toHaveBeenCalledWith(
      feedUrl('trip'),
      expect.objectContaining({
        referrerPolicy: 'no-referrer',
        credentials: 'omit',
        redirect: 'error',
      }),
    );
  });
});
