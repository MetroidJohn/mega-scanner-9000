// The Deck Builder: your decks, one of them, and the search for cards to put in. The rules are in deck.js. Every change is kept at once. Each screen is a step in
// the history ({ inside: 'decks', depth, deck, view }), so that the phone's Back leads one back.
import { settings } from './store.js';
import * as D from './deck.js';
import { signs } from './deck.js';
import { BRACKETS, RULES_OF, mark, bracketOf } from './brackets.js';
import { isSearch, look } from './finder.js';
import { gather } from './texts.js';
import { factsOf } from './facts.js';
import { askCards, cheapest } from './ask.js';

const $ = id => document.getElementById(id), DAY = 864e5, WUBRG = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' }, BASICS = [['Plains', 'W'], ['Island', 'U'], ['Swamp', 'B'], ['Mountain', 'R'], ['Forest', 'G']];
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.flat().filter(k => k != null)); return e; }, many = (n, what) => `${n.toLocaleString('en-CA')} ${what}${n === 1 ? '' : 's'}`;
// app: what the rest of the app lends it: { mine(), usd(card), own(card), rate(), cad(usd), money(v), prices(ids), show, close, toast }
let app, root, decks = [], mine = null, filter = null; const seen = new Map(); // seen: id -> what is known of a card that was shown
// One of each of your cards, by name: { card, n }, with n copies in all printings, and `place`, where the best photo of it is. Read anew each time the builder is opened.
const owned = () => mine ||= app.mine().then(l => { const m = new Map(); for (const { card, n, place } of l) { const k = D.front(card), o = m.get(k); if (!o) m.set(k, { card, n, place }); else { o.n += n; if (place && !(o.place?.q >= place.q)) o.place = place; } } return m; });
let count = new Map(); const have = name => count.get(name)?.n || 0;

// Basic lands are there for everybody, scanned or not, also Wastes and the snow-covered ones: [{ id, name, num, img, type }]. Scryfall is asked for them once.
let lands = null; const basics = async () => {
  if (!lands) try { lands = JSON.parse(settings.get('basics')); } catch { /* not asked yet */ }
  if (!lands?.length) { lands = (await askCards('t:basic t:land game:paper -is:digital').catch(() => ({ cards: [] }))).cards.map(c => ({ id: c.id, name: c.name, num: c.collector_number, img: picture(c), type: c.type_line, ident: c.color_identity.join('') })); if (lands.length) try { settings.set('basics', JSON.stringify(lands)); } catch { /* asked again the next time */ } }
  return lands;
};

function keep(list) {
  list = list.map(d => d === byId(d.id) && d.bracket ? d : D.rated(d));
  try { settings.set('decks', JSON.stringify(list)); } catch { app.toast('Not saved: your phone is out of storage space.'); return false; }
  decks = list; app.changed(); return true;
}
export const byId = id => decks.find(d => d.id === id), change = d => keep(decks.map(o => o.id === d.id ? d : o));
export const all = () => decks, setAll = list => { keep(list); if (!root.hidden) show(); };
const step = more => { history.pushState({ inside: 'decks', depth: (history.state?.depth || 1) + 1, ...more }, ''); show(); }, back = () => history.back();

