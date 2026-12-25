// Blue, from $1: a long, dreamy float, then one real hop, as if it said hello, and down to the others.
import { TALL, el, run, at, peel, upright, drop, LIES, LIFT } from './trickkit.js';

// Its moments, in ms: it finds a floor under its feet, leaps, is at the top, lands, and leaves. The voice says "Well hello." until 870, so the hop comes right after it.
const STAND = 1060, LEAP = 1210, TOP = 1435, LAND = 1650, LEAVE = 1860;
const WAY = 66, REST = -22;                          // how far it floats from left to right, and where the floor is: so high above where the card lay
const SOFT = 'cubic-bezier(.37,0,.63,1)', UP = 'cubic-bezier(.22,.7,.42,1)', DOWN = 'cubic-bezier(.58,0,.82,.35)', SNAP = 'cubic-bezier(.2,.8,.4,1)';
// All that one element does, in one piece, so that nothing stops in between. Each step: when, in ms, the numbers for look(), and how it goes on from there
const film = (e, look, ...steps) => { const all = steps.at(-1)[0]; return run(e, steps.map(([ms, ...v]) => ({ offset: ms / all, easing: isNaN(v.at(-1)) ? v.pop() : SOFT, ...look(...v) })), all, 'linear'); };

export default async function (c) {
  // All cards float to the right, or the nine of a page would run into each other. The further right one lay, the further left it begins, so none leaves the screen.
  // x: the floor again, high: the top of the hop, as high as fits
  const left = -4 - WAY * c.left / innerWidth, x = left + WAY - 8, high = REST - Math.min(96, c.top + REST - TALL / 2 - 10);
  const [shade, ...puffs] = ['shade', 'puff', 'puff'].map(n => el('i', `blue-${n}`));
  for (const e of [shade, ...puffs]) { e.style.left = `${c.left + x}px`; e.style.top = `${c.top + REST + TALL / 2 + 3}px`; }
  c.move.classList.add('blue'); c.root.prepend(shade); c.root.append(...puffs); const { x: x0, y: y0, steps } = peel(c, 350);
  // Its shape, the shadow and the dust, which go on while it leaves
  Promise.all([
    film(c.face, (wide, tall) => ({ transform: `scale(${wide},${tall})` }), [0, 1, 1],
      [STAND - 20, 1, 1, SNAP], [LEAP - 50, 1.2, .7], [LEAP - 13, 1.22, .67, SNAP],                       // gathers itself
      [LEAP + 49, .85, 1.22], [TOP - 40, 1, 1], [TOP + 90, 1, 1], [LAND, .88, 1.15, SNAP],                 // stretches while its feet still stand, and flies
      [LAND + 55, 1.27, .63], [LAND + 140, .95, 1.08], [LEAVE, 1.06, .92, SNAP], [LEAVE + 60, .96, 1.05], [LEAVE + 160, 1, 1]),   // lands, swings out, and pushes off
    film(shade, (x, size, opacity) => ({ opacity, transform: `translateX(${x}px) scale(${size})` }), [0, -25, .3, 0], [540, -25, .4, 0], [850, 8, .75, .5],
      [STAND, 0, .95, .9], [LEAP - 13, 0, 1.2, 1, UP], [TOP, 0, .7, .75, DOWN], [LAND, 0, 1, 1, SNAP],
      [LAND + 55, 0, 1.25, 1], [LAND + 140, 0, 1, .9], [LEAVE, 0, 1.05, .9], [LEAVE + 130, 0, .7, 0]),
    ...puffs.map((p, i) => film(p, (x, y, size, roll, opacity) => ({ opacity, transform: `scaleX(${i ? -1 : 1}) translate(${x}px,${y}px) rotate(${roll}deg) scale(${size})` }),
      [0, 38, 0, .3, -30, 0], [LAND, 38, 0, .3, -30, 0], [LAND + 9, 42, 0, .4, -30, 1, SNAP], [LAND + 130, 60, -4, 1, 0, 1], [LEAVE + 30, 68, -10, .6, 25, 0]))
  ]).catch(() => {});
  await Promise.all([
    film(c.move, at, [0, x0, y0], [LIES, x0, y0, LIFT], [230, left, -56], [850, x + 8, -46], [STAND, x, REST], [LEAP, x, REST, UP], [TOP, x, high, DOWN], [LAND, x, REST], [LEAVE, x, REST]),
    // Leans around its feet. Slanted instead of turned in 3D, because Chrome draws that at single density: a blur on a phone
    film(c.body, (y, lean, slant, size, opacity = 1, wide = size * (1 - Math.abs(slant) / 80), high = size, lay = 0) => ({ opacity, transform: `translateY(${y + 50}px) rotate(${lean}deg) translateY(-50px) ${upright(lay)} skewY(${slant}deg) scale(${wide},${high})` }),
      ...steps.map(([ms, [slant, ...how], easing]) => [ms, 0, 0, slant, 1, ms ? 1 : 0, ...how, easing]),                   // lies on its card, and straightens on the way up
      [350, -9, 9, -4, 1.05], [610, 11, 0, 0, 1.12], [890, -3, -11, 4, 1.06],         // like a cradle, lower in the middle, and closest to you there
      [STAND + 10, 0, 2, 0, 1], [LEAP - 15, 0, -5, 0, 1], [TOP - 128, 0, 11, 0, 1.03], [TOP - 20, 0, -11, 0, 1.05], [TOP + 86, 0, 9, 0, 1.04], [LAND, 0, 0, 0, 1], [LEAVE, 0, 0, 0, 1])   // waves up there
  ]);
  [c.x, c.y] = [x, REST]; await drop(c, 350);
}
