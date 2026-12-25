// Watches a table through one picture after another: finds the cards on it, follows them, says which of them should be read, and decides from what was read
// which card is to be counted. autoworker.js brings the pictures, table.js knows the rules for never counting a card twice.
//
//   const watch = makeWatch({ net, width, height })      net: readSpots of spot.js; the size of the pictures, 640 pixels on the longest side
//   watch.picture(img, { time, area })       area: [x, y, w, h], only cards whose middle is in it are read. Returns { cards, read, take, doubt }:
//                                            cards: [{ key, quad, state, name }], what is to be seen now. read: cards that should be read, the most urgent first
//   watch.turned(width, height)      the phone was turned: the pictures have another shape, the table is the same
//   watch.shapes(card)              the outlines to read it with, one or two
//   watch.asked(card)               it is being read now; gives a ticket for
//   watch.heard(ticket, answers, extra)     what came of it, as many answers (onecard.js) as there were outlines, with anything that belongs to it. Returns { take } as below
//   take: [{ card, answer, extra }] to be counted now; doubt: the same for those that are cards, but will not be known
import { findSpots } from './spot.js';
import { outlines } from './corners.js';
import { develop, face, around, alike } from './outline.js';
import { makeTable, PART } from './table.js';
import { area as sizeOf, middle, onTable, outline, planeOf, see, shared, within as partOf } from './view.js';

const within = ([x, y], a) => !a || (x >= a[0] && y >= a[1] && x <= a[0] + a[2] && y <= a[1] + a[3]);
export const DOUBT = 2200, LIKELY = .5, SURELY = .65, FORM = .09, RIM = .045;               // ms after which a card that is not known is given out as such; and how sure it has to be that it is one, to be shown
const STILL = 8, SHARPER = .8;                        // mm that a card at rest may seem to move from one picture to the next; and how alike it looks at most, if it is worth another try

