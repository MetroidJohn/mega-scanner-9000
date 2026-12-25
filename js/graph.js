// The graph of a price: a line over the days, in the color of the element it is in. A finger, the mouse or the arrow keys read single days.
//
//   graph(points, { money, day, label, read })   `points` are [day, value], the oldest first, at least two. `money` and `day` say a value and a
//                                                day in words, `label` what the graph shows, and `read` is called with the point under the finger,
//                                                and with null when it is gone
import { scale } from './history.js';

const HIGH = 156, TOP = 14, LOW = 24; // the whole height, and what is free above and below the line, where the first and the last day stand
const svg = (tag, props = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) e.setAttribute(k, props[k]); e.append(...kids); return e; };

export function graph(points, { money, day, label, read }) {
  const box = Object.assign(document.createElement('div'), { className: 'graph', tabIndex: 0, role: 'slider', ariaLabel: label }), last = points.length - 1;
  const { from, to, ticks } = scale(points.map(p => p[1])), [a, b] = [points[0][0], points[last][0]], y = v => TOP + (1 - (v - from) / (to - from)) * (HIGH - TOP - LOW);
  let x = () => 0, at = last, mark = null, wide = 0;
  box.setAttribute('aria-valuemin', 0); box.setAttribute('aria-valuemax', last);
  const say = () => { box.setAttribute('aria-valuenow', at); box.setAttribute('aria-valuetext', `${money(points[at][1])}, ${day(points[at][0])}`); };
  const draw = () => {
    if (!box.clientWidth || box.clientWidth === wide) return;
    // The numbers of the scale have the left side to themselves.
    const side = Math.max(...ticks.map(t => money(t).length)) * 6.4 + 10;
    wide = box.clientWidth; x = d => side + (d - a) / (b - a) * (wide - side - 6);
    const line = points.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d).toFixed(1)} ${y(v).toFixed(1)}`).join(''), floor = HIGH - LOW, text = (x, y, side, t) => svg('text', { x, y, 'text-anchor': side }, t);
    mark = svg('g', { class: 'mark-at', visibility: 'hidden' }, svg('line', { y1: TOP - 6, y2: floor }), svg('circle', { r: 5 }));
    box.replaceChildren(svg('svg', { width: wide, height: HIGH, 'aria-hidden': 'true' },
      ...ticks.map(t => svg('line', { class: 'rule', x1: side, x2: wide, y1: Math.round(y(t)) + .5, y2: Math.round(y(t)) + .5 })),
      svg('path', { class: 'under', d: `${line}L${x(b)} ${floor}L${x(a)} ${floor}Z` }), svg('path', { class: 'line', d: line }), svg('circle', { class: 'end', cx: x(b), cy: y(points[last][1]), r: 4.5 }), mark,
      ...ticks.map(t => text(0, Math.round(y(t)) + 4, 'start', money(t))), text(side, HIGH - 5, 'start', day(a)), text(wide, HIGH - 5, 'end', day(b))));
  };
  const show = i => {
    at = i; say(); if (!mark) return;
    const [d, v] = points[i]; mark.setAttribute('visibility', 'visible'); mark.setAttribute('transform', `translate(${x(d).toFixed(1)} 0)`); mark.lastChild.setAttribute('cy', y(v)); read(points[i]);
  };
  const hide = () => { if (mark?.getAttribute('visibility') !== 'visible') return; mark.setAttribute('visibility', 'hidden'); at = last; say(); read(null); };
  const near = e => { const px = e.clientX - box.getBoundingClientRect().left; let best = 0; points.forEach(([d], i) => { if (Math.abs(x(d) - px) < Math.abs(x(points[best][0]) - px)) best = i; }); show(best); };
  box.onpointerdown = box.onpointermove = near; box.onpointerleave = box.onpointercancel = hide; box.onpointerup = e => { if (e.pointerType !== 'mouse') hide(); }; box.onblur = hide;
  box.onkeydown = e => { const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: last }[e.key]; if (to === undefined) return; e.preventDefault(); show(Math.min(last, Math.max(0, to))); };
  say(); new ResizeObserver(draw).observe(box);
  return box;
}
