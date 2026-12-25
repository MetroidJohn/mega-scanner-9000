// Gold, from $50: a treasure chest drops in, swallows the card, is kicked from inside, swells, and bursts: the card rises out of it, larger than all others, and shines.
//
// tools/chest/render.mjs has made the chest: two pictures with its positions side by side, one of what is in front of the card, one of what is behind it. Each lies behind a window that
// shows one position at a time. That the chest falls, stretches and gets squashed is done here, to the windows.
import { WIDE, TALL, el, run, sparks, bump } from './trickkit.js';
const COLORS = ['#fff3b8', '#ffd24a', '#ffb31f', '#ffffff'], SOFT = 'ease-in-out', OUT = 'ease-out', IN = 'ease-in', RISE = 'cubic-bezier(.4,.15,.3,1)';
// In front: shut, kicked to the left and to the right, ajar, swollen, and the front wall alone. Behind: the treasure, and the lid, 1 to 7, further and further open
const FRONT = { w: 158, h: 158, cols: 3 }, SHUT = 0, LEFT = 1, RIGHT = 2, AJAR = 3, FAT = 4, WALL = 5, BACK = { w: 160, h: 114, cols: 4 }, NONE = -1;
// In ms, to the voice, "DING DONG POOKIE, DING DOOOONG": the chest lands; the card is in it, DONG; it bursts, POOKIE; the card is up, DING; once more, DOOOONG; the light goes back; the end
const LAND = 240, GULP = 390, BANG = 790, HIGH = 1950, AGAIN = 2360, LAST = 2900, END = 3220;
const load = () => Promise.all(['front', 'back'].map(async n => { const i = new Image(); i.src = `img/chest-${n}.webp`; await i.decode(); return i; })).catch(() => null);
const put = (x, y, wide = 1, tall = wide, turn = 0) => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${turn.toFixed(1)}deg) scale(${wide.toFixed(3)},${tall.toFixed(3)})`;
// All is on one clock, so that nothing drifts apart, however busy the phone is. A step: at how many ms, the transform, and if need be the opacity, and the easing until the next.
// The first and the last are held
const track = (e, ...steps) => run(e, [[0, ...steps[0].slice(1)], ...steps, [END, ...steps.at(-1).slice(1)]].map(([ms, transform, ...more]) =>
  Object.assign({ offset: ms / END, transform, easing: 'linear' }, ...more.map(v => typeof v === 'number' ? { opacity: v } : { easing: v }))), END, 'linear').catch(() => {});
// Which position is seen from when on. Not with steps(): Safari would do that on the busy main thread
const show = (picture, { w, h, cols }, steps) => track(picture, ...steps.flatMap(([ms, i], n) => { const t = i < 0 ? put(w, 0) : put(-(i % cols) * w, -Math.floor(i / cols) * h); return [[ms, t], [steps[n + 1]?.[0] ?? END, t]]; }));
// Many little stars in one picture: a cloud of sparks that flies apart, and comes back
const stars = (n, from, color) => `<svg class="gold-dust" viewBox="-170 -170 340 340"><path fill="${color}" d="${[...Array(n)].map((_, i) => { const a = i * 2.4 + from, d = 92 + 70 * ((i * 7 + from) % n) / n, s = 3 + i * 5 % 7 * .8;
  return `M${Math.cos(a) * d} ${Math.sin(a) * d - s}q0 ${s} ${s} ${s}q${-s} 0 ${-s} ${s}q0 ${-s} ${-s} ${-s}q${s} 0 ${s} ${-s}z`; }).join('')}"/></svg>`;