// eyes: what looks at the pictures; the tests draw a table instead.
export function makeWatch({ net, width, height, eyes = { develop, findSpots, outlines, face, around } }) {
  const { develop, findSpots, outlines, face, around } = eyes, table = makeTable({ width, height }), me = { table, picture, turned, shapes, asked, heard, times: {} }; let before = null, take = [], doubt = [], count = 0, zone = null;

  function turned(w, h) { width = w; height = h; before = null; table.turned(w, h); }

  // ---------- what is in the picture ----------
  // The table's tilt says how the cards are foreshortened, and that is where the outlines start from: the tilt in the last picture, or that which goes with how large
  // the cards seem, or none at all, whichever leads to a card.
  function find(photo) {
    const here = table.cards.filter(c => c.spot), on = here.length, rough = findSpots(net, photo, .25, ++count % 2 > 0 || here.some(c => c.spot.w > .22 * width));       // large cards do not come and go that quickly
    return outlines(net, photo, rough, [table.view && !table.lost && on ? planeOf(rough, table.eye, table.view, on) : null, rough.length > 2 ? planeOf(rough, table.eye) : null]).flatMap(s => { const f = face(photo, s.quad); return f ? [{ ...s, face: f }] : []; });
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
    take = []; doubt = []; zone = area;
    // How strongly the patterns of cards show in this light: something that shows much less of any, and of which nothing can be said, is an empty frame or the like. Dark cards
    // show little as well, so it only decides where the finder is not sure either.
    const shows = table.cards.filter(c => c.known).map(c => c.known.answer.contrast).sort((a, b) => a - b), usual = shows.length ? shows[shows.length >> 1] : .6;
    const empty = ({ best, p }) => best && p < SURELY && best.answer.margin < .1 && best.answer.contrast < .55 * usual;
    // How far an outline is from that of a card which lies flat on this table, as a part of its width. On a table that is 2 % for most cards, and up to 8; for a phone, a box or a book
    // beside them, which are longer, shorter or of another size, 10 % and more. The pages of a binder are not flat, there it is 4 % for most cards and often over 10: so what
    // the known cards show in the same picture counts, too.
    const form = q => { const o = outline(onTable(table.view, q)).map(p => see(table.view, ...p)); return o.reduce((t, p, i) => t + Math.hypot(p[0] - q[i][0], p[1] - q[i][1]), 0) / 4 / Math.sqrt(Math.abs(sizeOf(q)) / 1.397); };
    for (const c of table.cards) if (c.spot && table.view) { const f = form(c.quad); c.form = c.form == null ? f : c.form + (f - c.form) * .2; }
    const flat = table.cards.filter(c => c.known && c.spot).map(c => c.form).sort((a, b) => a - b), most = Math.max(FORM, 4 * (flat[flat.length >> 1] || 0));
    const whole = q => q.every(([x, y]) => x > 1 && y > 1 && x < width - 1 && y < height - 1), out = [], read = [];
    for (const c of [...table.cards]) {
      if (c.sight !== 'spot' && c.sight !== 'seen') continue;
      const own = within(middle(c.quad), area);
      if (c.known && !c.done && own && calm(c)) decide(c);
      if (!table.cards.includes(c)) continue;
      // What only looks a little like a card, such as a frame printed on a playmat, is not shown, unless it can be read. As long as nothing was read, there may be no cards at all, and it
      // has to look more like one. Nor is what overlaps a card that lies there openly:
      // half of that card and some table can look like another one.
      const real = c.done || c.known || (c.p > (shows.length ? LIKELY : SURELY) && !(c.form > most) && !empty(c) && !table.cards.some(o => o !== c && o.done && o.spot && o.same > .5 && o.land === c.land && shared(c, o) > .28));
      // A counted card that looks different for a moment, or another one on top of it? Until it is read, it goes on being shown as the counted one. Nor is a card shown of which
      // others cover the most.
      const same = c.on && !c.done && !c.known && !c.sure?.size && table.cards.find(o => o.key === c.on);
      if (same) out.push({ key: same.key, quad: c.quad, state: 'done', name: same.title });
      else if (real && c.open > .5) out.push({ key: c.key, quad: c.quad, state: c.done ? 'done' : c.tries > 2 && !c.known && time - c.first > 900 ? 'check' : 'new', name: c.done || c.known ? c.title : null });
      // A new card is read in this picture and in the next one at once, without waiting for the first answer: it may lie on top of the others for a second only.
      // What could not be read has to wait a little until it is tried again, unless it looks different now, and as it did in the last picture: a card that was just laid down is
      // blurred at first, and then it lies still.
      if (own && c.sight === 'spot' && !(c.known && !c.done) && partOf(c.quad, width, height) >= PART && (!c.done || c.odd > 3)) {
        const news = !c.done && c.looked && c.same > SHARPER && alike(c.looked, c.spot.face).same < SHARPER; if ((c.busy || 0) < (c.done || (!news && !c.sure?.size && (c.tries > 3 || c.p < LIKELY)) ? 1 : 2) && (news || !(time < c.next))) read.push(c);
      }
      if (real && own && whole(c.quad) && !c.done && !c.known && !c.doubted && c.best && c.tries > 3 && c.seen > 8 && c.p > .75 && time - c.first > DOUBT && c.best.answer.score > .45 && !table.known(c, c.best.answer.art)) { c.doubted = true; doubt.push({ card: c, ...c.best }); }
    }
    read.sort((a, b) => urgent(a) - urgent(b));
    return { cards: out, read, take, doubt };
  }
  // First those that need one more answer, then new ones, those on top before those that others lie on, then new ones for the second time, and so on.
  const urgent = c => (c.sure?.size && !c.done ? 0 : c.done ? 4 : c.tries ? c.busy ? 2 : 3 : 1) * 1e7 + (c.tries ? c.asked : -c.p * 100 - +c.key.slice(1) * .1);
  // Does it lie still? A card in a hand that is about to lay it down must not count there, or it could count again where it is laid. If it never does, it counts all the same.
  const calm = c => c.step == null || c.step < STILL || c.seen > 8;

  // ---------- reading ----------
  // Of several readings of one picture the one that fits best. If they are sure of different cards, none is.
  function bestOf(list) {
    const [a, ...more] = list.filter(Boolean).sort((a, b) => (b.status === 'sure') - (a.status === 'sure') || b.score - a.score); return a && more.some(b => b.status === 'sure' && b.art !== a.art) ? { ...a, status: 'check' } : a;
  }
  // A sleeve is a little larger than the card in it, by 1 to 7 %, and the finder often takes its edge for the card's. A card that was not read that well is therefore read twice
  // from the same picture, the second time without such a rim. Without this, another printing with the same art can seem to fit better.
  function shapes(c) { const m = middle(c.quad); return c.rating < .8 ? [c.quad, c.quad.map(p => p.map((v, i) => m[i] + (v - m[i]) * (1 - RIM)))] : [c.quad]; }
  function asked(c) { c.looked = c.spot && Float32Array.from(c.spot.face); c.busy = (c.busy || 0) + 1; c.asked = table.time; c.tries = (c.tries || 0) + 1; return { c, way: c.turns }; }
  function heard({ c, way }, answers, extra) { take = []; c.busy--; hear(c, way, bestOf(answers), extra); return { take }; }
  function hear(c, way, answer, extra) {
    if (!answer || !table.cards.includes(c)) return;
    if (answer.status === 'sure' && answer.turn && way === c.turns) table.turn(c);
    c.rating = answer.score;
    c.next = table.time + (answer.status === 'sure' ? 0 : c.tries < 4 ? 60 : c.tries < 10 && c.p > LIKELY ? 250 : 600);
    c.hint = answer.looks;                            // to be looked at closely the next time, too
    if (answer.status !== 'sure') { if (!c.done && (!c.best || answer.score > c.best.answer.score)) c.best = { answer, extra }; if (c.done) c.next = table.time + 700; return; }
    if (c.done && answer.art === c.name) { c.odd = 0; c.sure = null; c.next = table.time + 500; if (c.spot) c.face = Float32Array.from(c.spot.face); return; }       // it only looked different, because of glare for instance
    // The same answer twice, from two pictures; if there was another one in between, three times. A narrow one counts half.
    c.sure ||= new Map(); const v = c.sure.get(answer.art) || { n: 0 }; v.n += answer.margin >= .15 || answer.score >= .85 ? 1 : .5; if (!v.answer || answer.score > v.answer.score) Object.assign(v, { answer, extra }); c.sure.set(answer.art, v);
    if (v.n < (c.sure.size > 1 ? 3 : 2)) return;
    if (c.done) { const at = table.replace(c); Object.assign(at, { known: v, title: v.answer.prints[0]?.name ?? null, tries: c.tries }); return; }        // another card lies there now
    c.known = v; c.title = v.answer.prints[0]?.name ?? null; if (calm(c) && within(middle(c.quad), zone)) decide(c);       // at once: in the next picture another card may lie on it
  }
  function decide(c) {
    const { answer, extra } = c.known, what = table.count(c, answer.art); if (what !== 'count') return;
    c.done = true; c.name = answer.art; c.sure = c.best = c.looked = null; c.known = { answer }; take.push({ card: c, answer, extra });       // without the photo: a card may be kept in mind for long
  }
  return me;
}
