// Asks Scryfall for cards, and what a US dollar is worth. Used by the app (scryfall.js) and by the page that a link for friends opens (friends.js).
import { myTurn, shutOut } from './pace.js';
export const API = 'https://api.scryfall.com';
const wait = ms => new Promise(r => setTimeout(r, ms));

export async function fetchOk(url, retries = 3, limit = 2e4, more = {}) {
  const cards = url.startsWith(`${API}/cards/`);
  for (let n = 0; ; n++) {
    if (cards) await myTurn();
    let r = null;
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), limit); // for an answer to begin, not to finish
    try { r = await fetch(url, { ...more, signal: stop.signal }); } catch { /* offline, dropped or silent: retry below */ } finally { clearTimeout(timer); }
    if (r?.ok) return r;
    if (cards && r?.status === 429) shutOut();
    if (n === retries || (r && r.status !== 429 && r.status < 500)) throw new Error(`Could not reach ${new URL(url).host}. Check your connection and try again.`);
    await wait(1000 * 2 ** n);
  }
}

export const fetchCards = (code, retries, limit, most) => search(`e:${code}`, 'order=set&include_extras=true&include_variations=true', retries, limit, most);
// most: with more cards than that, it gives null right after the first answer, which says how many there are.
export async function search(q, how, retries, limit, most = Infinity) {
  const cards = [];
  let url = `${API}/cards/search?q=${encodeURIComponent(q)}&unique=prints&${how}`;
  while (url) {
    const page = await (await fetchOk(url, retries, limit)).json();
    if (page.total_cards > most) return null;
    cards.push(...page.data);
    url = page.has_more ? page.next_page : null;
  }
  return cards;
}
// A search in the whole game, one page of up to 175 cards: { cards, total, next, notes }. what: the search, or the `next` of the page before.
export async function askCards(what, order = 'name') {
  const url = what.startsWith(API) ? what : `${API}/cards/search?q=${encodeURIComponent(what)}&unique=cards&order=${order}`, sorry = 'Could not reach Scryfall. Check your connection and try again.';
  await myTurn(); let r; const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 15e3);
  try { r = await fetch(url, { signal: stop.signal }); } catch { throw new Error(sorry); } finally { clearTimeout(timer); }
  if (r.status === 429) { shutOut(); throw new Error('Scryfall needs a short break. Try again in half a minute.'); }
  const v = await r.json().catch(() => null), notes = v?.warnings || [];
  if (r.ok && v) return { cards: v.data, total: v.total_cards, next: v.has_more ? v.next_page : null, notes };
  if (r.status === 404 || r.status === 400) return { cards: [], total: 0, next: null, notes: r.status === 400 && v?.details ? [v.details, ...notes] : notes };
  throw new Error(sorry);
}
// Any cards, which Scryfall answers 75 at a time. list: { id } or { set, collector_number } of each. lot: gets what Scryfall says about the next ones,
// and how many were asked for so far. The next ones wait until it is through.
export async function anyCards(list, lot) {
  for (let i = 0; i < list.length; i += 75) {
    const body = JSON.stringify({ identifiers: list.slice(i, i + 75) });
    await lot((await (await fetchOk(`${API}/cards/collection`, 2, 2e4, { method: 'POST', headers: { 'content-type': 'application/json' }, body })).json()).data, Math.min(i + 75, list.length));
  }
}

export const asCard = c => ({ id: c.id, num: c.collector_number, name: c.name, rarity: c.rarity, lang: c.lang, finishes: c.finishes || [], img: (c.image_uris || c.card_faces?.[0]?.image_uris)?.small || '' });
// TCGplayer market prices in US dollars, as { card id: [regular, foil, TCGplayer product id] }, with null where there is none.
export const toPrices = cards => Object.fromEntries(cards.map(({ id, prices: p = {}, tcgplayer_id: tcg, tcgplayer_etched_id: etched }) =>
  [id, [...[p.usd, p.usd_foil ?? p.usd_etched].map(v => v == null ? null : +v), tcg ?? etched ?? null]]));
// The least that a card costs, regular or foil.
export const cheapest = usd => { const p = (usd || []).slice(0, 2).filter(v => v != null); return p.length ? Math.min(...p) : null; };

// Only what is in a set, without the fingerprints that scanning needs: { cards, usd }. It is kept for a week. ask: false takes only a list that is
// on the phone already, or null. most: a set with more cards, like The List with its thousands, gives null, and that is kept as well.
export async function listCards(code, ask = true, most = Infinity) {
  const box = await caches.open('set-lists').catch(() => null), key = `https://set-lists/${code}`, old = await box?.match(key).then(r => r?.json()).catch(() => null);
  const fits = l => l.cards.length <= most ? l : null, known = old && (!old.tooMany || most <= old.tooMany);
  if (!ask || (known && Date.now() - old.at < 7 * 864e5)) return old && !old.tooMany ? fits(old) : null;
  try {
    const cards = await fetchCards(code, 1, 8e3, most), list = cards ? { at: Date.now(), cards: cards.map(asCard), usd: toPrices(cards) } : { at: Date.now(), tooMany: most };
    await box?.put(key, new Response(JSON.stringify(list))).catch(() => {}); return cards && list;
  } catch (e) { if (old && !old.tooMany) return fits(old); throw e; }
}

// Canadian dollars per US dollar, from the European Central Bank's daily rates, and in `to` the other currencies of Shop Search.
export async function fetchRate() {
  const { rates, date } = await (await fetchOk('https://api.frankfurter.dev/v1/latest?base=USD&symbols=CAD,GBP,EUR,AUD,NZD,JPY', 1, 8e3)).json();
  if (!(rates?.CAD > 0)) throw new Error('No exchange rate');
  return { cad: rates.CAD, to: rates, date };
}
