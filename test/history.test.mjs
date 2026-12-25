// node --test test/history.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { past, upTo, within, rangesFor, change, scale } from '../js/history.js';

const files = { base: { base: 700, days: [600, 670, 700], cards: { 5: [[10, 0, 12], []], 7: [[], [300, 310, 320]] } }, tail: { base: 700, days: [700, 702, 704], cards: { 5: [[12, 13, 0], [40, 41, 42]] } } };
test('the points of a card, from both files, without days that have no price', () => {
  assert.deepEqual(past(files, 5, false), [[600, 10], [700, 12], [702, 13]]); assert.deepEqual(past(files, 5, true), [[702, 41], [704, 42]], 'a day that both have counts once'); assert.deepEqual(past(files, 7, true), [[600, 300], [670, 310], [700, 320]]);
  assert.deepEqual(past(files, 7, false), []); assert.deepEqual(past(files, 99, false), []); assert.deepEqual(past({ base: null, tail: files.tail }, 5, false), [[700, 12], [702, 13]]);
  assert.deepEqual(upTo(past(files, 5, false), 710, 15), [[600, 10], [700, 12], [702, 13], [710, 15]]); assert.deepEqual(upTo([[702, 13]], 702, 15), [[702, 15]]); assert.deepEqual(upTo([[702, 13]], 703, null), [[702, 13]]);
});
test('a range begins with the price as it was then', () => {
  const p = [[600, 10], [670, 11], [700, 12], [710, 15]];
  assert.deepEqual(within(p, 30), [[680, 11], [700, 12], [710, 15]]); assert.deepEqual(within(p, 40), [[670, 11], [700, 12], [710, 15]]); assert.deepEqual(within(p, 365), p); assert.deepEqual(within(p, Infinity), p);
  assert.deepEqual(rangesFor(p).map(r => r.name), ['1M', '3M', 'All']); assert.deepEqual(rangesFor([[700, 5]]).map(r => r.name), ['All']); assert.deepEqual(rangesFor([]).map(r => r.name), ['All']);
  assert.deepEqual(change(within(p, 30)), { by: 4, part: 4 / 11, way: 1 }); assert.equal(change([[1, 20], [2, 15]]).way, -1); assert.equal(change([[1, 20], [2, 15], [3, 20]]).way, 0);
});
test('the scale has round numbers, and does not blow up a cent', () => {
  for (const values of [[.14, .15], [.19, .19], [.05], [1.2, 3.9, 2], [41.1, 52.3], [0.01, 0.02], [950, 1800], [.33, 1.02], [7, 7.05]]) {
    const s = scale(values), what = values.join(); assert.ok(s.from >= 0 && s.from <= Math.min(...values) && s.to >= Math.max(...values), what); assert.ok(s.ticks.length >= 2 && s.ticks.length <= 5, `${what}: ${s.ticks}`); assert.ok(s.ticks.every(t => t >= s.from - 1e-9 && t <= s.to + 1e-9), what);
    assert.ok(s.to - s.from >= Math.max(...values) * .2, `${what}: too narrow`);
  }
  assert.deepEqual(scale([1, 2]).ticks, [1, 1.5, 2]);
});
