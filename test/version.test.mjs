// node --test test/version.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { files, current } from '../tools/version.mjs';

test('the list in sw.js is that of the files as they are', () => { assert.ok(current(), 'the app was changed: run node tools/version.mjs'); });
test('everything the app loads is on it', () => {
  const list = new Set(files()), home = new URL('../', import.meta.url), text = f => fs.readFileSync(new URL(f, home), 'utf8');
  const need = [...text('index.html').matchAll(/(?:href|src)="([^":#]+)"/g)].map(m => m[1]);
  for (const f of list) if (f.endsWith('.js')) for (const m of text(f).matchAll(/(?:from|import) '\.\/([\w.-]+)'|new URL\(`\.\/\$\{f\}(\.bin)`/g)) need.push(...(m[1] ? [`js/${m[1]}`] : ['js/pockets.bin', 'js/single.bin']));
  assert.ok(need.length > 40, `only ${need.length} found`); assert.deepEqual(need.filter(f => !list.has(f)), []);
});
