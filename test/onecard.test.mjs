// node --test test/onecard.test.mjs
// Looks up cards of a little made-up library: 403 pictures of coloured boxes, with fingerprints made by the same sums as those of the photo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lookUp, check, parts } from '../js/onecard.js';
import { inside } from '../js/search.js';
import * as R from '../js/recognize.js';

let seed = 5; const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, U = (a, b) => a + (b - a) * rnd(), near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const W = 126, H = 176, N = 403, D = 64;            // a picture has 2 pixels per mm
function picture() {
  const data = new Uint8ClampedArray(W * H * 4).fill(255), box = (x0, y0, x1, y1, c) => { for (let y = y0 | 0; y < y1; y++) for (let x = x0 | 0; x < x1; x++) for (let k = 0; k < 3; k++) data[(y * W + x) * 4 + k] = c[k]; }, any = () => [U(20, 240), U(20, 240), U(20, 240)];
  box(0, 0, W, H, any()); for (let i = 0; i < 26; i++) { const x = U(0, W - 12), y = U(0, H - 12); box(x, y, Math.min(W, x + U(8, 60)), Math.min(H, y + U(8, 60)), any()); }
  return { data, width: W, height: H };
}
const WHOLE = [[0, 0], [W, 0], [W, H], [0, H]], pictures = Array.from({ length: N }, picture);
// A photo of a table with one of them on it, and light that falls off to one side. q: where its corners are, from its own top left
function photo(pic, q, { width = 420, height = 460, noise = 6 } = {}) {
  const data = new Uint8ClampedArray(width * height * 4), back = R.fitMap(q, WHOLE, true);
  for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 4) {
    const [u, v] = R.apply(back, x + .5, y + .5), on = u > 0 && v > 0 && u < W && v < H, p = ((v | 0) * W + (u | 0)) * 4, light = .55 + .4 * x / width;
    for (let c = 0; c < 3; c++) data[o + c] = (on ? pic.data[p + c] : 90 + 30 * ((x >> 4) + (y >> 4) & 1)) * light + U(-noise, noise); data[o + 3] = 255;
  }
  return { data, width, height };
}
R.setGrid([1, 1]);

const lib = (() => {
  const wave = (k, i) => Math.cos(Math.PI * k * (i + .5) / 8), pattern = new Float32Array(64 * 8); [[0, 1], [1, 0], [1, 1], [0, 2], [2, 0], [1, 2], [2, 1], [2, 2]].forEach(([a, b], k) => { let l = 0; for (let i = 0; i < 64; i++) l += (pattern[i * 8 + k] = wave(a, i >> 3) * wave(b, i & 7)) ** 2; for (let i = 0; i < 64; i++) pattern[i * 8 + k] /= Math.sqrt(l); });
  const L = { n: N, m: 0, D, K: 8, contexts: 3, pattern, faint: .1, photoSteps: new Float32Array([.5, .8]), typical: new Float32Array(256 * 8), kind: Uint8Array.from({ length: 256 }, (_, i) => i % 3), base: new Float32Array(1152), W: Float32Array.from({ length: 1152 * D }, () => U(-1, 1)),
    worth: Float32Array.from({ length: 360 }, (_, i) => Math.max(-2.5, Math.min(1.2, (i % 40 / 20 - 1) * 3.4 - 1.3))), first: new Int8Array(N * D), close: new Uint8Array(N * 96), strong: new Uint8Array(N), art: Uint32Array.from({ length: N }, (_, i) => i), kin: Uint32Array.from({ length: N }, (_, i) => i) };
  L.quick = parts.prepare(L, false); const { straight, seen, shortPrints, FLAT, mapTo } = parts, V = L.quick.views[0], all = pictures.map(p => { straight(p, mapTo(WHOLE), V, L.quick); const { u, bare } = seen(V, FLAT, L, L.quick.own); return { u: u.slice(), strong: bare.reduce((t, b, q) => t + b * Math.hypot(...u.subarray(q * 8, q * 8 + 8)), 0) / 96, print: shortPrints(V, [false], L).slice(0, D) }; });
  // The typical pieces are just some that occur; every piece is then called by the one it is most like
  for (let t = 0; t < 256; t++) { const q = Math.floor(rnd() * 96) * 8, u = all[t].u.subarray(q, q + 8), l = Math.hypot(...u) || 1; for (let k = 0; k < 8; k++) L.typical[t * 8 + k] = u[k] / l; }
  all.forEach(({ u, print, strong }, i) => { L.strong[i] = Math.min(255, Math.round(strong * 8)); for (let d = 0; d < D; d++) L.first[d * N + i] = Math.max(-127, Math.min(127, print[d] * 1.8)); for (let q = 0; q < 96; q++) { let best = -9; for (let t = 0; t < 256; t++) { let v = 0; for (let k = 0; k < 8; k++) v += u[q * 8 + k] * L.typical[t * 8 + k]; if (v > best) { best = v; L.close[i * 96 + q] = t; } } } });
  return L;
})();
const twin = quick => { const L = { ...lib, first: lib.first.slice(), close: lib.close.slice() }; L.quick = parts.prepare(L, quick); return L; }, plain = twin(false), fast = twin(true);
// A card seen from the side: four corners from its own top left, turned by `turn` in the photo
const lies = turn => { const c = Math.cos(turn), s = Math.sin(turn); return [[-63, -88], [63, -88], [63, 88], [-63, 88]].map(([x, y]) => { const u = x * c - y * s, v = x * s + y * c, z = 1 + v * 6e-4; return [210 + 1.5 * u / z, 230 + 1.5 * v / z]; }); }, off = q => q.map(p => p.map(v => v + U(-2, 2)));

