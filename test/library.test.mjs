// The library of all cards: made by tools/library.py, read by js/search.js. A reprint that does not look like the others of its kind has a look of its own.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process';
import { openLibrary, printsOf, byName, kinOf } from '../js/search.js';
const here = path.dirname(new URL(import.meta.url).pathname), tool = path.join(here, '../tools/library.py'), env = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, python = (...args) => { const r = spawnSync('python3', args, { encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const skip = spawnSync('python3', ['-c', 'import numpy, PIL'], { env }).status ? 'needs python3 with numpy and pillow' : false;

// Card 2 and 4 have the picture of 0 and 1, but in another frame; card 3 has a picture of its own.
const DRAW = `
import sys, numpy as np
from PIL import Image
spots = lambda seed, h, w, n: np.asarray(Image.fromarray(np.uint8(np.random.default_rng(seed).uniform(20, 235, (h // n, w // n, 3)))).resize((w, h), 2)).astype(float)
for i, (frame, art) in enumerate([(1, 7), (1, 7), (2, 7), (1, 8), (2, 7)]):
    card = spots(frame, 204, 146, 9)
    card[25:110, 14:132] = spots(art, 85, 118, 8)
    Image.fromarray(np.uint8(np.clip(card + np.random.default_rng(50 + i).normal(0, 3, card.shape), 0, 255))).save(f'{sys.argv[1]}/{i}.jpg', quality=92)
`;
const card = (i, set, name, ill, rel) => ({ id: `0000000${i}-0000-4000-8000-000000000000`, set, sn: `Set ${set}`, st: 'core', num: String(i + 1), name, rel, lang: 'en', rar: 'rare', fin: ['nonfoil'], isp: false, frame: '1997', border: 'black', full: false, fx: [], size: false, faces: [{ ill, img: `https://pictures/${i}.jpg` }] });
const CARDS = [card(0, 'aaa', 'Old Tome', 'x', '2001-01-01'), card(1, 'bbb', 'Old Tome', 'x', '2000-01-01'), card(2, 'ccc', 'Old Tome', 'x', '1999-01-01'), card(3, 'aaa', 'Another', 'y', '2001-01-01'), card(4, 'ddd', 'Old Tome', 'x', '1998-01-01')];
const open = dir => openLibrary(async f => { const b = fs.readFileSync(path.join(dir, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }), sets = l => l.map(p => p.set).sort().join(), files = dir => JSON.parse(fs.readFileSync(path.join(dir, 'library.json'))).parts.map(p => p.file);

test('a reprint in another frame gets a look of its own, also if its picture comes later', { skip }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'library-')), at = f => path.join(dir, f);
  try {
    python('-c', DRAW, dir); fs.writeFileSync(at('prints'), CARDS.map(c => JSON.stringify(c)).join('\n'));
    const build = (out, from, have) => { fs.writeFileSync(at('looks'), JSON.stringify(CARDS.map((c, i) => ({ img: have.includes(i) ? c.faces[0].img : null })))); return python(tool, at(out), ...from ? [at(from)] : [], '--from', at('prints'), dir, at('looks')); };
    build('one', null, [0, 1, 3]);                                                                // of the other frame, no picture yet
    const one = await open(at('one')), first = byName(one, 'Old Tome')[0].look;
    assert.equal(one.n, 2); assert.equal(sets(printsOf(one, first)), 'aaa,bbb,ccc,ddd');
    build('two', 'one', [0, 1, 2, 3, 4]);
    const two = await open(at('two')), own = byName(two, 'Old Tome').find(p => p.set === 'ccc').look;
    assert.deepEqual(files(at('two')).slice(0, 1), files(at('one')), 'what was published stays as it is'); assert.equal(files(at('two')).length, 2);
    assert.equal(two.n, 3); assert.equal(sets(printsOf(two, first)), 'aaa,bbb'); assert.equal(sets(printsOf(two, own)), 'ccc,ddd');
    assert.equal(sets(byName(two, 'Old Tome')), 'aaa,bbb,ccc,ddd', 'each is found once'); assert.deepEqual([two.kin[own], two.art[own]], [first, two.art[first]]);
    build('three', 'two', [0, 1, 2, 3, 4]); assert.deepEqual(files(at('three')), files(at('two')), 'nothing new');
    build('all', null, [0, 1, 2, 3, 4]); const all = await open(at('all')), l = byName(all, 'Old Tome'); assert.deepEqual([all.n, all.m], [3, 5]); assert.equal(sets(printsOf(all, l.find(p => p.set === 'ccc').look)), 'ccc,ddd');
  } finally { fs.rmSync(dir, { recursive: true }); }
});

test('looks of one kind that fit about as well are told together', () => {
  const lib = { kin: [0, 0, 2, 0] }, found = (...l) => l.map(([look, score]) => ({ look, score }));
  assert.deepEqual(kinOf(found([1, 100], [0, 90], [2, 95], [3, 60], [0, 80]), lib), [0], 'near, of the same kind, and once');
  assert.deepEqual(kinOf(found([2, 100], [0, 99]), lib), []);
});
