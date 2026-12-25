// node --test test/terms-rest.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../js/query.js';
import { terms } from '../js/terms-rest.js';

// Small cards as facts.js describes them, each known by a letter: made up, but with the texts of real ones.
const card = (letter, name, type, text, more = {}) => { const { cost, pow, tou, wm, flavor, ...rest } = more, names = name.split(' // '), types = type.split(' // '), says = text.split(' // '); return { letter, name, type, kw: [], layout: 'normal', border: 'black', frame: '2015', finishes: ['nonfoil', 'foil'], games: ['paper'], legal: { vintage: 'legal', commander: 'legal' }, flags: [], ...rest, faces: names.map((n, i) => ({ name: n, type: types[i], text: says[i] || undefined, cost: i ? '' : cost ?? '{1}{G}', pow: i ? undefined : pow, tou: i ? undefined : tou, wm, flavor })) }; };
const alpha = { set: 'lea', sn: 'Limited Edition Alpha', st: 'core', at: '1993-08-05', frame: '1993', finishes: ['nonfoil'] }, horizons = { set: 'mh2', sn: 'Modern Horizons 2', st: 'draft_innovation', at: '2021-06-18' }, war = { set: 'war', sn: 'War of the Spark', st: 'expansion', at: '2019-05-03' };
const cards = [
  card('a', 'Bears', 'Creature — Bear', '', { ...alpha, num: '199', rarity: 'common', pow: '2', tou: '2', mv: 2, own: { n: 3, f: 0, usd: 5.5, cad: 7.624 } }),
  card('b', 'Ring', 'Artifact', '{T}: Add {C}{C}.', { ...alpha, num: '270', rarity: 'uncommon', cost: '{1}', mv: 1, legal: { vintage: 'restricted', legacy: 'banned', commander: 'legal' }, flags: ['game_changer'], own: { n: 1, f: 0, usd: 1250, cad: 1732 } }),
  card('c', 'Knight', 'Creature — Human Knight', 'First strike\nCycling {2} ({2}, Discard this card: Draw a card.)', { ...horizons, num: '35', rarity: 'uncommon', frame: '1997', kw: ['First strike', 'Cycling'], promos: ['boosterfun'], finishes: ['nonfoil', 'foil', 'etched'], flags: ['reprint'], own: { n: 0, f: 2, usd: 0.25 } }),
  card('d', 'Atla, the Party', 'Legendary Creature — Human Warrior', 'Whenever Atla attacks, choose one —\n• Draw a card.\n• You gain 2 life.', { ...war, num: '208', rarity: 'mythic', cost: '{R/W}', effects: ['legendary', 'showcase'], legal: { commander: 'legal', brawl: 'legal' }, flags: ['promo'], flavor: 'Hello.' }),
  card('e', 'Karn', 'Legendary Planeswalker — Karn', '+1: Choose any number of target cards.', { ...war, num: '1★', rarity: 'rare', lang: 'ja', promos: ['jpwalker'], legal: { commander: 'legal', brawl: 'legal', oathbreaker: 'legal' }, flags: ['booster', 'story_spotlight'] }),
  card('f', 'Smashing // Pass', 'Sorcery // Land', 'It deals X damage. // As this land enters, you may pay 3 life. If you don\'t, it enters tapped.\n{T}: Add {R}.', { ...horizons, num: '119s', rarity: 'mythic', layout: 'modal_dfc', wm: 'boros' }),
  card('g', 'Vents', 'Land — Island Mountain', '({T}: Add {U} or {R}.)\nAs this land enters, you may pay 2 life. If you don\'t, it enters tapped.', { ...war, num: '257', rarity: 'rare', border: 'borderless', cost: '' }),
  card('h', 'Mesa', 'Land', '{T}, Pay 1 life, Sacrifice Mesa: Search your library for a Mountain or Plains card, put it onto the battlefield, then shuffle.', { ...horizons, num: 'MH2-119', rarity: 'rare', cost: '' }),
  card('i', 'Giant // Stomp', 'Creature — Giant // Instant — Adventure', ' // Stomp deals 2 damage.', { ...horizons, num: '12', rarity: 'rare', layout: 'adventure', cost: '{2}{R/P}' }),
  card('j', 'Swap', 'Kindred Instant — Shapeshifter', 'Changeling (This card is every creature type.)\nExile target creature.', { ...horizons, num: '690', rarity: 'uncommon', kw: ['Changeling'], games: ['paper', 'mtgo'] }),
  card('k', 'Clown', 'Creature — Clown Robot', 'Juggle.', { set: 'unf', sn: 'Unfinity', st: 'funny', at: '2022-10-07', num: '3', rarity: 'common', stamp: 'acorn', legal: {} }),
  card('l', 'Halls', 'Land', 'This land enters tapped.\nWhen this land enters, you gain 1 life.\n{T}: Add {R} or {W}.', { set: 'tmt', sn: 'Teenage Mutant Ninja Turtles', st: 'expansion', at: '2026-03-06', num: '183', rarity: 'common', promos: ['universesbeyond'], cost: '' }),
], hits = q => { const { test, notes } = compile(q, terms); assert.deepEqual(notes, [], q); return cards.filter(test).map(c => c.letter).join(''); };
const says = q => { const { test, notes } = compile(q, terms); assert.equal(test, null, q); assert.equal(notes.length, 1, q); return notes[0]; };
const same = (...pairs) => { for (const [q, want] of pairs) assert.equal(hits(q), want, q); };

