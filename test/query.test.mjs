// node --test test/query.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile, searches, fold } from '../js/query.js';

// A module for trying out: words are looked for in `text`, n compares numbers, and x never works.
const terms = { '': t => c => c.text.includes(t.value), '!': t => c => c.text === t.value, o: t => t.regex ? c => new RegExp(t.value).test(c.text) : c => c.text.includes(t.value.toLowerCase()), n: t => /^\d+$/.test(t.value) ? c => ({ ':': c.n === +t.value, '=': c.n === +t.value, '!=': c.n !== +t.value, '<': c.n < t.value, '<=': c.n <= t.value, '>': c.n > t.value, '>=': c.n >= t.value })[t.op] : `“${t.value}” is not a number` };
const cards = [{ text: 'draw a card', n: 1 }, { text: 'draw two cards', n: 2 }, { text: 'flying', n: 3 }, { text: "urza's (or) saga", n: 4 }], hits = q => { const { test } = compile(q, terms); return test ? cards.filter(test).map(c => c.n).join('') : 'none'; };

test('words, phrases, and what belongs together', () => {
  assert.equal(hits('draw card'), '12'); assert.equal(hits('o:"draw a card"'), '1'); assert.equal(hits('o:draw n>1'), '2'); assert.equal(hits('"a card"'), '1'); assert.equal(hits("o:'draw a'"), '1'); assert.equal(hits("urza's"), '4'); assert.equal(hits('!flying'), '3'); assert.equal(hits('!"draw a card"'), '1'); assert.equal(hits('n=2 or n=3'), '23'); assert.equal(hits('n=2 OR n=3 draw'), '2'); assert.equal(hits('draw (n=2 or n=3)'), '2'); assert.equal(hits('draw and card'), '12');
  assert.equal(hits('-draw'), '34'); assert.equal(hits('-(n=1 or n=2)'), '34'); assert.equal(hits('-o:"a card" draw'), '2'); assert.equal(hits('-n:1 -n:2'), '34'); assert.equal(hits('n!=3'), '124'); assert.equal(hits('n<=2'), '12');
  assert.equal(hits('o:/draw (a|two)/'), '12'); assert.equal(hits('o:/^f.*g$/ or n=1'), '13');
});
test('how phones type', () => { assert.equal(hits('o:\u201cdraw a card\u201d'), '1'); assert.equal(hits('O:\u201edraw a card\u201c'), '1'); assert.equal(hits('urza\u2019s'), '4'); assert.equal(fold('Lim-D\u00fbl\u2019s'), "lim-dul's"); });
test('half-typed and wrong searches', () => {
  assert.equal(hits(''), 'none'); assert.equal(hits('  '), 'none'); assert.equal(hits('o:"draw a'), '1'); assert.equal(hits('(n=1 or n=2'), '12'); assert.equal(hits('n<3) n>1'), '2', 'a bracket too many'); assert.equal(hits('or'), 'none'); assert.equal(hits('-'), ''); assert.equal(hits('()'), 'none'); assert.equal(hits('draw or'), '12');
  const r = compile('foo:bar n>x draw order:usd n:', terms); assert.equal(r.notes.length, 3, r.notes.join(' ')); assert.match(r.notes[0], /foo/); assert.match(r.notes[1], /not a number/); assert.match(r.notes[2], /nothing after/); assert.deepEqual(r.options, { order: 'usd' }); assert.equal(cards.filter(r.test).length, 2);
});
test('names stay names', () => { const is = q => searches(q, terms); assert.equal(is('lightning bolt'), false); assert.equal(is("urza's saga"), false); assert.equal(is('o:draw'), true); assert.equal(is('-draw'), true); assert.equal(is('"draw a"'), true); assert.equal(is('Circle of Protection: Red'), false); assert.equal(is('foo:bar'), true); assert.equal(is('o:'), true);
  assert.equal(hits('o: "draw a"'), '1'); assert.equal(hits('o: draw n>1'), '2'); assert.equal(compile('Protection: Red', terms).notes.length, 0); });
