import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { parseDirectory, suggest } from '../../web/lib/address-search';
import { isAddressPair } from '../src/demo/routes';

const bytes = readFileSync(new URL('../../web/public/ontario-streets.json.gz', import.meta.url));
const rows = parseDirectory(JSON.parse(gunzipSync(bytes).toString()));

describe('offline Ontario address search', () => {
  it('matches civic numbers and normalizes street suffixes across both cities', () => {
    expect(rows.length).toBeGreaterThan(10000);
    const hit = suggest('  301  front street west ', rows)[0];
    expect(hit?.address).toBe('301 Front St W, Toronto, ON, Canada');
    const destination = suggest('290 bremner', rows)[0]?.address;
    expect(destination).toBe('290 Bremner Blvd, Toronto, ON, Canada');
    expect(isAddressPair({ origin: hit?.address, destination })).toBe(true);
    expect(suggest('999999 queen', rows)).toEqual([]);
    expect(suggest('301 Front St W, Niagara Falls', rows)).toEqual([]);
    expect(suggest('queen', rows)).toHaveLength(5);
    expect(suggest('M', rows)).toEqual([]);
  });
  it('suggests sample places offline and avoids duplicating city halls', () => {
    expect(suggest('Niagara Falls City')[0]?.address).toBe(
      '4310 Queen St, Niagara Falls, ON, Canada',
    );
    expect(suggest('4310 queen', rows)[0]?.title).toBe('Niagara Falls City Hall');
    expect(suggest('100 Queen Street West', rows).map((r) => r.address)).toEqual([
      '100 Queen St W, Toronto, ON, Canada',
    ]);
  });
  it('rejects malformed rows without interpreting any remote markup', () => {
    expect(() => parseDirectory([['Toronto', '<div> SE', '10']])).toThrow();
    expect(() => parseDirectory([['Toronto', 'Test Way SW', '10 11x']])).toThrow();
    expect(() => parseDirectory({})).toThrow();
  });
});
