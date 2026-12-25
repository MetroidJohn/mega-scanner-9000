// node --test test/terms-mana.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { terms } from '../js/terms-mana.js';
import { compile } from '../js/query.js';

// Made-up cards as facts.js describes them, each with a letter. The more unusual things are said in the last part.
const card = (type, cost, mv, colors, pow, tou, more) => ({ type, mv, colors, ident: colors, faces: [{ type, cost, colors, pow, tou }], ...more }), faces = (...l) => ({ type: l.map(f => f.type).join(' // '), faces: l });
const cards = {
  a: card('Creature — Goblin Warrior', '{1}{R}', 2, 'R', '2', '1'),
  b: card('Creature — Elf Druid', '{G}{G}', 2, 'G', '1', '1', { makes: 'G' }),
  c: card('Legendary Creature — Orc Warrior', '{2}{R}{G}', 4, 'GR', '4', '4'),
  d: card('Creature — Wolf', '{3}{G}', 4, 'G', '3', '5'),
  e: { mv: 2, ident: 'RW', ...faces({ type: 'Creature — Human Werewolf', cost: '{1}{W}', colors: 'W', pow: '2', tou: '2' }, { type: 'Creature — Werewolf', colors: 'R', pow: '4', tou: '3' }) }, // turns over
  f: { mv: 4, ident: 'U', makes: 'U', ...faces({ type: 'Sorcery', cost: '{2}{U}{U}', colors: 'U' }, { type: 'Land' }) }, // a land on the back
  g: { mv: 4, colors: 'B', ident: 'B', ...faces({ type: 'Creature — Human Knight', cost: '{2}{B}{B}', pow: '3', tou: '3' }, { type: 'Sorcery — Adventure', cost: '{B}' }) },
  h: card('Land', undefined, 0, undefined, undefined, undefined, { makes: 'C' }),
  i: card('Land — Gate', undefined, 0, undefined, undefined, undefined, { makes: 'BGRUW', ident: undefined }),
  j: card('Creature — Merfolk Wizard', '{G/U}{G/U}', 2, 'GU', '2', '2'),
  k: card('Artifact Creature — Phyrexian Golem', '{3}{W/P}', 4, 'W', '1', '4'),
  l: card('Instant', '{X}{R}{R}', 2, 'R'),
  m: card('Artifact', '{0}', 0),
  n: { ...card('Legendary Planeswalker — Mira', '{2}{W}{U}', 4, 'UW'), faces: [{ type: 'Legendary Planeswalker — Mira', cost: '{2}{W}{U}', loy: '4' }] },
  o: card('Creature — Lhurgoyf', '{1}{G}', 2, 'G', '*', '1+*'),
  p: { mv: 5, colors: 'B', ident: 'B', faces: [{ type: 'Creature — Human', cost: '{4}{B}', pow: '3', tou: '3', text: 'Pim is also a Cleric, Rogue, Warrior, and Wizard.' }], type: 'Creature — Human' },
  q: { ...card('Battle — Siege', '{3}{R}', 4, 'R'), faces: [{ type: 'Battle — Siege', cost: '{3}{R}', def: '5' }] },
};
const hits = q => { const { test, notes } = compile(q, terms); assert.deepEqual(notes, [], q); return Object.keys(cards).filter(k => test(cards[k])).join(''); }, says = q => { const { test, notes } = compile(q, terms); assert.equal(test, null, q); return notes[0]; };
const is = expected => { for (const [q, want] of Object.entries(expected)) assert.equal(hits(q), want, q); };

test('types', () => is({
  't:goblin': 'a', 't:GOBL': 'a', 'type:legend': 'cn', 't="goblin warrior"': 'a', 't:"warrior goblin"': '', 't:"creature — wolf"': 'd', 't:"sorcery // land"': 'f', 't:land': 'fhi', '-t:creature': 'fhilmnq', 't:/^land( |$)/': 'hi', 't:/golem|elf/ -t:artifact': 'b',
  't:wolf': 'd', 't:werewolf': 'e', 't:orc': 'c', 't:plane': '', 't:sorc': 'fg', 't:warrior': 'acp', 't:wizard': 'jp', 't:warr': 'ac' }));
test('colors', () => is({
  'c:g': 'bcdjo', 'c:green': 'bcdjo', 'color:rg': 'c', 'c:gr': 'c', 'c:Gruul': 'c', 'c=g': 'bdo', 'c>g': 'cj', 'c<=rg': 'abcdefhilmoq', 'c<rg': 'abdefhilmoq', 'c>=u': 'fjn', 'c!=g t:creature': 'acegjkp', 'c:c': 'fhim', 'c:colorless': 'fhim', 'c:m': 'cjn', 'c!=m t:legendary': '', 'c>=2': 'cjn', 'c:1 t:artifact': 'k', 'c=0': 'fhim', 'c:bant': '' }));
