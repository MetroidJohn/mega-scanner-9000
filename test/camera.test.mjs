// node --test test/camera.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { enlarge, cut, seen } from '../js/camera.js';

const PAGE = { '3 x 3': [201, 276], single: [67, 92] }, near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
const PHONES = [[390, 844], [360, 640], [412, 915], [844, 390], [640, 360]], PICTURES = [[1920, 2560], [1440, 1920], [1440, 2560], [2160, 3840]];
// The grid on the screen, as css/style.css places it: in the room that the buttons leave
function grid(w, h, [pw, ph]) {
  const flat = w > h, top = flat ? 8 : 60, bottom = flat ? 8 : 182, right = flat ? 262 : 0, W = w - right - 12, H = h - top - bottom, gw = Math.min(W, H * pw / ph) * (pw === 67 ? .64 : 1), gh = gw * ph / pw;
  return [(w - right - gw) / 2, top + (H - gh) / 2, gw, gh];
}
function each(job) {
  for (const [w, h] of PHONES) for (const p of PICTURES) for (const name in PAGE) {
    const [W, H] = w > h ? [p[1], p[0]] : p, on = grid(w, h, PAGE[name]), zoom = enlarge(W, H, w, h, on[2], PAGE[name][0]), c = cut(W, H, w, h, on, zoom);
    job({ W, H, w, h, on, zoom, c, name, high: 250 * PAGE[name][0] / c.grid[2] * Math.max(W, H) / 360, what: `${name}, ${W}x${H} on ${w}x${h}` });
  }
}
test('a photo is what is in the grid, and a little around it', () => each(({ W, H, w, h, on, zoom, c, what }) => {
  const [x, y, gw, gh] = c.grid, k = Math.min(W / w, H / h) / zoom; near(gw, on[2] * k, 1e-6, what); near(gh, on[3] * k, 1e-6, what);
  assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= W + 1e-6 && c.y + c.h <= H + 1e-6, `${what}: outside the picture`);
  assert.ok(x >= 0 && y >= 0 && x + gw <= c.w + 1e-6 && y + gh <= c.h + 1e-6, `${what}: page cut off`);
  // The same margin on every side, or less where the picture ends
  for (const [free, size, edge] of [[x, gw, c.x < 1e-6], [c.w - x - gw, gw, c.x + c.w > W - 1e-6], [y, gh, c.y < 1e-6], [c.h - y - gh, gh, c.y + c.h > H - 1e-6]]) edge ? assert.ok(free <= size * .0625 + 1e-6, what) : near(free, size * .0625, 1e-6, what);
  // Where the grid's middle is on the screen, it is in the picture as it covers the screen
  near(c.x + x + gw / 2, W / 2 + (on[0] + on[2] / 2 - w / 2) * k * zoom, 1e-6, what); near(c.y + y + gh / 2, H / 2 + (on[1] + on[3] / 2 - h / 2) * k * zoom, 1e-6, what);
  // However much it is enlarged, the middle of the grid stays where it is
  const more = cut(W, H, w, h, on, zoom * 2.5); near(more.x + more.grid[0] + more.grid[2] / 2, c.x + x + gw / 2, 1e-6, what); near(more.y + more.grid[1] + more.grid[3] / 2, c.y + y + gh / 2, 1e-6, what); near(more.grid[2] * 2.5, gw, 1e-6, what);
}));
test('no page needs the phone closer than 25 cm, and a page of 3 by 3 on an upright phone no farther than 34', () => each(({ high, name, w, h, zoom, what }) => {
  assert.ok(high > 249.9, `${what}: ${high} mm`); if (name === '3 x 3' && h > w) assert.ok(high < 340, `${what}: ${high} mm`);
  if (name === 'single') { assert.ok(high < 290, `${what}: ${high} mm`); assert.ok(zoom < 1.8, `${what}: enlarged ${zoom} times, which is too much`); if (h > w) assert.ok(zoom > 1.05 && high < 250.1, `${what}: a single card is enlarged a little`); }
}));
test('the auto scanner looks at just what is on the screen', () => {
  for (const [w, h] of PHONES) for (const p of PICTURES) {
    const [W, H] = w > h ? [p[1], p[0]] : p, v = seen(W, H, w, h), what = `${W}x${H} on ${w}x${h}`;
    near(v.w / v.h, w / h, 1e-6, what); near(v.x + v.w / 2, W / 2, 1e-6, what); near(v.y + v.h / 2, H / 2, 1e-6, what); near(v.w / w, v.k, 1e-6, what);
    assert.ok(v.x >= -1e-6 && v.y >= -1e-6 && (Math.abs(v.w - W) < 1e-6 || Math.abs(v.h - H) < 1e-6), `${what}: the picture covers the screen, and no more is enlarged than that needs`);
  }
});
