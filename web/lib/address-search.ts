import { buildings } from '../../api/src/demo/routes';

export type Match = { title: string; detail: string; address: string };
type Street = { city: 'Toronto' | 'Niagara Falls'; label: string; key: string; numbers: string };

// The same compressed civic index is used for everyone. Queries stay in memory.
const suffix: Record<string, string> = {
  street: 'st',
  road: 'rd',
  avenue: 'ave',
  av: 'ave',
  boulevard: 'blvd',
  crescent: 'cres',
  highway: 'hwy',
  drive: 'dr',
  parkway: 'pkwy',
  court: 'crt',
  ct: 'crt',
  square: 'sq',
  west: 'w',
  east: 'e',
  south: 's',
  north: 'n',
  place: 'pl',
  trail: 'trl',
  lane: 'lane',
};
const normalize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word, i) => (i && Object.hasOwn(suffix, word) ? suffix[word] : word))
    .join(' ');

const stops = Object.values(buildings).map(({ name, address }) => ({
  title: name,
  detail: address.replace(', Canada', ''),
  address,
  key: normalize(name),
  location: normalize(address),
}));

export function parseDirectory(rows: unknown): Street[] {
  if (!Array.isArray(rows) || rows.length > 15000) throw Error('Invalid directory');
  return rows.map((row) => {
    if (
      !Array.isArray(row) ||
      row.length !== 3 ||
      (row[0] !== 'Toronto' && row[0] !== 'Niagara Falls') ||
      typeof row[1] !== 'string' ||
      !/^[a-zA-Z0-9 .'\-]{1,80}$/.test(row[1]) ||
      typeof row[2] !== 'string' ||
      !/^\d{1,6}( \d{1,6})*$/.test(row[2])
    ) {
      throw Error('Invalid street data');
    }
    const [city, label, numbers] = row;
    return { city, label, key: normalize(label), numbers: ' ' + numbers + ' ' };
  });
}

let pending: Promise<Street[]> | undefined;
async function readDirectory() {
  const response = await fetch('/ontario-streets.json.gz', {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
  });
  if (!response.ok || !response.body) throw Error('Address index unavailable');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return parseDirectory(await new Response(stream).json());
}

export function streetDirectory() {
  pending ??= readDirectory().catch((error) => {
    pending = undefined;
    throw error;
  });
  return pending;
}

export function suggest(input: string, directory: Street[] = []): Match[] {
  const query = normalize(input);
  if (query.length < 2 || query.length > 120) return [];
  const results: Match[] = [];
  const seen = new Set<string>();
  function add(match: Match) {
    const key = normalize(match.address).replace(/ canada$/, '');
    if (seen.has(key)) return;
    seen.add(key);
    results.push(match);
  }
  for (const stop of stops) {
    if (stop.key.includes(query) || stop.location.startsWith(query)) {
      add(stop);
    }
    if (results.length === 5) return results;
  }

  // A leading house number must exist on the chosen street. A street-only
  // search must never invent a house number. Permit full manual entry anywhere.
  const local = query.replace(/ (?:on|ontario)(?: canada)?$/, '');
  const city = / (niagara falls|toronto)$/.exec(local)?.[1];
  const streetName = city ? local.slice(0, -city.length - 1) : local;
  const numbered = /^(\d{1,6}) (.+)$/.exec(streetName);
  const number = numbered?.[1];
  const prefix = numbered?.[2] ?? streetName;
  if (!/[a-z]/.test(prefix) && !number) return results;
  for (const street of directory) {
    if ((city && street.city.toLowerCase() !== city) || !street.key.startsWith(prefix)) continue;
    if (number && !street.numbers.includes(' ' + number + ' ')) continue;
    const title = number ? number + ' ' + street.label : street.label;
    const detail = street.city + ', ON, Canada';
    add({ title, detail, address: title + ', ' + detail });
    if (results.length >= 5) break;
  }
  return results;
}
