// node --test test/deck.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../js/deck.js';
import { factsOf } from '../js/facts.js';
import { compile, searches } from '../js/query.js';
import { terms as a } from '../js/terms-text.js'; import { terms as b } from '../js/terms-mana.js'; import { terms as c } from '../js/terms-rest.js';

const raw = (name, type, cost, mv, ident, text = '', more = {}) => ({ id: `id-${name}`, name, type_line: type, mana_cost: cost, cmc: mv, color_identity: [...ident], colors: [...ident], oracle_text: text, legalities: { commander: 'legal', standard: 'not_legal' }, ...more });
const CARDS = { jin: raw('Jin-Gitaxias, Progress Tyrant', 'Legendary Creature \u2014 Phyrexian Praetor', '{5}{U}{U}', 7, 'U', 'Whenever you cast an artifact, instant, or sorcery spell, copy that spell.'), ring: raw('Sol Ring', 'Artifact', '{1}', 1, '', '{T}: Add {C}{C}.'), seas: raw('Ominous Seas', 'Enchantment', '{1}{U}', 2, 'U', 'Whenever you draw a card, put a foreshadow counter on Ominous Seas.'), bolt: raw('Lightning Bolt', 'Instant', '{R}', 1, 'R', 'Lightning Bolt deals 3 damage to any target.'), rats: raw('Relentless Rats', 'Creature \u2014 Rat', '{1}{B}{B}', 3, 'B', 'A deck can have any number of cards named Relentless Rats.'), isle: raw('Island', 'Basic Land \u2014 Island', '', 0, 'U'), lair: raw('Dryad Arbor', 'Land Creature \u2014 Forest Dryad', '', 0, 'G'), banned: raw('Black Lotus', 'Artifact', '{0}', 0, '', '', { legalities: { commander: 'banned' } }) };
const facts = Object.fromEntries(Object.entries(CARDS).map(([k, v]) => [k, factsOf({ ...v, id: `id-${k}` })])), e = k => D.entry(facts[k], 'https://cards.scryfall.io/small/x.jpg', 1);
const deck = (from, format, ...l) => l.reduce((d, [k, n]) => D.put(d, e(k), n), D.newDeck('Test', from, format, 'd'));

