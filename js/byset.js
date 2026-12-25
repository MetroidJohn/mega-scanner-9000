// The last step of reading a page without being told its set: what the known cards say about the pockets that are still open.
//
// A page is nearly always of one set, and mostly in its order. So a pocket that is still open is compared once more with the few hundred
// looks of that set alone, all of them closely: in deep shadow the right card is often not among the likeliest of all 65,000. It is looked
// for where the sure cards put it, in the photo as it is and brightened at the same time, since each shows what the other does not.
// And a card that lies in several pockets may well be in one more, where it then looks as it does in those.
import * as R from './recognize.js';
import { inside } from './search.js';
import { layPage } from './layout.js';

const NET = [0, -.022, .022].flatMap(k => [0, -1.6, 1.6, -3.2, 3.2].flatMap(y => [0, -1.6, 1.6, -3.2, 3.2].map(x => ({ x, y, k }))));
// How many points a look must be ahead of all others of the set: little for the card whose turn it is, for with a few hundred others the
// chance is small that just this one comes first by accident; much for any other, as the pocket may hold a card of another set.
const TURN = 15, ELSE = 45, SEEN = -60;
const COPIES = 3, ALIKE = -90;                        // how many known copies say what one more looks like, and how many points it then needs at least

// The sets that two or more of the known cards are from, best first. A set counts only with cards that no set before it has.
function setsOf(known, lib) {
  const has = new Map(), put = (i, look) => { for (const { s, look: l } of known) if (lib.kin[l] === lib.kin[look]) { const c = lib.set[i]; if (!has.has(c)) has.set(c, new Set()); has.get(c).add(s); } };
  for (let i = 0; i < lib.m; i++) put(i, lib.front[i]);
  for (const [i, look] of lib.back) put(i, look);
  const out = [], left = new Set(known.map(k => k.s)), count = c => [...has.get(c)].filter(s => left.has(s)).length;
  for (;;) {
    const best = [...has.keys()].sort((a, b) => count(b) - count(a))[0];
    if (best === undefined || count(best) < 2) return out;
    out.push(best); for (const s of has.get(best)) left.delete(s);
  }
}

// Everything the last step needs of a set: its looks, with the name on each, and the first number under which each name stands in the set.
// A special version has a number of its own, but it goes into the pocket of the regular card.
function contents(set, lib) {
  const names = new Map(), place = new Map(), at = new Map();
  const add = (i, look) => {
    const name = lib.name[i], n = parseInt(lib.nums[i]);
    names.set(look, name); if (n > 0 && !(place.get(name) <= n)) place.set(name, n);
  };
  // A card may have been known by the first look of its kind, so that one stands for it too
  const both = (i, look) => { if (look < lib.n) { add(i, lib.kin[look]); add(i, look); } };
  for (let i = 0; i < lib.m; i++) if (lib.set[i] === set) { both(i, lib.front[i]); if (lib.back.has(i)) both(i, lib.back.get(i)); }
  for (const [name, n] of place) at.set(n, name);
  return { names, place, at };
}
// The names whose turn it is in pocket s, if at least three known cards stand in the order of the set: the card itself, and what is seen
// through an empty pocket, the card in the same pocket of the next page.
function turnOf(known, { names, place, at }) {
  const votes = new Map();
  for (const { s, look } of known) { const n = place.get(names.get(look)); if (n) votes.set(n - s, (votes.get(n - s) || 0) + 1); }
  const [first, many] = [...votes].sort((a, b) => b[1] - a[1])[0] || [0, 0];
  return s => new Set(many < 3 ? [] : [at.get(first + s), at.get(first + s + R.POCKETS)].filter(n => n !== undefined));
}

