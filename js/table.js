// Knows the cards that lie on a table, and which of them were counted, while the camera moves over them. Pure: it gets to see outlines, not pictures.
//
// THE RULES
//  1. A card is where it lies. Every card gets a place on the table, in mm, reckoned from the cards around it, so it stays the same card however long it is
//     looked at, and also when the phone shakes, turns, rises, or moves away and comes back.
//  2. The same card at another place is another copy, if both were in the picture at the same time, or if the first one's place is far enough away.
//     If the first one is not in its place any more, it was pushed there, and is not counted again.
//  3. A card can count again once it has been GONE for 4 seconds: its place was in the picture, plainly to be seen, and the card was not in it. What was
//     out of the picture, under a hand, or merely not found, is not gone. The table around the place tells which: a hand that hides a whole card hides
//     some of the table next to it too, but where a card was taken away, that looks as before.
//  4. A card that lies on another one is new, also if it is laid nearly in the same place. As long as a part of the one below shows, and looks as it did, that one is there,
//     and never counts again. Once it has been covered altogether for those seconds it is gone, because the same card on top of it later is mostly a second copy. Only if
//     that one lies exactly where the first one lay, as measured from other cards that have not moved, the first one was uncovered, and does not count again.
//  5. The seconds count from when a card was last seen until it turns up again, wherever that is: one that was in a hand for a moment does not count again.
//  6. After a jump of the view with nothing known in it, a new table is begun. As soon as a card of the old one turns up, the two are laid over each other. If the
//     cards around it are the same, it is the old table. If at least two of them should be there and are not, everything was laid out anew. In doubt it is the
//     same card, which is not counted again: a missing copy is easily added, one too many is not noticed.
//
//   const table = makeTable({ width, height })        the size of the pictures
//   table.look(time, spots, eyes)   what one picture shows. spots: [{ quad, p, face }]: outlines, clockwise from the card's top left, how sure, and what the
//                                   card looks like (outline.js). eyes: { face(quad, hidden), around(quad, others), still }: to look at a place where a card should be, and
//                                   whether the view is about where it was when a card was last seen: true, false, or undefined on a table too plain to tell
//   table.cards                     [{ key, x, y, t, quad, sight, done, name, ... }]. sight: 'spot' found, 'seen' not found but it is there, 'out' of the picture,
//                                   'under' another card that was laid on it, 'taken': another one lies there, but nobody saw it coming, 'edge': partly out of the picture and
//                                   not to be seen, 'hidden', or 'empty': its place is there without it. open: what part of it nothing lies on, 0 to 1. step: by how
//                                   many mm it seems to have moved since the last picture. on: the counted card that it was laid on, as long as that may be the same one
//   table.turned(width, height)     the pictures have another shape from now on
//   table.count(card, name)         the card was read for sure: 'count' it, it is the 'same' as one that was counted, or 'wait'
import { between, fitView, firstView, onTable, outline, see, shared, under, within, wrap, area } from './view.js';
import { alike, partly, upside, LEAST } from './outline.js';

export const GONE = 4000, FOCAL = .78;                // ms; and what a phone's camera has, as a part of the picture's longer side
const NEAR = 14, WIDE = 42, TURN = .3;                // how far from its place a card may seem to be, in mm and radians; wide: if it looks the same
const LIKE = .5, TWIN = .62;                          // how alike two pictures of one card mostly are; and no two different ones (measured on films: .15 is usual, .61 was the most)
const LAP = 58;                                       // closer than this, one card covers much of the other
// A card looks like itself from picture to picture: 95 times of 100 within .03 of how alike it usually is, 99 times within .16. When another one was laid on it, nearly in its
// place, it was .38 less or more, also for two cards of one colour and set, which look much alike.
const CHANGE = .2;
export const EXACT = 1.5, EXACTLY = 1.5 / 57.3;       // mm and radians: closer than this to where it lay, a card was only uncovered. A second copy laid on a neat pile hardly ever is
export const PART = .8;                               // so much of a card has to be in the picture for it to be read, and to be missed if it is not there
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lean = a => { const w = Math.abs(wrap(a)); return w > Math.PI / 2 ? Math.PI - w : w; };              // how far two directions differ if up and down are the same
const flip = q => [q[2], q[3], q[0], q[1]];
const large = q => Math.sqrt(Math.abs(area(q)) / 5544) * 63;          // how wide a card with this outline would be, seen from above, in pixels
// Does another card lie there now? Only a card that was read at least once is known well enough to say so.
const other = (c, same) => (c.done || c.sure?.size > 0) && same < c.usual - CHANGE;
// Was everything laid out anew? If so many known cards are in their places, and so many are not.
const anew = (there, missing) => missing >= 2 && missing > 2 * there - 2;

