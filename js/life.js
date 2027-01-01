// The life counter: which game, how many players, and the field that lies between them. What counts is in lifegame.js. The game is kept, so it goes on after the
// app was closed. It always lies on its long edge (css/life.css). Each of its screens is a step in the history, so that the phone's Back leads one back.
import { settings } from './store.js';
import * as mats from './mats.js';
import { KINDS, newGame, clean, started, seats, gain, poison, strike, out, tidy, called, brief } from './lifegame.js';

const $ = id => document.getElementById(id), make = (tag, name = '', more = {}, ...inside) => { const e = Object.assign(document.createElement(tag), { className: name, ...more }); e.append(...inside.filter(x => x != null)); return e; };
const drop = () => { const s = make('span', 'drop'); s.ariaHidden = 'true'; return s; };
let root, game = null, lock = null, names = []; // names: by seat, also for the next game
const who = i => called(names, i);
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
  const p = game.players[i], n = game.players.length, others = [...Array(n).keys()].filter(j => j !== i), commander = game.kind === 'commander';
  const life = make('output', 'life'), sum = make('span', 'moved'), why = make('p', 'why'), chips = make('button', 'chips'), box = make('div', `seat p${i}`); box.dataset.player = i; mats.dress(box, mats.of(i));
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
  const lines = [...(commander ? others.map(j => count(`p${j}`, false, who(j), brief(names, j), () => p.from[j], d => strike(game, i, j, d), 21)) : []), count('poison', true, 'Poison', '', () => p.poison, d => poison(game, i, d), 10)];
  const more = make('div', 'more', { hidden: true }, make('div', `lines${lines.length > 3 ? ' lots' : ''}`, {}, ...lines), button('done', 'Done', () => { more.hidden = true; }));
  if (commander) more.prepend(make('p', 'note', { textContent: 'Commander damage' }));
  chips.onclick = () => { more.hidden = false; };
  box.append(half(-1, 'less'), half(1, 'plus'), make('button', 'who', { textContent: who(i), ariaLabel: `${who(i)}: change the name`, onclick: () => rename(i) }), life, sum, why, chips, more); draw();
  return box;
}
// The round button in the middle
function pause() {
  const close = () => box.remove(), again = button('', 'Start over', () => { if (!again.dataset.sure) { again.dataset.sure = 1; again.textContent = 'Sure? Tap once more'; return; } game = newGame(game.kind, game.players.length); keep(); show('play'); });
  const box = make('div', 'pause', { onclick: e => { if (e.target === box) close(); } }, make('div', '', {}, button('go wide', 'Go on playing', close), button('', 'Names, play mats', () => { close(); whose(); }), again, button('', 'Another game', () => history.go(1 - history.state.depth)), button('', 'Menu', () => history.go(-history.state.depth))));
  root.append(box);
}
// Asks for a name. This stands upright, unlike the rest, because the phone's keyboard does too. `next` goes around the table, for naming everybody at once.
function rename(i, after = () => {}) {
  const name = make('input', '', { value: tidy(names[i]), placeholder: `Player ${i + 1}`, maxLength: 14, autocomplete: 'off', enterKeyHint: 'done', ariaLabel: `Name of player ${i + 1}` }), last = i === game.players.length - 1;
  const save = () => { names[i] = tidy(name.value); settings.set('names', JSON.stringify(Array.from(names, tidy))); if (root.className === 'play') show('play'); };
  const box = make('dialog', 'naming', {}, make('form', `p${i}`, { onsubmit: e => { e.preventDefault(); save(); box.close(); } }, make('label', '', { textContent: `Name of player ${i + 1}` }), name,
    make('div', 'row', {}, button('', 'Cancel', () => box.close()), last ? null : button('', 'Next player', () => { save(); box.close(); rename(i + 1, after); }), make('button', 'primary', { textContent: 'Save' }))));
  for (const b of box.querySelectorAll('.row button:not(.primary)')) b.type = 'button';
  box.onclose = () => { box.remove(); if (!document.querySelector('.naming')) after(); }; document.body.append(box); box.showModal(); name.focus(); name.select();
}
// Play mats: whose field, which picture, and what part of it
function sheet(title, ...inside) {
  root.querySelector('.pause')?.remove();
  const box = make('div', 'pause', { onclick: e => { if (e.target === box) box.remove(); } }, make('div', 'mats', {}, make('h3', '', { textContent: title }), ...inside)); root.append(box); return box;
}
const redress = () => { for (const s of root.querySelectorAll('.seat')) mats.dress(s, mats.of(+s.dataset.player)); };
function whose() {
  const { across, here } = seats(game.players.length), row = l => make('div', 'matrow', {}, ...l.map(i => { const b = button(`matseat p${i}`, who(i), () => which(i)); mats.dress(b, mats.of(i)); return b; }));
  const box = sheet('Whose field?', row(across), row(here), button('go', 'Done', () => box.remove()));
}
function which(i, said = '') {
  const note = make('p', 'note', { textContent: said || 'The picture stays on this phone.', role: 'status' }), file = make('input', '', { type: 'file', accept: 'image/*', hidden: true });
  const pick = id => { mats.give(i, id); redress(); id ? adjust(i, id) : whose(); };
  file.onchange = async () => { if (!file.files[0]) return; note.textContent = 'One moment\u2026'; try { pick(await mats.add(file.files[0])); } catch (e) { note.textContent = e.name === 'InvalidStateError' ? 'This picture could not be opened. Try another one, or a screenshot of it.' : 'This picture could not be kept. Is there room left on your phone?'; } };
  sheet(who(i), button('', 'Change name', () => rename(i, () => which(i))), make('div', 'thumbs', {}, button('thumb new', '+ From my phone', () => file.click()), button(`thumb p${i}${mats.of(i) ? '' : ' on'}`, 'Just the color', () => pick(null)), ...mats.all().map((id, n) => { const b = make('button', `thumb${mats.of(i) === id ? ' on' : ''}`, { ariaLabel: `Picture ${n + 1}`, onclick: () => pick(id) }); mats.dress(b, id); return b; })), note, file, button('', 'Back', whose));
}
// Shows the field as large as it fits. The finger pushes the picture about in it.
function adjust(i, id) {
  const seat = root.querySelector(`.seat[data-player="${i}"]`), view = make('div', `matview p${i}`, {}, make('b', '', { textContent: game.players[i].life })); view.style.aspectRatio = `${seat.clientWidth}/${seat.clientHeight}`; mats.dress(view, id);
  const img = new Image(); img.src = mats.url(id); let last = null;
  view.onpointerdown = e => { last = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); };
  view.onpointerup = view.onpointercancel = () => { last = null; redress(); };
  view.onpointermove = e => {
    if (!last || !img.naturalWidth) return;
    let dx = e.clientX - last[0], dy = e.clientY - last[1]; last = [e.clientX, e.clientY]; if (matchMedia('(orientation:portrait)').matches) [dx, dy] = [dy, -dx]; // the screen is turned, the finger is not
    const W = view.clientWidth, H = view.clientHeight, k = Math.max(W / img.naturalWidth, H / img.naturalHeight), wide = img.naturalWidth * k - W, high = img.naturalHeight * k - H, [x, y] = mats.place(id);
    mats.move(id, wide > 1 ? x - dx / wide * 100 : x, high > 1 ? y - dy / high * 100 : y); mats.dress(view, id);
  };
  const gone = button('', 'Delete picture', async () => { if (!gone.dataset.sure) { gone.dataset.sure = 1; gone.textContent = 'Sure? Tap once more'; return; } await mats.drop(id).catch(() => {}); redress(); which(i); });
  sheet('Push the picture into place', view, make('div', 'matrow', {}, gone, button('', 'Another one', () => which(i)), button('go', 'Done', whose)));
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
  try { const v = JSON.parse(settings.get('names')); names = Array.isArray(v) ? v : []; } catch { names = []; }
  mats.load().then(redress, () => {});
  if (history.state?.life) show(history.state.life);
}
