// node --test test/folders.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { clean, tidy, make, named, rename, remove, add, takeOut, leave, holding, follow, join, differing, know } from '../js/folders.js';

const say = list => list.map(f => `${f.name}: ${f.cards.join(' ')}`).join(' | ');
test('making, filling and naming folders', () => {
  let { list, folder } = make([], '  To   trade '); assert.equal(folder.name, 'To trade'); assert.equal(make(list, 'TO TRADE').folder, folder, 'the same name is the same folder'); assert.equal(make(list, 'TO TRADE').list, list); assert.equal(make(list, '  ').folder, null);
  list = add(list, folder.id, ['a', 'b']); list = add(list, folder.id, ['c', 'a']); assert.equal(say(list), 'To trade: c a b', 'the newest first, none twice');
  const m = make(list, 'Deck'); list = add(m.list, m.folder.id, ['b']); assert.equal(say(list), 'Deck: b | To trade: c a b'); assert.deepEqual(holding(list, 'b').map(f => f.name), ['Deck', 'To trade']); assert.equal(holding(list, 'x').length, 0);
  assert.equal(say(takeOut(list, folder.id, ['a', 'x'])), 'Deck: b | To trade: c b'); assert.equal(rename(list, folder.id, 'deck'), null, 'taken'); assert.equal(rename(list, folder.id, ' '), null); assert.equal(say(rename(list, folder.id, 'to Trade!')), 'Deck: b | to Trade!: c a b'); assert.equal(say(rename(list, folder.id, 'TO TRADE')), 'Deck: b | TO TRADE: c a b', 'its own name, written another way');
  assert.equal(say(remove(list, folder.id)), 'Deck: b'); assert.equal(tidy('x'.repeat(60)).length, 40); assert.equal(named(list, 'nothing'), null);
});
test('a card that turns out to be another printing keeps its place', () => { const list = [{ id: '1', name: 'A', cards: ['a', 'b', 'c'] }, { id: '2', name: 'B', cards: ['c'] }]; assert.equal(say(follow(list, 'b', 'z')), 'A: a z c | B: c'); assert.equal(say(follow(list, 'b', 'c')), 'A: a c | B: c'); });
test('folders of a backup', () => {
  const mine = [{ id: '1', name: 'Trade', cards: ['a'] }], theirs = [{ id: '1', name: 'Deck', cards: ['b'] }, { id: '9', name: 'trade', cards: ['c', 'a'] }];
  const both = join(mine, theirs); assert.equal(say(both), 'Trade: a c | Deck: b'); assert.equal(new Set(both.map(f => f.id)).size, 2, 'another folder with the same id gets a new one'); assert.equal(say(join([], theirs)), 'Deck: b | trade: c a', 'in their order'); assert.equal(say(join(both, theirs)), say(both), 'twice changes nothing');
  assert.equal(differing(both, both), 0); assert.equal(differing([{ id: 'x', name: 'Trade', cards: ['c', 'a'] }, both[1]], both), 0, 'in another order'); assert.equal(differing(mine, both), 2);
});
test('what was saved is checked', () => { assert.deepEqual(clean(null), []); assert.deepEqual(clean([{ id: 1, name: ' A ', cards: ['x', 'x', 5] }, { name: 'no id', cards: [] }, { id: '2', name: '', cards: [] }, { id: '3', name: 'B' }, null]), [{ id: '1', name: 'A', cards: ['x'] }]); });
test('a card that is not yours any more leaves every folder', () => { const list = [{ id: '1', name: 'A', cards: ['a', 'b', 'c'] }, { id: '2', name: 'B', cards: ['c'] }, { id: '3', name: 'C', cards: ['x'] }], left = leave(list, ['c', 'a', 'q']); assert.equal(say(left), 'A: b | B:  | C: x'); assert.equal(left[2], list[2], 'untouched ones stay as they are'); });
test('what is scanned into a folder', async () => {
  const { sortIn } = await import('../js/folders.js'), f = (cards, id = 'f') => ({ id, name: id, cards }), sure = card => ({ status: 'sure', card }), idOf = x => x.card, inside = l => l[0].cards;
  const page = { to: 'f', slots: [sure('a'), sure('b'), { status: 'check', card: 'c' }, { status: 'empty' }] }; let l = sortIn([f(['b', 'z']), f([], 'g')], page, idOf);
  assert.deepEqual([...inside(l)].sort(), ['a', 'b', 'z']); assert.deepEqual(l[1].cards, []);
  page.slots[2].status = 'sure'; l = sortIn(l, page, idOf); assert.ok(inside(l).includes('c'), 'told later');
  l = [f(inside(l).filter(c => c !== 'a'))]; assert.ok(!inside(sortIn(l, page, idOf)).includes('a'), 'taken out by hand: stays out');
  page.slots[2].card = 'd'; page.slots[1].card = 'e'; l = sortIn(l, page, idOf); assert.deepEqual([...inside(l)].sort(), ['b', 'd', 'e', 'z'], 'the wrong card goes again, but not one that was there before');
  const other = { to: 'f', slots: [{ ...sure('d'), filed: 'd' }] }; page.slots[2].status = 'empty'; assert.ok(inside(sortIn(l, page, idOf, [page, other])).includes('d'), 'another page put it there too');
  assert.equal(sortIn(l, { to: 'gone', slots: [sure('x')] }, idOf), l); assert.equal(sortIn(l, { slots: [sure('x')] }, idOf), l);
});
test('cards in a folder that are not yours', () => {
  const card = (id, more) => ({ id, name: `Card ${id}`, set: 'iko', sn: 'Ikoria', num: '1', finishes: ['nonfoil'], ...more }); let l = know(add([{ id: 'f', name: 'F', cards: ['a'] }], 'f', ['b', 'c']), 'f', [card('b', { fp: 'not kept' }), card('c'), card('z')]);
  assert.deepEqual(Object.keys(l[0].info), ['b', 'c'], 'only what is in the folder'); assert.equal(l[0].info.b.fp, undefined); assert.deepEqual(clean(JSON.parse(JSON.stringify(l))), l, 'stays the same when saved'); assert.deepEqual(clean([{ id: 'f', name: 'F', cards: ['a'], info: { a: { id: 'b' }, x: 1 } }]), [{ id: 'f', name: 'F', cards: ['a'] }], 'nothing that does not fit');
  assert.deepEqual(Object.keys(takeOut(l, 'f', ['b'])[0].info), ['c']); assert.equal(leave(l, ['b', 'c'])[0].info, undefined); l = follow(l, 'b', 'd', card('d')); assert.deepEqual(l[0].cards, ['d', 'c', 'a'].sort((x, y) => l[0].cards.indexOf(x) - l[0].cards.indexOf(y))); assert.equal(l[0].info.d.name, 'Card d'); assert.equal(l[0].info.b, undefined);
  assert.deepEqual(Object.keys(join([{ id: '1', name: 'f', cards: ['a'] }], l)[0].info).sort(), ['c', 'd'], 'also out of a backup');
});