test('the kernel runs here', () => assert.ok(fast.quick.kernel));

test('a card is known however it lies, and which way is up', () => {
  for (const [i, turn] of [[3, .1], [77, 1.5], [150, -2.2], [251, 2.9], [402, .8], [9, 0]]) {
    const q = lies(turn), img = photo(pictures[i], q), seen = off(q);
    for (const L of [plain, fast]) for (const from of [0, 1, 2, 3]) {                      // the finder of outlines may begin at any corner
      const corners = [0, 1, 2, 3].map(k => seen[(k + from) % 4]), up = (4 - from) % 4, x = lookUp(img, corners, L, { turns: from % 2 ? [1, 3] : [0, 2] });
      assert.deepEqual([x.look, x.status, x.turn], [i, 'sure', up], `picture ${i}, from corner ${from}`);
      x.corners.forEach(([u, v], k) => near(Math.hypot(u - q[k][0], v - q[k][1]), 0, 5, `picture ${i}, corner ${k}`));
      const { dx, dy, k, t, e, s } = x.pose, same = inside.outline(0, { x: dx, y: dy, k, t, e, s }).map(p => R.apply(x.map, ...p)); same.forEach((p, j) => { near(p[0], x.corners[j][0], 1e-6, 'map and pose'); near(p[1], x.corners[j][1], 1e-6, 'map and pose'); });
      assert.equal(x.candidates[0].look, i); assert.equal(x.candidates.length, 6); near(x.contrast, .9, .2, 'contrast');
      assert.deepEqual([x.look, up], (y => [y.look, y.turn])(lookUp(img, corners, L, { turns: [0, 1, 2, 3] })), 'also if every way is possible');
    }
  }
});

