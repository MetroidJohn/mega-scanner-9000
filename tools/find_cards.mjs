// Which product page each shop has for each Magic card. The app asks a shop's page itself what a card costs, but cannot always guess
// the address, above all of special versions. So .github/workflows/cards.yml reads the shops' sitemaps once a week, where all their
// products are listed, and saves the addresses for the app.
//
//   node tools/find_cards.mjs OUT [LAST] [--only ID,ID] [--keep DIR]      LAST holds the files of last time. --only: read just these shops,
//                                                          the others stay as they were. What was read stays in DIR, and is taken from there
//                                                          next time, to try things out without asking the shops again
//
// OUT/cards.json          { format, at, files: N, shops: { id: { pages, at } } }
// OUT/names/<bucket>.json { key: { shop id: [rest, ...] } }: a page is at key-rest, or at what follows if the rest starts with "/"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { bucket, keyOf } from '../js/cardshops.js';
import { everyShop } from '../js/places.js';
import { slug } from '../js/facetoface.js';

const FORMAT = 1;
const SIZE = 25e3;  // bytes in one file, about
const LEAST = .7;   // of last time's pages. A shop with fewer is not believed

// ---------- reading ----------
const wait = ms => new Promise(ok => setTimeout(ok, ms));
// One request after the other, half a second apart, and more patience after each that failed. A shop that finds that too quick says so with 429, or like
// Taps Games with 404 for everything after about a hundred requests. It is asked more slowly then, and bit by bit quicker again. `odd` counts the
// answers that were none, by their number.
export function asker({ gap = 500, pause = 4e3, tries = 3 } = {}) {
  const odd = {}, least = gap;
  let free = 0;
  const ask = async (url, most = tries) => {
    for (let n = 1; ; n++) {
      await wait(free - Date.now());
      let r = null, body = null;
      try { r = await fetch(url, { headers: { 'User-Agent': 'mega-scanner-9000/1.0' }, signal: AbortSignal.timeout(60e3) }); body = await r.text(); } catch { /* no answer, or half of one */ }
      free = Date.now() + gap;
      if (r?.ok && body !== null) { gap = Math.max(least, gap * .98); return body; }
      const said = r?.status ?? 'none'; odd[said] = (odd[said] ?? 0) + 1;
      if (said === 429 || said === 404) gap = Math.min(2 * gap, 8 * least);
      free += Math.max(pause * 2 ** (n - 1), 1e3 * Math.min(+r?.headers.get('retry-after') || 0, 30));
      if (n === most) throw new Error(`${url} answered ${r?.status ?? 'nothing'}`);
    }
  };
  return Object.assign(ask, { odd });
}

const SIGNS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const text = s => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, dec, hex, name) => dec || hex ? String.fromCodePoint(dec ? +dec : parseInt(hex, 16)) : SIGNS[name] ?? all);
// The lists of products in a shop's sitemap. The same lists in other languages, under /fr/ and so on, are left alone.
export const listsIn = (xml, site) => [...new Set([...xml.matchAll(/<loc>\s*([^<\s]+)/g)].map(m => text(m[1])).filter(u => u.startsWith(`${site}/sitemap_products`)))];
// [[handle, title or ''], ...]
export function productsIn(xml) {
  const out = [];
  for (const e of xml.split('<url>').slice(1)) {
    const at = /<loc>\s*https?:\/\/[^/<]+\/(?:[a-z-]+\/)?products\/([^<\s]+)/.exec(e), title = /<image:title>([^<]*)/.exec(e);
    if (at) out.push([text(at[1]), title ? text(text(title[1])).replace(/\s+/g, ' ').trim() : '']);
  }
  return out;
}

