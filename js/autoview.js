// What the auto scanner shows on the camera's picture: an outline around every card it sees, green once the card is captured and orange while it
// cannot tell which one it is. Below, the captured cards in a row, the newest first, and how many there are. It only draws; app.js says what.
//
//   const v = autoView(view)        view() says what of the camera's picture is on the screen (see camera.js)
//   v.see(cards, label)             the cards in the picture now, as auto.js gives them: [{ key, corners, state, name }]. label(key, name): what to
//                                   write on a captured one, as [its name, its price, the level of that, see signal.js]
//   v.move(m)                       how the picture has moved since: nine numbers, see `drift` of auto.js; null: not at all
//   v.add(key, photo, sure, open)   the photo of a card that was captured, or that stays orange. With the same key, it takes the place of the first
//   v.drop(key)                     takes it out of the row again
//   v.place(key)                    where a card is now, for tricks.js: { on, picture }: how its outline lies on the screen, see `lie`, and its picture in the row. null if it has none
//   v.say(text)                     a line at the top. Nothing: none
//   v.close()                       takes everything away
import { through } from './auto.js';
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const svg = (tag, props = {}) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) e.setAttribute(k, props[k]); return e; };
const MOST = 60; // pictures in the row

// Where a point of the camera's picture is on the screen.
export const onScreen = ({ x, y, k }, [px, py]) => [(px - x) / k, (py - y) / k];
// The same for a move of the picture, as CSS has it. The outlines are moved as a whole, which costs the phone next to nothing.
export function moveOnScreen({ x, y, k }, [a, b, c, d, e, f, g, h, i]) {
  // To the picture's pixels (p = k s + (x, y)), the move, and back
  const A = a * k, B = b * k, C = a * x + b * y + c, D = d * k, E = e * k, F = d * x + e * y + f, G = g * k, H = h * k, I = g * x + h * y + i, m = [(A - x * G) / k, (B - x * H) / k, (C - x * I) / k, (D - y * G) / k, (E - y * H) / k, (F - y * I) / k, G, H, I];
  return m.map(v => v / I);
}
const css = ([a, b, c, d, e, f, g, h, i]) => `matrix3d(${[a, d, 0, g, b, e, 0, h, 0, 0, 1, 0, c, f, 0, i].map(v => +v.toFixed(9)).join()})`;
// The middle of a card, how far it is turned from upright, in degrees, its width, its height, and how far its upper edge is turned from where it would be square to the sides, because
// the camera sees most cards at a slant. on: its corners from its own top left
export function lie(on) {
  const [a, b, c, d] = on, along = (p, q, r, s) => [0, 1].map(n => (q[n] - p[n] + r[n] - s[n]) / 2), [x, y] = along(a, b, c, d), [u, v] = along(a, d, c, b), turn = Math.atan2(y, x) * 180 / Math.PI;
  return [...[0, 1].map(n => (a[n] + b[n] + c[n] + d[n]) / 4), turn, Math.hypot(x, y), Math.hypot(u, v), (turn - Math.atan2(-u, v) * 180 / Math.PI + 540) % 360 - 180];
}
// A tag lies across the middle of the card, and is as wide as the card is there at least, however it is turned.
export function tagPlace(corners) {
  const [x, y] = [0, 1].map(n => corners.reduce((t, p) => t + p[n], 0) / 4), side = i => Math.hypot(corners[i][0] - corners[(i + 1) % 4][0], corners[i][1] - corners[(i + 1) % 4][1]);
  return { x, y, width: Math.min(side(0) + side(2), side(1) + side(3)) / 2 };
}

export function autoView(view) {
  const marks = el('div', { className: 'marks', ariaHidden: 'true' }), moving = el('div'), lines = svg('svg'), hint = el('p', { className: 'hint', hidden: true, role: 'status' });
  const row = el('div', { className: 'strip caught', hidden: true, ariaLabel: 'Captured cards' }), number = el('b', { textContent: '0' }), tally = el('p', { className: 'tally' }, number, 'captured');
  const cards = new Map(), pictures = new Map();
  moving.style.cssText = 'position:absolute;inset:0;transform-origin:0 0;will-change:transform'; lines.style.overflow = 'visible'; moving.append(lines); marks.append(moving); document.getElementById('cam').append(marks, hint); document.querySelector('.controls').append(tally); document.getElementById('scan').append(row);
  const count = () => { number.textContent = [...pictures.values()].filter(p => p.sure).length + gone; };
  let gone = 0; // captured ones that are not in the row any more, because it is long enough
  let moved = null; // how the picture has moved since the outlines were drawn

  return {
    see(list, label = (key, name) => [name]) {
      const part = view(), here = new Set(list.map(c => c.key));
      if (!part) return;
      for (const [key, c] of cards) if (!here.has(key)) { c.line.remove(); c.tag.remove(); cards.delete(key); }
      for (const { key, corners, state, name } of list) {
        let c = cards.get(key);
        if (!c) { cards.set(key, c = { line: svg('polygon'), tag: el('span', { className: 'tag', hidden: true }) }); lines.append(c.line); moving.append(c.tag); }
        const on = corners.map(p => onScreen(part, p)), [title, price, level] = state === 'done' ? label(key, name) : [], said = title ? `${title} ${price || ''}` : '';
        c.on = on; c.line.setAttribute('points', on.map(p => p.map(v => v.toFixed(1)).join()).join(' '));
        if (c.state !== state) c.line.setAttribute('class', c.state = state); // only then, so that the flash of a new capture is not started again
        if (c.said !== said) { c.said = said; c.tag.hidden = !said; c.tag.replaceChildren(el('b', { textContent: title || '' }), ...(price ? [el('i', { className: `v${level}`, textContent: price })] : [])); }
        if (said) { const { x, y, width } = tagPlace(on); c.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`; c.tag.style.maxWidth = `${Math.max(56, width + 6).toFixed(0)}px`; }
      }
    },
    move(m) { const part = m && view(); moved = part ? moveOnScreen(part, m) : null; moving.style.transform = moved ? css(moved) : ''; },
    add(key, photo, sure, open) {
      const was = pictures.get(key), url = URL.createObjectURL(photo), b = el('button', { className: sure ? 'sure' : 'check', ariaLabel: sure ? 'Captured card' : 'Card to check', onclick: open }, el('img', { src: url, alt: '' }));
      if (was) { was.b.replaceWith(b); URL.revokeObjectURL(was.url); pictures.delete(key); } else row.prepend(b);
      pictures.set(key, { b, url, sure });
      row.hidden = false; if (!was) row.scrollTo({ left: 0, behavior: 'smooth' });
      for (const [k, p] of pictures) { if (pictures.size <= MOST) break; p.b.remove(); URL.revokeObjectURL(p.url); pictures.delete(k); if (p.sure) gone++; }
      count();
    },
    drop(key) { const p = pictures.get(key); if (p) { p.b.remove(); URL.revokeObjectURL(p.url); pictures.delete(key); count(); } },
    place(key) { const on = cards.get(key)?.on; return { on: on ? lie(moved ? on.map(p => through(moved, p)) : on) : null, picture: pictures.get(key)?.b || null }; },
    say(text = '') { if (hint.textContent !== text) hint.textContent = text; hint.hidden = !text; },
    close() { for (const e of [marks, hint, row, tally]) e.remove(); for (const p of pictures.values()) URL.revokeObjectURL(p.url); cards.clear(); pictures.clear(); },
  };
}