test('color identity', () => is({ 'id:rg': 'abcdhilmoq', 'id<rg': 'abdhilmoq', 'id=rg': 'c', 'id>=r': 'acelq', 'id:c': 'him', 'id:boros t:creature': 'aek', 'commander:esper': 'fghikmnp', 'ci=simic': 'j', 'identity:yore-tiller mv>4': 'p', 'id:2': 'cejn', 'id:m': 'cejn', 'id:all': '' }));
test('each face for itself', () => is({ 'c:rw': '', 'c=r t:werewolf': 'e', 'c=w t:werewolf': 'e', 'c>=2 t:werewolf': '', 'c!=w t:werewolf': 'e', '-c:w t:werewolf': '', 'pow=4': 'ce', 'pow>tou': 'ae', 'pt=7': '', 'pt=4': 'ej', 'm:b mv=4': 'g', 'm=b': 'g', 'm<=w': 'him' }));
test('mana costs', () => is({
  'm:rr': 'l', 'm:{R}{R}': 'l', 'm=2gr': 'c', 'm=RG2': 'c', 'm:1g': 'cdo', 'm>1g': 'cd', 'm<=1g': 'himo', 'm<3g': 'himo', 'm:3': 'dkpq', 'mana:{g/u}': 'j', 'm:{u/g}{u/g}': 'j', 'm:g t:merfolk': '', 'm:{w/p}': 'k', 'm:{P/W}': 'k', 'm:x': 'l', 'm=xrr': 'l', 'm=0': 'm', 'm>=0 t:land': 'f', 'm!=0 t:artifact': 'k', 'm:c': '', 'm:"2 u u"': 'f' }));
test('mana value and other numbers', () => is({
  'mv=5': 'p', 'cmc>4': 'p', 'manavalue<=0': 'him', 'mv:odd': 'p', 'mv:even mv>2': 'cdfgknq', 'mv!=even': 'p', 'mv!=4 t:creature': 'abejop', 'power>=4': 'ce', 'pow<2': 'bko', 'pow:*': 'o', 'pow!=3 t:human': 'e', 'toughness>4': 'd', 'tou=1': 'abo', 'tou=1+*': 'o', 'tou:*+1': 'o', 'pow=tou': 'bcegjp', 'pow=toughness mv=4': 'cg', 'tou<mv': 'abgop',
  'mv<pow': 'e', 'mv>power t:elf': 'b', 'powtou=8': 'cd', 'pt<2': 'o', 'pow=0.5': '', 'pow>=.5 pow<=1.5': 'bk', 'loy=4': 'n', 'loyalty>4': '', 'loy=mv': 'n', 'def=5': 'q', 'defense>mv': 'q', 'pow>=0 t:instant': '' }));
test('devotion', () => is({ 'devotion:g': 'bcdjo', 'devotion:gg': 'bj', 'devotion=g': 'cdo', 'devotion>g': 'bj', 'devotion<g t:creature': 'aegkp', 'devotion:{r/g}{r/g}': 'bcj', 'devotion:rr': '', 'devotion:w': 'ekn', 'devotion:u': 'jn', 'devotion:b': 'gp', 'devotion:bbb': '' }));
test('the mana a card makes', () => is({ 'produces:g': 'bi', 'produces=g': 'b', 'produces:wu': 'i', 'produces<=ug': 'bf', 'produces:c': 'h', 'produces:colorless': 'h', 'produces!=g t:elf': '', 'produces!=g t:goblin': 'a', 'produces:any': 'bfhi', 'produces:m': 'i', 'produces:rainbow': 'i', 'produces:all': '', 'produces>=2': 'i', 'produces=0 t:elf': '', 'produces=1': 'bfh' }));
test('all together', () => is({ '(pow>=4 or tou>=5) c:g': 'cd', 'c:r -t:creature': 'lq', 't:creature id<=gruul mv<=2 -pow:*': 'ab', '-(c:g or c:r) t:creature': 'gkp' }));
test('what makes no sense is said in plain words', () => {
  assert.equal(says('c:purple'), '“c:purple” was left out: “purple” is not a color.'); assert.match(says('id:gx'), /“gx” is not a color/); assert.match(says('c>=6'), /not a color/); assert.match(says('m:purple'), /“purple” is not a mana cost such as 2WW or \{G\/U\}/); assert.match(says('m:g/u'), /not a mana cost/); assert.match(says('pow:big'), /“big” is not a number/);
  assert.match(says('pt:4/4'), /for a 4\/4, write pow=4 tou=4/); assert.match(says('mv>even'), /only works with a colon, as in mv:even/); assert.match(says('devotion:gu'), /one color, as in devotion:gg/); assert.match(says('produces:gold2'), /not a kind of mana/); assert.match(says('t!=goblin'), /only work with a colon, as in t:goblin, or -t:goblin/); assert.match(says('t:/(/'), /mistake/);
  for (const w of ['constructor', 'toString', '__proto__']) for (const k of Object.keys(terms)) if (k !== 't' && k !== 'type') assert.match(says(`${k}:${w}`), /left out/);
});
