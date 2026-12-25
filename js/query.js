// Searching the way Scryfall does: o:"draw a card" t:creature -c:blue (pow>=4 or kw:flying)
//
// This takes the text apart. What a term means is said by the term modules (terms-text.js, terms-traits.js). Each exports `terms`:
//   { key: term => test }, with one entry per spelling of a key, in lower case ("o" and "oracle").
// term: { key, op, value, quoted, regex, said }. op is one of : = != < <= > >=, value the text as typed, without quotes or slashes, and
// `said` the whole term as it was typed. Words without a key have the key '', and names after an exclamation mark the key '!'.
// test: facts => true or false, for a card as facts.js describes it. Or a text that says what is wrong with the term, for example
// "“purple” is not a color". Like at Scryfall, such a term is left out, and so is one with an unknown key.

// Phones like to type curly quotes and other dashes.
export const plain = s => s.replace(/[\u201c\u201d\u201e\u201f\u2033\u00ab\u00bb]/g, '"').replace(/[\u2018\u2019\u201a\u201b\u2032]/g, "'").replace(/[\u2212\u2010\u2011]/g, '-').replace(/\u00a0/g, ' ');
// For comparing: small letters, without accents.
export const fold = s => plain(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function tokens(text) {
  const out = []; let i = 0;
  const s = plain(text), quoted = q => { let j = i + 1, v = ''; while (j < s.length && s[j] !== q) { if (s[j] === '\\' && s[j + 1] === q) j++; v += s[j++]; } i = j + 1; return v; };
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (s[i] === '(' || s[i] === ')') { out.push({ mark: s[i++] }); continue; }
    if (s[i] === '-' && /[^\s)]/.test(s[i + 1] || ' ')) { out.push({ mark: '-' }); i++; continue; }
    const from = i, t = { key: '', op: ':', value: '', quoted: false, regex: false }, k = /^([a-z][a-z_]*)(:|=|!=|<=|>=|<|>)/i.exec(s.slice(i));
    if (s[i] === '!' && s[i + 1] !== undefined && !/[\s=]/.test(s[i + 1])) { t.key = '!'; i++; } else if (k) { t.key = k[1].toLowerCase(); t.op = k[2]; i += k[0].length; }
    if (s[i] === '"' || (s[i] === "'" && s.indexOf("'", i + 1) > 0)) { t.quoted = true; t.value = quoted(s[i]); }
    else if (s[i] === '/' && k && s.indexOf('/', i + 1) > 0) { t.regex = true; let j = i + 1; while (j < s.length && s[j] !== '/') { if (s[j] === '\\' && j + 1 < s.length) t.value += s[j++]; t.value += s[j++]; } i = j + 1; }
    else { let open = 0; while (i < s.length && !/\s/.test(s[i]) && !(s[i] === ')' && !open)) { if (s[i] === '(') open++; if (s[i] === ')') open--; t.value += s[i++]; } }
    t.said = s.slice(from, i).trim(); out.push(t);
  }
  return out;
}

// `modules`: the `terms` of every module. Returns { test, terms, notes, options }: `test` is null if there is nothing to search for, `terms` are
// those that count, `notes` says in sentences what was left out, and `options` holds what is about showing the result: { order, dir }.
const SHOWN = new Set(['order', 'sort', 'dir', 'direction', 'unique', 'display', 'prefer', 'include', 'cheapest', 'as', 'new', 'in']);
export function compile(text, ...modules) {
  const all = Object.assign({}, ...modules), list = tokens(text), terms = [], notes = [], options = {}; let i = 0;
  const word = t => t && t.mark === undefined && !t.key && !t.quoted ? t.value.toLowerCase() : null;
  const make = t => {
    if (t.key === 'order' || t.key === 'sort') { options.order = t.value.toLowerCase(); return null; }
    if (t.key === 'dir' || t.key === 'direction') { options.dir = t.value.toLowerCase(); return null; }
    // A space after the colon, as in o: flying, or a name with a colon in it, as in Circle of Protection: Red
    if (t.key && !t.value && !t.quoted) { const next = list[i]; if (Object.hasOwn(all, t.key) && next && next.mark === undefined && !next.key) { i++; t = { ...t, value: next.value, quoted: next.quoted, said: `${t.said} ${next.said}` }; } else if (!Object.hasOwn(all, t.key)) t = { ...t, key: '', value: t.said }; }
    if (!Object.hasOwn(all, t.key)) { if (!SHOWN.has(t.key)) notes.push(`\u201c${t.said}\u201d was left out: \u201c${t.key}\u201d is not something this search knows.`); return null; }
    if (!t.value && t.key) { notes.push(`\u201c${t.said}\u201d was left out: there is nothing after it.`); return null; }
    const test = all[t.key](t);
    if (typeof test === 'function') { terms.push(t); return test; }
    notes.push(`\u201c${t.said}\u201d was left out: ${test}.`); return null;
  };
  const both = l => { l = l.filter(Boolean); return !l.length ? null : l.length === 1 ? l[0] : c => l.every(f => f(c)); }, either = l => { l = l.filter(Boolean); return !l.length ? null : l.length === 1 ? l[0] : c => l.some(f => f(c)); };
  function one() {
    const t = list[i++];
    if (t.mark === '-') { if (i >= list.length || list[i].mark === ')') return null; const f = one(); return f && (c => !f(c)); }
    if (t.mark === '(') { const f = any(); if (list[i]?.mark === ')') i++; return f; }
    return make(t);
  }
  function every() { const l = []; while (i < list.length && list[i].mark !== ')' && word(list[i]) !== 'or') { if (word(list[i]) === 'and') { i++; continue; } l.push(one()); } return both(l); }
  function any() { const l = [every()]; while (word(list[i]) === 'or') { i++; l.push(every()); } return either(l); }
  const parts = [any()]; while (i < list.length) { i++; parts.push(any()); } // a closing bracket too many
  return { test: both(parts), terms, notes, options };
}
// Whether this is more than words of a name.
export function searches(text, ...modules) {
  const all = Object.assign({}, ...modules);
  return tokens(text).some(t => t.mark || t.quoted || t.key === '!' || (t.key && (t.value || Object.hasOwn(all, t.key))));
}
