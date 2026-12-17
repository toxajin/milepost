import ts from 'typescript';
import { mkdir } from 'node:fs/promises';
import { build } from 'vite';
import { copyFile, writeFile, readFile, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
await build({
  root: process.cwd(),
  configFile: false,
  publicDir: false,
  envDir: false,
  resolve: {
    alias: [
      { find: /^\.\/transport$/, replacement: resolve('transport.ts') },
      { find: /^csv-parse\/sync$/, replacement: 'csv-parse/browser/esm/sync' },
    ],
  },
  build: { outDir: 'dist', sourcemap: false, emptyOutDir: true },
});
await copyFile('../web/public/toronto.svg', 'dist/toronto.svg');
await copyFile('../web/public/ontario-streets.json.gz', 'dist/ontario-streets.json.gz');
await copyFile('../web/public/toronto.webp', 'dist/toronto.webp');
await copyFile('../web/app/icon.svg', 'dist/icon.svg');
await writeFile('dist/robots.txt', 'User-agent: *\nDisallow: /\n');

// Refuse to release client assets containing server settings or common credential formats.
// Never print the matching content. This complements the asset allowlist and browser checks.
const privateValue = process.env.MILEPOST_GOOGLE_ROUTES_KEY;
const deny =
  /AIza[\w-]{30,}|\bAKIA[A-Z0-9]{16}|ghp_[\w-]{24,}|BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY|postgresql:\/\/|redis:\/\/|MILEPOST_GOOGLE_ROUTES_KEY|X-Goog-Api-Key|routes\.googleapis\.com|\/api\/routes\//i;
for (const file of await readdir('dist', { recursive: true, withFileTypes: true })) {
  if (!file.isFile()) continue;
  if (file.name.endsWith('.map')) throw Error('Source maps are not public assets.');
  const bytes = await readFile(resolve(file.parentPath, file.name));
  if (deny.test(bytes.toString('latin1')) || (privateValue && bytes.includes(privateValue)))
    throw Error('Public asset contains a private setting. Inspect the build locally.');
}
console.log('Guest asset check passed.');

// Keep the small fixed-destination connector separate from the browser asset tree.
await mkdir('runtime', { recursive: true });
await writeFile('runtime/package.json', '{"type":"module"}\n');
for (const name of ['routes', 'route-provider']) {
  const source = await readFile('../api/src/demo/' + name + '.ts', 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext },
  });
  await writeFile('runtime/' + name + '.js', outputText);
}
