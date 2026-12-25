// node --test test/pockets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as R from '../js/recognize.js';
import { readKinds, findPockets } from '../js/pockets.js';

const file = fs.readFileSync(new URL('../js/pockets.bin', import.meta.url)), kinds = readKinds(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const W = 960, H = 1280, inverse = ([a, b, c, d, e, f, g, h, i]) => [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d];
// A page of nearly black cards in bright plastic, on a dark table: a faint ring is all there is on them. holes: pockets without a card.
function darkPage(corners, { holes = [], glare = null } = {}) {
  R.setGrid([3, 3]);
  const map = R.cornersToMap(corners), back = inverse(map), data = new Uint8ClampedArray(W * H * 4); let seed = 7; const noise = () => ((seed = seed * 16807 % 2147483647) / 2147483647 - .5) * 6;
  for (let y = 0, p = 0; y < H; y++) for (let x = 0; x < W; x++, p += 4) {
    const [X, Y] = R.apply(back, x + .5, y + .5), i = Math.floor(X / R.PITCH_X), j = Math.floor(Y / R.PITCH_Y), a = Math.abs(X - (i + .5) * R.PITCH_X), b = Math.abs(Y - (j + .5) * R.PITCH_Y); let v = 28;
    if (X > -6 && Y > -5 && X < R.PAGE_W + 6 && Y < R.PAGE_H + 5) {
      v = 150; const inside = i >= 0 && j >= 0 && i < 3 && j < 3 && !holes.includes(j * 3 + i), r = Math.max(0, a - 27.4) ** 2 + Math.max(0, b - 39.5) ** 2; // 60.8 by 85 mm with round corners: a card on a map with 67 by 92 mm from pocket to pocket
      if (inside && a < 30.4 && b < 42.5 && r < 9) v = Math.abs(Math.hypot(a, Y - (j + .5) * R.PITCH_Y + 8) - 14) < .7 ? 48 : 24;
    }
    if (glare) v += 260 * Math.exp(-((x - glare[0]) ** 2 + (y - glare[1]) ** 2) / 2 / 55 ** 2);
    data[p] = data[p + 1] = data[p + 2] = v + noise(); data[p + 3] = 255;
  }
  return { img: { data, width: W, height: H }, map };
}
const off = (a, b) => Math.max(...Array.from({ length: 9 }, (_, s) => { const [x, y] = R.slotCentre(s), [u, v] = R.apply(a, x, y), [p, q] = R.apply(b, x, y), [e, f] = R.apply(b, x + 10, y); return Math.hypot(u - p, v - q) / Math.hypot(e - p, f - q) * 10; }));

test('a page of nearly black cards is found by their outlines', () => {
  for (const [what, corners, more] of [
    ['straight', [[70, 60], [880, 66], [900, 1205], [60, 1190]], {}],
    ['with glare over the edge of a card', [[70, 60], [880, 66], [900, 1205], [60, 1190]], { glare: [335, 640] }],
    ['with empty pockets', [[80, 70], [890, 60], [880, 1200], [70, 1210]], { holes: [2, 6] }],
    ['from an angle', [[230, 190], [740, 200], [930, 1180], [40, 1160]], {}],
  ]) {
    const { img, map } = darkPage(corners, more), found = findPockets(img, kinds, [3, 3]), by = off(found.map, map);
    assert.ok(by < 4, `${what}: laid ${by.toFixed(1)} mm wrong`); assert.ok(found.score > .7 - (more.holes?.length || 0) / 9, `${what}: only ${found.score.toFixed(2)} of the page seen`);
  }
});

test('no page where there is none', () => {
  const data = new Uint8ClampedArray(W * H * 4).fill(255); for (let i = 0; i < W * H; i++) data.fill(60 + (i * 7919 % 13), i * 4, i * 4 + 3);
  const found = findPockets({ data, width: W, height: H }, kinds, [3, 3]); assert.ok(found.score < .3 && !found.sure, `${found.score}`);
});
