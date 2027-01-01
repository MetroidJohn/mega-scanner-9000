// Decks: what is in one, what its format says about it, and how to ask for cards. decks.js draws it. Decks are kept in the settings and in backups:
//   { id, name, from, format, at, lead, cards }   from: 'mine', only cards you own, or 'all'. at: the last change. lead: the ids of one or two commanders. combo: its owner says that it has a two-card combo.
//   bracket: the Commander bracket it seemed to fit into when it was saved last
// A card of a deck: { id, name, n, type, cost, mv, ident, legal, any, img, usd }. id: the printing on Scryfall. legal: the letters of the formats it may be
// played in. any: there is no limit to its copies. gc: it is a Game Changer, and turn: it gives an extra turn (brackets.js). usd: what it cost when somebody last looked.
import { bracketOf, givesTurn } from './brackets.js';
export const FORMATS = { commander: { name: 'Commander', letter: 'c', size: 100, most: 1, about: '100 cards, one of each' }, standard: { name: 'Standard', letter: 's', size: 60, most: 4, about: 'At least 60 cards, up to 4 of each' }, free: { name: 'No rules', about: 'Any cards, any number' } };
export const FROM = { mine: 'Cards in my collection', all: 'Free form' };
const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n).trim(), sum = (l, f) => l.reduce((t, x) => t + f(x), 0);
export const tidy = name => clip(name, 50);
export const isBasic = c => /\bBasic\b.*\bLand\b/.test(c.type), front = c => c.name.split(' // ')[0];
export const newDeck = (name, from, format, id = crypto.randomUUID()) => ({ id, name: tidy(name) || 'My deck', from, format, at: Date.now(), lead: [], cards: [] });
// What was saved, if it still looks as expected.
export const clean = v => (Array.isArray(v) ? v : []).filter(d => d?.id && FORMATS[d.format] && FROM[d.from] && Array.isArray(d.cards)).map(d => {
  const cards = d.cards.filter(c => c?.id && c.name && c.n > 0 && Number.isInteger(c.n)).map(c => ({ ...c, type: c.type || '', cost: c.cost || '', mv: +c.mv || 0, ident: c.ident || '', legal: c.legal || '', img: /^https:\/\/cards\.scryfall\.io\//.test(c.img) ? c.img : '' }));
  return { ...d, id: String(d.id), name: tidy(d.name) || 'My deck', at: +d.at || 0, cards, lead: (Array.isArray(d.lead) ? d.lead : []).filter(id => cards.some(c => c.id === id)).slice(0, 2) };
});
// Decks of a backup beside yours. Of the same deck, the one changed last stays.
export const join = (mine, theirs) => theirs.reduce((list, d) => { const i = list.findIndex(o => o.id === d.id); return i < 0 ? [...list, d] : d.at > list[i].at ? list.with(i, d) : list; }, mine);
// A card as facts.js has it becomes one for a deck.
export const entry = (f, img, usd) => ({ id: f.id, name: f.name, n: 0, type: f.type || f.faces[0].type || '', cost: f.cost ?? f.faces[0].cost ?? '', mv: f.mv || 0, ident: f.ident || '', legal: Object.values(FORMATS).filter(o => o.letter && ['legal', 'restricted'].includes(f.legal?.[o.name.toLowerCase()])).map(o => o.letter).join(''), img: img || '', usd: usd ?? null, gc: !!f.flags?.includes('game_changer'), ...(!/Planeswalker/.test(f.type || '') && f.faces.some(x => givesTurn(x.text)) ? { turn: true } : {}), ...(f.faces.some(x => /a deck can have any number of cards named/i.test(x.text || '')) ? { any: true } : {}) });
export const canLead = f => /\bLegendary\b.*\b(Creature\b|(Vehicle|Spacecraft)\b)/.test(f.type || f.faces[0].type || '') && (/Creature/.test(f.type || f.faces[0].type) || (f.pow ?? f.faces[0].pow) != null) || f.faces.some(x => /can be your commander/i.test(x.text || ''));

// The deck as it is saved: with its bracket, if it is for Commander.
export const rated = deck => { const { bracket, ...d } = deck; return d.format === 'commander' && d.cards.length ? { ...d, bracket: bracketOf(d.cards, d.combo).least } : d; };

// Another printing of a card that is in there already is the same card.
export const inside = (deck, c) => deck.cards.find(o => front(o) === front(c)) || null;
export const size = deck => sum(deck.cards, c => c.n);
// How many of a card can go in: no more than you own, if it is a deck of your cards. Basic lands are never short.
export const room = (deck, c, have) => deck.from === 'mine' && !isBasic(c) ? have(front(c)) : 99;
export function put(deck, c, d, have = () => 99) {
  const old = inside(deck, c), n = Math.max(0, Math.min((old?.n || 0) + d, d > 0 ? Math.max(room(deck, c, have), old?.n || 0) : 99));
  const cards = !n ? deck.cards.filter(o => o !== old) : old ? deck.cards.map(o => o === old ? { ...o, n } : o) : [...deck.cards, { ...c, n }];
  return { ...deck, at: Date.now(), cards, lead: deck.lead.filter(id => cards.some(o => o.id === id)) };
}
// Makes a card the commander, or takes that back. There can be two partners: a third one takes the place of the second.
export const lead = (deck, id) => ({ ...deck, at: Date.now(), lead: deck.lead.includes(id) ? deck.lead.filter(x => x !== id) : [...deck.lead.slice(0, 1), id] });
// The colors its commanders allow, as letters of WUBRG, or null without one.
export const identity = deck => { const l = deck.cards.filter(c => deck.lead.includes(c.id)); return deck.format === 'commander' && l.length ? [...'WUBRG'].filter(x => l.some(c => c.ident.includes(x))).join('') : null; };

// Whether a card that was just scanned may go into the deck by itself: null if so, or why not. 'colors': it has one that the commander does not have; a card
// without colors fits everywhere. 'enough': as many as the format allows, or as you own, are in there.
export function refused(deck, c, have) {
  const colors = identity(deck), n = inside(deck, c)?.n || 0, most = FORMATS[deck.format].most;
  if (colors != null && [...c.ident].some(x => !colors.includes(x))) return 'colors';
  return n >= room(deck, c, have) || (most && n >= most && !isBasic(c) && !c.any) ? 'enough' : null;
}

const GROUPS = [['Creatures', /Creature/], ['Planeswalkers', /Planeswalker/], ['Battles', /Battle/], ['Instants', /Instant/], ['Sorceries', /Sorcery/], ['Artifacts', /Artifact/], ['Enchantments', /Enchantment/], ['Lands', /Land/]];
// [name, cards] of each kind, the cheapest to cast first. What is a land is one, whatever else it is; of two-faced cards the front counts.
export function groups(deck) {
  const out = new Map([['Commander', []], ...GROUPS.map(([n]) => [n, []]), ['Others', []]]), by = (a, b) => a.mv - b.mv || a.name.localeCompare(b.name);
  for (const c of deck.cards) { const t = c.type.split(' // ')[0]; out.get(deck.format === 'commander' && deck.lead.includes(c.id) ? 'Commander' : /Land/.test(t) ? 'Lands' : GROUPS.find(([, r]) => r.test(t))?.[0] || 'Others').push(c); }
  return [...out].filter(([, l]) => l.length).map(([n, l]) => [n, l.sort(by)]);
}
// How many cards cost 0, 1, 2, ... 7 or more mana, without lands.
export const curve = deck => deck.cards.reduce((a, c) => { if (!/Land/.test(c.type.split(' // ')[0])) a[Math.min(7, Math.floor(c.mv))] += c.n; return a; }, Array(8).fill(0));
// What the format has to say against the deck, as sentences. It is only said: nothing is forbidden.
export function problems(deck) {
  const f = FORMATS[deck.format], n = size(deck), out = [], list = l => `${l.slice(0, 3).map(front).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`, colors = identity(deck);
  if (!f.size) return out;
  if (deck.format === 'commander' && !deck.lead.length) out.push('No commander yet. Open a legendary creature and tap \u201cMake it my commander\u201d.');
  if (n < f.size) out.push(`${f.size - n} more to go.`); else if (deck.format === 'commander' && n > f.size) out.push(`${n - f.size} too many.`);
  const many = deck.cards.filter(c => c.n > f.most && !isBasic(c) && !c.any), off = colors == null ? [] : deck.cards.filter(c => [...c.ident].some(x => !colors.includes(x))), not = deck.cards.filter(c => !c.legal.includes(f.letter) && !isBasic(c));
  if (many.length) out.push(`More than ${f.most === 1 ? 'one' : f.most} of ${list(many)}.`);
  if (off.length) out.push(`Not in the colors of your commander: ${list(off)}.`);
  if (not.length) out.push(`Not legal in ${f.name}: ${list(not)}.`);
  return out;
}
// The list as other apps and shops read it.
export const asText = deck => groups(deck).flatMap(([, l]) => l).map(c => `${c.n} ${front(c)}`).join('\n');

// ---------- asking for cards ----------
export const KINDS = { '': 'All cards', lead: 'Commanders', creature: 'Creatures', instant: 'Instants', sorcery: 'Sorceries', artifact: 'Artifacts', enchantment: 'Enchantments', planeswalker: 'Planeswalkers', land: 'Non-basic lands' };
// What is asked of Scryfall, or of the search of My Collection, which reads the same. q: what was typed. raw: it is a search in Scryfall's way already.
// where: 'both', 'name' or 'text', the rules text. colors: letters of WUBRGC that are picked: nothing outside of them. legal: a format.
export function query({ q = '', raw = false, where = 'both', colors = '', kind = '', legal = '' }) {
  const t = q.replace(/["\u201c\u201d\\]/g, ' ').replace(/\s+/g, ' ').trim(), words = t.split(' '), each = k => words.map(w => `${k}:"${w}"`).join(' '), out = [], wubrg = colors.replace('C', '');
  if (raw) out.push(/\bor\b/i.test(q) ? `(${q.trim()})` : q.trim());
  else if (t) { const name = each('name'), text = words.length > 1 ? `(o:"${t}" or (${each('o')}))` : each('o'); out.push(where === 'name' ? name : where === 'text' ? text : `((${name}) or ${text})`); }
  if (wubrg) out.push(`id<=${wubrg.toLowerCase()}`); else if (colors) out.push('id:c');
  if (kind === 'lead') out.push('((t:legendary (t:creature or t:vehicle or t:spacecraft)) or o:"can be your commander")'); else if (kind === 'land') out.push('t:land -t:basic'); else if (kind) out.push(`t:${kind}`);
  if (legal) out.push(`f:${legal}`);
  return out.join(' ');
}
// Text with signs like {2}{W} in it, taken apart: [text or { sign }].
export const signs = text => String(text || '').split(/(\{[^{}]{1,6}\})/).filter(Boolean).map(p => /^\{.+\}$/.test(p) ? { sign: p.slice(1, -1) } : p);
