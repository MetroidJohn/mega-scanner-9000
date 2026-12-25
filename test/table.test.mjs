// The rules of the auto scanner (js/table.js): every card on the table counts once. Without pictures: a drawn camera moves over cards that are only numbers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTable, unchanged, GONE } from '../js/table.js';
import { between, outline, see, hit, onTable, fitView, firstView } from '../js/view.js';
import { alike } from '../js/outline.js';

let W = 640, H = 480, seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, U = (a, b) => a + (b - a) * rnd(), N = s => s * Math.sqrt(-2 * Math.log(rnd())) * Math.cos(6.2832 * rnd());
const unit = v => { let l = 0; for (const a of v) l += a * a; l = Math.sqrt(l); return Float32Array.from(v, a => a / l); };
const print = () => unit(Array.from({ length: 264 }, () => N(1))), again = f => unit(Array.from(f, a => a + N(.03)));             // what a card looks like, and in another picture
const over = f => { const n = f.length / 3, o = new Float32Array(f.length); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = f[(n - 1 - i) * 3 + c]; return o; };
// The camera, z mm above (x, y), tilted a little and turned by r.
function camera({ x = 0, y = 0, z = 400, r = 0, a = .06, b = -.05 } = {}, f = 480) {
  const c = Math.cos, s = Math.sin, R1 = [c(r), -s(r), 0, s(r), c(r), 0, 0, 0, 1], mul = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]));
  const R = mul([1, 0, 0, 0, c(a), -s(a), 0, s(a), c(a)], mul([c(b), 0, s(b), 0, 1, 0, -s(b), 0, c(b)], R1)), at = i => -(R[3 * i] * x + R[3 * i + 1] * y); return { R, T: [at(0), at(1), z + at(2)], f, cx: W / 2, cy: H / 2 };
}
const inside = q => q.every(([x, y]) => x > 0 && y > 0 && x < W && y < H);
// Plays a table: cards: [{ x, y, t, face, name, from, to }]; view(t): where the camera is; hidden(card, t): under a hand; missed(card, t): not found. Every card that is
// found is read for sure half a second later. Returns what was counted, and when.
function play(cards, { secs = 6, view = () => ({}), hidden = () => false, missed = () => false, upset = () => false, ghost = () => null, plain = false, aside = 1e9, blur = () => .5, step = 120, slow = 500 } = {}) {
  const table = makeTable({ width: W, height: H }), counted = [], rim = Float32Array.from({ length: 60 }, () => rnd()); let home = null;
  for (let ms = 0; ms < secs * 1000; ms += step * U(.7, 1.3)) {
    const t = ms / 1000; if (t > aside && W > H) { [W, H] = [H, W]; table.turned(W, H); } const eye = view(t), cam = camera({ ...eye, x: (eye.x || 0) + 3 * Math.sin(5 * t), y: (eye.y || 0) + 3 * Math.cos(4 * t) }), there = cards.filter(c => t >= (c.from ?? -1) && t < (c.to ?? 1e9)), top = there.filter((c, i) => !there.some((o, j) => j > i && Math.hypot(o.x - c.x, o.y - c.y) < 40));
    const spots = []; for (const c of top) { const q = outline(c).map(p => see(cam, ...p).map(v => v + N(blur(t)))); if (!inside(q) || hidden(c, t) || missed(c, t)) continue; const turned = upset(c, t) || rnd() < .1; spots.push({ quad: turned ? [q[2], q[3], q[0], q[1]] : q, p: .9, face: turned ? over(again(c.face)) : again(c.face), c }); }
    const g = ghost(t); if (g) spots.push({ quad: outline(g).map(p => see(cam, ...p)), p: .6, face: print(), c: { name: 'nothing' } });
    const place = q => onTable(cam, q), at = (q, d) => { const p = place(q); return top.find(c => Math.hypot(c.x - p.x, c.y - p.y) < d); };
    const eyes = { still: plain ? undefined : !home || Math.hypot((home.x || 0) - (eye.x || 0), (home.y || 0) - (eye.y || 0)) < 60, face: q => { const c = at(q, 8); return !c || hidden(c, t) ? print() : Math.cos(place(q).t - c.t) < 0 ? over(again(c.face)) : again(c.face); }, around: q => { const h = cards.some(k => hidden(k, t) && Math.hypot(k.x - place(q).x, k.y - place(q).y) < 60); return h ? Float32Array.from(rim, v => v + U(-1, 1)) : Float32Array.from(rim, v => v + N(.02)); } };
    table.look(ms, spots, eyes); if (!table.lost) home = eye;
    for (const c of [...table.cards]) if (c.spot && !c.done && ms - c.first >= slow && table.cards.includes(c)) { const real = c.spot.c; if (table.count(c, real.name) === 'count') { c.done = true; c.name = real.name; counted.push({ card: real, t }); } }
  }
  W = 640; H = 480; return { counted, table };
}
// Every rule holds however the cards happen to lie: with some random layouts, among them those that once went wrong.
const rule = (name, f) => test(name, () => { for (seed of [1, 148, 185, 777]) f(); });
const deck = (n, f = i => [(i % 3) * 78 - 78, Math.floor(i / 3) * 104 - 104]) => Array.from({ length: n }, (_, i) => { const [x, y] = f(i); return { x, y, t: U(0, 6.28), face: print(), name: `card ${i}` }; });
const times = (r, name) => r.counted.filter(c => c.card.name === name).length, each = (r, cards, n = 1) => { for (const c of cards) assert.equal(times(r, c.name), n, `${c.name}: ${r.counted.map(c => `${c.card.name} at ${c.t.toFixed(1)}`).join(', ')}`); };

