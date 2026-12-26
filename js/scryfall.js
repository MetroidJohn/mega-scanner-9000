import { fingerprint } from './recognize.js';
import { API, fetchOk, fetchCards, search, anyCards, asCard, toPrices } from './ask.js';
export { listCards, fetchRate } from './ask.js';

// The page about this very printing on Scryfall, for people to read. Only printings in these languages have theirs in the address.
export const webPage = (code, c) => `https://scryfall.com/card/${code}/${encodeURIComponent(c.num)}${/^(es|fr|de|it|pt|ja|ko|ru|zhs|zht)$/.test(c.lang) ? `/${c.lang}` : ''}`;

export async function listSets() {
  const { data } = await (await fetchOk(`${API}/sets`)).json();
  return data.filter(s => s.card_count && !s.digital).map(s => ({ code: s.code, name: s.name, date: s.released_at || '', count: s.card_count }));
}

// TCGplayer market prices of a whole set.
export const fetchPrices = async code => toPrices(await fetchCards(code));
// The same for single cards from any set.
export async function fetchCardPrices(ids) {
  const out = {};
  await anyCards(ids.map(id => ({ id })), cards => Object.assign(out, toPrices(cards)));
  return out;
}
// The fingerprint of one official picture, to even out the light on a photo of that card.
export async function fetchPrint(src) {
  const bmp = await createImageBitmap(await (await fetchOk(src, 1)).blob()), canvas = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height }), g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0); bmp.close();
  return fingerprint(g.getImageData(0, 0, canvas.width, canvas.height));
}

// Names of cards that have these letters in them, the likeliest first. Art cards have the same name on both sides, and are left out.
export const findNames = async q => (await (await fetchOk(`${API}/cards/autocomplete?q=${encodeURIComponent(q)}`, 1, 8e3)).json()).data.filter(n => { const [a, b] = n.split(' // '); return a !== b; });
// Every printing of a card on paper, the newest first: { cards, usd }, with the cards as the card library has them (see worker.js).
export async function printings(name) {
  const cards = await search(name.includes('"') ? `!'${name}' game:paper` : `!"${name}" game:paper`, 'order=released', 1, 12e3);
  return { cards: cards.map(c => ({ ...asCard(c), set: c.set, sn: c.set_name, rel: c.released_at })), usd: toPrices(cards) };
}

// TCGplayer's lowest listings, as { TCGplayer id: [regular, foil] } in US dollars. tools/lowest_prices.py saves
// them to this repository's `prices` branch once a day, in files of 1000 ids.
export async function fetchLowest(ids) {
  const files = [...new Set(ids.map(i => Math.floor(i / 1000)))];
  const parts = await Promise.all(files.map(async n => {
    const r = await fetch(`https://raw.githubusercontent.com/MetroidJohn/mega-scanner-9000/prices/low/${n}.json`);
    if (r.status === 404) return {};
    if (!r.ok) throw new Error('Could not load the lowest prices.');
    return r.json();
  }));
  const all = Object.assign({}, ...parts);
  return Object.fromEntries(ids.filter(i => all[i]).map(i => [i, all[i]]));
}

// Sealed boxes and Commander decks: [{ set, date, boxes: [[TCGplayer id, name, lowest, market]], decks: [the same] }].
export async function fetchBoxes(limit) {
  try {
    const list = await (await fetch('https://raw.githubusercontent.com/MetroidJohn/mega-scanner-9000/prices/boxes.json', { signal: AbortSignal.timeout?.(limit) })).json();
    if (list.length && list[0].boxes) return list;
  } catch { /* offline, not found or damaged: same message below */ }
  throw new Error('Could not load the list of boxes. Check your connection.');
}

// Which of each shop's lists hold its boxes and decks, found once a day by tools/find_lists.mjs: { shop name: [list, ...] }.
export async function fetchLists() {
  const lists = await (await fetch('https://raw.githubusercontent.com/MetroidJohn/mega-scanner-9000/lists/lists.json', { signal: AbortSignal.timeout?.(8e3) })).json();
  if (!goodLists(lists)) throw new Error('Damaged list');
  return lists;
}
export const goodLists = v => Object.values(v).every(l => l.length && l.every(h => /^[\w%.-]+$/.test(h)));

// Downloads a set once: the card list in Scryfall's order, and a fingerprint of each picture.
export async function downloadSet({ code, name }, progress) {
  const cards = await fetchCards(code);
  const jobs = [];
  cards.forEach((c, card) => {
    for (const u of c.image_uris ? [c.image_uris] : (c.card_faces || []).map(f => f.image_uris).filter(Boolean)) jobs.push({ card, src: u.small });
  });
  const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true });
  const entries = new Array(jobs.length);
  let next = 0, done = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (next < jobs.length) {
      const i = next++, bmp = await createImageBitmap(await (await fetchOk(jobs[i].src)).blob());
      canvas.width = bmp.width; canvas.height = bmp.height; g.drawImage(bmp, 0, 0); bmp.close();
      entries[i] = { card: jobs[i].card, fp: fingerprint(g.getImageData(0, 0, canvas.width, canvas.height)) };
      progress(++done / jobs.length);
    }
  }));
  return { code, name, entries, prices: toPrices(cards), cards: cards.map(asCard) };
}
