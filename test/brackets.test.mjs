// node --test test/brackets.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mark, bracketOf, givesTurn, BRACKETS } from '../js/brackets.js';
import { rated, newDeck } from '../js/deck.js';
const cards = (...n) => n.map(name => ({ id: name, name, n: 1, type: '', ident: '' })), least = (...n) => bracketOf(cards(...n)).least;

test('the official limits', () => {
  assert.equal(least('Sol Ring', 'Forest', 'Cultivate'), 2, 'Sol Ring is no Game Changer'); assert.equal(least('Rhystic Study'), 3); assert.equal(least('Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift'), 3, 'up to three'); assert.equal(least('Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift', 'Farewell'), 4);
  assert.equal(least('Ancient Tomb'), 4, 'permanent fast mana is not for bracket 3'); assert.equal(least('Ancient Tomb', 'Chrome Mox', 'Mox Opal'), 4); assert.equal(least('Ancient Tomb', 'Chrome Mox', 'Mox Opal', 'Mana Vault'), 5, 'up to three of those');
  const six = ['Rhystic Study', 'Demonic Tutor', 'Cyclonic Rift', 'Farewell', 'Entomb', 'Gamble']; assert.equal(least(...six), 4); assert.equal(least(...six, 'Humility'), 5); assert.equal(least('Armageddon'), 5, 'no mass land denial in bracket 4'); assert.equal(least('Winter Orb'), 5); const choke = bracketOf(cards('Choke')); assert.equal(choke.least, 2); assert.match(choke.why[0].text, /Choke: .*ask at the table/);
});
test('extra turns and combos', () => {
  assert.equal(least('Time Warp'), 2, 'one is fine'); assert.equal(least('Time Warp', 'Temporal Mastery'), 4); assert.equal(bracketOf(cards('Forest'), true).least, 4); assert.equal(least("Thassa's Oracle"), 3); const r = bracketOf(cards("Thassa's Oracle", 'Demonic Consultation')); assert.equal(r.least, 4); assert.match(r.why[0].text, /two-card combo: Demonic Consultation and Thassa's Oracle, wins the game/); assert.equal(least('Saheeli Rai', 'Felidar Guardian'), 4); assert.equal(least('Saheeli Rai'), 2); const m = bracketOf(cards('Isochron Scepter', 'Dramatic Reversal')); assert.equal(m.least, 2, 'needs more than the two'); assert.match(m.why[0].text, /^Maybe a two-card combo/);
  for (const t of ['Take an extra turn after this one.', 'Target creature... Take two extra turns after this one.', '{T}: You take an extra turn after this one.']) assert.ok(givesTurn(t), t); for (const t of ["Your opponents can't take extra turns.", 'If an opponent would begin an extra turn, that player skips that turn instead.', 'Target opponent takes an extra turn.', '']) assert.ok(!givesTurn(t), t);
});
test('what a card says', () => {
  assert.deepEqual(mark({ name: 'Mox Diamond' }), { what: 'Game Changer', kind: 'Fast mana', least: 4 }); assert.equal(mark({ name: "Tergrid, God of Fright // Tergrid's Lantern" }).least, 3); assert.equal(mark({ name: 'Forest' }), null);
  assert.deepEqual(mark({ name: 'A new one', gc: true }), { what: 'Game Changer', kind: '', least: 3 }); assert.equal(mark({ name: 'Gamble', gc: false }), null, 'off the list again'); assert.equal(Object.keys(BRACKETS).length, 5);
});
test('a deck is saved with its bracket', () => {
  const d = { ...newDeck('x', 'all', 'commander'), cards: cards('Ancient Tomb') }; assert.equal(rated(d).bracket, 4); assert.equal(rated({ ...d, format: 'standard', bracket: 4 }).bracket, undefined); assert.equal(rated({ ...d, cards: [], bracket: 4 }).bracket, undefined);
});
