// The search box of My Collection: names and numbers, and searches written the way Scryfall has them, like o:"draw a card" t:creature.
// query.js takes such a search apart, the terms-*.js files know what each part means, and texts.js has the texts of the cards.
import { compile, searches, fold } from './query.js';
import { terms as text } from './terms-text.js';
import { terms as mana } from './terms-mana.js';
import { terms as rest } from './terms-rest.js';
import { gather } from './texts.js';
const TERMS = [text, mana, rest];

export const isSearch = q => searches(q, ...TERMS);
// Cards by name, every word somewhere in it, or by number. The number comes first.
export function byName(cards, q) {
  const words = fold(q).split(/\s+/).filter(Boolean), num = fold(q).replace(/^#/, ''), exact = cards.filter(c => c.num.toLowerCase() === num);
  return !words.length ? cards : [...exact, ...cards.filter(c => !exact.includes(c) && words.every(w => fold(c.name).includes(w)))];
}
const RARITY = ['common', 'uncommon', 'rare', 'special', 'mythic', 'bonus'], number = v => v == null ? null : parseFloat(v) || 0;
// What order:... sorts by. Cards without the value come last.
const ORDER = { name: f => fold(f.name), cmc: f => f.mv, mv: f => f.mv, manavalue: f => f.mv, power: f => number(f.pow ?? f.faces[0].pow), toughness: f => number(f.tou ?? f.faces[0].tou), usd: f => f.own.usd, cad: f => f.own.cad, price: f => f.own.cad, rarity: f => RARITY.indexOf(f.rarity), released: f => f.at, edhrec: f => f.edh, artist: f => fold(f.faces[0].artist || ''), copies: f => f.own.n + f.own.f };
const DOWN = new Set(['usd', 'cad', 'price', 'rarity', 'released', 'copies', 'power', 'toughness']); // the highest first, unless dir:asc

// The cards that a search finds. own(card): what the app knows of your copies, as { n, f, usd, cad }. progress(done, all) while texts are fetched.
// Returns { found, notes, lacking }: sentences about what was left out, and of how many cards the text is not on the phone.
export async function look(q, cards, own, progress) {
  const { test, notes, options } = compile(q, ...TERMS), { facts, lacking } = await gather(cards.map(c => c.id), { progress }), by = ORDER[options.order];
  for (const c of cards) { const f = facts.get(c.id); if (f) f.own = own(c); }
  let found = test ? cards.filter(c => facts.has(c.id) && test(facts.get(c.id))) : cards;
  if (options.order && !by && options.order !== 'set') notes.push(`Sorting by \u201c${options.order}\u201d is not possible here.`);
  if (by) {
    const up = options.dir ? options.dir === 'asc' : !DOWN.has(options.order), value = new Map(found.map(c => [c, facts.has(c.id) ? by(facts.get(c.id)) : null]));
    found = [...found].sort((a, b) => { const x = value.get(a), y = value.get(b); return x == null || y == null ? (x == null) - (y == null) : (x < y ? -1 : x > y ? 1 : 0) * (up ? 1 : -1); });
  }
  return { found, notes, lacking };
}
// Gets the texts of cards onto the phone beforehand, so that a search is quick, and works without internet later.
export const prepare = cards => gather(cards.map(c => c.id));

export const EXAMPLES = [
  ['o:"draw a card"', 'has these words in its rules text'], ['o:flying t:creature', 'creatures with flying in their text'], ['kw:trample pow>=4', 'trample, and a power of 4 or more'], ['c:green mv<=2', 'green, for two mana or less'],
  ['t:instant or t:sorcery', 'one or the other'], ['o:destroy -c:black', 'destroys something, but is not black'], ['id<=ub t:legendary', 'legends for a blue and black Commander deck'], ['r:mythic', 'mythic rares'], ['cad>=5 order:cad', 'worth five dollars or more, the dearest first'], ['copies>1', 'more than one copy'],
];