// ---------- parts ----------
const sign = s => { const t = s.replace('/', '').toUpperCase(), c = /^[WUBRGC]$/.test(t) ? t : /^[WUBRG]{2}$/.test(t) ? t : ''; return el('i', { className: `mana${c.length === 1 ? ` m${c}` : c ? ` m${c[0]} half` : ''}`, title: s, textContent: { T: '\u21b7', Q: '\u21b6' }[t] ?? t }); };
const cost = c => el('span', { className: 'dkCost' }, ...signs((c.cost || '').split(' // ')[0]).map(p => p.sign ? sign(p.sign) : null));
const words = text => el('p', { className: 'dkText' }, ...String(text || '').split('\n').flatMap((l, i) => [i ? el('br') : null, ...signs(l).map(p => p.sign ? sign(p.sign) : p)]));
const textOf = f => f ? f.faces.map(x => x.text).filter(Boolean).join('\n//\n') : '';
// Your own photo of a card beside the official picture, where there is one. Photos are only cut out of their pages once they come into view.
const eye = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) { eye.unobserve(e.target); e.target.load(); } }, { rootMargin: '300px' });
function own(c) {
  const place = count.get(D.front(c))?.place; if (!place) return null;
  const img = el('img', { className: 'dkMine', alt: 'Your card' }); img.load = () => app.photo(place).then(url => { if (url) img.src = url; else img.remove(); }); return img;
}
// A pill in the color of a bracket. Those colors are none of Magic's own five.
const pill = (n, text) => el('span', { className: `dkPill dkB${n}`, textContent: text }), tag = c => { const m = mark(c); return m && pill(m.least, `${m.what}${m.kind ? `: ${m.kind.toLowerCase()}` : ''}${m.least > 2 ? `, bracket ${m.least}${m.least < 5 ? '+' : ''}` : m.least === 1 ? ', ask at the table' : ''}`); };
// - 2 +, for one card in a deck. after: when it has changed.
function stepper(id, c, after) {
  const out = el('output'), box = el('span', { className: 'dkStep' }), less = el('button', { textContent: '\u2212', ariaLabel: `One ${D.front(c)} less` }), more = el('button', { textContent: '+', ariaLabel: `One more ${D.front(c)}` });
  const draw = () => { const d = byId(id), n = d && D.inside(d, c)?.n || 0; out.textContent = n; box.classList.toggle('some', n > 0); less.disabled = !n; more.disabled = !d || n >= D.room(d, c, have); };
  const go = by => e => { e.stopPropagation(); const d = byId(id), was = D.inside(d, c)?.n || 0, next = D.put(d, c, by, have); if (!change(next)) return; draw(); after?.(D.inside(next, c)?.n || 0, was); };
  less.onclick = go(-1); more.onclick = go(1); box.append(less, out, more); draw(); return box;
}
const owns = (d, c) => { if (D.isBasic(c)) return 'Always available'; const n = have(D.front(c)); return n ? `You have ${n}` : d.from === 'all' ? 'Not in your collection' : 'Not in your collection any more'; };
function row(d, c, f, after) {
  // What a card of your own is worth stands large beside its picture; of the others the price is only in the small line
  const mine = !D.isBasic(c) && have(D.front(c)) > 0, n = D.inside(d, c)?.n || 0, each = app.money(app.cad(c.usd));
  const photo = own(c); if (photo) eye.observe(photo);
  const info = el('button', { className: 'dkCard', onclick: () => card(d.id, c, after) }, photo, c.img ? el('img', { src: c.img, alt: '', loading: 'lazy' }) : el('span', { className: 'dkNone' }),
    el('span', { className: 'dkAbout' }, el('b', { textContent: D.front(c) }), mine ? el('strong', { className: 'dkWorth', textContent: n > 1 && f === undefined && c.usd != null ? `${n} \u00d7 ${each}` : each }) : null, el('small', {}, c.cost ? cost(c) : null, c.cost ? ' ' : '', c.type), d.format === 'commander' ? tag(c) : null, f === undefined ? null : words(textOf(f)), el('small', { className: mine ? 'dkOwn' : '', textContent: [owns(d, c), D.isBasic(c) || mine ? '' : each].filter(Boolean).join(', ') })));
  return el('div', { className: 'dkRow' }, info, stepper(d.id, c, after));
}
// A card by itself, with its text
async function card(id, c, after) {
  let f = seen.get(c.id); if (!f) { f = (await gather([c.id])).facts.get(c.id); if (f) seen.set(c.id, f); }
  const d = byId(id), lead = D.inside(d, c) && d.lead.includes(D.inside(d, c).id), can = d.format === 'commander' && ((f && D.canLead(f)) || lead);
  const crown = () => { let now = byId(id); if (!D.inside(now, c)) now = D.put(now, c, 1, have); if (!D.inside(now, c)) return app.toast('You do not have this card.'); change(D.lead(now, D.inside(now, c).id)); app.close(); filter = null; show(); app.toast(lead ? `${D.front(c)} is a normal card of the deck again.` : `${D.front(c)} is your commander.`); };
  const photo = own(c), big = c.img && el('img', { src: c.img.replace('/small/', '/normal/'), alt: D.front(c) }), framed = (img, text) => el('figure', {}, img, el('figcaption', { textContent: text })); photo?.load();
  app.show(D.front(c), null, el('div', { className: 'dkOne' }, photo ? el('div', { className: 'dkBoth' }, framed(photo, 'My card'), big ? framed(big, 'Official picture') : null) : big || null, el('div', {}, el('p', {}, cost(c), ' ', c.type), d.format === 'commander' ? el('p', {}, tag(c)) : null, words(textOf(f)), f?.pow != null ? el('p', { textContent: `${f.pow}/${f.tou}` }) : null, el('p', { className: 'note', textContent: [owns(d, c), D.isBasic(c) ? '' : app.money(app.cad(c.usd))].filter(Boolean).join(', ') }))),
    el('div', { className: 'row' }, el('span', { textContent: `In ${d.name}` }), stepper(id, c, after)), can ? el('div', { className: 'row' }, el('button', { className: lead ? '' : 'primary', textContent: lead ? 'Not my commander any more' : 'Make it my commander', onclick: crown })) : null);
}