test('cards go in and out', () => {
  let d = deck('all', 'free', ['ring', 2], ['bolt', 1]); assert.equal(D.size(d), 3); d = D.put(d, { ...e('ring'), id: 'another printing' }, 1); assert.equal(d.cards.length, 2, 'the same card, whatever the printing'); assert.equal(D.inside(d, e('ring')).n, 3);
  d = D.put(d, e('bolt'), -1); assert.equal(D.inside(d, e('bolt')), null); assert.equal(D.size(D.put(d, e('bolt'), -5)), 3);
});
test('a deck of your own cards has no more than you own, but any number of basic lands', () => {
  const have = n => ({ 'Sol Ring': 2 })[n] || 0; let d = D.newDeck('', 'mine', 'free'); assert.equal(d.name, 'My deck'); for (let i = 0; i < 5; i++) d = D.put(d, e('ring'), 1, have); assert.equal(D.size(d), 2); d = D.put(d, e('bolt'), 1, have); assert.equal(D.size(d), 2);
  d = D.put(d, e('isle'), 20, have); assert.equal(D.size(d), 22); d = D.put(d, e('ring'), 1, () => 0); assert.equal(D.inside(d, e('ring')).n, 2, 'what was there before you gave cards away stays'); assert.equal(D.inside(D.put(d, e('ring'), -1, () => 0), e('ring')).n, 1);
});
test('commanders and their colors', () => {
  let d = deck('all', 'commander', ['jin', 1], ['ring', 1], ['bolt', 1]); assert.equal(D.identity(d), null); d = D.lead(d, 'id-jin'); assert.equal(D.identity(d), 'U'); assert.ok(D.canLead(facts.jin) && !D.canLead(facts.ring));
  assert.match(D.problems(d).join(' '), /97 more to go.*Not in the colors of your commander: Lightning Bolt/); assert.equal(D.groups(d)[0][0], 'Commander'); d = D.lead(D.lead(d, 'id-ring'), 'id-bolt'); assert.deepEqual(d.lead, ['id-jin', 'id-bolt']); assert.deepEqual(D.put(d, e('jin'), -1).lead, ['id-bolt'], 'gone from the deck, it is no commander');
});
test('what the format says', () => {
  const d = D.lead(deck('all', 'commander', ['jin', 1], ['ring', 2], ['rats', 30], ['isle', 66], ['banned', 1]), 'id-jin'), p = D.problems(d).join(' '); assert.ok(!/to go|too many/.test(p)); assert.match(p, /More than one of Sol Ring\./); assert.match(p, /Not legal in Commander: Black Lotus\./); assert.ok(!/Island|one of [^.]*Rats/.test(p));
  assert.deepEqual(D.problems(D.lead(deck('all', 'commander', ['jin', 1], ['ring', 1], ['isle', 98]), 'id-jin')), []); assert.match(D.problems(deck('all', 'standard', ['ring', 5])).join(' '), /55 more.*More than 4 of Sol Ring.*Not legal in Standard/); assert.deepEqual(D.problems(deck('all', 'free', ['ring', 9])), []);
});
test('kinds, curve and the list as text', () => {
  const d = deck('all', 'free', ['jin', 1], ['ring', 4], ['seas', 2], ['isle', 9], ['lair', 1]); assert.deepEqual(D.groups(d).map(([n, l]) => `${n} ${l.length}`), ['Creatures 1', 'Artifacts 1', 'Enchantments 1', 'Lands 2']); assert.deepEqual(D.curve(d), [0, 4, 2, 0, 0, 0, 0, 1]); assert.match(D.asText(d), /^1 Jin-Gitaxias, Progress Tyrant\n4 Sol Ring\n/);
});
test('what was saved, and decks from a backup', () => {
  const d = deck('mine', 'commander', ['ring', 1]); assert.deepEqual(D.clean(JSON.parse(JSON.stringify([d]))), [d]); assert.deepEqual(D.clean([null, {}, { ...d, format: 'x' }, 5]), []); assert.deepEqual(D.clean('x'), []); assert.equal(D.clean([{ ...d, cards: [...d.cards, { id: 'x', name: 'X', n: -1 }], lead: ['gone'] }])[0].cards.length, 1); assert.equal(D.clean([{ ...d, cards: [{ ...d.cards[0], img: 'https://evil/x' }] }])[0].cards[0].img, '');
  const later = { ...d, name: 'Later', at: d.at + 5 }, other = { ...d, id: 'o' }; assert.deepEqual(D.join([d], [later, other]).map(x => x.name), ['Later', 'Test']); assert.deepEqual(D.join([later], [d]), [later]);
});
test('a search finds the right ones, in the collection too', () => {
  const find = o => { const q = D.query({ ...o, raw: searches(o.q || '', a, b, c) }); const { test: t, notes } = compile(q, a, b, c); assert.deepEqual(notes, [], q); return Object.keys(facts).filter(k => t(facts[k])).sort().join(); };
  assert.equal(find({ q: 'draw a card' }), 'seas'); assert.equal(find({ q: 'bolt' }), 'bolt'); assert.equal(find({ q: 'spell copy', where: 'text' }), 'jin', 'the words in any order'); assert.equal(find({ q: 'damage', where: 'name' }), ''); assert.equal(find({ q: 'relentless rats' }), 'rats');
  assert.equal(find({ colors: 'U' }), 'banned,isle,jin,ring,seas', 'nothing outside of the color, colorless is fine'); assert.equal(find({ colors: 'C' }), 'banned,ring'); assert.equal(find({ kind: 'lead' }), 'jin'); assert.equal(find({ kind: 'artifact', legal: 'commander' }), 'ring'); assert.equal(find({ kind: 'land' }), 'lair', 'without the basic ones'); assert.equal(find({ q: 't:instant or t:enchantment', colors: 'U' }), 'seas'); assert.equal(find({ q: 'mv>=3' }), 'jin,rats');
  assert.equal(D.query({ q: 'say "hi" ' }), '((name:"say" name:"hi") or (o:"say hi" or (o:"say" o:"hi")))'); assert.equal(D.query({}), '');
});
test('mana signs in a text', () => assert.deepEqual(D.signs('{T}: Add {C}{C}.'), [{ sign: 'T' }, ': Add ', { sign: 'C' }, { sign: 'C' }, '.']));
test('decks are in the backup, and an old backup has none', async () => {
  const { saveBackup, readBackup } = await import('../js/backup.js'), d = deck('all', 'commander', ['jin', 1], ['isle', 9]), file = more => saveBackup({ sets: [], scans: [], owned: [], ...more }, { made: 1, day: 'today', address: 'https://x/' });
  assert.deepEqual((await readBackup(await file({ decks: [d] }))).decks, [d]); assert.deepEqual((await readBackup(await file({}))).decks, []);
});
test('what may go in straight from the scanner', () => {
  const have = () => 1; let d = D.lead(deck('all', 'commander', ['jin', 1]), 'id-jin'); assert.deepEqual(['seas', 'ring', 'isle', 'bolt', 'rats', 'jin'].map(k => D.refused(d, e(k), have)), [null, null, null, 'colors', 'colors', 'enough']);
  d = D.put(d, e('ring'), 1); assert.equal(D.refused(d, e('ring'), have), 'enough'); d = D.put(d, e('isle'), 30); assert.equal(D.refused(d, e('isle'), have), null);
  assert.equal(D.refused(deck('all', 'commander', ['ring', 1]), e('bolt'), have), null, 'no commander yet: any color'); assert.equal(D.refused(deck('all', 'standard', ['bolt', 3]), e('bolt'), have), null); assert.equal(D.refused(deck('all', 'standard', ['bolt', 4]), e('bolt'), have), 'enough'); assert.equal(D.refused(deck('mine', 'free', ['bolt', 1]), e('bolt'), have), 'enough'); assert.equal(D.refused(deck('all', 'free', ['bolt', 9]), e('bolt'), have), null);
});
