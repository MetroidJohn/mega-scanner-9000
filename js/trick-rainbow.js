// Rainbow, from $25: like the ball in a pinball machine it hits walls that nobody sees, left, up and right, with sparkles and shine, shows itself once more, and drops.
//
// No element gets a new animation while an earlier one still moves it: Chrome would do both without the graphics chip, picture by picture, and the scanner needs that time.
import { el, run, at, turned, go, appear, drop } from './trickkit.js';
const COLORS = ['#ff4055', '#ff9a26', '#ffe93d', '#43e07a', '#2fc6ff', '#8272ff', '#ff66da'];
const beside = (...a) => run(...a).catch(() => {});        // what goes on next to the steps
// How the card stands: turned, slanted, stretched, and pushed against a wall. Always the same list, so that one goes smoothly into the next. The slant stands for a
// tilt: Chrome draws what is in true 3D (rotateY) at single density, and on a phone that looks pixelated
const stance = (turn = 0, slant = 0, w = 1, h = 1, x = 0, y = 0) => ({ transform: `translate(${x}px,${y}px) rotate(${turn}deg) scale(${w},${h}) skewY(${slant}deg)` });
const put = (c, name, x, y, before = null) => { const e = el('i', name); e.style.cssText = `left:${x}px;top:${y}px`; c.root.insertBefore(e, before); return e; };

// Sparkles in the order of the rainbow, in a fan around `way`. One half of them begins `apart` px to one side of there, the other half to the other. They are removed together
function burst(c, x, y, { way = 0, wide = 2 * Math.PI, apart = 0, many = 10, far = 78, ms = 480, before } = {}) {
  const stars = Array.from({ length: many }, () => put(c, 'rainbow-star', x, y, before));
  Promise.all(stars.map((s, i) => {
    const t = (i + .5) / many - .5, a = way + wide * t, off = Math.sign(t) * apart, d = far * (.6 + .4 * (i * 3 % 5) / 4), lasts = .6 + .4 * (i * 4 % 7) / 6;
    const there = (part, more) => at(Math.cos(a) * d * part - Math.sin(way) * off, Math.sin(a) * d * part + Math.cos(way) * off, more), gone = there(1, 'scale(0) rotate(90deg)');
    s.style.color = COLORS[Math.floor(i / many * 7)]; s.style.setProperty('--s', `${18 + 19 * (i * 5 % 4) / 3}px`);
    return run(s, [{ ...there(0, 'scale(.3)'), easing: 'cubic-bezier(.1,.7,.5,1)' }, { ...there(.85, 'scale(1) rotate(50deg)'), offset: .35 * lasts, easing: 'ease-in' }, { ...gone, offset: lasts }, gone], ms, 'linear');
  })).then(() => stars.forEach(s => s.remove()), () => {});
}

