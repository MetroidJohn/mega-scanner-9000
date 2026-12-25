// Red, below $1: like a bit of paper it is lifted by a draught, hangs in the air for a moment, and drops to the others.
import { el, at, film, pose, peel, drop, LIES, LIFT, BREATH } from './trickkit.js';

const DOWN = 420;                                    // how long the drop takes, in ms
let nth = 0;
export default async function (c) {
  // It swings to the side of the others and back, and then lets go. Of several that come at once, each hangs a little longer or shorter, spread evenly by the golden ratio, so that
  // they fall one after the other like drops of rain
  const r = c.to?.()?.getBoundingClientRect(), side = r?.width && r.left + r.width / 2 > c.left ? -1 : 1, ms = 600 + 200 * ((nth++ * .618 + .5) % 1), shade = el('i', 'red-shade');
  const lean = (turn, slant, wide, high) => pose(turn * side, slant * side, wide, high), last = lean(-4, -4, .98, 1), below = (x, y, size, opacity, turn = 0) => ({ ...at(x, y, `rotate(${turn}deg) scale(${size})`), opacity });
  const { x, y, move, body } = peel(c, 330), under = below(c.x - x, c.y - y, c.size, 0, c.turn);
  // The shadow stays on the table, and that shows how high the card is
  c.move.classList.add('red'); c.move.prepend(shade); c.body.querySelector('.back')?.remove();
  await Promise.all([
    film(c.move, ...move, [260, at(-5 * side, -54)], [ms, at(5 * side, -46)]),
    film(c.body, ...body, [330, lean(5, 5, .97, 1.02)], [ms, last]),
    film(shade, [0, under], [LIES, under, LIFT], [330, below(10, 40, .95, .75)], [ms, below(8, 32, .95, .85)])]);
  [c.x, c.y] = [5 * side, -46];
  await Promise.all([drop(c, DOWN, last), film(shade, [0, below(8, 32, .95, .85)], [DOWN * BREATH, below(11, 44, .93, .7), 'ease-in'], [DOWN, below(0, 0, .75, .5)])]);
}
