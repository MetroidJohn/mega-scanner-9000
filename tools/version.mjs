// Makes a version of the app out of the files as they are: node tools/version.mjs
// Run it after every change to the app. It writes the list of all files with their checksums into sw.js, and the date and a number into
// js/version.js, which the app shows. Phones notice the new sw.js and fetch what has changed. `--check` only says whether it is needed.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
const HOME = new URL('../', import.meta.url), at = f => new URL(f, HOME), read = f => fs.readFileSync(at(f)), hash = b => createHash('sha256').update(b).digest('hex').slice(0, 16);
const LIST = /const FILES = \{[^}]*\};/, VERSION = /VERSION = '([^']*)'/;
export const files = () => ['index.html', 'manifest.webmanifest', 'icon.svg', 'icon.png', 'icon-192.png', 'icon-mask.png', ...['css', 'img', 'js', 'sounds'].flatMap(d => fs.readdirSync(at(d)).sort().map(f => `${d}/${f}`))];
const list = () => `const FILES = {\n${files().map(f => `  '${f}': '${hash(read(f))}',`).join('\n')}\n};`;
export const current = () => LIST.exec(read('sw.js').toString())[0] === list();
if (process.argv[1] === new URL(import.meta.url).pathname) {
  if (process.argv[2] === '--check' || current()) { console.log(current() ? `Up to date: ${VERSION.exec(read('js/version.js'))[1]}` : 'The files have changed: run node tools/version.mjs'); process.exit(current() ? 0 : 1); }
  const day = new Date().toISOString().slice(0, 10), [was, n] = VERSION.exec(read('js/version.js'))[1].split(', '), version = `${day}, ${was === day ? +n + 1 : 1}`;
  fs.writeFileSync(at('js/version.js'), read('js/version.js').toString().replace(VERSION, `VERSION = '${version}'`));
  fs.writeFileSync(at('sw.js'), read('sw.js').toString().replace(LIST, list()));
  console.log(`Version ${version}: ${files().length} files`);
}