test('sets, numbers and rarity', () => {
  same(['e:lea', 'ab'], ['s:MH2', 'cfhij'], ['set=war', 'deg'], ['edition!=mh2', 'abdegkl'], ['e:alpha', 'ab'], ['e:"war of the spark"', 'deg'], ['e:"horizons"', 'cfhij'], ['e:xyz', ''], ['st:core', 'ab'], ['st:draft_innovation', 'cfhij'], ['settype:"draft innovation"', 'cfhij'], ['st:funny', 'k']);
  same(['cn:119', 'fh'], ['cn:119s', 'f'], ['number:1', 'e'], ['cn:1★', 'e'], ['cn:1*', 'e'], ['cn>=257', 'bgj'], ['cn<12', 'ek'], ['cn!=119 e:mh2', 'cij']);
  same(['r:common', 'akl'], ['r:m', 'df'], ['r>uncommon', 'defghi'], ['r>=mythic', 'df'], ['r<rare', 'abcjkl'], ['rarity!=c e:lea', 'b'], ['r:"mythic rare"', 'df']);
});
test('formats', () => same(['f:vintage e:lea', 'ab'], ['f:legacy', ''], ['banned:legacy', 'b'], ['restricted:vintage', 'b'], ['f:edh -f:commander', ''], ['legal:brawl', 'de'], ['-f:vintage', 'dek'], ['format!=commander', 'k']));
test('dates', () => {
  same(['year:1993', 'ab'], ['year>=2022', 'kl'], ['date:2021', 'cfhij'], ['date>2021', 'kl'], ['date<=2021 -e:lea', 'cdefghij'], ['date:2019-05', 'deg'], ['date>=2019-05-03 date<2021-6-18', 'deg'], ['date>2021-06-18', 'kl'], ['date<now', 'abcdefghij' + (Date.now() > Date.parse('2022-10-08') ? 'k' : '') + (Date.now() > Date.parse('2026-03-07') ? 'l' : '')]);
});
test('what cards are worth, and how many you have', () => {
  same(['usd>5', 'ab'], ['usd=5.5', 'a'], ['usd<1', 'c'], ['usd<=$0,25', 'c'], ['usd>1,000', 'b'], ['cad:7.62', 'a'], ['price>=7.62', 'ab'], ['cad>0', 'ab'], ['copies>1', 'ac'], ['copies=1', 'b'], ['foils>0', 'c'], ['copies:0', 'defghijkl']);
});
test('language, border, frame, stamp, game and layout', () => {
  same(['lang:ja', 'e'], ['language:japanese', 'e'], ['lang:en e:war', 'dg'], ['lang:any e:war', 'deg'], ['border:borderless', 'g'], ['border!=black', 'g'], ['stamp:acorn', 'k'], ['game:mtgo', 'j'], ['layout:adventure', 'i'], ['layout:mdfc', 'f']);
  same(['frame:1993', 'ab'], ['frame:old', 'abc'], ['frame:new e:mh2', 'fhij'], ['frame:showcase', 'd'], ['frame:legendary', 'd']);
});
test('is: kinds of cards', () => {
  same(['is:permanent', 'abcdefghikl'], ['is:spell', 'abcdefijk'], ['is:historic', 'bde'], ['is:bear', 'a'], ['is:vanilla', 'ai'], ['is:frenchvanilla', 'c'], ['is:modal', 'd'], ['is:hybrid', 'd'], ['is:phyrexian', 'i'], ['is:party', 'd'], ['is:outlaw', 'j']);
  same(['is:commander', 'd'], ['is:brawler', 'de'], ['is:oathbreaker', 'e'], ['is:gamechanger', 'b'], ['is:funny', 'k'], ['is:ub', 'l'], ['is:legendary', 'de'], ['is:mdfc', 'f'], ['is:dfc', 'f'], ['is:adventure', 'i']);
  same(['not:permanent', 'j'], ['-is:permanent', 'j'], ['-not:permanent is:bear', 'a']);
});
test('is: how it was printed', () => same(['is:reprint', 'c'], ['not:foil', 'ab'], ['is:etched', 'c'], ['is:old', 'abc'], ['is:showcase', 'd'], ['is:borderless', 'g'], ['is:promo', 'd'], ['is:spotlight', 'e'], ['is:booster', 'e'], ['is:boosterfun', 'c'], ['is:jp-walker', 'e'], ['is:atypical', 'cdg'], ['is:surgefoil', ''], ['has:watermark', 'f'], ['has:flavor', 'd'], ['is:paper is:mtgo', 'j']));
test('is: lands by their text', () => {
  same(['is:shockland', 'g'], ['is:fetchland', 'h'], ['is:gainland', 'l'], ['is:tapland', 'l'], ['is:dual', ''], ['is:triome', ''], ['is:scryland', '']);
  // Each is found with its own word, and with none of the others.
  const WORDS = 'dual fetchland shockland bikeland checkland fastland slowland painland gainland scryland surveilland triland creatureland bondland filterland triome tangoland bounceland canopyland snarl storageland pathway'.split(' ');
  const land = (word, type, text) => { const c = card('x', 'Some Land', type, text); assert.deepEqual(WORDS.filter(w => compile(`is:${w}`, terms).test(c)), [word]); };
  land('dual', 'Land — Mountain Plains', '({T}: Add {R} or {W}.)'); land('checkland', 'Land', 'This land enters tapped unless you control an Island or a Swamp.\n{T}: Add {U} or {B}.'); land('fastland', 'Land', 'This land enters tapped unless you control two or fewer other lands.\n{T}: Add {B} or {R}.'); land('slowland', 'Land', 'This land enters tapped unless you control two or more other lands.\n{T}: Add {B} or {G}.');
  land('painland', 'Land', '{T}: Add {C}.\n{T}: Add {W} or {U}. This land deals 1 damage to you.'); land('scryland', 'Land', 'This land enters tapped.\nWhen this land enters, scry 1. (Look at the top card of your library.)\n{T}: Add {R} or {G}.'); land('surveilland', 'Land — Mountain Forest', '({T}: Add {R} or {G}.)\nThis land enters tapped.\nWhen this land enters, surveil 1.'); land('bikeland', 'Land — Swamp Mountain', '({T}: Add {B} or {R}.)\nThis land enters tapped.\nCycling {2} ({2}, Discard this card: Draw a card.)');
  land('triome', 'Land — Plains Swamp Forest', '({T}: Add {W}, {B}, or {G}.)\nThis land enters tapped.\nCycling {3} ({3}, Discard this card: Draw a card.)'); land('triland', 'Land', 'This land enters tapped.\n{T}: Add {W}, {U}, or {B}.'); land('creatureland', 'Land', '{T}: Add {C}.\n{1}: Some Land becomes a 2/2 Assembly-Worker artifact creature until end of turn. It\'s still a land.'); land('bondland', 'Land', 'This land enters tapped unless you have two or more opponents.\n{T}: Add {G} or {W}.');
  land('filterland', 'Land', '{T}: Add {C}.\n{U/R}, {T}: Add {U}{U}, {U}{R}, or {R}{R}.'); land('tangoland', 'Land — Forest Plains', '({T}: Add {G} or {W}.)\nThis land enters tapped unless you control two or more basic lands.'); land('bounceland', 'Land', 'This land enters tapped.\nWhen this land enters, return a land you control to its owner\'s hand.\n{T}: Add {W}{U}.');
});
test('a value that makes no sense is explained in plain words', () => {
  for (const [q, why] of [['r:purple', /“purple” is not a rarity.*common, uncommon, rare/], ['f:kitchen', /“kitchen” is not a format/], ['date:soon', /“soon” is not a date.*2024-05-01/], ['date:2024-13', /not a date/], ['year:98', /not a year/], ['usd>cheap', /“cheap” is not a price.*usd>5/], ['copies>few', /not a number of cards/], ['cn:abc', /not a card number/], ['lang:klingon', /not a language/], ['border:pink', /not a border.*black, white/], ['frame:round', /not a frame/], ['st:big', /not a kind of set/], ['layout:upside', /not a layout/], ['game:chess', /not a game/], ['stamp:wax', /not a security stamp/], ['e>neo', /“>” is for numbers.*e:neo/], ['is:awesome', /does not know what “awesome” means/], ['not:awesome', /awesome/]]) assert.match(says(q), why, q);
  for (const q of ['art:dragon', 'function:removal', 'cube:vintage', 'eur>5', 'tix<1', 'in:lea', 'new:art', 'is:unique', 'block:zen']) { const note = says(q); assert.match(note, /was left out: [a-z].*[a-z]\.$/, note); assert.doesNotMatch(note, /undefined|not something this search knows/, note); }
});
