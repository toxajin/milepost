import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';

import { RouteProvider } from './runtime/route-provider.js';
import { itineraries, isAddressPair } from './runtime/routes.js';

// Read-only route estimates. No trip storage, private API, database, queue or caller-supplied URLs.
const catalog = Object.keys(itineraries);
const provider = new RouteProvider();
const files = new Map();
const types = {
  '.html': 'text/html; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gz': 'application/gzip',
  '.woff2': 'font/woff2',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};
for (const name of [
  'index.html',
  'icon.svg',
  'toronto.webp',
  'toronto.svg',
  'ontario-streets.json.gz',
  'robots.txt',
  ...readdirSync(new URL('./dist/assets/', import.meta.url))
    .filter((name) => /^[\w-]+\.(?:woff2|css|js)$/.test(name))
    .map((name) => 'assets/' + name),
]) {
  const bytes = readFileSync(new URL('./dist/' + name, import.meta.url));
  files.set('/' + name, { bytes, type: types[extname(name)] });
}
files.set('/', files.get('/index.html'));
files.set('/favicon.ico', files.get('/icon.svg'));
const host = process.env.PUBLIC_HOST;
if (!host) throw Error('Missing host');
createServer({ requestTimeout: 10000, headersTimeout: 7000 }, async (req, res) => {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; connect-src 'self' https://services.arcgis.com/S9th0jAJ7bqgIRjw/arcgis/rest/services/Traffic_Collisions_Open_Data/FeatureServer/0/query https://data.calgary.ca/resource/aeb8-fh2w.json; frame-src https://www.google.com/maps/embed https://www.google.com/maps; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; object-src 'none'",
  );
  if (req.headers.host !== host && req.headers.host !== '127.0.0.1:3400')
    return res.writeHead(403).end();
  // A POST keeps typed addresses out of browser history, caches and URL logs.
  // No request data is stored or reflected. Both paths use one hard-capped ledger.
  if (req.url === '/road-plan/estimate') {
    const local = host === '127.0.0.1:13008';
    if (
      req.method !== 'POST' ||
      req.headers.host !== host ||
      req.headers.origin !== (local ? 'http://' : 'https://') + host ||
      req.headers['sec-fetch-site'] !== 'same-origin' ||
      req.headers['x-milepost-check'] !== 'route' ||
      req.headers['content-type'] !== 'application/json' ||
      req.headers['content-encoding']
    )
      return res.writeHead(403).end();
    if (Number(req.headers['content-length'] || 0) > 1024) return res.writeHead(413).end();
    let pair;
    try {
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024) return res.writeHead(413).end();
        chunks.push(chunk);
      }
      pair = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return res.writeHead(400).end();
    }
    if (!isAddressPair(pair)) return res.writeHead(400).end();
    const result = await provider.compare(pair);
    res.writeHead(result.status === 'limit' ? 429 : 200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(result));
  }
  if (req.method !== 'GET' && req.method !== 'HEAD')
    return res.writeHead(405, { Allow: 'GET, HEAD' }).end();
  const plan = /^\/road-plan\/(0|[1-9]\d?)$/.exec(req.url);
  if (plan && catalog[Number(plan[1])]) {
    if (
      req.method !== 'GET' ||
      req.headers.host !== host ||
      req.headers['sec-fetch-site'] !== 'same-origin' ||
      req.headers['x-milepost-check'] !== 'route' ||
      req.headers['transfer-encoding'] ||
      Number(req.headers['content-length'] || 0) !== 0
    )
      return res.writeHead(403).end();
    // These checks curb cross-site requests. The persistent spending guard
    // also applies to scripted clients, regardless of their headers.
    const result = await provider.compare(catalog[Number(plan[1])]);
    res.writeHead(result.status === 'limit' ? 429 : 200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(result));
  }
  const file = files.get(req.url.split('?')[0]);
  if (!file) return res.writeHead(404).end();
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': file.bytes.length });
  res.end(req.method === 'GET' ? file.bytes : undefined);
}).listen(3400, '0.0.0.0');
