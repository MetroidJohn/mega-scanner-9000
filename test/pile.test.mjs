// The auto scanner with cards on top of each other (js/watch.js and js/table.js): people deal them onto a pile, one a second. No pictures: a drawn camera looks at cards that are
// only numbers, sees whatever lies on top at each place, and a hand comes with every card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeWatch } from '../js/watch.js';
import { GONE } from '../js/table.js';
import { outline, see, hit, lying, onTable, middle, area, within } from '../js/view.js';

const W = 480, H = 640; let seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, N = s => s * Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(6.2832 * rnd()), DEG = Math.PI / 180;
// What a card looks like: 88 pieces, three numbers each. Cards of one colour and set have a part of that in common.
const kin = Array.from({ length: 264 }, () => N(1)), art = (alike = .3) => kin.map(v => Math.sqrt(alike) * v + Math.sqrt(1 - alike) * N(1)), marks = Array.from({ length: 4096 }, () => N(1));
function camera({ x = 0, y = 0, z = 330, a = .05, b = -.04, r = 0 }) {
  const c = Math.cos, s = Math.sin, Q = [c(b), 0, s(b), s(a) * s(b), c(a), -s(a) * c(b), -c(a) * s(b), s(a), c(a) * c(b)], R = [0, 3, 6].flatMap(i => [Q[i] * c(r) + Q[i + 1] * s(r), Q[i + 1] * c(r) - Q[i] * s(r), Q[i + 2]]), at = i => -(R[3 * i] * x + R[3 * i + 1] * y); return { R, T: [at(0), at(1), z + at(2)], f: 500, cx: W / 2, cy: H / 2 };
}
// cards: [{ name, look, x, y, t, from, to, path }], the later ones on top. path(t): where a card is while it moves. hand: how long before and after a card comes or goes a hand is there.
// noise: by how many pixels the corners are off. bend: a lens that bends the picture, so that places cannot be exact, as in a binder, whose pages are not flat.
function play(cards, { secs, sway = 3, step = 66, noise = .5, bend = 0, hand = [.3, .1], view = () => ({}), light = () => 0 } = {}) {
  const lens = ([u, v]) => { const x = u - W / 2, y = v - H / 2, k = 1 + bend * (x * x + y * y) / 102400; return [W / 2 + x * k, H / 2 + y * k]; }, plain = p => { let q = p; if (bend) for (let i = 0; i < 6; i++) { const l = lens(q); q = [q[0] + p[0] - l[0], q[1] + p[1] - l[1]]; } return q; };
  const takes = [], queue = [], moves = cards.flatMap(c => c.path ? [] : [[c.from, c], ...(c.to ? [[c.to, c]] : [])]); let photo, readable = [];
  const eyes = { develop: p => p, findSpots: () => [], outlines: () => photo.spots, face: (p, q, hidden) => p.face(q, hidden), around: (p, q, others) => p.around(q, others) }, watch = makeWatch({ net: null, width: W, height: H, eyes });
  for (let ms = 0, n = 0; ms < secs * 1000; ms += step * (.85 + .3 * rnd()), n++) {
    const t = ms / 1000, cam = camera({ x: sway * Math.sin(1.3 * t), y: sway * Math.cos(1.1 * t), ...view(t) }), there = cards.filter(c => t >= c.from && t < (c.to ?? 1e9)).map(c => c.path ? { ...c, ...c.path(t), of: c } : { ...c, of: c }), hands = moves.filter(([m]) => t > m - hand[0] && t < m + hand[1]).map(m => m[1]);
    const hid = (x, y) => hands.some(h => Math.hypot(h.x - x, h.y - y) < 90), top = (x, y) => { for (const c of [...there].reverse()) { const dx = x - c.x, dy = y - c.y, u = dx * Math.cos(c.t) + dy * Math.sin(c.t), v = dy * Math.cos(c.t) - dx * Math.sin(c.t); if (Math.abs(u) < 31.5 && Math.abs(v) < 44) return { c, i: Math.min(10, Math.max(0, Math.floor((v + 43) / 86 * 11))) * 8 + Math.min(7, Math.max(0, Math.floor((u + 30.5) / 61 * 8))) }; } return null; };
    const value = (x, y, k) => { if (hid(x, y)) return N(1); const o = top(x, y); return (o ? o.c.look[o.i * 3 + k] : .35 * marks[(Math.floor(x / 9 + 500) * 61 + Math.floor(y / 9 + 500) * 17 + k * 7) & 4095]) + light(t) * marks[(o ? o.i : 90) * 3 + k]; };
    const open = c => { let n = 0; for (let i = 0; i < 88; i++) { const u = (i % 8 + .5) * 61 / 8 - 30.5, v = ((i >> 3) + .5) * 86 / 11 - 43, x = c.x + u * Math.cos(c.t) - v * Math.sin(c.t), y = c.y + u * Math.sin(c.t) + v * Math.cos(c.t); if (!hid(x, y) && top(x, y)?.c === c) n++; } return n / 88; };
    photo = { levels: [0, 0, 0, 0, { d: Float32Array.from({ length: 3600 }, (_, i) => i % 3 ? 0 : .3 * value(...hit(cam, (i / 3 % 30 + .5) * 16, ((i / 90 | 0) + .5) * 16), 0)), w: 30, h: 40 }],
      face(q, hidden) { const out = new Float32Array(264); let l = 0, n = 0; for (let i = 0; i < 88; i++) { if (hidden?.[i]) continue; const a = (i % 8 + .5) / 8, b = ((i >> 3) + .5) / 11, [u, v] = [0, 1].map(k => (q[0][k] * (1 - a) + q[1][k] * a) * (1 - b) + (q[3][k] * (1 - a) + q[2][k] * a) * b); if (u < 0 || v < 0 || u > W || v > H) continue; n++; for (let k = 0; k < 3; k++) { const e = out[i * 3 + k] = value(...hit(cam, ...plain([u, v])), k) + N(.25); l += e * e; } } return n < (hidden ? 12 : 53) ? null : out.map(v => v / Math.sqrt(l)); },
      around(q, others = []) { const m = lying(q.map(p => hit(cam, ...p))), out = []; for (const [x, y, w, h, nx, ny] of [[0, -15, 63, 10, 4, 1], [0, 93, 63, 10, 4, 1], [-15, 0, 10, 88, 1, 6], [68, 0, 10, 88, 1, 6]]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = x + (i + .5) * w / nx - 31.5, b = y + (j + .5) * h / ny - 44, X = m.x + a * Math.cos(m.t) - b * Math.sin(m.t), Y = m.y + a * Math.sin(m.t) + b * Math.cos(m.t), [u, v] = see(cam, X, Y), away = u < 0 || v < 0 || u > W || v > H || others.some(o => o.every(([a, b], i) => { const [c, d] = o[(i + 1) % 4]; return (c - a) * (v - b) - (d - b) * (u - a) > 0; })); for (let k = 0; k < 3; k++) out.push(away ? NaN : .4 * value(X, Y, k) + N(.02)); } return Float32Array.from(out); } };
    photo.spots = there.flatMap(c => { const s = open(c), quad = outline(c).map(p => lens(see(cam, ...p)).map(v => v + N(noise))); return s < .6 || rnd() < (s > .85 ? .03 : .6) || within(quad, W, H) < .5 ? [] : [{ quad, p: s > .85 ? .9 : .6, score: 2, m: middle(quad), w: Math.sqrt(Math.abs(area(quad)) / 5544) * 63 }]; });
    while (queue.length && queue[0].n <= n) { const { ticket, answer, card } = queue.shift(); for (const x of watch.heard(ticket, [answer], { card }).take) takes.push({ t, name: x.answer.art }); }
    const { read, take } = watch.picture(photo, { time: ms }); for (const x of take) takes.push({ t, name: x.answer.art }); readable = there.filter(c => open(c) > .8);
    for (const k of read) { const m = onTable(cam, k.quad.map(plain)), c = readable.find(c => Math.hypot(c.x - m.x, c.y - m.y) < 12); queue.push({ n: n + 1, ticket: watch.asked(k), card: c, answer: { status: c ? 'sure' : 'check', score: c ? .92 : .4, margin: c ? .3 : .02, contrast: .6, art: c?.name ?? null, looks: [], prints: [{ name: c?.name ?? '-' }], turn: !!c && Math.cos(m.t - c.t) < 0 } }); }
  }
  return { takes, watch, times: name => takes.filter(x => x.name === name).length, all: () => takes.map(x => `${x.name} at ${x.t.toFixed(1)}`).join(', ') };
}
// Every rule holds however the cards happen to look and to lie
const rule = (name, f) => test(name, () => { for (seed of [11, 2024, 30303]) f(); }), once = (r, cards, n = 1) => { for (const c of new Set(cards.map(c => c.name))) assert.equal(r.times(c), n, `${c}: ${r.all()}`); };
const deal = (n, { pace = 1.2, x = 25, t = 20, at = [0, 0], from = 1 } = {}) => Array.from({ length: n }, (_, i) => ({ name: `card ${i}`, look: art(), x: at[0] + N(x), y: at[1] + N(x), t: N(t * DEG), from: from + i * pace }));
const beside = { name: 'beside', look: art(), x: 95, y: -60, t: .3, from: 0 };