// What the cards that are known in several pockets look like here, piece by piece: the mean of their copies. Print, camera and light are
// the same for one more copy, so this says much more about it than the few numbers of the library do.
function copiesOf(known, views, lib) {
  const by = new Map(), { K } = lib; for (const c of known) by.set(c.look, [...by.get(c.look) || [], c]);
  return [...by].filter(([, l]) => l.length >= COPIES).map(([look, l]) => {
    const copy = new Float32Array(inside.PIECES * K);
    for (const { s, pose: { dx, dy, ...slant } } of l) for (const P of views(s)) inside.look48(P, { ...inside.UPRIGHT, ...slant, x: dx, y: dy }, lib, lib.spare[0]).u.forEach((v, i) => { copy[i] += v; });
    for (let q = 0; q < copy.length; q += K) { const length = Math.hypot(...copy.subarray(q, q + K)) || 1; for (let k = 0; k < K; k++) copy[q + k] /= length; }
    return { look, copy };
  });
}
// How well pocket s, as several pictures show it, fits such a card, in the best place around where it should be.
function asCopy(views, start, { look, copy }, lib) {
  let best = { look, score: -1e9, p: start };
  for (const { x, y, k } of NET) {
    const p = { ...start, x: start.x + x, y: start.y + y, k: start.k + k }; let t = 0;
    for (const P of views) t += inside.agreement(inside.look48(P, p, lib, lib.spare[0]), lib, look, lib.r, copy) / views.length;
    if (t > best.score) best = { look, score: t, p };
  }
  return best;
}

// Compares pocket s, as several pictures show it, with every look of a list. As compare() of search.js, which has one picture, but the
// pictures vote together, and those named in `sure` are always looked at closely.
function closely(views, start, list, named, lib, keep = 6) {
  const { look48, votes, tally, agreement, around, closer, numbers } = inside, V = views.map(() => new Float32Array(lib.votes.length)), own = numbers(lib.K), n = views.length;
  let found = list.map(look => ({ look, score: -1e9, p: start }));
  for (const { x, y, k } of NET) {
    const p = { ...start, x: start.x + x, y: start.y + y, k: start.k + k };
    views.forEach((P, i) => votes(look48(P, p, lib, lib.spare[0]), lib, V[i]));
    for (const f of found) { let t = 0; for (const v of V) t += tally(v, lib.close, f.look); if (t / n > f.score) { f.score = t / n; f.p = p; } }
  }
  const near = views.map(() => new Map()), better = f => views.forEach((P, i) => {
    if (!near[i].has(f.p)) near[i].set(f.p, around(P, f.p, lib));
    const p = closer(near[i].get(f.p), lib, f.look); let t = 0; for (const Q of views) t += agreement(look48(Q, p, lib, own), lib, f.look, lib.r) / n;
    if (t > f.score) { f.score = t; f.p = p; }
  }), rank = () => found.sort((a, b) => b.score - a.score);
  rank(); found = found.filter((f, i) => i < 2 * keep || named(f.look));
  found.forEach(better); rank(); found.slice(0, keep).forEach(better); return rank();
}

// page: { map, slots } as far as it is known. pictures: the photo as it is, and brightened. Fills in the pockets that the set of the page explains.
export function bySet(page, pictures, lib) {
  for (let round = 0; round < 2; round++) {
    // A second round only if the first one found something: then the place and the order are known better.
    const known = page.slots.flatMap(({ status, look, pose }, s) => status === 'sure' ? [{ s, look, pose }] : []), open = page.slots.flatMap((x, s) => x.status === 'sure' ? [] : [s]);
    const sets = setsOf(known, lib).map(c => contents(c, lib)); if (!sets.length || !open.length) return;
    const lay = layPage(pictures[0], page.map, known);
    const names = new Map(sets.flatMap(c => [...c.names])), turns = sets.map(c => turnOf(known, c)), [ax, ay] = R.apply(page.map, 0, 0), [bx, by] = R.apply(page.map, 10, 0);
    const pocket = s => pictures.map(img => inside.straighten(img, page.map, s, Math.hypot(bx - ax, by - ay) > 60 ? 8 : 4)), copies = copiesOf(known, pocket, lib);
    let more = false;
    for (const s of open) {
      const due = new Set(turns.flatMap(t => [...t(s)])), views = pocket(s), { dx, dy, ...slant } = lay.at(s), start = { ...slant, x: dx, y: dy };
      let found = closely(views, start, [...names.keys()], look => due.has(names.get(look)), lib), v = inside.verdict(found, lib), mine = due.has(names.get(v.look));
      if (v.lead < (mine ? TURN : ELSE) || (!mine && v.points < SEEN)) {
        const [one] = copies.map(c => asCopy(views, start, c, lib)).sort((a, b) => b.score - a.score); if (!one || one.score < ALIKE) continue;
        found = [one, ...found.filter(f => f.look !== one.look)]; v = inside.verdict(found, lib); if (v.lead < ELSE) continue;
      }
      page.slots[s] = { ...inside.entry(v, views[0], lib), status: 'sure', look: v.look, bySet: true }; more = true;
    }
    if (!more) return;
  }
}