// A move of the whole table: a turn by t about (0, 0), then a shift.
const moved = ({ x, y, t }, m) => { const c = Math.cos(m.t), s = Math.sin(m.t); return { x: x * c - y * s + m.x, y: x * s + y * c + m.y, t: wrap(t + m.t) }; };
const moveTo = (from, to, over) => { const t = to.t - from.t + (over ? Math.PI : 0), c = Math.cos(t), s = Math.sin(t); return { t, x: to.x - (from.x * c - from.y * s), y: to.y - (from.x * s + from.y * c) }; };
// How a view sees the table after such a move.
function carry({ R, T, f, cx, cy }, m) {
  const c = Math.cos(m.t), s = Math.sin(m.t), r = [0, 3, 6].flatMap(i => [R[i] * c - R[i + 1] * s, R[i] * s + R[i + 1] * c, R[i + 2]]);
  return { R: r, T: [0, 3, 6].map((i, n) => T[n] - r[i] * m.x - r[i + 1] * m.y), f, cx, cy };
}

export function makeTable({ width, height, focal = FOCAL }) {
  const eyeOf = () => ({ f: focal * Math.max(width, height), cx: width / 2, cy: height / 2 }), me = { eye: eyeOf(), turned, known, turn, cards: [], view: null, lost: false, land: 0, time: 0, beat: 100, speed: 0, anew: 0, look, count, replace, place };
  let keys = 0, lands = 0, path = 0, skew = 0, ticks = 0, past = [];         // land: every table has a number; path: how far the view has moved, in mm; past: counted cards that are gone

  const inside = (q, rim = 0) => q.every(([x, y]) => x > rim && y > rim && x < width - rim && y < height - rim);
  function place(card) { return me.view && card.land === me.land ? outline(card).map(p => see(me.view, ...p)) : null; }      // where it should be in the picture
  const others = card => me.cards.filter(c => c !== card && c.land === card.land && far(c, card) < 170).map(place);

  // The phone was turned, and its pictures have another shape now. The table is the same.
  function turned(w, h) { width = w; height = h; me.eye = eyeOf(); me.lost = !!me.view; me.view = null; }

  // How to lay what is seen now (cards on a table of their own) over cards that are known, so that most of them match. Returns { move, pairs, score }.
  function match(seen, known, guess) {
    const like = seen.map(s => known.map(k => { const a = alike(s.face, k.face); return { ...a, no: other(k, a.same) }; })), tries = guess ? [{ m: guess, w: 1 }] : []; let best = { score: 0, pairs: [], move: null };
    // If hardly any card looks as it did, the light has changed, not the cards
    const light = seen.length > 2 && like.filter(l => l.some(a => !a.no && a.same > LIKE)).length * 2 < seen.length; if (light) for (const l of like) for (const a of l) a.no = false;
    seen.forEach((s, i) => known.forEach((k, j) => { const { same, over, no } = like[i][j]; if (same > .35 && !no) tries.push({ m: moveTo(s, k, over), w: same }); }));
    for (const { m } of tries.sort((a, b) => b.w - a.w).slice(0, 60)) {
      const pairs = [], used = new Set(); let score = 0;
      seen.forEach((s, i) => {
        const p = moved(s, m);
        known.forEach((k, j) => {
          const d = far(p, k); if (d > WIDE || lean(p.t - k.t) > TURN || like[i][j].no) return;
          const { same } = like[i][j], w = (1 - d / 60) * (d < 7 ? .25 + Math.max(0, same) : Math.max(0, same - (d < 20 ? .15 : .4))); if (w > .15) pairs.push({ i, j, w, same });
        });
      });
      const one = pairs.sort((a, b) => b.w - a.w).filter(p => !used.has(p.j) && !used.has(-1 - p.i) && used.add(p.j) && used.add(-1 - p.i)); for (const p of one) score += p.w;
      if (guess && seen.length) { const a = moved(seen[0], m), b = moved(seen[0], guess); score -= Math.min(.5, far(a, b) / 400 + lean(a.t - b.t) / 6); }      // the view has rather moved a little than much
      if (score > best.score) best = { score, pairs: one, move: m };
    }
    // Is it to be believed? That cards lie in the same places says little: others may be laid out in the same rows. If the view is about where it was, half of them must look
    // a little like the ones that are known. If it has jumped, one must look the same without a doubt, or two of them.
    const looks = n => best.pairs.filter(p => p.same > n).length, jump = !guess || !best.move || far(moved(seen[0], best.move), moved(seen[0], guess)) > 45;
    if (!(jump ? looks(TWIN) || looks(.45) > 1 : looks(.3) && looks(.3) * 2 >= best.pairs.length)) best.pairs = [];
    return best;
  }

  function look(time, spots, eyes) {
    const dt = Math.min(400, Math.max(0, time - me.time)), here = me.cards.filter(c => c.land === me.land); let seen = [], pairs = [], first = null, known = here.length > 0;
    if (dt) me.beat += (dt - me.beat) * .1; me.time = time; for (const c of me.cards) { c.spot = null; c.sight = null; }
    if (spots.length) {
      first = firstView(spots.map(s => s.quad), me.eye); seen = spots.map((s, i) => ({ ...first.cards[i], face: s.face, s }));
      if (known) {
        const guess = me.lost ? null : moveTo(seen[0], onTable(me.view, spots[0].quad), false), found = match(seen, here, guess);
        if (found.pairs.length) {
          const now = found.pairs.map(({ i, j, same }) => { const card = here[j], over = Math.abs(wrap(moved(seen[i], found.move).t - card.t)) > Math.PI / 2, spot = seen[i].s; return { i, card, spot, over, same, quad: over ? flip(spot.quad) : spot.quad }; });
          let view = me.lost ? null : fitView(me.view, now); if (!view || view.off > 4) { const again = fitView(carry(first.view, found.move), now, { steps: 8 }); if (!view || again.off < view.off) view = again; }
          pairs = now.filter(p => { p.at = onTable(view, p.quad); return far(p.at, p.card) < (p.same > LIKE ? WIDE : NEAR) && lean(p.at.t - p.card.t) < TURN; });
          // After a jump, one card that looks alike is not enough, if others that should be there are not.
          if (me.lost && anew(pairs.length, here.filter(c => c.seen > 3 && !pairs.some(p => p.card === c) && c.open > .5 && inside(outline(c).map(p => see(view, ...p)), 6)).length)) pairs = [];
          if (pairs.length) { if (!me.lost) { const [a, b] = see(view, 0, 0), [c, d] = see(me.view, 0, 0); const way = Math.hypot(a - c, b - d) * view.T[2] / view.f; path += way; me.speed += (way / Math.max(30, dt) * 1000 - me.speed) * .5; } me.view = view; me.lost = false; askew(pairs, first, seen); }
        }
      }
    }
    if (known && !pairs.length && me.view) me.lost = eyes.still === undefined ? me.lost || vanished(here, eyes) : !eyes.still;
    if (seen.length && !pairs.length && (!known || me.lost)) { if (known) me.land = ++lands; me.view = first.view; me.lost = known = false; }      // a table, or a part of it, of which nothing is known yet
    if (me.lost) return me.cards;

    // ---------- the cards that were known ----------
    const taken = new Set();
    for (const { card: c, spot, quad, at, over } of pairs) {
      // Its place becomes more exact with every look. Seen small or at a slant, it says less.
      const k = Math.max(.08, 1 / (c.seen + 1)) * Math.min(1, large(quad) / 60) ** 2; taken.add(spot); c.step = far(at, c); c.whole ||= inside(quad); if (c.seen < 10) lies(c);
      c.x += (at.x - c.x) * k; c.y += (at.y - c.y) * k; c.t = wrap(c.t + wrap(at.t - c.t) * k);
      Object.assign(c, { spot, over, quad, sight: 'spot', last: time, missing: 0, p: c.p + (spot.p - c.p) * .2 }); c.seen++;
      c.same = alike(spot.face, c.face, over).same; c.open = 1; c.on = null; if (c.same > c.usual - CHANGE / 2) c.lids.clear(); if (c.same > LIKE) { c.odd = 0; c.usual += (c.same - c.usual) * Math.max(.1, 1 / c.seen); blend(c.face, spot.face, over, c.seen < 4 ? .4 : .1); } else c.odd++;       // odd: it lies where that card lay, but looks different
      if (c.seen % 4 === 2) c.rim = eyes.around?.(quad, others(c)) || c.rim;
    }
    // ---------- new ones ----------
    for (const { s: spot } of seen) if (!taken.has(spot)) {
      const { quad, p, face } = spot, at = onTable(me.view, quad), size = Math.sqrt(Math.abs(area(quad) / area(outline(at).map(q => see(me.view, ...q)))));
      if (pairs.length && !(size > .8 && size < 1.25)) continue;        // all cards are of one size
      const near = me.cards.filter(c => c.land === me.land && far(c, at) < 26 && lean(c.t - at.t) < .5); if (near.some(c => c.spot)) continue;
      // One that is known, and looks different only because another one lies on a part of it
      const partial = near.find(c => c.done && far(c, at) < NEAR && peeks(c, quad, Math.cos(at.t - c.t) < 0, under(c, seen.filter(o => o.s !== spot).map(o => onTable(me.view, o.s.quad))), eyes, c.usual - CHANGE) && c.open < 1);
      if (partial) { Object.assign(partial, { spot, quad: Math.cos(at.t - partial.t) < 0 ? flip(quad) : quad, sight: 'spot', last: time, missing: 0, step: 0 }); continue; }
      // One that is not known yet and was pushed a little is still the same
      const old = me.cards.find(c => c.land === me.land && !c.spot && !c.done && far(c, at) < 160 && alike(face, c.face).same > .75), over = old && alike(face, old.face).over;
      if (old) Object.assign(old, at, { t: wrap(at.t + (over ? Math.PI : 0)), spot, quad: over ? flip(quad) : quad, sight: 'spot', last: time, missing: 0, rim: null });
      else me.cards.push({ key: `c${++keys}`, land: me.land, ...at, quad, face: Float32Array.from(face), spot, sight: 'spot', p, seen: 1, first: time, last: time, missing: 0, veiled: -1e9, waits: null, odd: 0, turns: 0, done: false, name: null, rim: null, usual: .9, open: 1, step: null, whole: inside(quad), lids: new Map(), on: near.find(c => c.done && far(c, at) < NEAR)?.key ?? null }), lies(me.cards.at(-1));
    }
    // ---------- those that should be there, but were not found ----------
    ticks++; const open = me.view && pairs.length ? here.filter(k => k.open > .5 && inside(place(k))) : [], found = open.filter(k => k.spot).length;       // those that can be expected to be found
    if (me.view) for (const c of me.cards) if (c.land === me.land && !c.spot) {
      if (c.lid && (ticks + +c.key.slice(1)) % 8) { c.sight = 'under'; c.quad = place(c); c.missing += dt; continue; }           // one that is covered altogether is only looked for now and then
      c.lid = false;
      const q = c.quad = place(c), part = within(q, width, height), hidden = covered(c); if (part < .3) { c.sight = 'out'; continue; }
      // What shows of it from under the others, does that look as it did? Then it is still there, however long that has been so.
      if (peeks(c, q, false, hidden, eyes)) { c.sight = 'seen'; c.last = time; c.missing = Math.max(0, c.missing - 2 * dt); continue; }
      if (part < PART) { c.sight = 'edge'; continue; }                   // partly out of the picture, and not to be seen in it: nobody can tell for sure
      // Can this picture say that the card is not there? If it is seen large and from above, or if most of the others were found in it, and one near by.
      const rest = open.length - open.includes(c), next = pairs.filter(p => far(p.card, c) < 250).length;
      const plain = !pairs.length ? eyes.still !== false : next && me.view.off < 3 && large(q) > 34 && ((large(q) > 55 && me.view.R[8] > .8) || found * 2 >= rest);
      if (c.open * 88 < LEAST) { c.sight = 'under'; if (c.lid = [...c.lids.keys()].some(key => [...me.cards, ...past].some(o => o.key === key && o.done && o.name !== c.name))) c.missing += dt; continue; }
      const top = me.cards.find(o => o !== c && o.spot && o.land === me.land && far(o, c) < 30); if (top) { c.sight = 'taken'; if (plain && top.name && top.name !== c.name) c.missing += dt; continue; }
      const rim = c.rim && eyes.around ? eyes.around(q, others(c)) : null, clear = rim ? unchanged(c.rim, rim) : -1;
      c.sight = clear > .75 ? 'empty' : 'hidden'; if (clear <= .75) c.veiled = time;
      if (plain) { if (clear > .75) c.missing += dt; else if (clear < 0 && next > 1 && c.open === 1) c.missing += dt * .5; }      // with cards all around there is no table to go by; then it takes longer
    }
    const on = me.cards.filter(c => c.spot); for (const a of on) if (a.done && a.same > LIKE) for (const b of on) if (!b.done && shared(a, b) < .1) { a.beside ||= new Map(); a.beside.set(b.key, (a.beside.get(b.key) || 0) + 1); }          // both plainly there, next to each other
    for (const c of me.cards) if (c.done && c.missing >= GONE) forget(c);
    me.cards = me.cards.filter(c => c.missing < GONE && !(!c.done && (c.seen < 3 || c.land !== me.land) && time - c.last > (c.seen < 3 ? 700 : 20000)) && time - c.last < 600000);
    return me.cards;
  }

  function forget(c) { past = [...past.filter(p => p !== c), c].slice(-400); }
  // Was card k, which was covered altogether, only uncovered? If the card lies exactly where that one did, and another one that has been lying there all the time says so.
  function bare(k, card) {
    return k.lid && k.land === card.land && far(k, card) < EXACT && Math.abs(wrap(k.t - card.t)) < EXACTLY && me.cards.some(o => o !== card && o.spot && o.land === k.land && o.first < k.last && o.same > LIKE && far(o, card) < 300);
  }
  // Another card seems to lie where k lay, and nobody saw it coming. If cards from before k was last seen are still around, it is the places that are wrong, as over a long way or
  // in a binder, whose pages are not flat. If all of them are new, everything was laid out anew.
  const shifted = (k, card) => k.sight === 'taken' && k.land === card.land && me.cards.some(o => o !== k && o !== card && o.spot && o.done && o.land === k.land && o.first < k.last && far(o, card) < 250);
  // Notes what this new card covers of those that were to be seen there a moment ago. That is only done while it is new, and kept: seen from elsewhere later, or in a binder, places
  // are not that exact, and cards beside each other would seem to cover each other.
  function lies(c) {
    for (const o of me.cards) if (o !== c && o.land === c.land && me.time - o.last < 3000 && far(o, c) < 108 && within(place(o), width, height) > .5) { const m = under(o, [c]); if (m.includes(1)) o.lids.set(c.key, m); else o.lids.delete(c.key); }
  }
  // Which pieces of a card the others cover that were laid on it, and were not taken away again.
  function covered(c) {
    const out = new Uint8Array(88);
    for (const [key, m] of c.lids) { const o = me.cards.find(o => o.key === key) || past.find(o => o.key === key && o.lid); if (!o || (!o.lid && o.sight === 'empty' && o.missing > 1000)) { c.lids.delete(key); continue; } for (let i = 0; i < 88; i++) out[i] |= m[i]; }
    return out;
  }
  // Does card c show at this outline, apart from the pieces that are hidden, and does that look as it did? least: how alike it has to be. Sets c.open.
  function peeks(c, quad, over, hidden, eyes, least = LIKE) {
    const n = hidden.reduce((a, b) => a + b, 0); c.open = 1 - n / 88; if (over) quad = flip(quad);
    const face = eyes.face(quad, n ? hidden : null); return !!face && (n ? partly(face, c.face, hidden) : alike(face, c.face, false).same) > least;
  }

  // A map that was begun from a blurred picture can lean the wrong way (see mirrored in view.js). It agrees with itself, so it would stay like that; but the cards in the picture fit
  // together better without it, and at quite another tilt. If that is so several times in a row, their places are taken anew.
  function askew(pairs, first, seen) {
    skew = between(me.view, first.view) > .7 && first.view.off < me.view.off ? skew + 1 : Math.max(0, skew - 1); if (skew < 4) return;
    const m = moveTo(seen[pairs[0].i], pairs[0].card, pairs[0].over); skew = 0; me.view = carry(first.view, m); me.anew++;
    for (const p of pairs) { p.at = onTable(me.view, p.quad); Object.assign(p.card, p.at, { rim: null, seen: Math.min(p.card.seen, 4) }); }
  }

  // On a table without any marks, no known card is to be seen any more. A hand that takes the last one away is in the picture before; without one, the phone moved.
  function vanished(here, eyes) {
    const near = here.filter(c => inside(place(c)));
    return !near.some(c => { const q = place(c), face = eyes.face(q); if (face && alike(face, c.face).same > LIKE) return true; const rim = c.rim && eyes.around(q, others(c)); if (!rim || unchanged(c.rim, rim) <= .75) c.veiled = me.time; return me.time - c.veiled < 2 * GONE; });
  }

  // Is this most likely a card that was counted already, seen badly? Then it need not be asked about.
  function known(card, name) { return me.cards.some(k => k !== card && k.done && k.land === card.land && (far(k, card) < LAP || (k.name === name && !(k.beside?.get(card.key) > 1)))); }

  // ---------- counting ----------
  // The card is the other way up than it seemed.
  function turn(c) { c.t = wrap(c.t + Math.PI); c.face = upside(c.face); c.rim = null; if (c.quad) c.quad = flip(c.quad); c.turns++; }
  // Another card lies where this one was: that is a new one.
  function replace(card) {
    const c = { ...card, key: `c${++keys}`, lids: new Map(), done: false, name: null, first: me.time, odd: 0, sure: null, beside: null, doubted: false, best: null, busy: 0, on: null };
    card.lids.set(c.key, new Uint8Array(88).fill(1)); Object.assign(card, { spot: null, sight: 'under', odd: 0, open: 0 }); me.cards.push(c); return c;
  }
  // For how long, at least, card k was away when this one turned up: up to two pictures less than what lies between them, unless another card was seen in its place.
  const away = (k, card) => card.first - k.last - (k.sight === 'taken' ? 0 : 2 * me.beat);
  function count(card, name) {
    let wait = false;
    const same = me.cards.filter(k => k !== card && k.done && k.name === name), near = k => k.land === card.land ? far(k, card) : 1e6 - k.last / 1e6;       // the nearest first, then the one that was seen last
    for (const k of same.sort((a, b) => near(a) - near(b))) {
      if (!me.cards.includes(k)) continue;
      if (k.land !== card.land) {
        const old = reunite(card, k); if (old === 'wait') wait = true; else if (old) return 'same'; else me.cards = me.cards.filter(c => c !== k);        // laid out anew: the old one is gone
        continue;
      }
      const d = far(k, card);
      if (d < 26 || (d < LAP && !k.spot)) return join(k, card);         // two cards that both lie in full view cannot be this close
      if (k.beside?.get(card.key) > 1) continue;                        // two pictures showed both: certainly two cards
      // Far from the first one, which is out of the picture: another copy. But where a card lies that was only ever seen cut off by the picture's edge is not that certain.
      if (k.sight === 'out' && k.whole && d > LAP + .04 * path) continue;
      // Covered by another one, which was seen to be laid there: longer ago than those seconds it is gone, and otherwise it was taken out again.
      if (k.sight === 'under') { if (card.first - k.last > GONE) continue; return join(k, card); }
      // Not gone for those seconds: the same one, whatever is to be seen where it lay. If it does lie there after all, it will be counted there as soon as it shows.
      if (k.sight !== 'spot' && k.sight !== 'seen' && away(k, card) < GONE) return join(k, card);
      if ((k.sight === 'empty' && k.missing > 300) || shifted(k, card)) return join(k, card);
      if (k.sight !== 'taken') { card.waits ??= me.time; if (me.time - card.waits > GONE) return join(k, card); }          // in doubt it is the same; but where another card lies, that is soon settled
      wait = true;
    }
    for (const k of me.cards) if (k.done && k.missing >= GONE) forget(k);
    me.cards = me.cards.filter(c => c.missing < GONE); if (wait) return 'wait';
    const k = past.find(k => k.name === name && (away(k, card) < GONE || bare(k, card) || shifted(k, card))); if (!k) return 'count';
    past = past.filter(p => p !== k); me.cards.push(k); return join(k, card);          // it was only in a hand for a moment, or under another card
  }
  // k was pushed to where card is, or is that card.
  function join(k, card) { for (const n of ['x', 'y', 't', 'quad', 'spot', 'sight', 'face', 'rim', 'last', 'land', 'lids', 'usual', 'open', 'step', 'whole']) k[n] = card[n]; k.missing = 0; k.lid = false; for (const o of [...me.cards, ...past]) if (o.lids.has(card.key)) { o.lids.set(k.key, o.lids.get(card.key)); o.lids.delete(card.key); } me.cards = me.cards.filter(c => c !== card); return 'same'; }

  // Card a of this table has the name of card k of an earlier one. Lay the old table over this one there, either way round: are the cards around it the same? Only those
  // near by are asked, because over a longer way, or if some lie higher than others, places are not that exact.
  function reunite(a, k) {
    const old = me.cards.filter(c => c.land === k.land), mine = me.cards.filter(c => c.land === a.land && c !== a), close = old.filter(o => o !== k && o.seen > 3 && nameOf(o) != null && far(o, k) < 220);
    const [m, same, other] = [false, true].map(over => {
      const m = moveTo(k, a, over); let same = 0, other = 0;
      for (const o of close) {
        const p = moved(o, m), there = mine.filter(c => nameOf(c) != null && far(c, p) < 24 + .15 * far(o, k)); if (there.some(c => nameOf(c) === nameOf(o))) same++;
        else if (there.length) other++; else if (a.seen > 12 && o.open > .5 && !mine.some(c => far(c, p) < 40) && inside(outline(p).map(x => see(me.view, ...x)), 8)) other += .5;
      }
      return [m, same, other];
    }).sort((x, y) => y[1] - x[1] || x[2] - y[2])[0];
    if (!same && other >= 2) return false;
    a.waits ??= me.time; if (!same && old.length > 1 && me.time - a.waits < GONE) return 'wait';
    // It is the old table, or may be: its cards come over to this one, and a card that is known from both is one.
    for (const o of old) { const p = o === k ? a : moved(o, m), twin = o === k ? a : mine.filter(c => far(c, p) < LAP && nameOf(c) != null && nameOf(c) === nameOf(o) && me.cards.includes(c)).sort((x, y) => far(x, p) - far(y, p))[0]; if (!twin) Object.assign(o, p, { land: a.land, rim: null }); else if (o.done || !twin.done) join(o, twin); else me.cards = me.cards.filter(c => c !== o); }
    return true;
  }
  const nameOf = c => c.name ?? c.known?.answer?.art ?? null;
  return me;
}
// Mixes a new look at a card into what is known of it.
function blend(a, b, over, k) {
  const n = a.length / 3; let l = 0;
  for (let i = 0; i < n; i++) for (let c = 0, j = (over ? n - 1 - i : i) * 3; c < 3; c++) { const v = a[i * 3 + c] += (b[j + c] - a[i * 3 + c]) * k; l += v * v; }
  l = 1 / Math.sqrt(l || 1); for (let i = 0; i < a.length; i++) a[i] *= l;
}
// What part of the table around a card looks as it did. Both: three numbers for each piece, NaN where another card lies. -1: too little to say.
export function unchanged(a, b) {
  const d = []; for (let i = 0; i < a.length; i += 3) if (!Number.isNaN(a[i] + b[i])) d.push([b[i] - a[i], b[i + 1] - a[i + 1], b[i + 2] - a[i + 2]]);
  if (d.length < 5) return -1;
  const mid = [0, 1, 2].map(c => d.map(v => v[c]).sort((x, y) => x - y)[d.length >> 1]);
  if (Math.abs(mid[0]) > .7) return 0;                // a little brighter or darker as a whole is only the light
  return d.filter(v => v.every((x, c) => Math.abs(x - mid[c]) < (c ? .12 : .22))).length / d.length;
}