rule('cards dealt onto a pile, one a second: each counts once, although it is covered at once', () => { const cards = deal(12, { pace: 1.1 }); once(play(cards, { secs: 15 }), cards); });
rule('a card laid nearly exactly on another one of the same colour, which looks much like it', () => {
  const kind = art(), like = () => kind.map(v => .75 * v + .66 * N(1)), cards = [[0, 0, 0], [3, -2, 1], [-2, 2, -2], [1, 3, 2]].map(([x, y, t], i) => ({ name: `card ${i}`, look: like(), x, y, t: t * DEG, from: 1 + i * 1.2 })); once(play(cards, { secs: 6.5 }), cards);
});
rule('a card counts as soon as it was read twice, also if another one covers it by then', () => { const cards = [{ name: 'short', look: art(), x: 0, y: 0, t: 0, from: 1, }, { name: 'next', look: art(), x: 8, y: 6, t: .1, from: 1.62 }]; once(play(cards, { secs: 4 }), cards); });
rule('a little over the edge of the picture: read. Cut off by a third: not', () => {
  const x = 158, over = f => ({ name: `over ${f}`, look: art(), x: x - 31.5 + 63 * f, y: 0, t: 0, from: 1 }); once(play([over(.1)], { secs: 4, sway: 1 }), [{ name: 'over 0.1' }]); once(play([over(.36)], { secs: 4, sway: 1 }), [{ name: 'over 0.36' }], 0);
});
rule('a card that is pushed into the picture counts once, not once cut off and once whole', () => {
  for (const [secs, stop] of [[.5, false], [1.5, false], [1.5, true]]) { const c = { name: 'pushed', look: art(), from: 1, path: t => ({ x: 190 - 190 * Math.min(1, Math.max(0, stop && t > 1.6 ? (Math.max(t, 3) - 3 + .6) / secs : (t - 1) / secs)), y: 20, t: .2 }) }; once(play([beside, c], { secs: 7 }), [c]); }
});
rule('a card in a hand is not counted on its way over the pile, or it could count again where it is laid', () => {
  const pile = deal(3), c = { name: 'carried', look: art(), from: 5, path: t => ({ x: Math.max(0, 150 - (t - 5) * 190), y: 60 - 60 * Math.min(1, (t - 5) / .8), t: .4 }) }; once(play([...pile, c], { secs: 9 }), [...pile, c]);
});
rule('covered for ten seconds, but a part of it shows: it is there, and does not count again when it is uncovered', () => {
  const below = { name: 'below', look: art(), x: -20, y: 0, t: 0, from: 1 }, above = { name: 'above', look: art(), x: 12, y: 8, t: .1, from: 3, to: 13 }; once(play([beside, below, above], { secs: 17 }), [below, above]);
});
rule('covered altogether for longer than a card has to be gone, then uncovered exactly where it lay: the same card', () => {
  const below = { name: 'below', look: art(), x: -20, y: 0, t: .1, from: 1 }, above = { name: 'above', look: art(), x: -19, y: 1, t: .1, from: 3, to: 5 + GONE / 1000 }; once(play([beside, { ...beside, name: 'too', look: art(), y: 60 }, below, above], { secs: 9 + GONE / 1000, sway: 0, noise: .2 }), [below, above]);
});
rule('a second copy on the same pile, as a hand lays it, with other cards in between: counts', () => {
  const look = art(), a = { name: 'twice', look, x: -20, y: 0, t: .1, from: 1 }, between = deal(4, { x: 2, t: 1.5, at: [-20, 0], from: 2.3, pace: 1.3 }), b = { ...a, x: -17.6, y: 1.8, t: .1 + 2 * DEG, from: 8 }; const r = play([beside, a, ...between, b], { secs: 12 }); once(r, [a], 2); once(r, between);
});
rule('a neat pile with nothing beside it, and every second card there twice: all of them count', () => {
  const first = deal(6, { x: 2, t: 1.5, pace: 1.2 }), again = first.filter((_, i) => !(i % 2)).map((c, i) => ({ ...c, x: c.x + 2.5, y: c.y - 2, t: c.t + 2 * DEG, from: 9 + i * 1.2 })), r = play([...first, ...again], { secs: 15, sway: 0 }); once(r, first.filter((_, i) => !(i % 2)), 2); once(r, first.filter((_, i) => i % 2));
});
rule('cards taken from a stack that is in the picture, and laid out beside it or onto a pile: each counts once', () => {
  for (const pile of [false, true]) {
    const n = 5, up = i => 1.5 + i * 1.6, kinds = Array.from({ length: n }, (_, i) => ({ name: `card ${i}`, look: art() })), stack = kinds.map((c, i) => ({ ...c, x: -80 + N(1.5), y: -100 + N(1.5), t: N(.03), from: 0, to: up(i) })).reverse();
    const laid = kinds.map((c, i) => ({ ...c, x: pile ? 50 + N(12) : -10 + i % 2 * 75, y: pile ? 40 + N(12) : -70 + (i >> 1) * 95, t: N(.15), from: up(i) + .7 })); once(play([...stack, ...laid], { secs: up(n) + 6, view: () => ({ z: 370 }) }), kinds);
  }
});
rule('cards side by side, as in a binder, and the phone walks around them: they do not lie on each other, however wrong their places seem', () => {
  const cards = Array.from({ length: 12 }, (_, i) => ({ name: `card ${i}`, look: art(), x: (i % 3 - 1) * 68, y: (Math.floor(i / 3) - 1.5) * 95, t: 0, from: 0 })), walk = t => { const k = Math.min(1, Math.max(0, (t - 1) / 7)); return { x: 120 * Math.sin(k * 9), y: -170 + 340 * k, z: 250 + 60 * Math.sin(k * 7), r: k * 3, a: .8 * Math.cos(k * 3), b: .56 * Math.sin(k * 5) }; };
  once(play(cards, { secs: 16, bend: -.2, view: t => walk(t < 8 ? t : 16 - t) }), cards);
});
rule('the light changes, the cards do not', () => { const cards = [[-75, -70], [0, -70], [75, -70], [-75, 40], [0, 40], [75, 40]].map(([x, y], i) => ({ name: `card ${i}`, look: art(), x, y, t: 0, from: 0 })); once(play(cards, { secs: 9, light: t => t > 3 && t < 6 ? 1.1 : 0 }), cards); });
