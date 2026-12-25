// node --test test/pace.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { myTurn, shutOut } from '../js/pace.js';

test('one after the other, and never more than two in a second', async () => {
  const at = []; await Promise.all([1, 2, 3].map(async n => { await myTurn(); at.push([n, performance.now()]); }));
  assert.deepEqual(at.map(([n]) => n), [1, 2, 3]); assert.ok(at[1][1] - at[0][1] > 540 && at[2][1] - at[1][1] > 540, at.join(' '));
});
test('shut out: nobody asks for half a minute', async t => {
  const real = performance.now, wait = globalThis.setTimeout; let now = real.call(performance); performance.now = () => now; globalThis.setTimeout = (fn, ms) => { now += ms; return wait(fn, 0); };
  t.after(() => { performance.now = real; globalThis.setTimeout = wait; });
  await myTurn(); const began = now; shutOut(); await myTurn(); assert.ok(now - began >= 3e4, `${now - began}`);
});