// ---------- your decks ----------
function list() {
  const tile = d => { const face = d.cards.find(c => d.lead.includes(c.id)) || d.cards.find(c => c.img && !/Land/.test(c.type)), n = D.size(d), of = D.FORMATS[d.format].size, colors = [...'WUBRG'].filter(x => d.cards.some(c => c.ident.includes(x)));
    return el('button', { className: 'dkDeck', onclick: () => step({ deck: d.id }) }, face?.img ? el('img', { src: face.img.replace('/small/', '/art_crop/'), alt: '', loading: 'lazy' }) : el('span', { className: 'dkNone' }), el('span', {}, el('b', { textContent: d.name }), el('small', { textContent: `${D.FORMATS[d.format].name}, ${of ? `${n} of ${of}` : many(n, 'card')}` }), el('small', { textContent: D.FROM[d.from] }), d.bracket ? pill(d.bracket, `Bracket ${d.bracket}: ${BRACKETS[d.bracket]}`) : null, el('span', { className: 'dkCost' }, ...colors.map(sign)))); };
  return [el('h2', { className: 'part', textContent: 'Deck Builder' }), el('button', { className: 'primary dkWide', textContent: '+ New deck', onclick: () => step({ view: 'new' }) }),
    decks.length ? el('div', { className: 'dkDecks' }, ...[...decks].sort((a, b) => b.at - a.at).map(tile)) : el('p', { className: 'note', textContent: 'No decks yet. Build one from the cards you have scanned, or from every card in the game.' })];
}
// ---------- a new one ----------
function fresh() {
  let from = count.size ? 'mine' : 'all', format = 'commander'; const name = el('input', { placeholder: 'Name of the deck', maxLength: 50, enterKeyHint: 'done', ariaLabel: 'Name of the deck' });
  const pick = (options, now, set) => { const box = el('div', { className: 'dkPick' }, ...options.map(([k, title, about]) => el('button', { type: 'button', ariaPressed: String(k === now), onclick: e => { set(k); for (const b of box.children) b.ariaPressed = String(b === e.currentTarget); } }, el('b', { textContent: title }), el('small', { textContent: about })))); return box; };
  const cards = [...count.values()].reduce((t, o) => t + o.n, 0);
  return [head('New deck'), el('form', { className: 'dkNew', onsubmit: e => { e.preventDefault(); const d = D.newDeck(name.value || `Deck ${decks.length + 1}`, from, format); if (!keep([d, ...decks])) return; filter = null; history.replaceState({ ...history.state, view: undefined, deck: d.id }, ''); show(); } }, name,
    el('h3', { textContent: 'Which cards?' }), pick([['mine', D.FROM.mine, cards ? `Only what you have scanned: ${many(cards, 'card')}` : 'Only what you have scanned. That is nothing yet'], ['all', D.FROM.all, 'Every card in the game']], from, k => { from = k; }),
    el('h3', { textContent: 'For which game?' }), pick(Object.entries(D.FORMATS).map(([k, f]) => [k, f.name, f.about]), format, k => { format = k; }), el('button', { className: 'primary dkWide', textContent: 'Start building' }))];
}
const head = (title, ...more) => el('div', { className: 'dkHead' }, el('button', { className: 'home', textContent: 'Back', onclick: back }), el('h2', { textContent: title }), ...more);
// The commanders in small, beside the name of the deck. A tap shows the card.
const faces = d => el('span', { className: 'dkFaces' }, ...(d.format === 'commander' ? d.cards.filter(c => d.lead.includes(c.id) && c.img) : []).map(c => el('button', { ariaLabel: `Your commander, ${D.front(c)}`, onclick: () => card(d.id, c) }, el('img', { src: c.img, alt: '' }))));
// The bracket of a Commander deck, with the reasons
function bracket(d, draw) {
  if (d.format !== 'commander' || !d.cards.length) return '';
  const { least, why } = bracketOf(d.cards, d.combo), box = el('input', { type: 'checkbox', checked: !!d.combo, onchange: () => { change({ ...byId(d.id), combo: box.checked, at: Date.now() }); draw(); } });
  return el('div', { className: 'dkBracket' }, el('p', {}, pill(least, `Bracket ${least}: ${BRACKETS[least]}`), el('small', { textContent: least === 5 ? '' : 'or higher' })), ...why.map(w => el('p', { className: `dkWhy dkB${w.least}`, textContent: w.text })),
    el('p', { className: 'note', textContent: `${why.some(w => w.least > 2) ? '' : 'Nothing in it asks for a higher one. It is 1 if the theme matters more to you than winning. '}An estimate from the cards alone, by the rules of ${RULES_OF}. How the deck plays counts too, so talk about it at the table.` }),
    el('p', { className: 'note' }, 'It knows about 150 well-known combos, collected from ', el('a', { href: 'https://commanderspellbook.com', target: '_blank', rel: 'noopener', textContent: 'Commander Spellbook' }), ' and EDHREC. There are many more.'),
    el('label', { className: 'dkLegal' }, box, 'It can win or lock the game with a combo of two cards'));
}
// ---------- one deck ----------
function one(d) {
  const box = el('div'), top = el('div'), crown = el('span'), rank = el('div'), draw = () => {
    d = byId(d.id); if (!d) return back(); const f = D.FORMATS[d.format], n = D.size(d), high = Math.max(1, ...D.curve(d)), lacking = d.cards.filter(c => !D.isBasic(c)).map(c => [c, Math.max(0, c.n - have(D.front(c)))]).filter(([, k]) => k), worth = d.cards.reduce((t, c) => t + (app.cad(c.usd) ?? 0) * c.n, 0), missing = lacking.reduce((t, [, k]) => t + k, 0);
    crown.replaceChildren(faces(d)); top.replaceChildren(el('p', { className: 'dkSum' }, el('b', { textContent: f.size ? `${n} of ${f.size} cards` : many(n, 'card') }), ` ${f.name}, ${D.FROM[d.from].toLowerCase()}${worth ? `, worth about ${app.money(worth)}` : ''}`),
      ...D.problems(d).map(t => el('p', { className: 'dkSay', textContent: t })), d.from === 'all' && missing && count.size ? el('p', { className: 'note', textContent: `${many(missing, 'card')} of it ${missing === 1 ? 'is' : 'are'} not in your collection yet, worth about ${app.money(lacking.reduce((t, [c, k]) => t + (app.cad(c.usd) ?? 0) * k, 0))}.` }) : '',
      n ? el('div', { className: 'dkCurve', role: 'img', ariaLabel: `Mana curve: ${D.curve(d).map((v, i) => `${v} for ${i}${i === 7 ? ' or more' : ''}`).join(', ')}` }, ...D.curve(d).map((v, i) => { const b = el('span', {}, el('small', { textContent: v || '' }), el('i'), el('small', { textContent: i === 7 ? '7+' : i })); b.children[1].style.height = `${v / high * 44}px`; return b; })) : '');
    rank.replaceChildren(bracket(d, draw)); box.replaceChildren(...D.groups(d).flatMap(([name, l]) => [el('h3', { textContent: `${name} (${l.reduce((t, c) => t + c.n, 0)})` }), ...l.map(c => row(d, c, undefined, draw))]));
    for (const b of lands.querySelectorAll('output')) b.textContent = d.cards.find(c => c.name === b.dataset.name)?.n || 0;
  };
  // Basic lands, without a search: everybody has those somewhere
  const lands = el('div', { className: 'dkLands' }, ...BASICS.map(([name, c]) => { const go = by => async () => { const old = d.cards.find(x => x.name === name); const e = old || await basic(name, c); change(D.put(byId(d.id), e, by, have)); draw(); }, out = el('output', { textContent: 0 }); out.dataset.name = name; return el('span', {}, el('button', { textContent: '\u2212', ariaLabel: `One ${name} less`, onclick: go(-1) }), sign(c), out, el('button', { textContent: '+', ariaLabel: `One more ${name}`, onclick: go(1) })); }));
  const tools = el('div', { className: 'dkTools' }, el('button', { textContent: 'Name and kind', onclick: () => edit(d.id, draw) }), el('button', { textContent: 'Copy list', onclick: () => navigator.clipboard.writeText(D.asText(d)).then(() => app.toast('The list is copied. Other deck apps and many shops can read it.'), () => app.toast('Your browser does not allow copying here.')) }),
    el('button', { textContent: 'Make a copy', onclick: () => { const c = { ...D.newDeck(`${d.name} (copy)`, d.from, d.format), cards: d.cards, lead: d.lead }; if (keep([c, ...decks])) { history.replaceState({ ...history.state, deck: c.id }, ''); show(); app.toast('This is the copy.'); } } }), el('button', { textContent: 'Delete', onclick: () => app.show(`Delete ${d.name}?`, null, el('p', { textContent: 'The deck goes for good. Your cards stay in your collection.' }), el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Delete the deck', onclick: () => { keep(decks.filter(o => o.id !== d.id)); app.close(); back(); } }), el('button', { textContent: 'Keep it', onclick: app.close }))) }));
  draw(); renew(d, draw);
  return [head(d.name, crown), top, rank, el('button', { className: 'primary dkWide', textContent: '+ Add cards', onclick: () => step({ deck: d.id, view: 'add' }) }), box, el('h3', { textContent: 'Basic lands' }), lands, el('p', { className: 'note', textContent: 'Every change is saved by itself, and your decks are in the backup.' }), tools];
}
async function basic(name, c) {
  const l = (await basics()).find(x => x.name === name);
  return { id: l?.id || `basic-${name}`, name, n: 0, type: l?.type || `Basic Land \u2014 ${name}`, cost: '', mv: 0, ident: c, legal: 'cs', img: l?.img || '', usd: null };
}
// Prices from a day ago or more are asked for again.
async function renew(d, draw) {
  const old = d.cards.filter(c => !D.isBasic(c)); if (!old.length || Date.now() - (d.priced || 0) < DAY) return;
  try { const usd = await app.prices(old.map(c => c.id)), now = byId(d.id); if (!now) return; change({ ...now, priced: Date.now(), cards: now.cards.map(c => usd[c.id] && !D.isBasic(c) ? { ...c, usd: cheapest(usd[c.id]) } : c) }); if (history.state?.deck === d.id && !history.state.view) draw(); } catch { /* the old ones will do */ }
}
function edit(id, draw) {
  const d = byId(id), name = el('input', { value: d.name, maxLength: 50, ariaLabel: 'Name of the deck', enterKeyHint: 'done' }), choose = (o, now) => el('select', {}, ...Object.entries(o).map(([k, v]) => el('option', { value: k, textContent: v.name || v, selected: k === now }))), format = choose(D.FORMATS, d.format), from = choose(D.FROM, d.from);
  app.show('Name and kind', null, el('form', { className: 'dkNew', onsubmit: e => { e.preventDefault(); change({ ...byId(id), at: Date.now(), name: D.tidy(name.value) || d.name, format: format.value, from: from.value }); app.close(); show(); } }, name, el('label', {}, 'Game', format), el('label', {}, 'Cards', from), el('button', { className: 'primary dkWide', textContent: 'Save' })));
}
// ---------- looking for cards ----------
const picture = c => (c.image_uris || c.card_faces?.[0]?.image_uris)?.small || '';
function add(d) {
  const colors = D.identity(d); if (filter?.deck !== d.id) filter = { deck: d.id, q: '', colors: colors == null ? '' : colors || 'C', kind: d.format === 'commander' && !d.lead.length ? 'lead' : '', legal: d.from === 'all' };
  const q = el('input', { type: 'search', value: filter.q, placeholder: 'Name, or words from the card text', ariaLabel: 'Search for cards', enterKeyHint: 'search', autocomplete: 'off' }), say = el('p', { className: 'note', role: 'status' }), box = el('div'), sum = el('b'), total = () => { const now = byId(d.id), f = D.FORMATS[now.format]; sum.textContent = f.size ? `${D.size(now)} of ${f.size}` : many(D.size(now), 'card'); };
  let turn = 0, timer = 0, shown = 0;
  const put = (l, more) => { shown += l.length; box.append(...l.map(([c, f]) => row(byId(d.id), c, f, total))); if (more) box.append(more); };
  async function go() {
    const now = ++turn, asked = D.query({ q: filter.q, raw: isSearch(filter.q), colors: filter.colors, kind: filter.kind, legal: filter.legal && D.FORMATS[d.format].letter ? d.format : '' }); shown = 0; box.replaceChildren();
    if (d.from === 'mine') {
      const own = [...(await owned()).values()].map(o => o.card), names = new Set(own.map(D.front)), free = new Set((await basics()).filter(l => !names.has(l.name))), list = [...own, ...free]; if (now !== turn) return; say.textContent = 'Looking\u2026';
      const r = await look(asked, list, app.own, (n, of) => { if (now === turn) say.textContent = `Getting the texts of your cards, ${n} of ${of}\u2026`; }); if (now !== turn) return;
      const found = filter.q && /\border:/i.test(filter.q) ? r.found : [...r.found].sort((a, b) => free.has(a) - free.has(b) || a.name.localeCompare(b.name)), yours = found.filter(c => !free.has(c)).length, { facts } = await gather(found.map(c => c.id)); if (now !== turn) return;
      say.textContent = [own.length ? `${many(yours, 'different card')} of yours.` : 'There are no cards in your collection yet. Scan some with \u201cTo Collection\u201d switched on.', found.length > yours ? 'Basic lands are always there, at the end.' : '', ...r.notes, r.lacking ? `${many(r.lacking, 'card')} could not be searched: ${r.lacking === 1 ? 'its text comes' : 'their texts come'} when you are online.` : ''].filter(Boolean).join(' ');
      const part = at => { put(found.slice(at, at + 60).map(c => { const f = facts.get(c.id); if (f) seen.set(c.id, f); return [f ? D.entry(f, c.img, free.has(c) ? null : app.usd(c)) : { id: c.id, name: c.name, n: 0, type: '', cost: '', mv: 0, ident: '', legal: 'cs', img: c.img, usd: app.usd(c) }, f]; }), at + 60 < found.length ? el('button', { className: 'dkWide', textContent: 'Show more', onclick: e => { e.target.remove(); part(at + 60); } }) : null); }; part(0); return;
    }
    if (!asked.replace(/\bf:\w+/, '').trim()) { say.textContent = 'Every card in the game is in here. Type a name or words from the card text, or tap a color or a kind.'; return; }
    say.textContent = 'Looking\u2026';
    const part = async (what, order) => {
      try {
        const r = await askCards(what, order); if (now !== turn) return; if (!shown) say.textContent = [r.total ? `${many(r.total, 'card')}, the most played first.` : 'Nothing found.', ...r.notes].join(' ');
        put(r.cards.map(c => { const f = factsOf(c); seen.set(c.id, f); return [D.entry(f, picture(c), cheapest([c.prices?.usd, c.prices?.usd_foil].map(v => v == null ? null : +v))), f]; }), r.next ? el('button', { className: 'dkWide', textContent: 'Show more', onclick: e => { e.target.disabled = true; part(r.next).then(() => e.target.remove()); } }) : null);
      } catch (e) { if (now === turn) say.textContent = e.message; }
    }; await part(`${asked} game:paper`, 'edhrec');
  }
  const soon = ms => { clearTimeout(timer); turn++; timer = setTimeout(go, ms); }; q.oninput = () => { filter.q = q.value; soon(d.from === 'mine' ? 350 : 650); }; q.onkeydown = e => { if (e.key === 'Enter') { q.blur(); soon(0); } };
  const pips = el('div', { className: 'dkPips', role: 'group', ariaLabel: 'Colors' }, ...Object.entries(WUBRG).map(([k, t]) => { const b = el('button', { ariaLabel: t, ariaPressed: String(filter.colors.includes(k)), onclick: () => { filter.colors = filter.colors.includes(k) ? filter.colors.replace(k, '') : filter.colors + k; b.ariaPressed = String(filter.colors.includes(k)); soon(200); } }, sign(k)); return b; }));
  const kind = el('select', { ariaLabel: 'Kind of card', onchange: () => { filter.kind = kind.value; land.ariaPressed = String(filter.kind === 'land'); soon(0); } }, ...Object.entries(D.KINDS).map(([k, t]) => el('option', { value: k, textContent: t, selected: k === filter.kind })));
  // Lands have a button beside the colors, because that is where one looks for them. The basic ones are in the deck itself
  const land = el('button', { className: 'dkLand', textContent: 'Lands', ariaLabel: 'Non-basic lands', ariaPressed: String(filter.kind === 'land'), onclick: () => { kind.value = filter.kind = filter.kind === 'land' ? '' : 'land'; land.ariaPressed = String(filter.kind === 'land'); soon(0); } }); pips.append(land);
  const legal = D.FORMATS[d.format].letter ? el('label', { className: 'dkLegal' }, el('input', { type: 'checkbox', checked: filter.legal, onchange: e => { filter.legal = e.target.checked; soon(0); } }), `Only what is legal in ${D.FORMATS[d.format].name}`) : null;
  total(); soon(0);
  return [head(d.name, faces(d), sum), el('div', { className: 'dkFind' }, q, pips, el('div', { className: 'dkBar' }, kind, legal)), say, box];
}

// ---------- "To Deck" of the scanner ----------
// Puts scanned cards into a deck. list: [{ facts, img, usd }]. Gives for each null, or why it stays out (see refused in deck.js).
export async function takeIn(id, list) {
  mine = null; count = await owned().catch(() => count); const out = [];
  for (const { facts, img, usd } of list) { const d = byId(id); if (!d) { out.push('gone'); continue; } const c = D.entry(facts, img, usd), no = D.refused(d, c, have); if (!no) change(D.put(d, c, 1, have)); out.push(no); }
  return out;
}
// Takes one of a card out again, because the scan turned out to be another one.
export const takeBack = (id, name) => { const d = byId(id), c = d && D.inside(d, { name }); if (c) change(D.put(d, c, -1)); };

// Draws the screen that the history says.
let drawn = '';
export async function show() {
  const { deck, view } = history.state || {}, d = deck && byId(deck), key = `${deck}/${view}`; root.dataset.view = view || (deck ? 'deck' : 'list');
  const parts = view === 'new' ? fresh() : d && view === 'add' ? add(d) : d ? one(d) : list(); root.replaceChildren(...parts); if (key !== drawn) scrollTo(0, 0); drawn = key;
}
// The builder is opened: what you own may have changed since.
export async function open() { mine = null; if (!app.rate()) app.freshRate().then(() => { if (!root.hidden && !history.state?.view) show(); }, () => {}); show(); const was = count.size; count = await owned().catch(() => new Map()); if (!root.hidden && (count.size || was) && history.state?.view !== 'add') show(); else if (!root.hidden && history.state?.view === 'add') show(); }
export const reset = () => { mine = null; };
export function start(lent) { app = lent; root = $('decks'); try { decks = D.clean(JSON.parse(settings.get('decks'))); } catch { decks = []; } }
