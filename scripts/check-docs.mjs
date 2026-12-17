import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (file) => readFileSync(resolve(root, file), 'utf8').replaceAll('\r\n', '\n');
const pages = [
  'README.md',
  'NOTICE.md',
  'SECURITY.md',
  'docs/architecture.md',
  'docs/api.md',
  'docs/operations.md',
  'docs/traffic.md',
  'walkthrough/README.md',
  'infra/kubernetes/README.md',
  'evidence/verification.md',
];
let count = 0;
for (const page of pages) {
  const content = read(page);
  assert.equal((content.match(/^```/gm) ?? []).length % 2, 0, 'Unclosed code fence in ' + page);
  for (const link of content.matchAll(/\]\(([^)\s]+)\)/g)) {
    const target = link[1];
    if (/^https?:\/\//.test(target)) continue;
    const [path, anchor] = target.split('#');
    const file = resolve(root, dirname(page), decodeURIComponent(path || page.split('/').pop()));
    assert(
      !relative(root, file).startsWith('..') && existsSync(file),
      page + ' links to ' + target,
    );
    if (anchor) {
      const headings = [...read(file).matchAll(/^#+ (.+)$/gm)].map(([, title]) =>
        title
          .toLowerCase()
          .replace(/[^\w\s-]/g, '')
          .replaceAll(' ', '-'),
      );
      assert(headings.includes(anchor), page + ' missing heading ' + anchor);
    }
    count++;
  }
}
const sample = read('samples/routes.csv').trimEnd();
assert.equal(
  read('docs/api.md').split('```csv\n')[1]?.split('\n```')[0],
  sample,
  'CSV example differs',
);
assert(
  read('api/src/demo/fixtures.ts').includes('`' + sample.split('\n').slice(1).join('\n') + '`'),
  'Sample rows out of sync',
);
assert.equal(read('START-HERE.html'), read('web/public/code-map.html'), 'Regenerate code tour');
const tour = JSON.parse(read('.tours/architect-milepost.tour'));
for (const step of tour.steps) {
  assert(read(step.file).split('\n')[step.line - 1]?.trim(), 'Broken tour stop ' + step.file);
}
console.log(
  pages.length +
    ' pages, ' +
    count +
    ' relative links, matching CSV and ' +
    tour.steps.length +
    ' source stops checked.',
);