rule('a view and what lies on the table fit together', () => {
  const cam = camera({ x: 20, y: -30, z: 350, r: 1 }), [x, y] = hit(cam, ...see(cam, 44, 55)); assert.ok(Math.hypot(x - 44, y - 55) < 1e-6);
  const cards = deck(6), quads = cards.map(c => outline(c).map(p => see(cam, ...p))), { cards: got } = firstView(quads, { f: 480, cx: W / 2, cy: H / 2 });
  for (let i = 1; i < 6; i++) assert.ok(Math.abs(Math.hypot(got[i].x - got[0].x, got[i].y - got[0].y) - Math.hypot(cards[i].x - cards[0].x, cards[i].y - cards[0].y)) < 1.5);
  const near = fitView(camera({ x: 0, y: 0, z: 380, r: .9 }), cards.map((card, i) => ({ card, quad: quads[i] }))); assert.ok(near.off < .1);
});
rule('nine cards count once each, however long they are looked at', () => { const cards = deck(9); each(play(cards, { secs: 15 }), cards); });
rule('the first pictures are blurred: the places of the cards become exact all the same', () => {
  const cards = deck(9), r = play(cards, { secs: 20, blur: t => t < .5 ? 5 : .5 }), at = cards.map(c => r.table.cards.find(k => k.name === c.name)); each(r, cards);
  for (const i of [1, 4, 8]) { const off = Math.abs(Math.hypot(at[i].x - at[0].x, at[i].y - at[0].y) - Math.hypot(cards[i].x - cards[0].x, cards[i].y - cards[0].y)); assert.ok(off < 2, `${off.toFixed(1)} mm off`); }
});
rule('one card at a slant: of the two tilts that look much the same, the right one is found', () => {
  for (const [a, b] of [[.6, 0], [-.6, .1], [.1, .55], [.4, -.4]]) for (const x of [-60, 0, 70]) { const cam = camera({ x, y: 20, z: 330, r: U(0, 6), a, b }), { view } = firstView([outline({ x: 0, y: 0, t: 0 }).map(p => see(cam, ...p))], { f: 480, cx: W / 2, cy: H / 2 }); assert.ok(between(view, cam) < .05, `${a} ${b} ${x}: ${between(view, cam).toFixed(2)} apart`); }
});
test('a map that was begun at the wrong tilt is put right', () => {
  seed = 71271;                                       // with this layout, the blurred start leads to the wrong one of the two tilts
  const cards = deck(6, i => [(i % 3) * 84 - 84, Math.floor(i / 3) * 110 - 55]), slant = { a: .55, b: .1, z: 480 }, r = play(cards, { secs: 6, view: () => slant, blur: t => t < .4 ? 7 : .5 }), off = between(r.table.view, camera(slant));
  each(r, cards); assert.ok(r.table.anew > 0, 'the places were taken anew'); assert.ok(off < .1, `the tilt is ${(off * 57.3).toFixed(0)} degrees off`);
});
rule('the phone turns and rises', () => { const cards = deck(6); each(play(cards, { secs: 8, view: t => ({ r: t * .5, z: 400 + 150 * Math.sin(t) }) }), cards); });
rule('the phone is turned from sideways to upright', () => { const cards = deck(6); each(play(cards, { secs: 8, aside: 4, view: t => ({ z: 460, r: t > 4 ? 1.57 : 0 }) }), cards); });
rule('over a long row and back', () => { const cards = deck(14, i => [i * 80, 0]); each(play(cards, { secs: 16, view: t => ({ x: t < 8 ? t * 130 : (16 - t) * 130 }) }), cards); });
rule('away from all cards and back, even much later', () => { const cards = deck(6); each(play(cards, { secs: 14, view: t => ({ x: t > 3 && t < 11 ? 2000 : 0, r: t >= 11 ? 1 : 0 }) }), cards); });
rule('one card alone, the phone moves away and back', () => { const cards = deck(1, () => [0, 0]); each(play(cards, { secs: 12, view: t => ({ x: t > 3 && t < 9 ? 1500 : 0 }) }), cards); });
rule('a jump away from one card on a table without any marks: in doubt it is the same card', () => { const cards = deck(1, () => [0, 0]); each(play(cards, { secs: 12, plain: true, view: t => ({ x: t > 3 && t < 9 ? 1500 : 0 }) }), cards); });
rule('but a hand that takes it away is seen, and then it counts again', () => { const [c] = deck(1, () => [0, 0]); assert.equal(play([{ ...c, to: 3.5 }, { ...c, x: 12, from: 9 }], { secs: 13, plain: true, hidden: (o, t) => t > 3 && t < 4 }).counted.length, 2); });
rule('two copies side by side count twice, also a third one later', () => {
  const cards = deck(4); cards[1].face = cards[0].face; cards[1].name = cards[0].name; const late = { x: -78, y: 104, t: 1, face: cards[0].face, name: cards[0].name, from: 3 };
  const r = play([...cards, late], { secs: 7 }); assert.equal(times(r, cards[0].name), 3); each(r, cards.slice(2));
});
rule('taken away for a second: the same card', () => { const cards = deck(5), c = cards[2]; each(play([...cards.filter(o => o !== c), { ...c, to: 3 }, { ...c, x: c.x + 4, from: 4 }], { secs: 8 }), cards); });
rule('taken away for five seconds and put back: counts again', () => {
  const cards = deck(5), c = cards[2], r = play([...cards.filter(o => o !== c), { ...c, to: 3 }, { ...c, from: 8 }], { secs: 12 }); assert.equal(times(r, c.name), 2); each(r, cards.filter(o => o !== c));
  const one = deck(1, () => [0, 0]), s = play([{ ...one[0], to: 3 }, { ...one[0], x: 15, from: 8 }], { secs: 12 }); assert.equal(times(s, one[0].name), 2);
});
rule('picked up for up to four seconds, and laid down somewhere else: the same card', () => {
  for (const away of [3, 3.6, 3.9]) for (const [x, y, turn] of [[170, 30, 1], [15, 0, 0], [90, -60, 2]]) { const cards = deck(5), c = cards[2]; each(play([...cards.filter(o => o !== c), { ...c, to: 3 }, { ...c, x: c.x + x, y: c.y + y, t: c.t + turn, from: 3 + away }], { secs: 10 }), cards); }
});
rule('under a hand for six seconds: not gone', () => { const cards = deck(5), c = cards[2]; each(play(cards, { secs: 12, hidden: (o, t) => o === c && t > 3 && t < 9 }), cards); });
rule('not found for five seconds although it is there', () => { const cards = deck(5), c = cards[2]; each(play(cards, { secs: 12, missed: (o, t) => o === c && t > 3 && t < 8 }), cards); });
rule('pushed aside: the same card', () => { const cards = deck(4), c = cards[1]; each(play([...cards.filter(o => o !== c), { ...c, to: 3 }, { ...c, x: c.x + 60, y: c.y + 230, t: c.t + .4, from: 3.5 }], { secs: 9 }), cards); });
rule('captured while still in the hand, then laid down beside; the finder sees something in its old place for a moment', () => {
  const cards = deck(4), c = cards[1]; each(play([...cards.filter(o => o !== c), { ...c, x: c.x + 20, y: c.y - 90, to: 3 }, { ...c, from: 3 }], { secs: 9, ghost: t => t > 3 && t < 4 ? { ...c, x: c.x + 20, y: c.y - 90 } : null }), cards);
});
rule('another card on the same spot counts, and then the first one again', () => {
  const [a, b] = deck(2, () => [0, 0]), r = play([{ ...a, to: 4 }, { ...b, x: 2, from: 4, to: 9 }, { ...a, x: -2.5, y: 1.7, t: a.t + .035, from: 9 }], { secs: 13 });       // some 3 mm and 2 degrees off, as a hand lays it assert.equal(times(r, a.name), 2); assert.equal(times(r, b.name), 1);
});
rule('everything laid out anew while the phone was away, with a second copy of one card', () => {
  const old = deck(6), now = deck(6).map((c, i) => ({ ...c, name: `new ${i}`, x: c.x + 15, from: 6 })); Object.assign(now[4], { name: old[0].name, face: old[0].face });
  const r = play([...old.map(c => ({ ...c, to: 5 })), ...now], { secs: 14, view: t => ({ x: t > 3 && t < 7 ? 2000 : 0 }) }); assert.equal(times(r, old[0].name), 2); each(r, [...old.slice(1), ...now.filter((_, i) => i !== 4)]);
});
rule('the phone jumps to one card of a table and shows the others only later: the same table', () => {
  const cards = deck(9), c = cards[4]; each(play(cards, { secs: 16, view: t => t < 3 ? {} : t < 5 ? { x: 2000 } : t < 10 ? { x: c.x, y: c.y, z: 150, r: 2 } : { r: 2 } }), cards);
});
rule('a quick jump to other cards and back, with a card that seemed upside down', () => {
  const a = deck(4), b = deck(4).map((c, i) => ({ ...c, x: c.x + 1200, name: `far ${i}` })); each(play([...a, ...b], { secs: 14, view: t => ({ x: t > 3 && t < 7 ? 1200 : 0, r: t >= 7 ? .3 : 0 }), upset: (c, t) => t >= 7 && c === a[0] }), [...a, ...b]);
});
rule('the table around a card tells a hand from an empty place', () => {
  const a = Float32Array.from({ length: 60 }, () => rnd()), lit = a.map((v, i) => i % 3 ? v : v + .3), hand = a.map((v, i) => i < 24 ? v + .8 : v), few = a.map((v, i) => i < 48 ? NaN : v);
  assert.equal(unchanged(a, a), 1); assert.equal(unchanged(a, lit), 1); assert.ok(unchanged(a, hand) <= .75); assert.equal(unchanged(few, a), -1); assert.equal(GONE, 4000, 'as MetroidJohn wants it: long enough to pick a card up and put it down elsewhere');
});
rule('a card is known again upside down', () => { const f = print(); assert.ok(alike(f, again(f)).same > .8); const x = alike(f, over(f)); assert.ok(x.over && x.same > .99); assert.ok(alike(f, print()).same < .4); });
