// Builds tools/kernel.c into js/kernel.js: node tools/kernel.mjs
// Only needed after a change to kernel.c. Needs clang with WebAssembly and lld (on Ubuntu: apt install clang lld); the same version always
// makes the same bytes, and js/kernel.js names the one that was used. `--check` says whether kernel.js is what kernel.c gives.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const at = f => new URL(`../${f}`, import.meta.url).pathname, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kernel-')), out = path.join(dir, 'kernel.wasm');
const HOW = ['--target=wasm32', '-O3', '-msimd128', '-mbulk-memory', '-mnontrapping-fptoint', '-ffast-math', '-nostdlib', '-Wall', '-Wextra', '-Werror', '-Wl,--no-entry', '-Wl,--import-memory', '-Wl,--export=__heap_base', '-Wl,-z,stack-size=8192', '-Wl,--strip-all'];
execFileSync('clang', [...HOW, '-o', out, at('tools/kernel.c')], { stdio: 'inherit' });
const version = execFileSync('clang', ['--version']).toString().split('\n')[0], bytes = fs.readFileSync(out); fs.rmSync(dir, { recursive: true });
const text = `// tools/kernel.c as ${bytes.length} bytes of WebAssembly. Written by tools/kernel.mjs with ${version}.\nexport default '${bytes.toString('base64')}';\n`;
if (process.argv[2] === '--check') { const same = fs.readFileSync(at('js/kernel.js'), 'utf8').split('\n')[1] === text.split('\n')[1]; console.log(same ? 'js/kernel.js is up to date' : 'js/kernel.js differs: run node tools/kernel.mjs'); process.exit(same ? 0 : 1); }
fs.writeFileSync(at('js/kernel.js'), text); console.log(`js/kernel.js: ${bytes.length} bytes`);
