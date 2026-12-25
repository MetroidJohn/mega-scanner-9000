// node --test test/autoview.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { onScreen, tagPlace } from '../js/autoview.js';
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
