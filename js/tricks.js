// A little show for every card that is scanned: a tiny copy of it rises from where it lies, does what its value deserves, and joins the others.
//
//   start(toast, settings)           puts the button for it into the camera view, next to the one for the sound. Once, when the app starts
//   on()                             whether it is switched on
//   play(level, picture, from, to, brief)   level: 0 to 6, see levelOf in signal.js. picture: a canvas or an image of the card, which is taken over. from: how it lies on the
//                                    screen, or null: [x, y, turn, size, tall, slant], its middle, and if it is known, how it lies there, as c has it, see trickkit.js.
//                                    to(): the element that stands for the others, or null: then it drops out of the screen.
//                                    brief: only the short one, in the color of its level
//   clear()                          ends all that is going on
//
//   red      floats for a moment and drops
//   blue     floats longer, hops, and drops
//   bronze   spins twice and drops
//   silver   dances, folds into a paper plane and flies down
//   rainbow  bounces left, up and right with sparkles and shine, and drops
//   gold     a chest bursts open, and it comes out shining
//
// Each is in a file of its own, trick-red.js to trick-gold.js, made of what trickkit.js has. Several cards may be on their way at the same time, but of the three long shows
// only one. One more may wait for it, and the rest are brief: nobody has to watch what was long ago.
import { el, WIDE, TALL } from './trickkit.js';
import red from './trick-red.js';
import blue from './trick-blue.js';
import bronze from './trick-bronze.js';
import silver from './trick-silver.js';
import rainbow from './trick-rainbow.js';
import gold from './trick-gold.js';
const SHOWS = [null, red, blue, bronze, silver, rainbow, gold], $ = id => document.getElementById(id);
const MOST = 14, LONG = 2;                           // how many copies at a time, and how many of the long shows may be playing or waiting
let active = true, stage = null, busy = 0, waiting = 0, turn = Promise.resolve();

// ---------- one card ----------
export const on = () => active;
export function play(level, picture, from, to, brief = false) {
  if (!active || !stage || document.hidden || busy >= MOST) return;
  const show = async (way = level || 1) => {
    if (!active || document.hidden) return;
    // The others end the room for it, if they are below. With the phone on its side they are not
    const others = to?.()?.getBoundingClientRect().top || 0, floor = others > innerHeight / 2 ? others : innerHeight, [x, y, turned = 0, size = .7, tall, slant] = from || [innerWidth / 2, innerHeight * .5];
    // The price shows at the bottom at the same time (signal.js), and is about 88 px high
    const sign = document.querySelector('.pop')?.getBoundingClientRect(), room = { x: sign ? sign.left + sign.width / 2 : innerWidth / 2, floor: Math.min(floor - 40, sign ? sign.bottom - 88 : innerHeight) };
    // Within the picture, with room around it
    const left = Math.max(WIDE * .8, Math.min(innerWidth - WIDE * .8, x)), top = Math.max(TALL + 60, Math.min(Math.max(TALL + 60, floor - TALL * .7), y));
    const face = el('div', 'face', picture), body = el('div', 'body', face, el('i', 'back')), move = el('div', `copy c${level || 1}`, body), root = el('div', 'act', move), c = { root, move, body, face, left, top, turn: turned, size, tall, slant, to, floor, room, x: x - left, y: y - top };
    move.style.left = `${left}px`; move.style.top = `${top}px`; stage.append(root); busy++;
    try { await SHOWS[way](c); } catch { /* cleared */ } finally { root.remove(); busy--; }
  };
  if (level < 4 || brief || waiting >= LONG) return void show(brief || level > 3 ? 1 : undefined);
  waiting++; turn = turn.then(() => show()).finally(() => { waiting--; });
}
export function clear() { for (const a of stage?.getAnimations({ subtree: true }) || []) a.cancel(); stage?.replaceChildren(); }

// ---------- the button ----------
const ICON = '<rect x="5" y="7" width="9" height="13" rx="1.500" transform="rotate(-10 9 14)"/>';
function draw() { const b = $('showBtn'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON}${active ? '<path d="M18 3v5M15.500 5.500h5M19.500 12v3M18 13.500h3"/>' : '<path d="M3.500 3.500l17 17"/>'}</svg>`; b.ariaLabel = `Card animations: ${active ? 'on' : 'off'}`; b.ariaPressed = String(active); }
export function start(toast, settings) {
  const kept = settings.get('show'), b = Object.assign(document.createElement('button'), { id: 'showBtn', className: 'sound' });
  active = kept ? kept === 'on' : !matchMedia('(prefers-reduced-motion:reduce)').matches;   // who wants no motion on the phone gets none, unless it is switched on here
  stage = el('div', 'stage'); stage.setAttribute('aria-hidden', 'true'); $('scan').append(stage); $('cam').append(b); draw();
  b.onclick = () => { active = !active; if (!active) clear(); draw(); toast(b.ariaLabel); try { settings.set('show', active ? 'on' : 'off'); } catch { /* storage full: until the app is closed */ } };
}
