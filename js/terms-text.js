// The search terms about text, read the way Scryfall reads them: names, rules text, keywords, flavor text, artists and watermarks.
// query.js says what a term and a test are, facts.js what is known about a card. Where Scryfall finds nothing only because a phone types a
// hyphen for a long dash, a space for a line break or a letter without its accent, this finds the card all the same.
import { fold, plain } from './query.js';

// Making text ready for comparing is what takes time, so it is done once per card, and only for what is searched.
const kept = new WeakMap(), once = (key, make) => f => { let c = kept.get(f); if (!c) kept.set(f, c = {}); return c[key] ??= make(f); };
const LETTERS = { æ: 'ae', œ: 'oe', ø: 'o', ł: 'l', đ: 'd', ß: 'ss' }, small = s => fold(s || '').replace(/[æœøłđß]/g, l => LETTERS[l]);
const bare = s => small(s).replace(/[^\p{L}\p{N}]/gu, ''); // letters and digits only: "urzas", "willothewisp"
const ofFaces = (what, how) => once(what + how.name, f => (f.faces || []).map(x => how(x[what])));
const name = once('name', f => [small(f.name)]), bareNames = once('names', f => [f.name, ...(f.faces || []).map(x => x.name)].map(bare));
const artists = ofFaces('artist', small), bareArtists = ofFaces('artist', bare), marks = ofFaces('wm', bare), keywords = once('kw', f => (f.kw || []).map(bare));

// "~" stands for the card itself: its name, what stands in it before a comma, "the" or "of" (Ragavan, Nimble Pilferer; Thrakkus the Butcher),
// the name without a number at the end (King Darien XLVIII), or "this creature" and the like. Fear and Suspend mean the keyword, not themselves.
const THIS = /\bthis (?:creature|spell|card|land|enchantment|artifact|token|permanent|aura|equipment|vehicle|saga|class|siege|battle|spacecraft|attraction|contraption)\b/g;
const KEYWORDS = new Set(['fear', 'suspend', 'lifelink', 'vigilance', 'regenerate', 'investigate']), signs = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function itself(text, face) {
  const n = small(face.name), short = n.split(/,| the | of /)[0].replace(/ [ivxl]{3,}$/, '');
  if (short && text.includes(short) && !KEYWORDS.has(n)) text = text.replace(new RegExp(`(?:${[n, n.split(',')[0], short].map(signs).join('|')})(?![a-z])`, 'g'), (m, i, all) => /[a-z]/.test(all[i - 1] || '') ? m : '~');
  return text.replace(THIS, '~');
}
// A text comes in four forms: with the card's name as printed or as "~", and strictly as it is or easy, for how phones type. (Stars are slanted words.)
const easy = s => s.replace(/\*/g, '').replace(/\n/g, ' ').replace(/[\u2013-\u2015\u2500]/g, '-');
function forms(key, get) {
  const self = once(key + '~', f => get(f).map((t, i) => itself(t, f.faces[i]))), list = [get, self, ...[get, self].map((g, i) => once(key + 'easy' + i, f => g(f).map(easy)))];
  return (tilde, loose) => list[tilde + 2 * loose];
}
const full = ofFaces('text', small), fullText = forms('full', full), rulesText = forms('rules', once('rules', f => full(f).map(t => t.replace(/ ?\([^()]*\)/g, '')))), flavorText = forms('flavor', ofFaces('flavor', small));

// Regular expressions, with Scryfall's shorthands: \sm any mana symbol, \sc a colored one, \ss any symbol, \smr the same one twice, \smh hybrid,
// \smp Phyrexian, \spt 1/1, \spp +1/+1, \smm -1/-1. As at Scryfall, ^ and $ are also the ends of a line, and [^x] stays within it.
const MANA = '\\{(?!(?:t|q|e|tk|chaos|pw|d)\\})[^{}]+\\}', N = '[\\dxy*]+', EXTRA = {
  sm: () => MANA, ss: () => '\\{[^{}]+\\}', sc: () => '\\{(?:[wubrg]|[wubrgc2](?:/[wubrgp])+|h[wr]?)\\}', smh: () => '\\{[wubrgc2]/[wubrg](?:/p)?\\}', smp: () => '\\{(?:(?:[wubrgc]/)+p|h)\\}',
  smr: i => `(?<same${i}>(?!\\{p\\})${MANA})\\k<same${i}>`, spt: () => `${N}/${N}`, spp: () => `\\+${N}/\\+${N}`, smm: () => `-${N}/-${N}`, y: () => '\\b' };