export default async function (c) {
  // In the middle, and as large as there is room above the others. On a phone held sideways these are at the top, and not in the way
  const low = c.room.floor, k = Math.min(1, low / 400), x = c.room.x - 4 * k, y = Math.min(innerHeight / 2 + 130 * k, low - 6 * k), gx = x - c.left, gy = y - c.top;
  const scene = html => { const e = el('div', 'gold-scene'); e.style.cssText = `left:${x}px;top:${y}px;transform:scale(${k})`; e.innerHTML = html; return e; }, dim = el('i', 'gold-dim');
  c.root.prepend(dim); c.move.classList.add('gold-card'); c.body.style.opacity = 0;
  const pics = await Promise.race([load(), run(dim, [{ opacity: 0 }, { opacity: 1 }], 300).then(() => null)]); c.body.style.opacity = '';   // without them, there is only light in place of the chest
  const back = scene(`<div class="gold-glory"><i class="gold-rays"><b></b></i><i class="gold-rays"><b></b></i></div><i class="gold-ring"></i>${stars(20, 1, '#ffe58c')}<i class="gold-ground"></i><div class="gold-chest">${pics ? '<i class="gold-heap"></i><div class="gold-view gold-lid"></div><i class="gold-beam"></i>' : ''}</div>`);
  const front = scene(`<div class="gold-chest">${pics ? '<div class="gold-view"></div>' : ''}</div><i class="gold-leak"></i>${stars(14, 2, '#ffffff')}<i class="gold-flash"></i>`), both = [back, front], $ = n => back.querySelector(`.gold-${n}`) || front.querySelector(`.gold-${n}`);
  dim.after(back); c.root.append(front); run(dim, [{ opacity: 1 }, { opacity: 0 }], END - LAST, IN, { delay: LAST, fill: 'forwards' }).catch(() => {});
  // Three kicks from inside, harder and harder: when, which, and to which side
  const kicks = f => [445, 530, 612].flatMap((t, i) => f(t, i, i % 2 ? 1 : -1)), up = (size, turn) => put(0, -205, size, size, turn), mouth = size => put(0, -46, size);
  if (pics) {
    front.querySelector('.gold-view').append(pics[0]); $('lid').append(pics[1]); const from = (ms, step, ...l) => l.map((i, n) => [ms + n * step, i]);
    show(pics[0], FRONT, [[0, RIGHT], [120, AJAR], [LAND, SHUT], [LAND + 50, WALL], [GULP, SHUT], ...kicks((t, i, side) => [[t, side < 0 ? LEFT : RIGHT], [t + 57, SHUT]]), [690, FAT], [BANG, WALL], [LAST + 128, SHUT]]);
    show(pics[1], BACK, [[0, NONE], ...from(LAND + 50, 25, 1, 2, 2, 1, NONE), ...from(BANG, 25, 1, 2, 3, 5, 7, 7, 7, 6, 6, 5, 4, 4, 4, 5), ...from(AGAIN + 10, 28, 3, 3, 4, 6, 7, 7, 6, 5), ...from(LAST + 60, 17, 4, 3, 2, 1, NONE)]);
    track($('heap'), ...[[LAND + 50, 1], [GULP, 0], [BANG, 1], [LAST + 128, 0]].flatMap(([ms, seen]) => [[ms - 1, 'none', 1 - seen], [ms, 'none', seen]]));
    track($('ground'), [0, put(0, 0, .3), 0, IN], [LAND, put(0, 0), 1], [LAST + 150, put(0, 0), 1, IN], [END - 50, put(0, 0, .3), 0]);
    track($('beam'), [BANG, put(0, 0, .3, 0), 1, OUT], [BANG + 140, put(0, 0, 1.2, 1.3), 1, SOFT], [BANG + 300, put(0, 0), 1, SOFT], [HIGH, put(0, 0, 1, 1.1), .9, SOFT], [LAST, put(0, 0), .9, IN], [LAST + 130, put(0, 0, .4, .6), 0]);
    // It falls, is squashed, opens its mouth and gulps; is lifted by each kick and falls back; swells and trembles; bursts, and bounces until it stands still. In the end it is drawn into the card
    for (const e of both) track(e.querySelector('.gold-chest'), [0, put(0, -y / k - 50, .9, 1.12, -9), 'cubic-bezier(.5,0,1,.6)'], [LAND, put(0, 0, .9, 1.14)], [LAND + 35, put(0, 0, 1.26, .66), OUT], [LAND + 95, put(0, -12, .93, 1.12), IN], [GULP, put(0, 0, 1.18, .78), OUT], [GULP + 45, put(0, 0)],
      ...kicks((t, i, side) => [[t, put(0, 0), OUT], [t + 26, put(side * (7 + i), -9 - 5.5 * i, 1.03 + .035 * i, 1.03 + .035 * i, side * (5 + i)), IN], [t + 60, put(0, 0, 1.06 + .04 * i, .92 - .05 * i)]]), [690, put(0, 0, 1.09)],
      ...[-1, 1, -1, 1, -1].map((side, i) => [706 + i * 17, put(side * 3, -side, 1.14 + i * .045, 1.14 + i * .045, side * 1.6)]), [BANG - 1, put(0, 0, 1.3, 1.2)], [BANG, put(0, 0, 1.2, .84), OUT], [BANG + 65, put(0, -16, .84, 1.28), SOFT], [BANG + 165, put(0, 0, 1.14, .84), SOFT],
      [BANG + 265, put(0, -4, .96, 1.07), SOFT], [BANG + 380, put(0, 0), SOFT], [BANG + 800, put(0, 0, 1.025, .975), SOFT], [BANG + 1200, put(0, 0, .99, 1.015), SOFT], [AGAIN + 15, put(0, 0, 1.16, .8), OUT], [AGAIN + 105, put(0, -14, .9, 1.15), IN], [AGAIN + 200, put(0, 0, 1.1, .88), SOFT],
      [AGAIN + 290, put(0, 0, .97, 1.04), SOFT], [AGAIN + 380, put(0, 0)], [LAST + 60, put(0, 0), OUT], [LAST + 135, put(0, 0, 1.18, .78), SOFT], [LAST + 190, put(0, -20, .9, 1.14), IN], [END - 30, put(0, -120, 0)]);
  }
  // The light: first out of the gap, more with every kick, but never dark in between, or it would flicker; then out of the open chest, and around the card
  track($('leak'), [GULP, put(0, 0, .5, .3), 0], ...kicks((t, i) => [[t, put(0, 0, .6 + .1 * i, .4 + .1 * i), .3 + .12 * i, OUT], [t + 26, put(0, 0, .9 + .1 * i, .8 + .15 * i), .7 + .15 * i, IN], [t + 60, put(0, 0, .7 + .1 * i, .5 + .1 * i), .45 + .04 * i]]), [BANG - 40, put(0, 0, 1.1, .7), .5, IN], [BANG - 1, put(0, 0, 1.3), 1, OUT], [BANG + 60, put(0, 0, 2), 0]);
  track($('glory'), [GULP, mouth(0)], ...kicks((t, i) => [[t, mouth(.15 + .19 * i), OUT], [t + 30, mouth(.4 + .15 * i)]]), [690, mouth(.66), IN], [BANG - 2, mouth(.9), OUT], [BANG + 80, put(0, -60, 1.25), SOFT], [BANG + 260, put(0, -85), 'cubic-bezier(.3,.1,.3,1)'],
    [HIGH, up(1)], [AGAIN, up(1), OUT], [AGAIN + 110, up(1.18), SOFT], [LAST - 60, up(1.02), SOFT], [LAST + 60, up(1.1), IN], [END - 50, up(0)]);
  back.querySelectorAll('.gold-rays').forEach((e, i) => track(e, [0, 'rotate(0)'], [LAST, `rotate(${i ? -60 : 85}deg)`, IN], [END, `rotate(${i ? -170 : 210}deg)`]));
  track($('flash'), [BANG - 1, put(0, 0, .4), 0], [BANG, put(0, 0, .4), 1, OUT], [BANG + 55, put(0, 0), 1], [BANG + 80, put(0, 0, 1.05), 1, OUT], [BANG + 230, put(0, 0, 1.2), 0]);
  track($('ring'), [BANG, put(0, 0, .1), 0], [BANG + 10, put(0, 0, .12), 1, OUT], [BANG + 420, put(0, 0), 0], [AGAIN - 1, up(.4), 0], [AGAIN, up(.4), .9, OUT], [AGAIN + 460, up(1), 0], [LAST + 60, up(1), 0, IN], [END - 70, up(.2), .9], [END - 40, up(.1), 0]);
  both.forEach((e, i) => track(e.querySelector('.gold-dust'), [BANG, put(0, -50, .05), 0], [BANG + 10, put(0, -50, .08), 1, 'cubic-bezier(.1,.7,.4,1)'], [BANG + 460 + i * 160, put(0, -95, 1 + .2 * i, 1 + .2 * i, 10 - 24 * i), 1, IN], [BANG + 1000 + i * 100, put(0, -45, 1.05 + .25 * i, 1.05 + .25 * i, 16 - 36 * i), 0],
    [i ? AGAIN : HIGH, up(.7, 30), 0, OUT], [HIGH + 260 + i * 400, up(.95, 40), 1, SOFT], [LAST - 140 + i * 100, up(1.12, 58), .2, SOFT], [LAST + 60, up(1.1, 62), 1, IN], [END - 50, up(.1, 130 - 30 * i), 1], [END - 49, up(.1), 0]));
  track(c.root, [LAND, put(0, 0)], [LAND + 30, put(0, 5)], [LAND + 65, put(0, -3)], [LAND + 100, put(0, 0)], [BANG, put(0, 0)], ...[7, -6, 5, -3.5, 2, -1, 0].map((d, i) => [BANG + 25 + i * 38, put(d * .6, d)]));
  // The card: up from where it lies, over into the chest, and out of it again
  const S = 1.72 * k, tiny = pics ? .4 * k : 0, place = v => put(gx, gy + v * k), look = (size, turn = 0, lean = 360) => `scale(${size.toFixed(3)}) rotateY(${turn}deg) rotate(${lean}deg)`, top = Math.max(TALL * .5 - c.top + 10, Math.min(-50, gy - 220 * k));
  track(c.move, [0, put(0, 0)], ...[...Array(11)].map((_, i) => { const t = i / 10, a = 3 * (1 - t) ** 2 * t, b = 3 * (1 - t) * t * t; return [40 + t * (GULP - 50), put(gx * (.3 * a + b + t ** 3), top * (a + 1.1 * b) + (gy - 12 * k) * t ** 3)]; }), [BANG + 80, place(-6), RISE], [HIGH, place(-205), SOFT], [HIGH + 480, place(-198), SOFT], [LAST, place(-205)]);
  track(c.body, [0, look(0, 0, 0), OUT], [100, look(1.05, 0, -6), SOFT], [GULP - 100, look(.8, 0, 160), SOFT], [GULP, look(tiny)], [GULP + 1, look(0)], [BANG + 60, look(0, -540)], [BANG + 80, look(tiny, -540), RISE], [HIGH + 40, look(S), SOFT],
    [AGAIN, look(S, -16, 359), OUT], [AGAIN + 110, look(S * 1.13), SOFT], [AGAIN + 430, look(S, 18, 361), SOFT], [LAST, look(S), IN], [END - 60, look(S * .86), OUT], [END, look(S * 1.08)]);
  // Coins, gems and sparks fly up and out, and fall; some once more at DOOOONG
  for (let i = 0; i < 20; i++) {
    const loot = pics && i % 2 === 0, e = el('i', loot ? 'gold-loot' : 'spark'), r = v => i * v % 20 / 20, spin = (i % 4 > 1 ? 1 : -1) * (300 + 300 * r(13)), size = 1 + .12 * (i % 3), side = (i >> 1) % 2 ? 1 : -1;
    const flight = (from, x, vx, vy, ms) => [...Array(12)].map((_, j) => { const t = j / 11 * ms / 1000, s = j % 11 ? loot ? size : j % 2 ? 1 : .5 : 0; return [from + t * 1000, put(x + vx * t, -48 - vy * t + 825 * t * t, s, s, spin * t), j < 9 ? 1 : (11 - j) / 3]; });
    e.style.cssText = loot ? `background-position-x:${i / 2 % 6 * -24}px` : `--s:${14 + 9 * r(3)}px;color:${COLORS[(i >> 1) % 4]}`; $('flash').before(e);
    track(e, ...flight(BANG + 5 + 190 * r(3), 80 * r(7) - 40, 520 * r(7) - 260, 560 + 400 * r(5), 950 + 330 * r(9)), ...(i < 12 ? flight(AGAIN + 40 + 90 * r(3), side * (10 + 30 * r(7)), side * (130 + 390 * r(7)), 380 + 330 * r(9), 720) : []));
  }
  const shine = el('i', 'shine'), flare = el('i', 'gold-flare'), left = 'translateX(-130%)', right = 'translateX(130%)'; c.face.append(shine, flare);
  track(shine, [HIGH - 60, left, SOFT], [HIGH + 360, right], [AGAIN + 60, left, SOFT], [AGAIN + 520, right]);
  await run(flare, [{ opacity: 0 }, { opacity: 0, offset: (LAST + 60) / END, easing: IN }, { opacity: 1, offset: (END - 50) / END }, { opacity: .9 }], END, 'linear');
  // Down to the others, like drop() of the kit, but from this size, and still glowing
  const target = c.to?.(), q = target?.getBoundingClientRect(), small = q?.width ? Math.min(1, q.width / WIDE, q.height / TALL) : .7, tx = q?.width ? q.left + q.width / 2 - c.left : gx, ty = q?.width ? q.top + q.height / 2 - c.top : innerHeight - c.top + TALL;
  run(flare, [{ opacity: .9 }, { opacity: 0 }], 260).catch(() => {});
  await Promise.all([run(c.move, [{ transform: place(-205) }, { transform: put(tx, ty) }], 410, 'cubic-bezier(.5,-.35,.85,.6)'), run(c.body, [{ transform: look(S * 1.08) }, { transform: look(small) }], 410, IN)]);
  if (q?.width) { bump(target); sparks(c, c.left + tx, c.top + ty, 8, COLORS, { far: 64, size: 17, ms: 320 }); }
  await run(c.move, [{ opacity: 1 }, { opacity: 0, offset: .3 }, { opacity: 0 }], 280);
}
