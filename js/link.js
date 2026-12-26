// A whole collection in the address of a page, behind the #: which cards of which sets, and how many of each. So the link is all that a friend needs. No server
// keeps it, and browsers do not send this part of an address to anyone. Names, pictures and prices come from Scryfall (see friends.js).
// It is as short as can be, because some messengers only take 2,000 letters: two or three letters a card. All of them are 0-9, A-Z or a-z, which no messenger changes.
const SIGNS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz', EACH = Math.log2(62), WIDE = 125, LONG = 21; // 21 letters hold 125 bits
const DAY = 864e5, FIRST = Date.UTC(2026, 0, 1), MOST = 2e4, CODE = Math.log2(36); // a set's code is a number to the base 36

const fixed = (v, n) => v.toString(2).padStart(n, '0');
// Any number from 0, in few bits where it is small.
const small = v => { const b = (v + 1).toString(2); return '0'.repeat(b.length - 1) + b; };
// Numbers around 2 ** k.
const about = (v, k) => '1'.repeat(v >> k) + '0' + (k ? fixed(v & (1 << k) - 1, k) : '');
const check = bits => { let c = 0xffff; for (const b of bits) { c ^= b === '1' ? 0x8000 : 0; c = (c & 0x8000 ? c << 1 ^ 0x1021 : c << 1) & 0xffff; } return fixed(c, 16); };
const plain = num => /^(0|[1-9]\d{0,5})$/.test(num);

// at: when it was made; only the day is kept, and comes back as that day in UTC. rate: Canadian dollars per US dollar then, in case it cannot be asked for later. sets: [{ code, lack, cards: [{ num, n, f }] }], with
// n regular and f foil copies. lack: friends can see what is missing from this set.
export function pack({ at, rate, prices, sets }) {
  const day = new Date(at);
  let bits = fixed(prices ? 1 : 0, 1) + fixed(Math.min(16383, Math.max(0, Math.round((Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) - FIRST) / DAY))), 14) + fixed(Math.min(65535, Math.round((rate || 0) * 1e4)), 16) + small(sets.length);
  if (sets.reduce((t, s) => t + s.cards.length, 0) > MOST) throw new Error('Too many cards for a link');
  for (const { code, lack, cards } of sets) {
    if (!/^[0-9a-z]{1,8}$/.test(code)) throw new Error(`The set ${code} does not fit into a link`);
    const much = c => c.n === 1 && !c.f ? '0' : '1' + small(c.n) + small(c.f);
    // Numbers in order, each as the step from the one before. What is not a number, like 12a, and what is there twice is written out
    const nums = [], rest = [];
    for (const c of [...cards].sort((a, b) => (plain(a.num) ? +a.num : 1e9) - (plain(b.num) ? +b.num : 1e9))) if (plain(c.num) && nums.at(-1)?.num !== c.num) nums.push(c); else rest.push(c);
    const steps = nums.map((c, i) => +c.num - (i ? +nums[i - 1].num + 1 : 0)), length = k => steps.reduce((t, v) => t + (v >> k) + 1 + k, 0);
    let k = 0; for (let i = 1; i < 16; i++) if (length(i) < length(k)) k = i;
    bits += (code.length === 3 ? '0' : '1' + small(code.length)) + fixed(parseInt(code, 36), Math.ceil(code.length * CODE)) + fixed(lack ? 1 : 0, 1) + fixed(k, 4) + small(nums.length);
    nums.forEach((c, i) => { bits += about(steps[i], k) + much(c); });
    bits += small(rest.length);
    for (const c of rest) { const text = new TextEncoder().encode(c.num); bits += small(text.length) + [...text].map(b => fixed(b, 8)).join('') + much(c); }
  }
  bits += check(bits);
  let out = 'A'; // which way of writing this is
  for (let i = 0; i < bits.length; i += WIDE) {
    const part = bits.slice(i, i + WIDE), letters = Math.ceil(part.length / EACH); let v = BigInt('0b' + part.padEnd(Math.floor(letters * EACH), '0')), text = '';
    for (let n = 0; n < letters; n++) { text = SIGNS[Number(v % 62n)] + text; v /= 62n; }
    out += text;
  }
  return out;
}

// The other way round. Throws an error with the `code` "newer" if a later version of the app wrote it, or "damaged" if a part is missing.
export function unpack(text) {
  const bad = code => Object.assign(new Error(code), { code }), all = /^[0-9A-Za-z]*/.exec(text)[0];
  if (!all) throw bad('damaged');
  if (all[0] !== 'A') throw bad('newer');
  let bits = '', at = 0;
  for (let i = 1; i < all.length; i += LONG) {
    const part = all.slice(i, i + LONG), n = Math.floor(part.length * EACH), b = [...part].reduce((v, c) => v * 62n + BigInt(SIGNS.indexOf(c)), 0n).toString(2);
    if (b.length > n && b !== '0') throw bad('damaged');
    bits += b.padStart(n, '0').slice(0, n);
  }
  const take = n => { if (at + n > bits.length) throw bad('damaged'); at += n; return bits.slice(at - n, at); }, number = n => n ? parseInt(take(n), 2) : 0;
  const small = () => { let n = 0; while (take(1) === '0') if (++n > 24) throw bad('damaged'); return parseInt('1' + (n ? take(n) : ''), 2) - 1; };
  const about = k => { let v = 0; while (take(1) === '1') v++; return v * 2 ** k + number(k); };
  const much = () => take(1) === '0' ? { n: 1, f: 0 } : { n: small(), f: small() };
  const prices = take(1) === '1', day = number(14), rate = number(16) / 1e4, sets = [];
  let cards = 0;
  const count = n => { if ((cards += n) > MOST) throw bad('damaged'); return n; };
  for (let left = small(); left > 0; left--) {
    const letters = take(1) === '0' ? 3 : small(); if (letters < 1 || letters > 8) throw bad('damaged');
    const set = { code: number(Math.ceil(letters * CODE)).toString(36).padStart(letters, '0'), lack: take(1) === '1', cards: [] }, k = number(4); let last = -1;
    for (let n = count(small()); n > 0; n--) { last += about(k) + 1; set.cards.push({ num: String(last), ...much() }); }
    for (let n = count(small()); n > 0; n--) { const text = new TextDecoder().decode(Uint8Array.from({ length: small() }, () => number(8))); set.cards.push({ num: text, ...much() }); }
    set.cards.sort((a, b) => (parseInt(a.num, 10) || 1e9) - (parseInt(b.num, 10) || 1e9) || (a.num < b.num ? -1 : 1));
    sets.push(set);
  }
  if (check(bits.slice(0, at)) !== take(16)) throw bad('damaged');
  return { at: FIRST + day * DAY, rate, prices, sets };
}
