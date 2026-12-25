// Watches a table through one picture after another: finds the cards on it, follows them, says which of them should be read, and decides from what was read
// which card is to be counted. autoworker.js brings the pictures, table.js knows the rules for never counting a card twice.
//
//   const watch = makeWatch({ net, nets, width, height })      net, nets: what spot.js and single.js know; the size of the pictures, 640 pixels on the longest side
//   watch.picture(img, { time, area })       area: [x, y, w, h], only cards whose middle is in it are read. Returns { cards, read, take, doubt }:
//                                            cards: [{ key, quad, state, name }], what is to be seen now. read: cards that should be read, the most urgent first
//   watch.asked(card), watch.heard(card, answer, extra)        a card is being read; and what came of it (onecard.js), with anything that belongs to it
//   take: [{ card, answer, extra }] to be counted now; doubt: the same for those that are cards, but will not be known
import { findSpots } from './spot.js';
import { develop, settle, boxAt, face, around } from './outline.js';
import { makeTable } from './table.js';
import { middle, area, planeOf, spotOn } from './view.js';

const GOOD = 1;                                      // score of an outline that needs no other try
const sig = v => 1 / (1 + Math.exp(-v)), within = ([x, y], a) => !a || (x >= a[0] && y >= a[1] && x <= a[0] + a[2] && y <= a[1] + a[3]);
export const DOUBT = 2200, LIKELY = .5;               // ms after which a card that is not known is given out as such; and how sure it has to be that it is one, to be shown