test('the kernel and the plain functions say the same', () => {
  for (let n = 0; n < 12; n++) {
    const i = n * 31, q = lies(n), img = photo(pictures[i], q), c = off(q), a = lookUp(img, c, plain), b = lookUp(img, c, fast);
    assert.deepEqual([a.look, a.status, a.turn], [b.look, b.status, b.turn]); near(a.score, b.score, .01, 'score'); near(a.margin, b.margin, .05, 'margin'); near(a.contrast, b.contrast, .01, 'contrast');
    const p = plain.quick, f = fast.quick, M = parts.mapTo(c); parts.straight(img, M, p.views[0], p); parts.straight(img, M, f.views[0], f);
    for (const turn of [parts.FLAT, parts.OVER, { x: .4, y: -.7, k: 1.02, t: .01, e: -.01, s: .012 }]) { const u = parts.seen(p.views[0], turn, plain, p.own), v = parts.seen(f.views[0], turn, fast, f.own); for (let k = 0; k < 768; k++) near(u.u[k], v.u[k], .02, 'a piece'); assert.deepEqual([...u.row], [...v.row]); }
    let far = 0; for (let k = 0; k < 1152; k++) far = Math.max(far, Math.abs(p.views[0].colours[k] - f.views[0].colours[k])); assert.ok(far < 1, `colours differ by ${far}`);
    const tell = (L, Q) => parts.likeliest(parts.shortPrints(Q.views[0], [false, true], L), 2, L, 40).map(l => l.slice(0, 25).map(([, look]) => look)), [x, y] = [tell(plain, p), tell(fast, f)]; for (const w of [0, 1]) { const both = x[w].filter(l => y[w].includes(l)).length; assert.ok(both >= 20, `the first look finds the same: ${both} of 25`); }
  }
});

test('a card that is partly outside the photo, a photo smaller than the card, and pixels that begin at an odd place', () => {
  const q = lies(.2).map(([x, y]) => [x - 118, y - 60]), img = photo(pictures[20], q);
  for (const L of [plain, fast]) assert.equal(lookUp(img, q, L).look, 20);
  const whole = pictures[33], [a, b] = [plain, fast].map(L => lookUp(whole, WHOLE, L)); assert.deepEqual([a.look, b.look, a.turn, b.turn], [33, 33, 0, 0]);
  const odd = new Uint8ClampedArray(new ArrayBuffer(img.data.length + 1), 1); odd.set(img.data); for (const L of [plain, fast]) assert.equal(lookUp({ ...img, data: odd }, q, L).score, lookUp(img, q, L).score);
});

test('a picture that is not in the library is not taken for another one', () => {
  const some = Array.from({ length: 20 }, picture);
  for (const pic of some) { const q = lies(U(-3, 3)), img = photo(pic, q); for (const L of [plain, fast]) assert.notEqual(lookUp(img, off(q), L).status, 'sure'); }
});

test('still the same card, or another one', () => {
  for (const L of [plain, fast]) for (const i of [5, 100, 300]) {
    const q = lies(i), img = photo(pictures[i], q), c = off(q), yes = check(img, c, L, i), no = check(img, c, L, i + 1);
    assert.ok(yes.same && yes.score > .8 && !no.same && no.score < .56, `${yes.score} and ${no.score}`); assert.equal(yes.turn, 0); assert.equal(check(img, [2, 3, 0, 1].map(k => c[k]), L, i).turn, 2);
  }
});

test('nonsense is answered, not thrown', () => {
  const grey = { data: new Uint8ClampedArray(300 * 300 * 4).fill(128), width: 300, height: 300 }, q = lies(0);
  for (const L of [plain, fast]) for (const c of [q, q.map(() => [50, 50]), q.map(([x, y]) => [x + 5000, y]), [[0, 0], [10, 0], [20, 0], [30, 0]]]) {
    const x = lookUp(grey, c, L, { hint: [-1, 1e9, undefined] }); assert.ok(x.status !== 'sure' && [0, 2].includes(x.turn) && Array.isArray(x.candidates), x.status);
    for (const look of [3, undefined, null, 1e9]) assert.equal(check(grey, c, L, look).same, false);
  }
});

test('a hint is compared closely even if the first look misses the card', () => {
  for (const L of [plain, fast]) {
    const i = 60, old = Array.from({ length: D }, (_, d) => L.first[d * N + i]), q = lies(.4), img = photo(pictures[i], q); for (let d = 0; d < D; d++) L.first[d * N + i] = -old[d]; L.quick.two = null;
    assert.notEqual(lookUp(img, q, L).look, i); assert.equal(lookUp(img, q, L, { hint: [i] }).look, i);
    for (let d = 0; d < D; d++) L.first[d * N + i] = old[d]; L.quick.two = null; assert.equal(lookUp(img, q, L).look, i);
  }
});
