// node --test test/ask.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';

const box = new Map(), asked = [];
globalThis.caches = { open: async () => ({ match: async k => box.has(k) ? new Response(box.get(k)) : undefined, put: async (k, r) => { box.set(k, await r.text()); } }) };
globalThis.fetch = async url => { asked.push(url); const n = +(/page=(\d)/.exec(url)?.[1] || 1), big = /e%3Aplst/.test(url); return new Response(JSON.stringify({ total_cards: big ? 5000 : 4, has_more: n < (big ? 9 : 2), next_page: `${url}&page=${n + 1}`, data: [1, 2].map(i => ({ id: `${n}-${i}`, collector_number: `${n * 2 + i - 2}`, name: 'Card' })) })); };
const { listCards } = await import('../js/ask.js');

test('a set with too many cards costs one question, and none for the next week', async () => {
  assert.equal(await listCards('plst', true, 700), null); assert.equal(asked.length, 1);
  assert.equal(await listCards('plst', true, 700), null); assert.equal(await listCards('plst', false), null); assert.equal(asked.length, 1);
});
test('other sets come whole, and are kept', async () => {
  asked.length = 0; const list = await listCards('thb', true, 700); assert.deepEqual(list.cards.map(c => c.num), ['1', '2', '3', '4']); assert.equal(asked.length, 2);
  assert.deepEqual(await listCards('thb', true, 700), JSON.parse(JSON.stringify(list))); assert.equal(await listCards('thb', true, 3), null); assert.equal(asked.length, 2);
});
