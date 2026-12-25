// node --test test/autoview.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { onScreen, tagPlace, moveOnScreen, lie } from '../js/autoview.js';
import { through } from '../js/auto.js';
import { seen } from '../js/camera.js';

test('an outline lies on the screen where the card is in the picture', () => {
  const v = seen(1920, 2560, 390, 844), [x, y] = onScreen(v, [960, 1280]);
  assert.ok(Math.abs(x - 195) < 1e-6 && Math.abs(y - 422) < 1e-6, 'the middle stays the middle');
  assert.deepEqual(onScreen(v, [v.x, v.y]).map(n => Math.round(n)), [0, 0]); assert.deepEqual(onScreen(v, [v.x + v.w, v.y + v.h]).map(n => Math.round(n)), [390, 844]);
});
test('the name lies across the middle of the card, however that is turned', () => {
  for (const turn of [0, .4, Math.PI / 2, 2, Math.PI, 5]) {
    const corners = [[-31, -44], [31, -44], [31, 44], [-31, 44]].map(([x, y]) => [200 + x * Math.cos(turn) - y * Math.sin(turn), 300 + x * Math.sin(turn) + y * Math.cos(turn)]), { x, y, width } = tagPlace(corners);
    assert.ok(Math.abs(x - 200) < 1e-6 && Math.abs(y - 300) < 1e-6 && Math.abs(width - 62) < 1e-6, `turned by ${turn}: ${[x, y, width]}`);
  }
});
test('outlines move on the screen as the picture does', () => {
  const v = seen(1920, 2560, 390, 844), m = [.98, -.1, 60, .12, 1.01, -40, 2e-5, -3e-5, 1], on = moveOnScreen(v, m);
  for (const p of [[700, 900], [1300, 2000], [960, 1280]]) { const a = onScreen(v, through(m, p)), b = through(on, onScreen(v, p)); assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6, `${a} ${b}`); }
});
test('a card seen at a slant is lower, and its upper edge is not square to its sides', () => {
  // Its width goes 60 to the right and 15 down, its height 70 straight down
  const [x, y, turn, wide, tall, slant] = lie([[100, 100], [160, 115], [160, 185], [100, 170]]), edge = Math.atan2(15, 60) * 180 / Math.PI;
  for (const [is, should] of [[x, 130], [y, 142.5], [turn, edge], [wide, Math.hypot(60, 15)], [tall, 70], [slant, edge]]) assert.ok(Math.abs(is - should) < 1e-6, `${is} ${should}`);
});
test('how a card lies: its middle, its turn, its width and its height', () => {
  for (const deg of [0, 30, 135, 179, -90, -160]) {
    const a = deg * Math.PI / 180, corners = [[-31, -44], [31, -44], [31, 44], [-31, 44]].map(([x, y]) => [200 + x * Math.cos(a) - y * Math.sin(a), 300 + x * Math.sin(a) + y * Math.cos(a)]), [x, y, turn, wide, tall, slant] = lie(corners);
    for (const [is, should] of [[x, 200], [y, 300], [turn, deg], [wide, 62], [tall, 88], [slant, 0]]) assert.ok(Math.abs(is - should) < 1e-6, `${deg}: ${is} ${should}`);
  }
});
