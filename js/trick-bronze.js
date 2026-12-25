// Bronze, from $5: the card is set into a plate of bronze, which winds up, whips round twice like a coin on its edge, stops with a glint, and drops.
import { el, run, at, turned, appear, drop } from './trickkit.js';

// Its back: a frame, a sunken field, and a star of ten facets, all lit from the upper left
const RELIEF = '<svg viewBox="0 0 76 104"><path d="M0 0h76l-6 6H6v92l-6 6zM65 93H11l3-3h48V14l3-3z" fill="#ffe9cc" opacity=".6"/><path d="M76 104H0l6-6h64V6l6-6zM11 11h54l-3 3H14v76l-3 3z" fill="#2c1405" opacity=".57"/>'
  + '<path d="M38 26l6.500 18.500L62 45.500 48.500 57.500 53 77 38 66.500 23 77l4.500-19.500L14 45.500l17.500-1z" fill="#8a5226"/><path d="M38 54V26l-6.500 18.500zM38 54l24-8.500-17.500-1zM38 54L14 45.500l17.500-1zM38 54L23 77l4.500-19.500z" fill="#ffeacb"/><path d="M38 54l24-8.500-13.500 12zM38 54v12.500L23 77z" fill="#5b3013"/><path d="M38 54V26l6.500 18.500z" fill="#c98a54"/></svg>';

// How far it has turned after t ms, in degrees: a little back, then two turns that begin fast and run out, a bit too far, and to rest
const WIND = 260, TURN = 1000, REST = 260, ALL = WIND + TURN + REST, RISE = 260, EARLY = 170; // RISE: how long appear() takes. After EARLY ms of it, the winding up begins.
function angle(t) {
  if (t < WIND) return -17 * (1 - Math.cos(Math.PI * Math.min(1, t / WIND * 1.2)));
  const s = (t - WIND) / TURN, r = (t - WIND - TURN) / REST;
  return s < 1 ? 770 * s ** 1.5 * (2.5 - 1.5 * s) - 34 : 720 + 16 * Math.cos(1.5 * Math.PI * r) * (1 - r);
}
const within = (v, a, b) => Math.max(a, Math.min(b, v)), STEPS = 60;
// Everything that follows the angle goes in the same small steps. up: from 0 to 1 and back to 0 during the two turns
const follow = (e, look) => run(e, Array.from({ length: STEPS + 1 }, (_, i) => { const t = i / STEPS * ALL; return { transform: look(angle(t), Math.sin(Math.PI * within((t - WIND) / TURN, 0, 1))) }; }), ALL, 'linear', { delay: EARLY });

export default async function (c) {
  const back = c.body.querySelector('.back'), lights = [el('i', 'bronze-light'), el('i', 'bronze-light')], shadow = el('i', 'bronze-shadow'), star = el('i', 'spark bronze-star');
  back.innerHTML = RELIEF; back.append(lights[1]); c.face.append(lights[0]); c.move.classList.add('bronze');
  const plate = el('div', 'bronze-plate', el('i', 'bronze-core'), el('i', 'bronze-side'), el('i', 'bronze-side bronze-right'), back, c.face); c.body.replaceChildren(shadow, el('div', 'bronze-view', plate), star);
  // Down and back to gather way, up with the first turn, and down again with the second
  const hop = (y, lean, wide, high, offset, easing) => ({ ...at(0, c.y + y, `rotate(${lean}deg) scale(${wide},${high})`), offset, easing });
  const leap = () => run(c.move, [hop(0, 0, 1, 1, 0, 'ease-in-out'), hop(9, -5, 1.05, .94, .13, 'cubic-bezier(.2,.7,.4,1)'), hop(-34, 2, 1.18, 1.18, .4, 'ease-in-out'), hop(3, -2, 1.03, .97, .82, 'ease-in-out'), hop(0, 0, 1, 1, 1)], EARLY + ALL - RISE, 'linear');
  // Sparks fly off both sides while it is fastest, lose their speed, and fall
  const spark = i => {
    const s = el('i', 'bronze-spark'), side = i % 2 ? 1 : -1, dx = 40 + i * 37 % 56, dy = -64 + i * 29 % 80; s.style.cssText = `left:${c.left + side * 34}px;top:${c.top + c.y - 60 + i * 31 % 68}px`; c.root.append(s);
    return run(s, [0, .12, .3, .5, .75, 1].map(u => { const v = 1 - u, far = 1 - v * v; return { offset: u, opacity: u && v ? 1 : 0, transform: `translate(${(side * dx * far).toFixed(1)}px,${(dy * far + 54 * u * u).toFixed(1)}px) scaleX(${side}) rotate(${Math.atan2(dy * v + 54 * u, dx * v).toFixed(2)}rad) scaleX(${(.3 + 1.1 * v).toFixed(2)})` }; }), 440, 'linear', { delay: EARLY + WIND - RISE + 70 + i * 34 });
  };
  await Promise.all([
    appear(c).then(() => Promise.all([leap(), ...Array.from({ length: 10 }, (_, i) => spark(i))])),
    follow(plate, (a, up) => `rotateX(${(-11 * up).toFixed(1)}deg) rotateY(${a.toFixed(1)}deg)`),
    follow(shadow, (a, up) => `translateY(${(6 + 12 * up).toFixed(1)}px) scaleX(${(.12 + .88 * Math.abs(Math.cos(a * Math.PI / 180))).toFixed(3)})`),
    // The light stays where it is, so it runs across each side as that comes round, and the last time it ends in a twinkle
    ...lights.map((l, k) => follow(l, a => `translateX(${(-152 * (1 + within(((a - k * 180 + 900) % 360 - 180) / 60, -1, 1))).toFixed(1)}px)`)),
    run(star, [{ transform: 'scale(0) rotate(-45deg)', easing: 'ease-out' }, { transform: 'scale(1) rotate(0deg)', offset: .35, easing: 'ease-in' }, { transform: 'scale(0) rotate(50deg)' }], 400, 'linear', { delay: EARLY + WIND + TURN * .86 }),
  ]);
  // It falls head first, as heavy things do
  await Promise.all([drop(c), run(plate, turned('rotateX(0deg)', 'rotateX(8deg)', 'rotateX(-32deg)', 'rotateX(0deg)'), 420, 'ease-in-out')]);
}
