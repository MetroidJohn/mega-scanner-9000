// Reads all cards on ONE photo of a table, whichever way they lie. There is no second picture to confirm a card, so each is read from several versions of the
// photo: as it is, with its corners found anew on an enlarged piece, and in brighter light. Two of them have to agree for sure.
//
// readPhoto({ net, nets, width, height, pixels, read, progress }) -> [{ sure, answer, extra }], from the top left, row by row
//   net, nets: what spot.js and single.js know. pixels(x, y, w, h, W, H): that part of the photo as { data: RGBA, width: W, height: H }.
//   read({ pixels, width, height, corners, hint }): promise of what onecard.js says. extra: the piece of the photo that the answer belongs to.
import { findSpots } from './spot.js';
import { LONG, develop, settle, boxAt } from './outline.js';
import { cutOut } from './cutout.js';
import { middle, area, planeOf, spotOn } from './view.js';
import { brighten } from './anypage.js';

const sig = v => 1 / (1 + Math.exp(-v)), CARD = .7;    // from here on it is certainly a card
const wide = q => Math.sqrt(Math.abs(area(q)) / 5544) * 63;

// The cards in the photo as a whole, and then in parts of it at twice the size, where small ones are plainer to see.
function find({ net, nets, width: W, height: H, pixels }) {
  const found = [], parts = [[0, 0, 1], [0, 0, .55], [.45, 0, .55], [0, .45, .55], [.45, .45, .55], [.225, .225, .55]];
  for (const [px, py, part] of parts) {
    const x = Math.round(px * W), y = Math.round(py * H), w = Math.round(part * W), h = Math.round(part * H), k = Math.max(w, h) / LONG, img = pixels(x, y, w, h, Math.round(w / k), Math.round(h / k)), photo = develop(img);
    const rough = findSpots(net, photo, .2), plane = rough.length > 2 ? planeOf(rough, { f: .78 * LONG / part, cx: (.5 * W - x) / k, cy: (.5 * H - y) / k }) : null;
    for (const s of rough) {
      const t = settle(photo, nets, plane ? spotOn(plane, s) : boxAt(s), 3); if (!t) continue;
      const rim = part < 1 && t.quad.some(([u, v]) => u < 3 || v < 3 || u > img.width - 3 || v > img.height - 3), p = Math.min(s.p, sig(t.score + .7)); if (p < .3 || rim) continue;       // cut off by the edge of a part, not of the photo
      const quad = t.quad.map(([u, v]) => [x + u * k, y + v * k]), m = middle(quad), near = found.findIndex(o => Math.hypot(o.m[0] - m[0], o.m[1] - m[1]) < .35 * Math.min(wide(o.quad), wide(quad)));
      if (near < 0) found.push({ quad, m, p }); else if (p > found[near].p + (part < 1 ? -.1 : 0)) found[near] = { quad, m, p: Math.max(p, found[near].p) };
    }
  }
  return found;
}
export async function readPhoto(photo) {
  const { nets, width: W, height: H, pixels, read, progress } = photo, cards = find(photo); let done = 0; progress?.(0, cards.length);
  for (const c of cards) {
    const cut = cutOut(c.quad, W, H), img = pixels(cut.x, cut.y, cut.w, cut.h, Math.round(cut.w * cut.scale), Math.round(cut.h * cut.scale)), votes = new Map(); let hint;
    const ask = async (img, corners) => {
      const answer = await read({ pixels: img.data.slice().buffer, width: img.width, height: img.height, corners, hint }), look = { answer, extra: img }; if (!answer) return;
      hint = answer.looks; if (!c.best || answer.score > c.best.answer.score) c.best = look;
      if (answer.status === 'sure') { const v = votes.get(answer.art) || { n: 0, best: look }; v.n += answer.margin >= .15 || answer.score >= .85 ? 1 : .5; if (answer.score > v.best.answer.score) v.best = look; votes.set(answer.art, v); }
    }, sure = () => { const [a, b] = [...votes.values()].sort((a, b) => b.n - a.n); return a && a.n >= 2 && (!b || a.n > 2 * b.n) ? a : null; };
    await ask(img, cut.corners);
    // Its corners once more, on a larger piece of the photo that is no larger than needed
    const more = Math.round(Math.max(cut.w, cut.h) * .3), x = Math.max(0, cut.x - more), y = Math.max(0, cut.y - more), w = Math.min(W, cut.x + cut.w + more) - x, h = Math.min(H, cut.y + cut.h + more) - y, k = Math.min(1, LONG / Math.max(w, h)), near = pixels(x, y, w, h, Math.round(w * k), Math.round(h * k));
    const again = settle(develop(near), nets, c.quad.map(([u, v]) => [(u - x) * k, (v - y) * k])), [kx, ky] = [img.width / cut.w, img.height / cut.h], better = again && again.score > -1 ? again.quad.map(([u, v]) => [(u / k + x - cut.x) * kx, (v / k + y - cut.y) * ky]) : c.best?.answer.corners || cut.corners;
    await ask(img, better);
    if (!sure()) { const light = brighten(img); await ask(light, better); if (!sure()) await ask(light, cut.corners); if (c.best?.extra === light) c.best.extra = img; for (const v of votes.values()) if (v.best.extra === light) v.best.extra = img; }
    c.sure = sure(); progress?.(++done, cards.length);
  }
  // In reading order: rows of cards whose middles are less than half a card apart in height
  const list = cards.filter(c => c.sure || (c.p > CARD && c.best && c.best.answer.status !== 'empty')).sort((a, b) => a.m[1] - b.m[1]), rows = [];
  for (const c of list) { const row = rows.at(-1), tall = wide(c.quad) * 1.4; if (row && c.m[1] - row.reduce((t, o) => t + o.m[1], 0) / row.length < tall / 2) row.push(c); else rows.push([c]); }
  return rows.flatMap(r => r.sort((a, b) => a.m[0] - b.m[0])).map(c => ({ sure: !!c.sure, quad: c.quad, p: c.p, ...(c.sure ? c.sure.best : c.best) }));
}
