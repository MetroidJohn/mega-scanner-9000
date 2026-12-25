// Silver, from $10: it dances, folds itself into a paper plane and flies down to the others.
import { WIDE, TALL, el, run, at, turned, appear, bump } from './trickkit.js';
// The card is a sheet of paper, W x H px with its light edge, and M of room around it for the shadow. All folds go through the middle of the lower edge, N, which becomes the nose: so the picture stays
// on the wings. TAIL and ROOT: where the middle of the plane ends, and where its left wing begins there
const W = WIDE + 4, H = TALL + 4, M = 12, X = W / 2, Y = H - X, N = [X, H], TAIL = [X, 14], ROOT = [22, 8], FULL = 2 * Math.PI, DANCE = 960, FLIGHT = 1015;
// The dance, beat by beat: [ms, x, y, lean, hips, knees, legs]. One, two, cha-cha-cha, and a jump with the legs in the air
const BEATS = [[0, 0, 0, 0, 0, 0, 0], [175, -18, 0, 6, -1, 1, 0], [350, 18, 0, -6, 1, 1, 0], [442, 8, 0, 5, -1, .7, 0], [534, -3, 0, -5, 1, .7, 0], [706, -13, 0, 7, -1.2, 2, 0], [832, -3, -32, -5, 0, -1, 1], [DANCE, 0, 0, 0, 0, 0, 0]];
const NOTE = '<svg viewBox="0 0 20 24"><path d="M7 3.500 18 1v4.500L9.500 7.500V19a4.300 3.600-15 1 1-2.500-3z"/></svg>';

