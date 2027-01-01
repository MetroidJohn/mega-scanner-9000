// The life counter: which game, how many players, and the field that lies between them. What counts is in lifegame.js. The game is kept, so it goes on after the
// app was closed. It always lies on its long edge (css/life.css). Each of its screens is a step in the history, so that the phone's Back leads one back.
import { settings } from './store.js';
import { KINDS, newGame, clean, started, seats, gain, poison, strike, out } from './lifegame.js';

const $ = id => document.getElementById(id), make = (tag, name = '', more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), { className: name, ...more }); e.append(...inside.filter(x => x != null)); return e; };
const drop = () => { const s = make('span', 'drop'); s.ariaHidden = 'true'; return s; };
let root, game = null, lock = null;
const keep = () => { try { settings.set('life', JSON.stringify(game)); } catch { /* it goes on without */ } };
const step = (life, more = {}) => { history.pushState({ life, depth: (history.state?.depth || 0) + 1, ...more }, ''); show(life); };
const button = (name, text, onclick) => make('button', name, { textContent: text, onclick });
const top = title => make('div', 'lifetop', {}, button('home', 'Back', () => history.back()), make('h2', '', { textContent: title }));
// A little picture of who sits where
const field = n => { const { across, here } = seats(n), row = l => make('i', '', {}, ...l.map(i => make('b', `p${i}`))); return make('span', 'mini', {}, row(across), row(here)); };
const begin = (kind, n) => { game = newGame(kind, n); keep(); step('play'); };

