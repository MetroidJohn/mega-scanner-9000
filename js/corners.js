// Puts the outline of a card in place: a small net looks through a window that should be on the card, and says how far off each corner is.
//
//   settle(net, photo, quad) -> { quad, score }, clockwise from the card's own top left, after two or three looks; null if there is no card
//   outlines(net, photo, spots, views) -> [{ quad, m, w, p, score }]: that for all that spot.js found, each card once, the surest first. views: how the table may be
//                              tilted (planeOf of view.js); m: the card's middle, w: its width, p: how sure it is one, 0 to 1
//   twice(a, b)             -> whether two of these are the same card
//
// net: readSpots of spot.js. photo: develop of outline.js. quad: four corners, clockwise, right to some 15 mm. score: above 0 if it is surely a card with its
// corners in place.
//
// Trained on drawn tables, also seen from very low, where a card is much narrower than it is, with cards side by side and over each other. The window shows the card and 10 mm
// around it as it is seen from above, so a slanting view makes no difference to the net, apart from being less sharp.
import { layer } from './spot.js';
import { toMap, sound, boxAt } from './outline.js';
import { middle, area, spotOn } from './view.js';
const NX = 48, NY = 64, AROUND = 10, DX = (63 + 2 * AROUND) / NX, DY = (88 + 2 * AROUND) / NY, CARD = [[0, 0], [63, 0], [63, 88], [0, 88]], UNIT = 8;

// One look. up: above 0 if the card is the right way up in the window.
function look(net, photo, quad) {
  const H = toMap(quad), { all, patch } = net, at = patch.x.at, mid = H[6] * 31.5 + H[7] * 44 + 1, size = Math.sqrt(Math.abs((quad[2][0] - quad[0][0]) * (quad[3][1] - quad[1][1]) - (quad[2][1] - quad[0][1]) * (quad[3][0] - quad[1][0])) / 2 / 5544);
  if (!(mid > 0) || !(size > .15)) return null;
  let l = 0, k = 1; while (l < 4 && size * k > 1.5) { l++; k /= 2; }
  const { d, w, h } = photo.levels[l], mx = w - 1.001, my = h - 1.001, W = w * 3; let a = 0, b = 0, c = 0, q = 0;
  for (let j = 0, o = at; j < NY; j++) {
    const Y = -AROUND + (j + .5) * DY; let X = -AROUND + .5 * DX, u = H[0] * X + H[1] * Y + H[2], v = H[3] * X + H[4] * Y + H[5], z = H[6] * X + H[7] * Y + H[8];
    for (let i = 0; i < NX; i++, o += 3, u += H[0] * DX, v += H[3] * DX, z += H[6] * DX) {
      const n = z > .05 ? k / z : k * 20; let fx = u * n - .5, fy = v * n - .5; fx = fx < 0 ? 0 : fx > mx ? mx : fx; fy = fy < 0 ? 0 : fy > my ? my : fy;       // beyond the photo its edge goes on
      const x = fx | 0, y = fy | 0, s = fx - x, t = fy - y, p = y * W + x * 3, r = p + W, k0 = (1 - s) * (1 - t), k1 = s * (1 - t), k2 = (1 - s) * t, k3 = s * t;
      const A = all[o] = d[p] * k0 + d[p + 3] * k1 + d[r] * k2 + d[r + 3] * k3; b += all[o + 1] = d[p + 1] * k0 + d[p + 4] * k1 + d[r + 1] * k2 + d[r + 4] * k3; c += all[o + 2] = d[p + 2] * k0 + d[p + 5] * k1 + d[r + 2] * k2 + d[r + 5] * k3; a += A; q += A * A;
    }
  }
  const n = NX * NY; a /= n; b /= n; c /= n; const f = 1 / (Math.sqrt(Math.max(0, q / n - a * a)) + .2);       // contrast and tint do not matter
  for (let o = at, e = at + 3 * n; o < e; o += 3) { all[o] = (all[o] - a) * f; all[o + 1] = (all[o + 1] - b) * 2.5; all[o + 2] = (all[o + 2] - c) * 2.5; }
  const go = (name, x, last) => layer(net, patch, name, x, last), y = go('C4', go('C3', go('C2', go('C1', patch.x)))), out = go('C6', go('C5', { at: y.at, w: 1, h: 1, c: y.w * y.h * y.c }), true).at;
  return { quad: CARD.map(([x, y], i) => { const X = x + all[out + 2 * i] * UNIT, Y = y + all[out + 2 * i + 1] * UNIT, z = H[6] * X + H[7] * Y + H[8]; return [(H[0] * X + H[1] * Y + H[2]) / z, (H[3] * X + H[4] * Y + H[5]) / z]; }), score: all[out + 8], up: all[out + 9] };
}
export function settle(net, photo, quad, looks = 3) {
  let t = null;
  for (let n = 0; n < looks; n++) {
    const was = quad; t = look(net, photo, quad); if (!t || !sound(t.quad)) return null;
    quad = t.quad; if (n && Math.max(...quad.map(([x, y], i) => Math.hypot(x - was[i][0], y - was[i][1]))) < .03 * Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1])) break;       // it sits still: 2 mm
  }
  return { quad: t.up < 0 ? [quad[2], quad[3], quad[0], quad[1]] : quad, score: t.score };
}

const GOOD = 1;                                       // an outline with this score needs no other try
const sig = v => 1 / (1 + Math.exp(-v)), tilt = ([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
export function outlines(net, photo, spots, views, least = .3) {
  const found = [];
  for (const s of spots) {
    let t = null; for (const view of [...views.filter(Boolean), null]) { const n = settle(net, photo, view ? spotOn(view, s) : boxAt(s)); if (n && (!t || n.score > t.score)) t = n; if (t?.score > GOOD) break; }
    if (!t) continue;
    const m = middle(t.quad), w = Math.sqrt(Math.abs(area(t.quad)) / 5544) * 63, p = Math.min(s.p, sig(t.score));
    if (p > least && Math.hypot(m[0] - s.x, m[1] - s.y) < .45 * s.w) found.push({ quad: t.quad, m, w, p, score: t.score });
  }
  const keep = []; for (const s of found.sort((a, b) => b.p - a.p)) if (!keep.some(o => twice(o, s))) keep.push(s);
  return keep;
}

// The same card found twice? What lies there at another angle or in another size may be half of a large card, or the card itself: reading it will tell.
export const twice = (a, b) => Math.hypot(a.m[0] - b.m[0], a.m[1] - b.m[1]) < .35 * Math.min(a.w, b.w) && Math.abs(Math.log(a.w / b.w)) < .3 && Math.abs(Math.sin(tilt(a.quad) - tilt(b.quad))) < .5;
