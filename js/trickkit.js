// What the little shows of tricks.js are made of. Each show is a file of its own, trick-red.js to trick-gold.js, with one function that gets the actor `c`:
//
//   root   covers the screen and belongs to this show alone: whatever else it needs goes in here, and is gone with it
//   move   the element that goes from place to place, with its middle at (left, top) of the screen; x, y: how far from there it is now. It has the class of its level, c1 to c6
//   body   in it, the one that turns and stretches. face: the front of the card, with its picture; a plain back is there for when it turns round
//   to()   the element that stands for the other cards, or null; to itself may be null. floor: how far down the screen the show may go
//   room   for a show in the middle of the picture: { x: where that is, floor: how far down it may go without covering the price }
//   turn   how the real card lies on the screen, in degrees from upright, -180 to 180. size: its width by that of a copy. The copy begins on top of it, and just like it, see peel().
//          The camera sees most cards at a slant, and then they are no rectangles: so there may also be tall, its height by that of a copy, and slant, how many degrees its upper edge
//          is turned from where it would be square to the sides
//
// Only transform, opacity and clip-path move, so that the phone's graphics chip does it all, and the scanner keeps its speed. A step begins when the one before has ended,
// and there are no timers: so all of it can be stopped, slowed down, and looked at.
export const WIDE = 72, TALL = 100;                   // size of a copy in px
export const el = (tag, className = '', ...kids) => { const e = Object.assign(document.createElement(tag), { className }); e.append(...kids); return e; };
export const run = (e, frames, duration, easing = 'ease-in-out', more = {}) => e.animate(frames, { duration, easing, fill: 'both', ...more }).finished;
export const at = (x, y, more = '') => ({ transform: `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${more}` });
export const turned = (...t) => t.map(transform => ({ transform }));
// Through these places, [x, y] each
export const go = async (c, steps, ms, easing) => { const p = run(c.move, [[c.x, c.y], ...steps].map(([x, y]) => at(x, y)), ms, easing); [c.x, c.y] = steps.at(-1); await p; };
// All that an element does in one piece, so that it does not stop between the steps: [when in ms, how it is then, how it goes on from there]
export const film = (e, ...steps) => { const all = steps.at(-1)[0]; return run(e, steps.map(([ms, frame, easing = 'ease-in-out']) => ({ ...frame, offset: ms / all, easing })), all, 'linear'); };
// How the card holds itself: turned, slanted as if one side were closer to you, wide and high, how much is left of the turn that it lay in, and pushed down. Not in real 3D, with
// perspective: that Chrome draws at single density, which is a blur on a phone
export const pose = (turn = 0, slant = 0, wide = 1, high = wide, lay = 0, y = 0) => ({ transform: `translateY(${y}px) rotate(${turn.toFixed(1)}deg) ${upright(lay)} skewY(${slant.toFixed(1)}deg) scale(${wide.toFixed(3)},${high.toFixed(3)})` });
// How a show begins: the copy lies on its card and is just like it, for LIES ms, until a draught gets under it and lifts it. Meanwhile it straightens, by the shorter way round, and around
// a point halfway up. So both are one movement, a swing, and half a turn, of a card that lies upside down, is no trick of its own
export const LIES = 55, LIFT = 'cubic-bezier(.45,.02,.3,1)';
const HALF = 24, RAD = Math.PI / 180;
export const upright = lay => `translateY(${HALF}px) rotate(${lay.toFixed(1)}deg) translateY(${-HALF}px)`;
// The first steps of that for film(), for c.move and c.body. It goes on with where they are when it is up, and how it holds itself then, after `until` ms. For a show that makes its own
// frames: x and y, where c.move is as long as it lies there, and the steps of the body with [slant, wide, high, lay], as pose() has them
export function peel(c, until) {
  const { turn, size, tall = size, slant = 0 } = c, lay = (turn - slant + 540) % 360 - 180, wide = size * Math.cos(slant * RAD), x = c.x - HALF * Math.sin(lay * RAD), y = c.y + HALF * (Math.cos(lay * RAD) - 1);
  const how = (turned, sized) => [slant * turned, 1 + (wide - 1) * sized, 1 + (tall - 1) * sized, lay * turned], steps = [[0, how(1, 1), 'linear'], [LIES, how(1, 1), 'ease-in'], [LIES + .38 * (until - LIES), how(.62, .25), 'ease-out']];
  return { x, y, steps, move: [[0, { ...at(x, y), opacity: 0 }], [LIES, { ...at(x, y), opacity: 1 }, LIFT]], body: steps.map(([ms, how, on]) => [ms, pose(0, ...how), on]) };
}
// Up, a little higher than where it stays
export async function appear(c) {
  const { move, body } = peel(c, 260);
  await Promise.all([film(c.move, ...move, [205, at(0, -49)], [260, at(0, -44)]), film(c.body, ...body, [260, pose()])]); [c.x, c.y] = [0, -44];
}
// It swings as in a cradle: once to each side, highest there, and lowest between
export const float = (c, ms, far = 5) => {
  const { x, y } = c, lean = s => pose(-.6 * far * s, -.5 * far * s), way = Array.from({ length: 17 }, (_, i) => { const t = i / 16, much = Math.sin(Math.PI * t), s = 1.3 * Math.sin(2 * Math.PI * t) * much; return at(x + far * s, y + .6 * far * (much * much - 1.5 * s * s)); });
  return Promise.all([run(c.move, way, ms, 'linear'), film(c.body, [0, lean(0)], [.3 * ms, lean(1)], [.7 * ms, lean(-1)], [ms, lean(0)])]);
};
// What something lands on sinks under it for a moment. If more follows, it stays down until the last one
const sunk = s => pose(0, 0, 1.07 * s, .9 * s, 0, 5);
export const bump = e => e.animate([{ transform: getComputedStyle(e).transform, easing: 'ease-out' }, { ...sunk(1), offset: .28, easing: 'ease-in-out' }, { transform: 'none' }], 230);
// Another card may join the others while this one is on its way to `e`, and they all move on in their row. Then it goes along, so that it still lands on its own picture. Returns what
// ends that
const middle = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
export function along(c, e) {
  const [x, y] = middle(e), o = new MutationObserver(() => {
    const [p, q] = middle(e), way = c.move.getAnimations().at(-1); if (!p && !q || !way) return;
    run(c.root, [{ transform: getComputedStyle(c.root).transform }, at(p - x, q - y)], Math.max(150, way.effect.getComputedTiming().endTime - way.currentTime)).catch(() => {});
  });
  o.observe(e.parentNode, { childList: true }); return () => o.disconnect();
}
// A breath up, which takes this share of the time, and down, faster and faster, to lie with the others as flat and small as they are. from: how it holds itself before that
export const BREATH = .28;
export async function drop(c, ms = 420, from = pose()) {
  const target = c.to?.(), r = target?.getBoundingClientRect(), there = r?.width > 0, small = there ? Math.min(1, r.width / WIDE, r.height / TALL) : .8, mid = (1 + small) / 2;
  const [X, Y] = there ? [r.left + r.width / 2 - c.left, r.top + r.height / 2 - c.top] : [c.x, innerHeight + TALL - c.top], lean = Math.max(-24, Math.min(24, -34 * (X - c.x) / (Math.hypot(X - c.x, Y - c.y) || 1)));
  // Down like a stone, but to the side softly. Others that lie no lower, as in landscape, it reaches in an arc
  const x = c.x + .35 * lean, y = c.y - 12, arc = Math.max(0, 200 - 1.35 * (Y - y)), up = ms * BREATH, stop = there && along(c, target);
  const fall = Array.from({ length: 13 }, (_, i) => { const t = i / 12, tt = t * t; return [up + (ms - up) * t, at(x + (X - x) * tt * (3 - 2 * t), y + (Y - y) * tt - arc * tt * (1 - t)), 'linear']; });
  try {
    await Promise.all([film(c.move, [0, at(c.x, c.y)], ...fall), film(c.body, [0, from], [up, pose(-lean / 4, 0, 1.03, 1.05)], [.68 * ms, pose(lean, -lean / 3, mid, .87 * mid), 'ease-in'], [ms, pose(0, 0, small)])]);
    [c.x, c.y] = [X, Y]; if (!there) return;
    // It sinks with the one below while it fades: from now on that is the one you see
    bump(target); await Promise.all([run(c.body, [pose(0, 0, small), sunk(small)], 90, 'ease-out'), run(c.move, [{ opacity: 1 }, { opacity: 0 }], 90)]);
  } finally { if (stop) stop(); }
}
export const shine = c => { const s = el('i', 'shine'); c.face.append(s); return run(s, turned('translateX(-130%)', 'translateX(130%)'), 520, 'ease-in-out'); };
// Sparks that fly out of a place: up and away, or in an arc that falls back
export function sparks(c, x, y, many, colors, { far = 58, arc = 0, size = 13, ms = 640 } = {}) {
  for (let i = 0; i < many; i++) {
    const s = el('i', 'spark'), way = arc ? (i / (many - 1) - .5) * 2.2 - Math.PI / 2 : i / many * 2 * Math.PI + .4, d = far * (.65 + .35 * ((i * 7) % 5) / 4), dx = Math.cos(way) * d, dy = Math.sin(way) * d, t = ms * (.8 + .4 * ((i * 3) % 7) / 6);
    s.style.cssText = `left:${x}px;top:${y}px;color:${colors[i % colors.length]};--s:${size * (.7 + .6 * ((i * 5) % 4) / 3)}px`; c.root.append(s);
    run(s, arc ? [{ transform: 'translate(0,0) scale(.3)', opacity: 1, easing: 'ease-out' }, { transform: `translate(${dx * .7}px,${dy}px) scale(1) rotate(120deg)`, opacity: 1, offset: .45, easing: 'ease-in' }, { transform: `translate(${dx * 1.25}px,${arc}px) scale(.5) rotate(260deg)`, opacity: 0 }]
      : [{ transform: 'translate(0,0) scale(.2)', opacity: 1 }, { transform: `translate(${dx * .8}px,${dy * .8}px) scale(1) rotate(60deg)`, opacity: 1, offset: .6 }, { transform: `translate(${dx}px,${dy}px) scale(0) rotate(90deg)`, opacity: 0 }], t, 'ease-out').then(() => s.remove(), () => {});
  }
}
