// Terms about types, colors, mana and numbers: t:goblin c:rg id<=esper m:2WW mv>=3 devotion:uu produces:g pow>tou pt=4 loy:3
// What a term module looks like is said in query.js, and what is known of a card in facts.js. Of a card with two faces, one that fits is enough.
import { fold } from './query.js';

// The same few hundred type lines and mana costs come back all the time, so each is taken apart only once.
const once = f => { const kept = new Map(); return k => { let v = kept.get(k); if (v === undefined) kept.set(k, v = f(k)); return v; }; };
const any = (l, f) => { for (let i = 0; i < l.length; i++) if (f(l[i])) return true; return false; };
const no = (v, what) => `\u201c${v}\u201d is not ${what}`;
const IS = { ':': (a, b) => a === b, '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b };

// ---- types ---- Part of a word is enough, but a wolf is no werewolf and an orc no sorcery: types that are part of another word are only found whole.
const WHOLE = new Set('ape bat bear borg cat child desert elk fish god head hippo human monk mount omen orc ox plan plane plant qu rat stone town trap wolf'.split(' '));
// Four cards say that they are all of these too, and Scryfall finds them. It does not count changelings.
const PARTY = new Set(['cleric', 'rogue', 'warrior', 'wizard']), inParty = f => f.text !== undefined && f.text.includes(' is also a Cleric, Rogue, Warrior, and Wizard.');
const line = c => c.type ?? c.faces.map(f => f.type).join(' // '), folded = once(fold);
function type(t) {
  if (t.op !== ':' && t.op !== '=') { const as = t.said.replace(t.op, ':'); return `types only work with a colon, as in ${as}, or -${as} for all others`; }
  if (t.regex) try { const r = new RegExp(t.value, 'i'); return c => r.test(line(c)); } catch { return 'there is a mistake between the slashes'; }
  const v = fold(t.value).trim(), has = c => folded(line(c)).includes(v);
  if (WHOLE.has(v)) { const r = new RegExp(`(^|\\s)${v}(\\s|$)`); return c => has(c) && r.test(folded(line(c))); }
  return PARTY.has(v) ? c => has(c) || any(c.faces, inParty) : has;
}

// ---- colors ---- A set of colors is a number with one bit for each, and one more for colorless mana.
const BIT = { W: 1, U: 2, B: 4, R: 8, G: 16, C: 32 }, bits = once(s => { let n = 0; for (const l of s.toUpperCase()) n |= BIT[l]; return n; }), size = n => { let k = 0; for (; n; n &= n - 1) k++; return k; };
const SETS = { '=': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => (a & b) === a && a !== b, '<=': (a, b) => (a & b) === a, '>': (a, b) => (a & b) === b && a !== b, '>=': (a, b) => (a & b) === b };
const NAMES = new Map(['c', 'colorless', 'colourless', 'brown'].map(w => [w, ''])); for (const [l, words] of Object.entries({
  w: 'white', u: 'blue', b: 'black', r: 'red', g: 'green', wu: 'azorius', ub: 'dimir', br: 'rakdos', rg: 'gruul', gw: 'selesnya', wb: 'orzhov silverquill', ur: 'izzet prismari', bg: 'golgari witherbloom', rw: 'boros lorehold', gu: 'simic quandrix',
  gwu: 'bant brokers', wub: 'esper obscura', ubr: 'grixis maestros', brg: 'jund riveteers', rgw: 'naya cabaretti', wbg: 'abzan necra', urw: 'jeskai raka', bgu: 'sultai ana', rwb: 'mardu dega', gur: 'temur ceta',
  wubr: 'artifice yoretiller', ubrg: 'chaos glinteye', brgw: 'aggression dunebrood', rgwu: 'altruism inktreader', gwub: 'growth witchmaw' })) for (const w of words.split(' ')) NAMES.set(w, l);
const MANY = /^(m|multi|multicolou?r(ed)?|gold)$/, word = t => fold(t.value).replace(/-/g, ''); // glint-eye
// Values that are about how many: a number, all, rainbow, multicolor.
function howMany(t, v, all) {
  const n = v === 'all' ? all : v === 'rainbow' ? 5 : /^\d$/.test(v) && v <= all ? +v : null; if (n !== null) return k => IS[t.op](k, n);
  return MANY.test(v) ? k => IS[t.op === '>' ? '>=' : t.op](k > 1 ? 1 : 0, 1) : null;
}
// `sets`: card => the colors of each face, or its color identity. `colon`: c:rg means at least these, and id:rg at most these.
const colorTerm = (colon, sets) => t => {
  const v = word(t), fits = howMany(t, v, 5); if (fits) return c => any(sets(c), s => fits(size(s)));
  const l = /^[wubrg]+$/.test(v) ? v : NAMES.get(v); if (l === undefined) return no(t.value, 'a color');
  const want = bits(l), is = SETS[t.op !== ':' ? t.op : want ? colon : '=']; return c => any(sets(c), s => is(s, want));
};
const colors = c => c.colors !== undefined ? [bits(c.colors)] : c.faces.map(f => bits(f.colors ?? '')), identity = c => [bits(c.ident ?? '')];
function produces(t) {
  const v = word(t), kinds = c => size(bits(c.makes ?? '')), fits = v === 'any' ? k => IS[t.op[0] === '<' ? t.op : '>='](k, 1) : howMany(t, v, 6);
  if (fits) return MANY.test(v) ? c => c.makes !== undefined && fits(kinds(c)) : c => fits(kinds(c));
  const l = /^colou?rless$/.test(v) ? 'c' : /^[wubrgc]+$/.test(v) ? v : NAMES.get(v); if (!l) return no(t.value, 'a kind of mana');
  const want = bits(l), is = SETS[t.op === ':' ? '>=' : t.op]; return c => c.makes === undefined ? t.op === '!=' : is(bits(c.makes), want);
}

// ---- numbers ---- A star counts as 0, so 1+* is 1.
const number = once(s => parseFloat(s.replace(/[*x?\u00b2]/gi, '').replace(/^\+/, '')) || 0);
// What a key stands for, as a list, because both faces of a card can have a power. The total of power and toughness is that of the front alone.
const PART = { pow: 'pow', power: 'pow', tou: 'tou', toughness: 'tou', loy: 'loy', loyalty: 'loy', def: 'def', defense: 'def' }, NUMBERS = new Map(), value = c => [c.mv], total = ({ faces: [f] }) => f.pow === undefined ? [] : [number(f.pow) + number(f.tou)];
for (const [k, p] of Object.entries(PART)) NUMBERS.set(k, c => { const l = []; for (const f of c.faces) if (f[p] !== undefined) l.push(number(f[p])); return l; });
for (const k of ['mv', 'manavalue', 'cmc']) NUMBERS.set(k, value); for (const k of ['pt', 'powtou', 'wildpair']) NUMBERS.set(k, total);
const turned = s => s.split('+').sort().join('+'); // *+1 is 1+*
function numeric(t) {
  const v = t.value.toLowerCase(), of = NUMBERS.get(t.key), other = NUMBERS.get(v), is = IS[t.op], part = PART[t.key], order = /[<>]/.test(t.op);
  if (other) return c => { const l = other(c); return any(of(c), a => any(l, b => is(a, b))); };
  if (v === 'even' || v === 'odd') { const rest = (v === 'odd') === (t.op !== '!=') ? 1 : 0; return order ? `\u201c${v}\u201d only works with a colon, as in ${t.key}:${v}` : c => any(of(c), n => Math.abs(n % 2) === rest); }
  // 1+* is looked for as it is printed. Scryfall cannot do that.
  if (part && !order && /^(\d+[+-]\*|\*\+\d+)$/.test(v)) { const want = turned(v); return c => any(c.faces, f => f[part] !== undefined && is(turned(f[part]), want)); }
  if (/^\d+\/\d+$/.test(v)) { const [p, u] = v.split('/'); return `for a ${v}, write pow=${p} tou=${u}`; }
  if (!/^([-+]?\d*\.?\d+([+-]\*)?|\*\+\d+|[*x])$/.test(v)) return no(t.value, 'a number');
  const n = number(v); return c => any(of(c), a => is(a, n));
}

// ---- mana costs ---- They are compared by how many there are of each symbol. All generic mana counts as so many of the symbol 1.
const SYMBOL = /^(\d+|[WUBRGCSXYZ]|H[WR]|[2WUBRGCP](\/[2WUBRGCP]){1,2})$/, split = s => s.toUpperCase().match(/\{[^{}]*\}|\d+|\S/g) || [];
const alike = s => s.includes('/') ? s.split('/').sort().join('/') : s; // {U/G} is {G/U}
const count = l => { const m = { 1: 0 }; for (const s of l) if (/^\d+$/.test(s)) m[1] += +s; else m[alike(s)] = (m[alike(s)] || 0) + 1; return m; };
const symbols = once(s => split(s).map(x => x.slice(1, -1))), cost = once(s => s ? count(symbols(s)) : {});
const within = (a, b) => { for (const k in a) if (!(a[k] <= b[k])) return false; return true; };
const COSTS = { '=': (a, b) => within(a, b) && within(b, a), '!=': (a, b) => !within(a, b) || !within(b, a), '<': (a, b) => within(a, b) && !within(b, a), '<=': within, '>': (a, b) => within(b, a) && !within(a, b), '>=': (a, b) => within(b, a) };
// The symbols of what was typed, with or without braces, or null if there is something else in it.
function typed(v) { const l = split(v).flatMap(x => { const s = x.replace(/[{}]/g, ''); return x === s || SYMBOL.test(s) ? [s] : split(s); }); return l.length && l.every(s => SYMBOL.test(s)) ? l : null; }
function mana(t) {
  const l = typed(t.value); if (!l) return no(t.value, 'a mana cost such as 2WW or {G/U}');
  const want = count(l), is = COSTS[t.op === ':' ? '>=' : t.op], front = c => is(cost(c.faces[0].cost ?? ''), want);
  return c => front(c) || c.faces.length > 1 && any(c.faces, f => f.cost !== undefined && is(cost(f.cost), want)); // a back without a cost is no card that costs nothing
}
// Devotion counts the symbols of one color, or with {G/U} those of either, also half ones such as {2/G} and {G/P}. Only what stays on the battlefield
// has it, and Scryfall looks at the front alone.
const SPELL = /\b(Instant|Sorcery)\b/;
function devotion(t) {
  const l = typed(t.value)?.map(alike); if (!l || !/^[WUBRG](\/[WUBRG])?$/.test(l[0]) || l.some(s => s !== l[0])) return 'devotion goes with one color, as in devotion:gg, or with two, as in devotion:{g/u}{g/u}';
  const is = IS[t.op === ':' ? '>=' : t.op], half = new RegExp(`(^|/)[${l[0].replace('/', '')}](/|$)`), hits = once(s => symbols(s).filter(x => half.test(x)).length);
  return ({ faces: [f] }) => is(f.cost !== undefined && !SPELL.test(f.type) ? hits(f.cost) : 0, l.length);
}

export const terms = {}; for (const [make, ...keys] of [[type, 't', 'type'], [colorTerm('>=', colors), 'c', 'color', 'colors', 'colour', 'colours'], [colorTerm('<=', identity), 'id', 'identity', 'ci', 'commander'],
  [mana, 'm', 'mana'], [devotion, 'devotion'], [produces, 'produces'], [numeric, ...NUMBERS.keys()]]) for (const k of keys) terms[k] = make;
