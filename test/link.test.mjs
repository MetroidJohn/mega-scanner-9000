// node --test test/link.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { pack, unpack } from '../js/link.js';
import { lackOf } from '../js/lack.js';

const card = (num, n = 1, f = 0) => ({ num: String(num), n, f }), row = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => card(from + i));
const AT = new Date(2026, 11, 26, 23, 30).getTime(), whole = (sets, more) => ({ at: AT, rate: 1.4381, prices: true, sets, ...more });
const damaged = e => e.code === 'damaged';

test('what goes in comes out', () => {
  const sets = [{ code: 'tdm', lack: true, cards: [card(3), card(4, 2), card(5, 0, 1), card(200, 3, 2)] }, { code: 'plst', lack: false, cards: [card('IKO-61'), card('XLN-259')] }, { code: 'h1r', lack: true, cards: [card(12, 40)] }];
  const back = unpack(pack(whole(sets)));
  assert.deepEqual(back.sets, sets); assert.equal(back.rate, 1.4381); assert.equal(back.prices, true); assert.equal(unpack(pack(whole(sets, { prices: false }))).prices, false);
  assert.deepEqual(unpack(pack(whole([]))).sets, []); assert.equal(unpack(pack(whole(sets, { rate: undefined }))).rate, 0);
});
test('the day is that of whoever made it, late in the evening too', () => {
  for (const [y, m, d, h] of [[2026, 11, 26, 23], [2026, 11, 26, 0], [2027, 1, 28, 12], [2040, 5, 1, 1]]) assert.equal(unpack(pack(whole([], { at: new Date(y, m, d, h, 59).getTime() }))).at, Date.UTC(y, m, d));
});
test('odd numbers, and one that is there twice', () => {
  const nums = ['0', '007', '12', '12a', '12s', '24★', '1000000', 'A25-3†', 'P-17'], back = unpack(pack(whole([{ code: 'odd', lack: false, cards: [...nums.map(n => card(n)), card('12', 0, 1)] }]))).sets[0].cards;
  assert.deepEqual(back.map(c => c.num).sort(), [...nums, '12'].sort()); assert.deepEqual(back.filter(c => c.num === '12').map(c => c.n + c.f), [1, 1]);
  assert.deepEqual(unpack(pack(whole([{ code: 'abc', lack: false, cards: ['9', '100', '20', '10a', '10'].map(n => card(n)) }]))).sets[0].cards.map(c => c.num), ['9', '10', '10a', '20', '100'], 'in the order of a binder');
});
test('any collection, however mixed', () => {
  let seed = 1; const any = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, by = (a, b) => a.num < b.num ? -1 : 1;
  for (let i = 0; i < 60; i++) {
    const sets = Array.from({ length: any(20) }, (_, k) => { const size = 1 + any(400), nums = [...new Set(Array.from({ length: any(size) }, () => String(any(size))))]; return { code: ['tdm', 'pw23', '30a', 'h2r'][any(4)] + k, lack: !!any(2), cards: nums.map(n => card(n, any(6) ? 1 : any(90), any(9) ? 0 : 1 + any(4))) }; }), back = unpack(pack(whole(sets)));
    assert.deepEqual(back.sets.map(s => ({ ...s, cards: [...s.cards].sort(by) })), sets.map(s => ({ ...s, cards: [...s.cards].sort(by) })));
  }
});
test('short, and nothing in it that a messenger could change', () => {
  const full = pack(whole([{ code: 'tdm', lack: true, cards: row(1, 286) }])); assert.match(full, /^[0-9A-Za-z]+$/); assert.ok(full.length < 115, `a whole set: ${full.length} letters`);
  const sets = Array.from({ length: 6 }, (_, k) => ({ code: `ab${k}`, lack: true, cards: Array.from({ length: 70 }, (_, i) => card(1 + i * 4 + (i * 7 + k) % 4)) })), text = pack(whole(sets));
  assert.ok(text.length < 420 * 1.1, `420 cards of six sets: ${text.length} letters`); assert.deepEqual(unpack(`${text}.`), unpack(text)); assert.deepEqual(unpack(`${text})* `), unpack(text));
});
test('a link that was cut off or changed does not show wrong cards', () => {
  const text = pack(whole([{ code: 'tdm', lack: true, cards: [...row(1, 9), card(200, 2)] }, { code: 'plst', lack: false, cards: [card('IKO-61')] }])), good = unpack(text);
  for (let i = 0; i < text.length; i++) assert.throws(() => unpack(text.slice(0, i)), damaged, `after ${i} letters`);
  for (let i = 1; i < text.length; i++) for (const c of '0Zz') { let r = good; try { r = unpack(text.slice(0, i) + c + text.slice(i + 1)); } catch (e) { assert.ok(damaged(e), e.stack); } assert.deepEqual(r, good); }
  for (const t of ['', '?', ' ', '###']) assert.throws(() => unpack(t), damaged); assert.throws(() => unpack(`B${text.slice(1)}`), e => e.code === 'newer');
  assert.throws(() => unpack(`A${'0'.repeat(400)}`), damaged); assert.throws(() => unpack(`A${'z'.repeat(400)}`), damaged);
});
test('what does not fit is said when it is made, not when a friend opens it', () => {
  assert.throws(() => pack(whole([{ code: 'a-b', lack: false, cards: [card(1)] }])), /does not fit/); assert.throws(() => pack(whole([{ code: 'abc', lack: false, cards: row(1, 20001) }])), /Too many/);
  assert.equal(unpack(pack(whole([{ code: 'abc', lack: false, cards: row(1, 20000) }]))).sets[0].cards.length, 20000);
});
test('what is missing from a set, for people to look at', () => {
  const list = [['1', 'Karn'], ['2', 'Plains'], ['3', 'Fire // Ice'], ['4', 'Karn'], ['5', 'Wolf']].map(([num, name]) => ({ id: `id${num}`, num, name, img: `https://x/small/${num}.jpg` }));
  assert.deepEqual(lackOf(list, [{ num: '4', name: 'Karn' }, { num: '5', name: 'Wolf' }], c => c.num * 2), [{ num: '1', name: 'Karn', each: 2, official: 'https://x/normal/1.jpg', other: '4' }, { num: '3', name: 'Fire', each: 6, official: 'https://x/normal/3.jpg', other: undefined }]);
});
