// Single cards at shops, live: who has a card, in which condition, and for how much.
//
//   ask(card, shops, onAnswer)  asks the shops (`cards` of places.js) for this very printing. card: { name, num, code, set }, code and set as Scryfall has them, and main: false if it is
//                        a special version of a card that the set also has as an ordinary one, if that is known, tcg: its numbers at TCGplayer, as
//                        some shops have them in their addresses. Resolves to one
//                        answer per shop, { shop, listed, failed, offers: [{ foil, grade, price, stock, url }] }. onAnswer(answers so far) after each
//   compare(answers, foil, place, into)  puts them in order for one finish, those in your province or state first, then by the price with shipping:
//                        { here, played, gone, none, quiet }. into: see converter in places.js
//
// These shops let other web pages read their product pages, and their terms do not forbid automated reading (checked December 2026). A shop is asked
// when a card is opened, and only for pages that can be that printing. Which those are says an index that tools/find_cards.mjs makes once a week
// from the lists of pages that the shops publish for search engines: names/<bucket>.json on the `cards` branch, { card: { shop id: [page, ...] } }.
// Every product has a code (SKU) with the set and the number of the card, so a price is only taken from the page of the right printing.
import { slug } from './facetoface.js';
import { ONTARIO, rankOf, termsFor } from './places.js';

// The price with shipping in the money of this place, and whether that is known: { total, about, free }. Where shipping is only known for Ontario, that is
// taken as a guess, but never that it is free.
export function shipped(shop, price, place = ONTARIO, into = v => v) {
  const known = termsFor(shop, place, shop.ship), tier = (known || shop.ship).find(([below]) => price < below)?.[1], fee = tier ?? (known ? 0 : shop.ship.at(-1)[1]);
  return { total: Math.round(into(price + (fee.about ?? fee), shop) * 100) / 100, about: !known || fee.about != null, free: fee === 0 };
}
const HOME = 'https://raw.githubusercontent.com/MetroidJohn/mega-scanner-9000/cards/';

// ---------- the index ----------
export const keyOf = name => slug(name.split(' // ')[0]);
export const bucket = (key, files) => { let h = 0x811c9dc5; for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193) >>> 0; return h % files; };