export default async function (c) {
  const wheel = el('i', 'rainbow-wheel'), foil = el('i', 'rainbow-foil'), flash = el('i', 'rainbow-flash'), gleam = ms => beside(foil, turned('translateX(-50%)', 'translateX(50%)'), ms);
  c.move.classList.add('rainbow'); c.body.replaceChildren(el('i', 'rainbow-frame', wheel), c.face); c.face.append(foil, flash);
  const turning = wheel.animate(turned('rotate(0)', 'rotate(1080deg)'), 3300);
  // The walls stand around a middle that has room for them, also when the card lies near an edge of the screen. Into that middle it rises, and from now on all is measured from there
  const { left, top } = c, { style } = c.move; c.left = Math.max(132, Math.min(innerWidth - 132, left)); c.top = Math.max(204, top); style.left = `${c.left}px`; style.top = `${c.top}px`;
  await Promise.all([appear(c), run(c.root, [at(left - c.left, top - c.top), at(0, 0)], 205, 'cubic-bezier(.45,.02,.3,1)', { delay: 55 })]); // it begins to rise after a moment, see appear()
  let now = stance();
  const fly = (x, y, next, ms, easing) => { const was = now; now = next; return Promise.all([go(c, [[x, y]], ms, easing), run(c.body, [was, next], ms, easing)]); };
  await fly(18, -42, stance(9, 4, .95, 1.03), 120, 'ease-out');
  // The trail: its shape in six colors. Whatever sends the card somewhere from here on also sends them, each a little later, and so they are there on the way down too
  const trail = COLORS.slice(0, 6).map((color, i) => { const e = put(c, 'rainbow-trail', c.left, c.top, c.root.firstChild); e.append(el('i')); e.style.color = color; e.style.setProperty('--n', i); return e; });
  for (const e of [c.move, c.body]) {
    const { animate } = e, inner = e === c.body;
    e.animate = (frames, how) => {
      if (inner ? c.move.getAnimations().at(-1).pending : frames[0].transform) trail.forEach((t, i) => (inner ? t.firstChild : t).animate(frames.map(f => ({ ...f, opacity: 1 })), { ...how, delay: 16 * (i + 1), fill: inner ? 'both' : 'backwards' }));
      return animate.call(e, frames, how);
    };
  }
  // Where it touches, on which side of it the wall is, how it gets there, and how it leaves
  for (const [x, y, nx, ny, comes, goes] of [
    [-78, -48, -1, 0, stance(-11, -5, 1.1, .94), stance(13, 3, .95, 1.08)],
    [0, -130, 0, -1, stance(11, 3, .94, 1.12), stance(15, 3, 1, 1.04)],
    [78, -48, 1, 0, stance(11, 5, 1.1, .94), stance(-8, -4)]]) {
    await fly(x, y, comes, 185, 'cubic-bezier(.4,.2,.75,.55)');
    // A glint along the wall, sparkles that spray out at both ends of the card, a flash and a shine over it, and it is squashed
    const px = c.left + x + nx * 44, py = c.top + y + ny * 58, turn = `rotate(${ny * 90}deg)`, glint = put(c, 'rainbow-glint', px, py), flat = stance(0, 0, nx ? .7 : 1.16, nx ? 1.14 : .74, nx * 11, ny * 13);
    beside(glint, [{ transform: `${turn} scale(.5)` }, { transform: `${turn} scale(1)`, offset: .1 }, { transform: `${turn} scale(0,.8)`, offset: .65 }, { transform: `${turn} scale(0)` }], 480, 'linear').then(() => glint.remove());
    burst(c, px, py, { way: Math.atan2(ny, nx), wide: 4.6, apart: nx ? 50 : 36 }); beside(flash, [{ opacity: 1 }, { opacity: 0 }], 170, 'linear'); gleam(290);
    await run(c.body, [comes, { ...flat, offset: .22 }, { ...flat, offset: .42, easing: 'ease-in-out' }, goes], 140, 'linear'); now = goes;
  }
  // Once more in the middle: larger, in a ring of all colors, and tilted from one side to the other like a foil card in the light
  await fly(0, -46, stance(0, -4), 150, 'cubic-bezier(.3,.5,.5,1)');
  const X = c.left, Y = c.top - 46;
  beside(put(c, 'rainbow-ring', X, Y, c.move), [{ transform: 'scale(.3)', opacity: 1 }, { transform: 'scale(.88)', opacity: 1, offset: .6 }, { transform: 'scale(1)', opacity: 0 }], 540, 'cubic-bezier(.2,.7,.5,1)');
  burst(c, X, Y, { many: 12, far: 136, ms: 700, before: c.move }); gleam(560);
  [[45, -60], [-46, 56], [-45, -58]].forEach(([dx, dy], i) => beside(put(c, 'rainbow-star rainbow-white', X + dx, Y + dy), turned('scale(0) rotate(-40deg)', 'scale(1) rotate(0)', 'scale(0) rotate(40deg)'), 280, 'ease-in-out', { delay: 50 + 100 * i }));
  await run(c.body, [[0, now], [.17, stance(0, -6, 1.2, 1.33)], [.45, stance(0, 0, 1.25, 1.25)], [.78, stance(0, 6, 1.12, 1.25)], [1, stance()]].map(([offset, s]) => ({ ...s, offset, easing: 'ease-in-out' })), 580, 'linear');
  await drop(c); turning.cancel();                         // or it would go on, on an element that is gone
}