// ---------- names ----------
// How shops write a name in a handle: as the app does, or with a hyphen for every sign ("u-s-s-discovery-at-black-alert")
const forms = name => [slug(name), name.normalize('NFD').replace(/[\u0300-\u036f'’"“”]/g, '').toLowerCase().replace(/[^a-z0-9_]+/g, '-').replace(/^-|-$/g, '')];
// Every name of a card in each of these ways, with the key it is filed under: the slug of its front name. special: [[name, card], ...] for
// cards that have another name printed on them, "Donnie's Bo" on a Shadowspear.
export function indexNames(names, special = []) {
  const index = new Map(), faces = names.map(n => n.split(' // ')), add = (f, key) => { if (f && !index.has(f)) index.set(f, key); }, all = (name, front) => { for (const f of forms(name)) add(f, keyOf(front)); };
  for (const [front] of faces) all(front, front);
  for (const [front, back] of faces) if (back) all(`${front} ${back}`, front);
  for (const [name, card] of special) for (const n of [name, `${name} ${card}`, `${card} ${name}`]) all(n, card);
  for (const [front, back] of faces) if (back) all(back, front);
  for (const [front] of faces) add(slug(front.replace(/-/g, '')), keyOf(front)); // "mtg-twoheaded-giantdominaria"
  return index;
}

// ---------- titles ----------
// "Riling Dawnbreaker (Showcase) (TDM-292) [Tarkir: Dragonstorm] Foil", "Bribery (SLD-1786) - rare", "Hunting Drake (42) (LIST)", "Suspend [448]
// [Extended Art] [Modern Horizons 2] [Foil]"
const KIND = /^#?\d+[a-z]?$|^\w+-[A-Z]*\d+$|\b(foil|holo|holofoil|etched|ink|stamped)\b|^(null|borderless|showcase|extended art|full art|retro frame|japanese)$|^[A-Z0-9]{2,6} - /i;
export const setIn = title => [...title.matchAll(/\[([^[\]]+)\]/g)].map(m => m[1]).filter(s => !KIND.test(s)).at(-1);
export const codeIn = title => (/\(([A-Z0-9]{2,5})&?-[^()]*\)/.exec(title) ?? /\(([A-Z0-9]{2,5})\)$/.exec(title) ?? /\[([A-Z0-9]{2,6})(?: - [^[\]]+)?\]$/.exec(title))?.[1];
// The card a title is about, { key, other: what else the title says }. A card with another name on it is "Donnie's Bo - Shadowspear", and one
// in another language "Fyndhornelfen (Fyndhorn Elves)". Behind "Emblem", "Planeswalker Deck" and the like a name means no card.
const NO_NAME = /^emblem\b|\b(tokens?|cards?|decks?|box|boosters?|bundle|kit|sleeves?|playmat|binder)\b/i;
export function cardIn(title, index) {
  const head = title.split(/\s*\[/)[0], name = head.split(/\s*\(/)[0], parts = name.split(/ -\s*/), inside = /\(([^()]+ [^()]+)\)/.exec(head)?.[1];
  const find = s => index.get(slug(s)) ?? (s.includes('/') ? index.get(slug(s.split('/')[0])) : undefined);
  let key = find(head) ?? find(name);
  for (let i = parts.length - 1; !key && i >= 0 && parts.length > 1; i--) if (!NO_NAME.test(parts.slice(0, i).join(' '))) key = find(parts[i]);
  key ??= inside && find(inside);
  return key ? { key, other: title.slice(name.length) } : null;
}

// ---------- sets ----------
// Which set names (written as in handles) and codes are Magic's: those under which nearly everything the shops have is called like a Magic
// card. That way the shops' own spellings count too, and none has to be kept in a list here. Of Scryfall's sets, only those with cards to
// play with on paper are wanted. kinds: words that tell versions of a card apart, "borderless", "serialized", as the titles have them.
export function learnSets(titles, index, sets) {
  const magic = new Map(), seen = new Map(), often = new Map(), slugs = new Map();
  for (const title of titles) {
    const set = setIn(title), code = codeIn(title);
    if (!set && !code) continue;
    if (set && !slugs.has(set)) slugs.set(set, slug(set));
    const card = cardIn(title, index);
    for (const s of [slugs.get(set), code]) if (s) { const e = seen.get(s) ?? seen.set(s, [0, 0]).get(s); e[0]++; if (card) e[1]++; }
    if (card) for (const m of card.other.matchAll(/\(([^()]*[a-z][^()]*)\)/g)) for (const w of m[1].toLowerCase().split(/[^a-z]+/)) if (w.length > 2) often.set(w, (often.get(w) ?? 0) + 1);
  }
  for (const [s, [n, hits]] of seen) if (n >= 5) magic.set(s, hits / n >= .7);
  // One word is too little to go by in a handle: "unlimited"
  const vague = new Set([...magic.keys()].filter(s => /^[a-z]+$/.test(s)));
  for (const s of sets) {
    const good = !s.digital && !/^(token|memorabilia|minigame|vanguard)$/.test(s.set_type) && !/ (planes|schemes)$/i.test(s.name);
    for (const w of [slug(s.name), s.code.toUpperCase()]) { const [n, hits] = seen.get(w) ?? [0, 0]; magic.set(w, good && !(n >= 20 && hits / n < .2)); vague.delete(w); }
  }
  for (const c of ['OVER', 'VNG', 'IED', 'WCD']) magic.set(c, false); // the shops' codes for oversized cards, avatars, collectors' editions and decks of champions
  return { magic, vague, kinds: new Set([...often].filter(([, n]) => n >= 100).map(([w]) => w)) };
}

// ---------- pages ----------
// What is no card to play with, or no ordinary copy of one. Signed cards stay: some sets have them, with numbers of their own.
const NOT = /\b(tokens?|emblem|art (card|series)|over ?sized?|(theme|helper|insert|reminder|punch|letter|biography|blank) card|checklist|mini ?games?|planes|schemes|(scene|set) (box|of)|collectors edition|artist signed|misprint(ed)?|booster (pack|box)|playmat|sleeves?)\b/;
const OTHER = /\[(\w-)?[A-Z0-9]{2,5}-?[A-Z]{0,2}\d{3}| - [A-Z0-9]{2,5}-[A-Z]{0,2}\d{3} - /; // "[LON-EN072]", "[ARC145]", " - MRD-097 - ": the numbers of other games' cards

// (handle, title or '') => the key to file it under if it is a single Magic card, else null
export function finder(index, { magic, vague, kinds }) {
  const slugs = new Map(), slugOf = s => slugs.get(s) ?? slugs.set(s, slug(s)).get(s);
  const plain = s => s.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ');
  // Where in these words a set begins, or a code with a number, "tdm-009" or at the very end "91-cmr" or just "hml", or -1. The longest name
  // counts: "jumpstart-historic-horizons" is not Jumpstart.
  const number = /^\d+[a-z]*$/, last = (w, i) => i === w.length - 1 || (i === w.length - 2 && /^\d$/.test(w[i + 1]));
  const setAt = w => {
    for (let i = 0; i < w.length; i++) {
      if ((number.test(w[i]) && last(w, i + 1) && magic.get(w[i + 1].toUpperCase())) || (last(w, i) && magic.get(w[i].toUpperCase()))) return i;
      const code = number.test(w[i + 1]) ? magic.get(w[i].toUpperCase()) : undefined;
      if (code !== undefined) return code ? i : -1;
      for (let j = w.length; j > i; j--) { const s = w.slice(i, j).join('-'), set = vague.has(s) ? undefined : magic.get(s); if (set !== undefined) return set ? i : -1; }
    }
    return -1;
  };
  // The longest name at word `from` with a set behind it, and nothing but numbers and kinds between them
  const nameAt = (w, from) => {
    for (let to = w.length - 1; to > from; to--) {
      const key = index.get(w.slice(from, to).join('-')); if (!key) continue;
      const rest = w.slice(to), n = setAt(rest);
      if (n >= 0 && rest.slice(0, n).every(x => /^(\d+[a-z]*|[a-z]\d+)$/.test(x) || kinds.has(x))) return { key, sure: to - from > 1 || number.test(rest[n + 1]), rest: rest.join(' ') };
    }
    return null;
  };
  const byHandle = (handle, pair) => {
    const old = handle.startsWith('mtg-'), h = old ? handle.slice(4) : handle, w = h.split('-'), start = nameAt(w, 0);
    if (start) return start;
    // Older pages of La Crypte have the set right behind the name: "mtg-creeping-corrosionmirrodin-besieged"
    if (old) for (let i = 3, g = h.replace(/-\d$/, ''); i < g.length - 2; i++) if (magic.get(g.slice(i)) && !vague.has(g.slice(i))) {
      const v = g.slice(0, i).replace(/-$/, '').split('-');
      for (let to = v.length; to > 0; to--) { const key = index.get(v.slice(0, to).join('-')); if (key) return { key, rest: v.slice(to).join(' ') }; }
    }
    // Behind another name on the card: "donnies-bo-shadowspear-pza-017-..." One word there is too little to go by without a code.
    if (pair) for (let i = 1; i < w.length - 2; i++) { const far = nameAt(w, i); if (far?.sure && !NO_NAME.test(w.slice(0, i).join(' '))) return far; }
    return null;
  };
  return (handle, title) => {
    const set = title && setIn(title), code = title && codeIn(title), a = set && magic.get(slugOf(set)), b = code && magic.get(code);
    if (a === false || (b === false && !a)) return null;
    const card = title && cardIn(title, index);
    if (title && !a && !b && (!card || OTHER.test(title))) return null;
    const by = card && (a || b) ? { key: card.key, rest: '' } : byHandle(handle, !title || title.includes(' - '));
    if (!by || NOT.test(`${by.rest} ${plain(card ? card.other : title)}`)) return null;
    return card ? card.key : by.key;
  };
}

// ---------- files ----------
export const restOf = (key, handle) => handle.startsWith(`${key}-`) ? handle.slice(key.length + 1) : `/${handle}`;
// cards: Map(key => { shop id: Set(rest) }), in files by the bucket of the key. There are as many as last time while they have about the
// right size, so that a phone that still has last week's cards.json finds everything.
export function pack(cards, last) {
  const lines = [...cards].sort(([a], [b]) => a < b ? -1 : 1).map(([key, shops]) => [key, `${JSON.stringify(key)}:{${Object.entries(shops).map(([id, rests]) => `"${id}":${JSON.stringify([...rests].sort())}`).join()}}`]);
  const bytes = lines.reduce((n, [, l]) => n + l.length + 2, 0), now = bytes / last / SIZE, count = now > .75 && now < 1.3 ? last : Math.max(1, Math.round(bytes / SIZE));
  const files = Array.from({ length: count }, () => []);
  for (const [key, line] of lines) files[bucket(key, count)].push(line);
  return files.map(l => `{${l.join(',\n')}}`);
}

// A shop's products as "handle<tab>title" lines, one text per list. Lists that gave no answer are asked for again at the end. If two of a hundred are
// missing even then, the shop is taken as it is. One that is too slow today has its turn next week.
export async function readShop({ name, site }, ask, log = console.error, pause = 3e4, most = 20 * 6e4) {
  const end = Date.now() + most, lists = listsIn(await ask(`${site}/sitemap.xml`), site), out = [];
  let todo = lists;
  for (let round = 0; todo.length && round < 4; round++) {
    if (round) await wait(pause);
    const failed = [];
    for (const url of todo) {
      if (Date.now() > end) throw new Error(`too slow, ${out.length} of ${lists.length} lists in ${Math.round(most / 6e4)} minutes`);
      try { out.push(productsIn(await ask(url, 1)).map(p => p.join('\t')).join('\n')); } catch (e) { failed.push(url); if (!out.length && failed.length > 4) throw e; }
    }
    todo = failed;
  }
  if (todo.length > lists.length * .02) throw new Error(`${todo.length} of ${lists.length} lists did not answer`);
  if (todo.length) log(`${name}: without ${todo.length} of ${lists.length} lists, which did not answer`);
  return out;
}
// From Scryfall: the names of all cards, the sets, and the other names printed on some cards, "Donnie's Bo" on a Shadowspear or "Rick,
// Steadfast Leader" on what is now Greymond, Avacyn's Stalwart. Without those last ones it still works, only a little less well.
async function readScryfall(ask, log) {
  const get = async url => JSON.parse(await ask(url)), api = 'https://api.scryfall.com';
  const names = (await get(`${api}/catalog/card-names`)).data, sets = (await get(`${api}/sets`)).data.map(s => ({ name: s.name, code: s.code, set_type: s.set_type, digital: s.digital })), special = [];
  try {
    for (let url = `${api}/cards/search?unique=prints&q=${encodeURIComponent('has:flavorname or (is:ub in:slx)')}`; url;) {
      const { data, next_page } = await get(url);
      for (const c of data) for (const f of [c, ...c.card_faces || []]) for (const n of [f.flavor_name, f.printed_name]) if (n) special.push([n, c.name]);
      url = next_page;
    }
  } catch (e) { log(`Not all of the special names: ${e.message}`); }
  return { names, sets, special };
}

export async function build({ out, last, keep, only, shops, ask = asker, pause, today = new Date().toISOString().slice(0, 10), log = console.error }) {
  shops ||= (await everyShop()).cards;
  const json = f => { try { return JSON.parse(readFileSync(f, 'utf8')); } catch { return null; } };
  const kept = async (name, load) => {
    if (keep && existsSync(`${keep}/${name}`)) return readFileSync(`${keep}/${name}`, 'utf8');
    const text = await load();
    if (keep) { mkdirSync(keep, { recursive: true }); writeFileSync(`${keep}/${name}`, text); }
    return text;
  };
  const before = last && json(`${last}/cards.json`), found = new Map();
  const { names, sets, special } = JSON.parse(await kept('scryfall.json', async () => JSON.stringify(await readScryfall(ask({ gap: 200 }), log))));
  await Promise.all(shops.filter(s => !only || only.includes(s.id)).map(async shop => {
    const start = Date.now();
    let texts, asks; // texts: list by list, or in one piece from DIR
    try {
      const whole = await kept(`${new URL(shop.site).host}.tsv`, async () => { asks = ask(); texts = await readShop(shop, asks, log, pause); return keep ? texts.join('\n') : ''; });
      found.set(shop.id, texts ?? [whole]);
      if (texts) log(`${shop.name}: ${texts.length} lists read in ${Math.round((Date.now() - start) / 1e3)} s${Object.keys(asks.odd ?? {}).length ? `, without an answer at first: ${JSON.stringify(asks.odd)}` : ''}`);
    } catch (e) { log(`${shop.name}: ${e.message}${Object.keys(asks?.odd ?? {}).length ? `, ${JSON.stringify(asks.odd)}` : ''}`); }
  }));
  const products = function* (texts) { for (const t of texts) for (const line of t.split('\n')) { const at = line.indexOf('\t'); if (at > 0) yield [line.slice(0, at), line.slice(at + 1)]; } };
  const titles = function* () { for (const texts of found.values()) for (const [, title] of products(texts)) if (title) yield title; };
  const index = indexNames(names, special), keyFor = finder(index, learnSets(titles(), index, sets)), cards = new Map(), state = {}, stale = [];
  const add = (id, key, rest) => { const c = cards.get(key) ?? cards.set(key, {}).get(key); (c[id] ??= new Set()).add(rest); };
  for (const { id, name } of shops) {
    const old = before?.shops?.[id], pages = new Map();
    let all = 0;
    for (const [handle, title] of products(found.get(id) ?? [])) { all++; const key = keyFor(handle, title); if (key) pages.set(handle, key); }
    if (pages.size && !(pages.size < LEAST * old?.pages)) {
      for (const [handle, key] of pages) add(id, key, restOf(key, handle));
      state[id] = { pages: pages.size, at: today };
      log(`${name}: ${pages.size} of ${all} products are single Magic cards${old ? `, ${old.pages} were on ${old.at}` : ''}`);
    } else {
      if (old) { state[id] = old; stale.push(id); }
      log(`${name}: ${pages.size} single Magic cards. ${old ? `It keeps the ${old.pages} of ${old.at}` : 'It is left out'}`);
    }
  }
  if (Object.keys(state).length === stale.length) throw new Error('No shop gave anything new.');
  if (stale.length) for (const f of readdirSync(`${last}/names`)) for (const [key, c] of Object.entries(json(`${last}/names/${f}`) ?? {})) for (const id of stale) for (const rest of c[id] ?? []) add(id, key, rest);
  const files = pack(cards, before?.files);
  rmSync(`${out}/names`, { recursive: true, force: true }); mkdirSync(`${out}/names`, { recursive: true });
  files.forEach((f, k) => writeFileSync(`${out}/names/${k}.json`, f));
  writeFileSync(`${out}/cards.json`, JSON.stringify({ format: FORMAT, at: today, files: files.length, shops: state }));
  log(`${cards.size} cards in ${files.length} files, ${(files.reduce((n, f) => n + f.length, 0) / 1e6).toFixed(1)} MB, the largest ${Math.round(Math.max(...files.map(f => f.length)) / 1e3)} KB`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const args = process.argv.slice(2), take = name => { const at = args.indexOf(name); return at < 0 ? undefined : args.splice(at, 2)[1]; }, keep = take('--keep'), only = take('--only')?.split(',').filter(Boolean);
  if (!args[0]) { console.error('node tools/find_cards.mjs OUT [LAST] [--only ID,ID] [--keep DIR]'); process.exit(1); }
  await build({ out: args[0], last: args[1], keep, only: only?.length ? only : undefined }).catch(e => { console.error(e.message); process.exit(1); });
}