export function makeWatch({ net, nets, width, height }) {
  const table = makeTable({ width, height }), me = { table, picture, asked, heard, times: {} }; let before = null, take = [], doubt = [];

  // ---------- what is in the picture ----------
  // Every card with its exact outline. The table's tilt says how the cards are foreshortened, and that is where the outlines start from: the tilt in the last picture,
  // or that which goes with how large the cards seem, or none at all, whichever leads to a card.
  function find(photo) {
    const rough = findSpots(net, photo), on = table.cards.filter(c => c.spot).length, found = [], starts = [];
    if (table.view && !table.lost && on) starts.push(planeOf(rough, table.eye, table.view, on)); if (rough.length > 2) starts.push(planeOf(rough, table.eye)); starts.push(null);
    for (const s of rough) {
      let t = null; for (const plane of starts) { const n = settle(photo, nets, plane ? spotOn(plane, s) : boxAt(s)); if (n && (!t || n.score > t.score)) t = n; if (t?.score > GOOD) break; }
      if (!t) continue;
      const q = t.quad, m = middle(q), w = Math.sqrt(Math.abs(area(q)) / 5544) * 63; if (Math.hypot(m[0] - s.x, m[1] - s.y) > .45 * s.w) continue;
      found.push({ quad: q, m, w, p: Math.min(s.p, sig(t.score + .7)), score: t.score });
    }
    const spots = []; for (const s of found.sort((a, b) => b.p - a.p)) { if (s.p < .3 || spots.some(o => Math.hypot(o.m[0] - s.m[0], o.m[1] - s.m[1]) < .35 * Math.min(o.w, s.w))) continue; const f = face(photo, s.quad); if (f) spots.push({ ...s, face: f }); }
    return spots;
  }
  // Is the view about where it was when a card was last seen in its place? Goes by the table beside the cards, in 40 by 30 pieces: it is, if most of them
  // look the same. A hand may be in the way, and the light may have changed as a whole. undefined: the table is too plain to tell.
  const inBox = (boxes, x, y) => boxes.some(b => x > b[0] && x < b[2] && y > b[1] && y < b[3]);
  const boxesOf = (quads, k) => quads.map(q => { const x = q.map(p => p[0] / k), y = q.map(p => p[1] / k); return [Math.min(...x) - 1, Math.min(...y) - 1, Math.max(...x) + 1, Math.max(...y) + 1]; });
  function still({ L, w, h, boxes }) {
    if (!before || before.w !== w) return undefined;
    const R = 2, free = []; for (let y = R; y < h - R; y++) for (let x = R; x < w - R; x++) if (!inBox(boxes, x + .5, y + .5) && !inBox(before.boxes, x + .5, y + .5)) free.push(y * w + x);
    if (free.length < 100) return undefined;
    let a = 0, aa = 0, best = 0; for (const i of free) { a += L[i]; aa += L[i] ** 2; } const rough = Math.sqrt(Math.max(0, aa / free.length - (a / free.length) ** 2)); if (rough < .03) return undefined;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = free.map(i => L[i] - before.L[i + y * w + x]), mid = Float32Array.from(d).sort()[d.length >> 1], tol = .01 + .2 * rough; let n = 0; for (const v of d) if (Math.abs(v - mid) < tol) n++; best = Math.max(best, n / d.length); }
    return best > .5;
  }

  function picture(img, { time, area = null }) {
    let t = performance.now(); const lap = n => { const now = performance.now(); me.times[n] = (me.times[n] ?? now - t) * .9 + (now - t) * .1; t = now; };
    const photo = develop(img); lap('develop'); const spots = find(photo); lap('find');
    const { d, w, h } = photo.levels[4], now = { L: Float32Array.from({ length: w * h }, (_, i) => d[i * 3]), w, h, boxes: boxesOf(spots.map(s => s.quad), width / w) }; let asked = false, same;
    table.look(time, spots, { face: q => face(photo, q), around: (q, o) => around(photo, q, o), get still() { if (!asked) { asked = true; same = still(now); } return same; } });
    if (!table.lost) before = { ...now, boxes: boxesOf(table.cards.filter(c => c.quad && c.land === table.land).map(c => c.quad), width / w) }; lap('table');
    take = []; doubt = [];
    const inPicture = q => q.every(([x, y]) => x > 1 && y > 1 && x < width - 1 && y < height - 1), out = [], read = [];
    for (const c of [...table.cards]) {
      if (c.sight !== 'spot' && c.sight !== 'seen') continue;
      const own = within(middle(c.quad), area);
      if (c.known && !c.done && own) decide(c);
      if (!table.cards.includes(c)) continue;
      // What only looks a little like a card, such as a frame printed on a playmat, is not shown, unless it can be read.
      if (c.done || c.known || c.p > LIKELY) out.push({ key: c.key, quad: c.quad, state: c.done ? 'done' : c.tries > 2 && !c.known && time - c.first > 900 ? 'check' : 'new', name: c.done || c.known ? c.title : null });
      if (own && c.sight === 'spot' && !c.busy && !(c.known && !c.done) && inPicture(c.quad) && (!c.done || c.odd > 3) && !(time < c.next)) read.push(c);
      if (own && !c.done && !c.known && !c.doubted && c.best && c.tries > 3 && c.seen > 8 && c.p > .75 && time - c.first > DOUBT && c.best.answer.status !== 'empty' && !table.known(c, c.best.answer.art)) { c.doubted = true; doubt.push({ card: c, ...c.best }); }
    }
    read.sort((a, b) => urgent(a) - urgent(b));
    return { cards: out, read, take, doubt };
  }
  const urgent = c => (c.sure ? 0 : c.done ? 3 : c.tries ? 2 : 1) * 1e7 + (c.tries ? c.asked : -c.p * 100);

  // ---------- reading ----------
  function asked(c) { c.busy = true; c.way = c.turns; c.asked = table.time; c.tries = (c.tries || 0) + 1; }
  function heard(c, answer, extra) {
    c.busy = false; if (!answer || !table.cards.includes(c)) return;
    if (answer.status === 'sure' && answer.turn && c.way === c.turns) table.turn(c);
    c.next = table.time + (answer.status === 'sure' ? 0 : c.tries < 4 ? 60 : c.tries < 10 && c.p > LIKELY ? 250 : 600);
    c.hint = answer.looks;                            // to be looked at closely the next time, too
    if (answer.status !== 'sure') { if (!c.done && (!c.best || answer.score > c.best.answer.score)) c.best = { answer, extra }; if (c.done) c.next = table.time + 700; return; }
    if (c.done && answer.art === c.name) { c.odd = 0; c.sure = null; c.next = table.time + 500; if (c.spot) c.face = Float32Array.from(c.spot.face); return; }       // it only looked different, because of glare for instance
    // The same answer twice, from two pictures; if there was another one in between, three times. A narrow one counts half.
    c.sure ||= new Map(); const v = c.sure.get(answer.art) || { n: 0 }; v.n += answer.margin >= .15 || answer.score >= .85 ? 1 : .5; if (!v.answer || answer.score > v.answer.score) Object.assign(v, { answer, extra }); c.sure.set(answer.art, v);
    if (v.n < (c.sure.size > 1 ? 3 : 2)) return;
    if (c.done) { const at = table.replace(c); Object.assign(at, { known: v, title: v.answer.prints[0]?.name ?? null, tries: c.tries }); return; }        // another card lies there now
    c.known = v; c.title = v.answer.prints[0]?.name ?? null;
  }
  function decide(c) {
    const { answer, extra } = c.known, what = table.count(c, answer.art); if (what !== 'count') return;
    c.done = true; c.name = answer.art; c.sure = null; take.push({ card: c, answer, extra });
  }
  return me;
}
