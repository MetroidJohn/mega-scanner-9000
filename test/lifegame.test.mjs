// node --test test/lifegame.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, clean, started, seats, gain, poison, strike, out, tidy, called, brief } from '../js/lifegame.js';

test('how a game begins', () => {
  const c = newGame('commander', 4), d = newGame('duel', 2); assert.deepEqual(c.players.map(p => p.life), [40, 40, 40, 40]); assert.deepEqual(d.players.map(p => p.life), [20, 20]); assert.ok(!started(c));
  c.players[0].from[1] = 5; assert.equal(c.players[1].from[1], 0, 'nobody shares a count');
});
test('half of them sit across, and the numbers go around the table', () => {
  assert.deepEqual([2, 3, 4, 5, 6].map(n => seats(n)), [{ across: [0], here: [1] }, { across: [0, 1], here: [2] }, { across: [0, 1], here: [3, 2] }, { across: [0, 1, 2], here: [4, 3] }, { across: [0, 1, 2], here: [5, 4, 3] }]);
});
test('commander damage is kept for each opponent, and costs life', () => {
  const g = newGame('commander', 3), p = g.players[0]; strike(g, 0, 1, 7); strike(g, 0, 2, 3); assert.deepEqual([p.life, p.from], [30, [0, 7, 3]]); assert.equal(g.players[1].life, 40);
  strike(g, 0, 2, -5); assert.deepEqual([p.life, p.from], [33, [0, 7, 0]], 'no more comes back than was taken');
  gain(g, 0, 30); strike(g, 0, 1, 13); assert.equal(out(p), null); strike(g, 0, 2, 20); assert.equal(out(p), null, '40 from two commanders is not 21 from one'); strike(g, 0, 1, 1); assert.match(out(p), /21 commander/);
});
test('poison and life', () => {
  const g = newGame('duel', 2), [a, b] = g.players; poison(g, 0, -1); assert.equal(a.poison, 0); poison(g, 0, 9); assert.equal(out(a), null); poison(g, 0, 1); assert.match(out(a), /10 poison/); assert.equal(a.life, 20);
  gain(g, 1, -20); assert.match(out(b), /No life/); gain(g, 1, 1); assert.equal(out(b), null, 'a slip can be put right'); assert.ok(started(g));
});
test('only a game that makes sense is taken up again', () => {
  const g = newGame('commander', 6); assert.deepEqual(clean(JSON.parse(JSON.stringify(g))), g);
  for (const v of [null, {}, { kind: 'x', players: g.players }, { kind: 'duel', players: g.players }, { kind: 'commander', players: [] }, { kind: 'commander', players: [{}, {}] }, { kind: 'commander', players: g.players.slice(1) }]) assert.equal(clean(v), null);
});
test('names', () => {
  const n = ['  Jin   Gitaxias ', '', undefined, 'A very long name indeed', '\u{1F409}\u{1F409} Dragon']; assert.deepEqual(n.map((_, i) => called(n, i)), ['Jin Gitaxias', 'Player 2', 'Player 3', 'A very long na', '\u{1F409}\u{1F409} Dragon']);
  assert.deepEqual([brief(n, 0), brief(n, 1), brief(n, 4)], ['Jin', 'P2', '\u{1F409}\u{1F409}']); assert.equal(called(null, 5), 'Player 6'); assert.equal(tidy('   '), '');
});
test('the styles of the life counter stay inside it', async () => {
  const fs = await import('node:fs'), css = fs.readFileSync(new URL('../css/life.css', import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  const loose = [...css.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)].map(m => m[1].trim()).filter(s => s && !/^(:where\(#life\) |#life|\.inLife|\.naming)/.test(s)); assert.deepEqual(loose, []);
});