const SCREENS = {
  choose() {
    const go = game && started(game) ? button('big go', '', () => step('play')) : null;
    go?.append(make('b', '', { textContent: 'Go on playing' }), make('small', '', { textContent: `${KINDS[game.kind].name}, ${game.players.map(p => p.life).join(' : ')}` }));
    return [top('Life counter'), make('div', 'choices', {}, go, ...Object.entries(KINDS).map(([kind, k]) => make('button', 'big', { onclick: () => kind === 'commander' ? step('players') : begin(kind, 2) }, make('b', '', { textContent: k.name }), make('small', '', { textContent: `${k.life} life each, ${k.most > 2 ? `${k.least} to ${k.most}` : k.least} players` }))))];
  },
  players() {
    const { least, most } = KINDS.commander;
    return [top('How many players?'), make('div', 'choices many', {}, ...Array.from({ length: most - least + 1 }, (_, i) => make('button', 'big', { ariaLabel: `${least + i} players`, onclick: () => begin('commander', least + i) }, field(least + i), make('b', '', { textContent: least + i }))))];
  },
  play() {
    if (!game) return SCREENS.choose();
    const { across, here } = seats(game.players.length), row = (l, name) => make('div', `side ${name}`, {}, ...l.map(panel));
    return [make('div', 'field', {}, row(across, 'across'), row(here, 'here'), make('button', 'hub', { ariaLabel: 'Game menu', onclick: pause }))];
  },
};
// A tap counts one, and holding it ten at a time. Each finger is on its own, so that several players can tap at once.
function press(b, change) {
  let timer = 0, held = false;
  const end = () => { clearInterval(timer); timer = 0; };
  b.onpointerdown = e => { e.preventDefault(); end(); held = false; timer = setInterval(() => { held = true; change(10); }, 550); };
  b.onpointerup = () => { if (timer && !held) change(1); end(); };
  b.onpointercancel = b.onpointerleave = end; b.oncontextmenu = e => e.preventDefault();
  b.onclick = e => { if (!e.detail) change(1); }; // from a keyboard
  return b;
}
function panel(i) {
  const p = game.players[i], n = game.players.length, others = [...Array(n).keys()].filter(j => j !== i), commander = game.kind === 'commander', who = j => `Player ${j + 1}`;
  const life = make('output', 'life'), sum = make('span', 'moved'), why = make('p', 'why'), chips = make('button', 'chips'), box = make('div', `seat p${i}`); box.dataset.player = i;
  let moved = 0, soon = 0; const counts = [];
  const draw = () => {
    life.textContent = p.life; life.classList.toggle('long', String(p.life).length > 2); const o = out(p); why.textContent = o || ''; box.classList.toggle('out', !!o);
    for (const c of counts) c(); chips.ariaLabel = `${who(i)}: ${commander ? 'commander damage and ' : ''}poison`; keep();
  };
  const change = (act, d) => { const was = p.life; act(d); moved += p.life - was; sum.textContent = moved ? `${moved > 0 ? '+' : '\u2212'}${Math.abs(moved)}` : ''; clearTimeout(soon); soon = setTimeout(() => { moved = 0; sum.textContent = ''; }, 1800); draw(); };
  const half = (sign, name) => press(make('button', `half ${name}`, { ariaLabel: `${who(i)}: ${sign > 0 ? 'gain' : 'lose'} life` }), d => change(x => gain(game, i, x), sign * d));
  const words = (text, short) => { const s = make('small', '', { textContent: text }); s.dataset.short = short; return s; };
  // One thing that is counted: a chip that always shows, and a line with - and + in the part that opens
  const count = (name, mark, title, short, value, act, limit) => {
    const chip = make('span', `chip ${name}`, {}, mark ? drop() : null, make('b')), much = make('output'), line = make('div', `line ${name}`, {}, press(make('button', '', { textContent: '\u2212', ariaLabel: `${title}: less` }), d => change(act, -d)), make('span', 'of', {}, mark ? drop() : null, words(title, short), much), press(make('button', '', { textContent: '+', ariaLabel: `${title}: more` }), d => change(act, d)));
    counts.push(() => { const v = value(); chip.lastChild.textContent = much.textContent = v; chip.classList.toggle('none', !v); for (const e of [chip, line]) e.classList.toggle('full', v >= limit); });
    chips.append(chip); return line;
  };
  const lines = [...(commander ? others.map(j => count(`p${j}`, false, who(j), `P${j + 1}`, () => p.from[j], d => strike(game, i, j, d), 21)) : []), count('poison', true, 'Poison', '', () => p.poison, d => poison(game, i, d), 10)];
  const more = make('div', 'more', { hidden: true }, make('div', `lines${lines.length > 3 ? ' lots' : ''}`, {}, ...lines), button('done', 'Done', () => { more.hidden = true; }));
  if (commander) more.prepend(make('p', 'note', { textContent: 'Commander damage' }));
  chips.onclick = () => { more.hidden = false; };
  box.append(half(-1, 'less'), half(1, 'plus'), make('p', 'who', { textContent: who(i) }), life, sum, why, chips, more); draw();
  return box;
}
// The round button in the middle
function pause() {
  const close = () => box.remove(), again = button('', 'Start over', () => { if (!again.dataset.sure) { again.dataset.sure = 1; again.textContent = 'Sure? Tap once more'; return; } game = newGame(game.kind, game.players.length); keep(); show('play'); });
  const box = make('div', 'pause', { onclick: e => { if (e.target === box) close(); } }, make('div', '', {}, button('go', 'Go on playing', close), again, button('', 'Another game', () => history.go(1 - history.state.depth)), button('', 'Menu', () => history.go(-history.state.depth))));
  root.append(box);
}
async function awake(on) {
  try { if (!on) { await lock?.release(); lock = null; } else if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch { /* then the screen goes dark as it always does */ }
}
export const open = () => step('choose');
export const isOpen = () => !root.hidden;
// name: a screen, or nothing to leave the life counter.
export function show(name) {
  root.hidden = !name; document.documentElement.classList.toggle('inLife', !!name); awake(name === 'play');
  root.className = name || ''; root.replaceChildren(...(name ? SCREENS[name]() : [])); root.scrollTop = 0;
}
export function start() {
  root = $('life'); try { game = clean(JSON.parse(settings.get('life'))); } catch { game = null; }
  addEventListener('popstate', () => { const s = history.state?.life; if (s || isOpen()) show(s); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && root.className === 'play') awake(true); });
  if (history.state?.life) show(history.state.life);
}