// ---------- which page is this printing ----------
// A page is kept without the card's name at its start, or as "/" and the whole address: "tdm-009-tarkir-dragonstorm-foil" at one shop,
// "9-tarkir-dragonstorm-non-foil" at another, "borderless-tarkir-dragonstorm" at a third. Those that can be the printing, likeliest first:
// [{ handle, foil, sure }]. foil: true, false, or null if both are on that page. sure: set and number are in the address.
const plain = n => String(n).toLowerCase().replace(/^0+(?=.)/, ''), whole = s => s.replace(/(\d)-000(?!\d)/g, '$1000'); // "Warhammer 40,000"
// What shops go by for a printing: { n: its number, codes: what they call its set, from: the set that a card of The List is from, only: a word that has to
// be on the page, marked: "192p", which says the same }. On Scryfall, #192p of a set's promos is from a promo pack and #192s from a prerelease, and The List numbers its cards "DIS-171".
const CODES = { nem: ['nms'], mp2: ['mps2'], h09: ['pds'], pd3: ['grv'], gk1: ['gr1'], e01: ['ac2'], pelp: ['euro'], pgru: ['gur'], palp: ['apac'], pmps: ['prem'] }, PACK = /promo.?pack/i, EARLY = /pre-?release|\bpre-\d/i;
function wanted({ code, num }) {
  const list = code === 'plst' && /^(\w+)-(.+)$/.exec(num), promo = /^p(\w{3,4})$/.exec(code)?.[1], kind = promo && /\d([ps])$/.exec(num)?.[1];
  return { n: plain(slug(list ? list[2] : kind ? num.slice(0, -1) : num)), codes: [code, ...list ? ['list'] : [], ...kind === 'p' ? [`pp${promo}`, promo] : kind === 's' ? ['pre', promo] : [], ...CODES[code] || []],
    from: list ? list[1].toLowerCase() : null, only: kind === 'p' ? PACK : kind === 's' ? EARLY : null, marked: kind ? plain(num).toLowerCase() : null };
}
const words = s => whole(s).split('-').filter(w => w && !/^(the|of|and|in|a)$/.test(w));
export function pagesFor(card, pages) {
  const key = keyOf(card.name), back = slug(card.name.split(' // ')[1] || ''), set = slug(card.set), want = wanted(card), { n } = want, codes = `(?:${want.codes.filter(c => c !== 'pre').join('|')})`, code = new RegExp(`(?:^|-)${codes}-0*${n}${want.only ? '[ps]?' : ''}(?:-|$)`), turned = new RegExp(`(?:^|-)0*${n}-${codes}$`);
  const rate = page => {
    let s = page.replace(/^\//, ''), foil = null;
    // "machine-over-matter-the-brothers-war-452639" ends in TCGplayer's number of this printing. A second page of the same card gets the next number
    // from Shopify, 452640, which at TCGplayer is another card. A year belongs to the set: "magic-2015"
    const id = /-(\d{4,6})$/.exec(s)?.[1];
    if (id && card.tcg?.some(t => t && id - t >= 0 && id - t < 3)) return { foil: /(^|-)foil-/.test(s) || foil, points: 110 };
    if (id && !/^(19|20)\d\d$/.test(id) && !code.test(s)) s = s.slice(0, -id.length - 1);
    if (card.code !== 'plst' && /(^|-)list(-reprints)?$/.test(s)) return { points: 0 }; // The List has cards of all sets
    if (back && s.startsWith(`${back}-`)) s = s.slice(back.length + 1);
    if (/(^|-)non-foil(-\d)?$/.test(s)) foil = false; else if (/-foil(-\d)?$/.test(s)) foil = true; s = s.replace(/-?(non-)?foil(-\d)?$/, '');
    if (/(^|-)foil-/.test(s)) foil ??= true; // "surge-foil-msc-41", next to "msc-41" with the regular card
    if (code.test(s)) return { foil: foil ?? false, points: 100 }; if (turned.test(s)) return { foil, points: 100 }; 
    if (s === card.code) return { foil, points: card.main === false ? 0 : 85 }; // "faerie-noble-hml"
    const at = [s, s.replace(/-\d$/, '')].find(v => v.endsWith(set)); let rest, points;
    if (at != null) { rest = at.slice(0, -set.length).replace(/(^|-)modern-horizons-\d-$/, ''); points = 60; } else { // "modern-horizons-3-special-guests"
      // Not every shop has the set under the same name: "Innistrad: Midnight Hunt Commander" is "Midnight Hunt Commander" on Scryfall
      const mine = words(set), theirs = new Set(words(s)), both = mine.filter(w => theirs.has(w)).length / mine.length;
      if (both < .6) return { points: 0 }; rest = words(s).filter(w => !mine.includes(w)).join('-'); points = 20 * both;
    }
    const number = /(?:^|-)0*(\d+[a-z]?)(?=-|$)/.exec(rest);
    if (number) { if (![n, want.marked].includes(plain(number[1]))) return { points: 0 }; points += 30; }
    return { foil, points: points - words(rest).length };
  };
  const all = pages.map(p => ({ handle: p[0] === '/' ? p.slice(1) : `${key}-${p}`, ...rate(p) })).filter(p => p.points > 0);
  return all.sort((a, b) => b.points - a.points || a.handle.length - b.handle.length).map(({ points, ...p }) => ({ ...p, sure: points > 80 }));
}

// ---------- reading a page ----------
// What the code of a product says: { code, num, foil, english }, or null. The set is missing at one shop. There can be more in `num` than the number:
// "171/180", "92//92", "DIS-171/180" for The List, "1768-RAINBOW".
export function readSku(sku) {
  let m;
  if ((m = /^M-([A-Z0-9]+)-[^-]+-(.+?)-(?:NM|PL|SP|MP|HP)-([A-Z]+)$/.exec(sku))) return { code: m[1], num: m[2], english: true, foil: m[3] !== 'NF' };
  if ((m = /^SIN-MTG-(\w+)-(.+)-([A-Z]{3})-[A-Z]+-([A-Z]+)$/.exec(sku))) return { code: m[1], num: m[2], english: m[3] === 'ENG', foil: m[4] !== 'NF' };
  if ((m = /^MTG-(\w+)-(.+?)(-F)?-[A-Z0-9]{10}-\d$/.exec(sku))) return { code: m[1], num: m[2], foil: !!m[3], english: true };
  if ((m = /^M-\w+-\w+-(.+?)-(NF|[A-Z]{2})-([A-Z]{2})-[A-Z]{2}$/.exec(sku))) return { code: null, num: m[1], foil: m[2] !== 'NF', english: m[3] === 'EN' };
  if ((m = /^(?:MTG-)?(\w+)-(.+?)-([A-Z]{2})-(NF|[A-Z]{2})-\d+$/.exec(sku))) return { code: m[1], num: m[2], foil: m[4] !== 'NF', english: m[3] === 'EN' };
  return null;
}
// Two shops have only TCGplayer's number of the variant there. Their titles say which printing it is: "Machine Over Matter [BRO - 57]", "Silence (1445) [SLD]"
const finish = s => /\bnon[- ]?foil\b|\bnormal\b/i.test(s) ? false : /\bfoil\b/i.test(s) ? true : null;
export function readTitle(title, variant) {
  const m = /\[([A-Z0-9]{2,6})(?: - ([^[\]]+))?\]$/.exec(title), num = m && (m[2] ?? /\((\d+[a-z]?)\)/.exec(title)?.[1]);
  return num ? { code: m[1], num, foil: finish(variant) ?? !!finish(title), english: true } : null;
}
const GRADES = [[/near ?mint|\bnm\b/i, 'Near mint'], [/light|slight|\blp\b|\bsp\b/i, 'Lightly played'], [/moderate|\bmp\b/i, 'Moderately played'], [/heav|\bhp\b/i, 'Heavily played'], [/damag|\bdm\b|poor/i, 'Damaged'], [/play|\bpl\b/i, 'Played']];
const FOREIGN = /french|fran[cç]ais|japan|german|allemand|italian|spanish|portug|russian|chinese|korean/i;
// The offers on a product page for this printing, or null if it is another one
export function readProduct(p, card, page) {
  const all = p.variants.map(v => ({ v, code: readSku(v.sku) ?? readTitle(p.title, v.title) })), known = all.filter(x => x.code), want = wanted(card), about = `${p.title} ${page.handle} ${p.variants[0]?.sku}`;
  // Promos are kept apart from the ordinary cards with the same number
  if (want.only ? !want.only.test(about) && !new RegExp(`\\b0*${want.marked}\\b`, 'i').test(about) && !(want.only === PACK && known.some(x => x.code.code?.toLowerCase().startsWith('pp'))) : !/promo/i.test(card.set) && (PACK.test(about) || EARLY.test(about))) return null;
  const right = ({ code, num }) => {
    const m = /^(?:([A-Z][A-Z0-9]{1,4}|\d[A-Z][A-Z0-9])-)?0*(\d+[a-z]?)(?![a-z0-9])/i.exec(num), k = code?.toLowerCase(); if (!m) return !!want.from && k === 'list' && num.toLowerCase().startsWith(`${want.from}-`); // "LIST-MIR-CERULEAN-WYVERN"
    if ((want.only ? m[2].replace(/[ps]$/i, '') : m[2].toLowerCase()) !== want.n || (want.from && m[1] && m[1].toLowerCase() !== want.from)) return false;
    return code == null ? page.sure || pagesFor(card, [`/${page.handle}`]).length > 0 : want.codes.includes(k) || (card.code === 'spg' && /^s\w{3}$/.test(k)); // special guests go by the set they came with
  };
  if (known.length ? !known.some(x => right(x.code)) : !page.sure) return null;
  return all.filter(x => (!x.code || (right(x.code) && x.code.english)) && !FOREIGN.test(x.v.title)).map(({ v, code }) => ({
    foil: code?.foil ?? page.foil ?? (/foil/i.test(v.title) && !/non[- ]?foil/i.test(v.title)), grade: GRADES.find(([r]) => r.test(v.title))?.[1] || '', price: v.price / 100, stock: !!v.available }));
}

// ---------- asking the shops ----------
const RECENT = 9e5, TRIES = 4, seen = new Map(), files = new Map(); // seen: address -> { at, product }, files: number -> promise of an index file
async function json(url, limit) {
  const r = await fetch(url, { signal: AbortSignal.timeout?.(limit) });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
}
let head = null;
async function listed(name) {
  const key = keyOf(name), { files: n } = await (head ||= json(`${HOME}cards.json`, 1e4).then(h => { if (!(h?.files > 0)) throw new Error('No index'); return h; }).catch(e => { head = null; throw e; }));
  const k = bucket(key, n);
  if (!files.has(k)) files.set(k, json(`${HOME}names/${k}.json`, 1e4).catch(e => { files.delete(k); throw e; }));
  return (await files.get(k))?.[key] || {};
}
async function product(url, country) {
  const old = seen.get(url); if (old && Date.now() - old.at < RECENT) return old.product;
  const product = await json(`${url}.js?country=${country}`, 12e3); // in the shop's own currency, wherever the phone is
  seen.set(url, { at: Date.now(), product }); return product;
}
async function askShop(shop, card, pages) {
  const list = pagesFor(card, pages), out = { shop, listed: false, failed: false, offers: [] };
  // Regular cards and foils have pages of their own at some shops, and share one at others. Some shops have a card twice, so if it is sold out on one page,
  // another that has its set and number is looked at too.
  await Promise.all([list.filter(p => p.foil !== true), list.filter(p => p.foil === true)].map(async tries => {
    let found = false;
    for (const page of tries.slice(0, TRIES)) {
      if (found && !page.sure) return;
      const url = `${shop.site}/products/${page.handle}`, p = await product(url, shop.country), got = p && readProduct(p, card, page);
      if (got) { out.listed = found = true; out.offers.push(...got.map(o => ({ ...o, url }))); if (got.some(o => o.stock)) return; }
    }
  })).catch(() => { out.failed = true; });
  return out;
}
export async function ask(card, shops, onAnswer = () => {}) {
  const pages = await listed(card.name), answers = [];
  await Promise.all(shops.map(async shop => { answers.push(await askShop(shop, card, pages[shop.id] || [])); onAnswer(answers); }));
  return answers;
}

// ---------- in order ----------
// For one finish: `here` has what is in stock, near mint or lightly played, one entry per shop: { shop, price, url, grades, total, about, free, best },
// where grades are all its offers in stock, and total, about and free as in `shipped`. Shops in your province or state come first, then the rest of the
// country, then other countries, each the cheapest with shipping first. best: the cheapest of the whole country. A price from abroad has `own`, what the shop itself asks. `played`: shops that have it only in a worse state. `gone`: sold out there. `none`: not listed. `quiet`: no answer.
const FINE = ['Near mint', 'Lightly played', ''];
export function compare(answers, foil, place = ONTARIO, into = v => v) {
  const out = { here: [], played: [], gone: [], none: [], quiet: [] }, cheap = l => l.reduce((a, b) => b.price < a.price ? b : a), here = (shop, o) => ({ price: into(o.price, shop), ...(shop.away ? { own: o.price } : {}) });
  for (const { shop, failed, offers } of answers) {
    const all = offers.filter(o => o.foil === foil), stock = all.filter(o => o.stock), fine = stock.filter(o => FINE.includes(o.grade));
    if (shop.away && into(1, shop) == null) { out.quiet.push({ shop }); continue; } // no exchange rate
    if (!all.length) { (failed ? out.quiet : out.none).push({ shop }); continue; }
    if (!stock.length) { const o = all[0]; out.gone.push({ shop, ...here(shop, o), url: o.url }); continue; }
    const o = cheap(fine.length ? fine : stock), seen = new Set(); stock.sort((a, b) => a.price - b.price);
    (fine.length ? out.here : out.played).push({ shop, ...here(shop, o), url: o.url, ...shipped(shop, o.price, place, into), grades: stock.filter(o => !seen.has(o.grade) && seen.add(o.grade)).map(({ grade, price }) => ({ grade, price: into(price, shop) })) });
  }
  const near = x => rankOf(x.shop, place), best = out.here.filter(x => !x.shop.away).sort((a, b) => a.total - b.total || a.price - b.price)[0]; if (best) best.best = true;
  for (const l of [out.here, out.played]) l.sort((a, b) => near(a) - near(b) || a.total - b.total || a.price - b.price);
  out.gone.sort((a, b) => a.price - b.price);
  return out;
}