const CLASSES = { digit: '\\d', alpha: 'a-z', alnum: 'a-z\\d', space: '\\s', upper: 'a-z', lower: 'a-z', punct: '!-/:-@\\[-`{-~' };
const pattern = s => new RegExp(plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\\(sm[rhpm]|sp[tp]|s[mcs]|[^])|\[\^(?!\])|\[:(\w+):\]/g, (all, e, c, i) => Object.hasOwn(EXTRA, e) ? `(?:${EXTRA[e](i)})` : Object.hasOwn(CLASSES, c) ? CLASSES[c] : all === '[^' ? '[^\\n' : all), 'im');
function fault(s) { // what is wrong with one, in plain words: every browser has its own, and those are for programmers
  const t = s.replace(/\\[^]/g, 'x').replace(/\[\^?\]?[^\]]*\]/g, 'x'), open = t.split('(').length - t.split(')').length;
  return t.includes('[') ? 'a \u201c[\u201d in it is never closed' : open > 0 ? 'a \u201c(\u201d in it is never closed' : open < 0 ? 'a \u201c)\u201d in it was never opened'
    : /(^|[|*+?}]|\((?!\?))([*+?]|\{\d)/.test(t) ? 'there is nothing in front of \u201c*\u201d, \u201c+\u201d, \u201c?\u201d or \u201c{2}\u201d that it could repeat (the sign itself is written with a backslash: \\*, \\{2\\})' : 'what stands between the slashes does not fit together';
}
const matching = (t, get) => { let r; try { r = pattern(t.value); } catch { return fault(t.value); } return f => get(f).some(x => r.test(x)); };

// Words of a name are looked for by their letters, so "urzas" finds Urza's Saga. What stands in quotes has to be there sign by sign.
const has = (v, get) => { v = small(v).replace(/\s+/g, ' '); return f => get(f).some(x => x.includes(v)); };
const named = t => { if (t.regex) return matching(t, name); if (t.quoted) return has(t.value, name); const v = bare(t.value); return f => bareNames(f)[0].includes(v); };
const within = text => t => {
  const tilde = +t.value.includes('~'); if (t.regex) return matching(t, text(tilde, 0));
  // Two hyphens are a long dash, and one can be meant for it, but -3 is the cost of a planeswalker.
  const v = t.value.replace(/\s+/g, ' ').replace(/--|\u2013(?!\d)/g, '\u2014'), loose = +(/[\p{L}\p{N}]/u.test(v) && !/^ | $/.test(v) && /\S-|-(?![\dx])|\u2013|\S \S/i.test(v));
  return has(loose ? easy(v) : v, text(tilde, loose));
};
const NOTHING = 'there is no letter or number in it';
const artist = t => { if (t.regex) return matching(t, artists); const v = bare(t.value); return v ? f => bareArtists(f).some(x => x.includes(v)) : NOTHING; };
const equal = get => t => { const v = bare(t.value); return v ? f => get(f).includes(v) : NOTHING; };

// What people take for a keyword: a part of one, or a word of the rules.
const WHOLE = { fly: 'flying', flight: 'flying', first: 'first strike', strike: 'first strike', living: 'living weapon', split: 'split second', read: 'read ahead', band: 'banding' }, RULES = /^(draw|exile|sacrifice|discard|destroy|counter|tap|untap|token|cast|create|block|damage)$/;
const keyword = t => { if (t.regex) return matching(t, keywords); const v = bare(t.value); return Object.hasOwn(WHOLE, v) ? `the keyword is ${t.key}:"${WHOLE[v]}"` : RULES.test(v) ? `that is not a keyword, but o:${v} looks for it in the rules text` : equal(keywords)(t); };

// Scryfall takes = for : here. It does not know !=, but that can only mean one thing. Text is never more or less than another.
const term = make => t => { if (/[<>]/.test(t.op)) return `\u201c${t.op}\u201d is for numbers, for text it is ${t.key}:${t.quoted ? `"${t.value}"` : t.value}`; const test = make(t); return t.op === '!=' && typeof test === 'function' ? f => !test(f) : test; };
const o = term(within(rulesText)), fo = term(within(fullText)), ft = term(within(flavorText)), a = term(artist), kw = term(keyword), wm = term(equal(marks));
export const terms = { '': named, '!': t => { const v = bare(t.value); return f => bareNames(f).includes(v); }, name: term(named), o, oracle: o, fo, fulloracle: fo, ft, flavor: ft, a, artist: a, kw, keyword: kw, wm, watermark: wm };