export default async function (c) {
  // A piece of the paper, made of parts that lie on each other: [corners, the picture on it, the color over that, how far its shadow goes]
  const sharp = Math.min(3, Math.max(2, devicePixelRatio)), wide = W + 2 * M, high = H + 2 * M, cut = (...parts) => {
    const e = el('canvas', 'silver'), g = e.getContext('2d'); e.width = wide * sharp; e.height = high * sharp; g.scale(sharp, sharp); g.translate(M, M);
    for (const [corners, picture, color = '#0000', shadow] of parts) {
      g.save(); g.beginPath(); for (const p of corners) g.lineTo(...p); if (shadow) { g.shadowColor = '#000b'; g.shadowBlur = shadow * sharp; g.shadowOffsetY = shadow * sharp / 3; g.fill(); }
      g.clip(); if (picture) g.drawImage(picture, -M, -M, wide, high); g.fillStyle = color; g.fill(); g.restore();
    } return e;
  };
  const card = cut(), g = card.getContext('2d'), round = (d, r) => { g.beginPath(); g.roundRect(d, d, W - 2 * d, H - 2 * d, r); }; g.shadowColor = '#000b'; g.shadowBlur = 10 * sharp; g.shadowOffsetY = 4 * sharp;
  g.fillStyle = '#eef4f8'; round(0, 7); g.fill(); g.shadowColor = '#0000'; round(2, 5); g.clip(); g.drawImage(c.face.firstChild, 2, 2, WIDE, TALL);
  // f for the left side, s = -1, and for the right one, s = 1, where m mirrors the corners. The back of the paper is white, and in the shade on the right
  const both = f => [-1, 1].map((s, i) => f(s, (...p) => p.map(([x, y]) => [i ? W - x : x, y]), i));
  const white = s => { const l = g.createLinearGradient(0, H, X, 0); l.addColorStop(0, s < 0 ? '#fff' : '#d3dee5'); l.addColorStop(1, s < 0 ? '#e9f0f4' : '#b4c3cd'); return l; };
  // For the dance two halves, a little over each other. For the first two folds what stays, and two flaps, [front, back] each: the corners, and then the long sides, which take a part of them along
  const halves = [[-M, 59], [58, H + M]].map(([a, b]) => cut([[[-M, a], [W + M, a], [W + M, b], [-M, b]], card])), part = [X - X * X / H, Y];
  const house = cut([[[-M, -M], [W + M, -M], [W + M, Y], [W, Y], N, [0, Y], [-M, Y]], card]), corners = both((s, m) => [cut([m(N, [7, H], [2, H - 2], [0, H - 7], [0, Y]), card]), cut([m(N, [0, Y], [X, Y]), , white(s), 5])]);
  const dart = cut([[N, [W, 0], [0, 0]], card], ...both((s, m) => [m(N, part, [X, Y]), , white(s)])), sides = both((s, m) => [cut([m(N, [0, Y], [0, 0]), card], [m(N, [0, Y], part), , white(s)]), cut([m(N, [0, 0], [X, 45]), , white(s), 5])]);
  // The plane: two wings, and between them the keel, open like a V. Its picture is a little pale, with a white edge
  const shape = [N, [0, 0], TAIL, [W, 0]], plane = cut([shape, , '#fff'], [[N, [4, 3.6], [X, 16], [W - 4, 3.6]], card, '#eef4f840'], ...both((s, m) => [m(N, [0, 0], [X, 45]), , white(s), 5]));
  const wings = both((s, m) => cut([m(N, [0, 0], ROOT), plane])), keel = both((s, m) => cut([m(N, ROOT, TAIL), plane, s < 0 ? '#1c2830c0' : '#22303a60']));

  // It dances, and it has hips: two halves that lean against each other. Close to an edge of the screen it comes in a little
  c.move.classList.add('silver-act'); for (const e of halves) e.classList.add('silver-half'); c.body.replaceChildren(...halves); await appear(c); c.x = Math.max(88, Math.min(innerWidth - 88, c.left)) - c.left;
  for (const [x, y, delay, way] of [[-52, -20, 115, -14], [50, -34, 290, 16], [-46, -44, 646, -18]]) {
    const e = el('i', 'silver-note'); e.innerHTML = NOTE; e.style.cssText = `left:${c.left + c.x + x}px;top:${c.top + c.y + y}px`; c.root.append(e);
    run(e, [[0, 0, 0, .2, 0], [way * .3, -8, way, 1.1, 1], [way * .2, -20, -way * .6, 1, 1], [way, -34, way * .5, .8, 0]].map(([x, y, deg, size, opacity]) => ({ ...at(x, y, `rotate(${deg}deg) scale(${size})`), opacity })), 560, 'ease-out', { delay }).then(() => e.remove(), () => {});
  }
  const beats = (e, f) => run(e, BEATS.map(([ms, , , ...how]) => ({ offset: ms / DANCE, transform: f(...how), easing: ms ? 'cubic-bezier(.4,0,.3,1)' : 'ease-out' })), DANCE, 'linear');
  // From step to step it hops
  const steps = BEATS.flatMap(([ms, x, y], i) => { const [ms0, x0] = BEATS[i - 1] || []; return [...i && i < 6 ? [{ offset: (ms + ms0) / 2 / DANCE, ...at(c.x + (x + x0) / 2, c.y - (ms - ms0) / 15), easing: 'ease-in' }] : [], { offset: ms / DANCE, ...at(i && c.x + x, c.y + y), easing: i > 5 ? 'ease-in' : 'ease-out' }]; });
  await Promise.all([run(c.move, steps, DANCE, 'linear'), beats(c.body, (lean, hips, knees, legs) => `translateX(${hips * 8}px) rotate(${lean}deg) rotateY(${hips * 24 + legs * 30}deg) scale(${1 + knees * .05},${1 - knees * .05})`),
    beats(halves[0], (lean, hips, knees, legs) => `rotateX(${-knees * 15}deg) skewX(${hips * 16 + legs * 6}deg)`), beats(halves[1], (lean, hips, knees, legs) => `rotateX(${knees * 20}deg) skewX(${legs * 30 - hips * 14}deg)`)]);

  // It folds. over: turned towards you, around the line up from the nose that leans so far to the side s. A flap goes over with its front first, and then with its back
  const over = (s, lean, deg) => `rotate3d(${s * Math.sin(lean)},${-Math.cos(lean)},0,${s * deg}deg)`, fold = (stays, flaps, lean, ms, delay, ...body) => {
    c.body.replaceChildren(stays, ...flaps.flat()); for (const e of flaps.flat()) e.classList.add('silver-side');
    return Promise.all([run(c.body, turned(...body), ms + delay), ...both((s, m, i) => flaps[i].map((e, back) => run(e, turned(...[0, 180].map(deg => `translateZ(.5px) ${over(s, lean, deg - 180 * back)}`)), ms, 'cubic-bezier(.45,.05,.35,1)', { delay: i * delay }))).flat()]);
  };
  await fold(house, corners, FULL / 8, 220, 80, 'scale(1,1) rotateX(0)', 'scale(1.12,.98) rotateX(-6deg)', 'scale(1.16,1.18) rotateX(-18deg)', 'scale(1.16,1.16) rotateX(0)');
  await fold(dart, sides, Math.atan(X / H), 235, 0, 'scale(1.16) rotateX(0)', 'scale(1.26) rotateX(14deg)', 'scale(1.26) rotateX(0)');

  // It flies: straight on, around a circle, and straight on to the others. The circle lies on the side away from them if there is room, s = 1: right, and all is reckoned as if it always lay there.
  // seen: a place from the middle of the circle: in what direction it is, how much farther around a line from it touches the circle, and how long that line is
  const target = c.to?.(), box = target?.getBoundingClientRect(), there = box?.width > 0, end = there ? [box.left + box.width / 2 - c.left, box.top + box.height / 2 - c.top] : [c.x, innerHeight - c.top + TALL];
  let s = end[0] > c.x ? -1 : 1, t = 0; if ((s > 0 ? innerWidth - c.left - c.x : c.left + c.x) < 160) s = -s;
  const R = 54, mid = [c.x + s * 80, c.y + 4], within = a => (a % FULL + FULL) % FULL, seen = (x, y) => { const p = [s * (x - mid[0]), y - mid[1]], far = Math.hypot(...p); return [Math.atan2(p[1], p[0]), Math.acos(Math.min(1, R / far)), Math.sqrt(Math.max(0, far * far - R * R))]; };
  const [a, b, start] = seen(c.x, c.y), [d, e, rest] = seen(...end), first = within(a - b), turn = within(first - d - e - 3.4) + 3.4, long = start + turn * R + rest;
  // Where the plane is after so many px, and how far it is turned
  const place = px => { const w = first - Math.min(Math.max(px - start, 0) / R, turn), on = Math.min(px - start, 0) + Math.max(px - start - turn * R, 0); return [mid[0] + s * (R * Math.cos(w) + on * Math.sin(w)), mid[1] + R * Math.sin(w) - on * Math.cos(w), s * (w / FULL * 360 - 180)]; };
  const n = Math.round(long / 18), path = Array.from({ length: n + 1 }, (_, i) => place(-14 + (long + 14) * i / n)), peak = Math.min(...path.map(p => p[1])), small = there ? Math.min(.7, box.width / W, box.height / H) : .7;
  // When it is there: slower the higher it is, as planes are, with a start from rest and a soft landing
  const when = path.map(([, y], i) => t += i && 1 / Math.sqrt(y - peak + 60) / Math.min(1, .3 + i / 6, there ? .5 + (n - i) / 8 : 1)).map(v => v / t);
  // The plane, or its shadow, which is the farther away the higher it flies
  const fly = (e, size, dark) => run(e, path.map(([x, y, deg], i) => { const up = Math.min(1, (n - i) / 9); return { offset: when[i], ...at(x + dark * up * 9, y + dark * up * 22, `rotate(${deg}deg) scale(${size * (up * Math.max(.84, 1.26 - i * .1) + (1 - up) * small)})`), opacity: dark ? i && .42 : 1 }; }), FLIGHT, 'linear');
  // First it closes like a book, the wings snap open, [keel, wings, when], and it draws back
  c.body.replaceChildren(...keel, ...wings);
  await Promise.all([...both((s, m, i) => [keel, wings].map((e, wing) => run(e[i], [[15, 0, 0], [80, 0, .45], [58, -60, .8], [58, -50, 1]].map(([v, w, offset]) => ({ offset, transform: over(s, 0, v) + (wing ? over(s, Math.atan(16 / 96), w) : ''), easing: 'ease-out' })), 290, 'linear'))).flat(),
    run(c.body, turned('scale(1.26) rotateY(0)', `scale(1.26) rotateY(${-s * 40}deg)`, 'scale(1.26) rotateY(0)'), 290, 'ease-out'), run(c.move, [at(c.x, c.y, 'rotate(0)'), { offset: .5, ...at(c.x, c.y, 'rotate(0)') }, at(path[0][0], path[0][1], `rotate(${path[0][2]}deg)`)], 290)]);
  const under = el('div', 'copy', cut([shape, , , 4])); under.style.cssText = c.move.style.cssText; c.root.prepend(under);
  path.forEach(([x, y, deg], i) => { if (i % 2 || i < 2 || i > Math.min(n - 6, 32)) return; const e = el('i', 'silver-dash'); e.style.cssText = `left:${c.left + x}px;top:${c.top + y}px;transform:rotate(${deg}deg)`; c.root.prepend(e); run(e, [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 0 }], 640, 'ease-out', { delay: when[i] * FLIGHT + 70 }).catch(() => {}); });
  // In a curve it leans over
  await Promise.all([fly(c.move, 1 / 1.26, 0), fly(under, 1, 1), run(c.body, path.map((p, i) => ({ offset: when[i], transform: `scale(1.26) rotateY(${(path[Math.max(0, i - 2)][2] - path[Math.min(n, i + 2)][2]) / 2}deg)` })), FLIGHT, 'linear')]);
  if (there) bump(target);
  under.remove(); await run(c.move, [{ opacity: 1 }, { opacity: 0 }], 90);
}
