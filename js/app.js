import * as db from './store.js';
import { settings } from './store.js';
import { listSets, listCards, findNames, printings, downloadSet, fetchPrices, fetchCardPrices, fetchPrint, fetchRate, fetchLowest, fetchBoxes, fetchLists, goodLists, webPage } from './scryfall.js';
import { lookUpBox, lookUpDeck, boxName, slug } from './facetoface.js';
import { collectionSheet } from './xlsx.js';
import { collectionPage } from './page.js';
import { pack } from './link.js';
import { cheapest } from './ask.js';
import { saveBackup, readBackup, restore, moved as refit, summary, many, lacking } from './backup.js';
import { ANY, choosePrints, samePage, likest, seenThrough, setsOn, addCard, twinOnList } from './anyset.js';
import { librarySize, haveLibrary, fetchLibrary } from './catalog.js';
import { shows, quality, merge, doubt } from './pages.js';
import { front, BASIC, lackOf } from './lack.js';
import { relight, poor } from './light.js';
import { ask as askShops, compare } from './cardshops.js';
import { delivered, readShop, bySet, indexSets, matchShop, deckTitle } from './boxshops.js';
import { COUNTRIES, areaOf, asPlace, converter, countryOf, guessPlace, linksFor, nearby, perDollar, placeName, rankOf, searchAt } from './places.js';
import { apply, slotCentre, CARD_W, CARD_H } from './recognize.js';
import { startCamera, cameraOn, setShape, keepZoom, grab, view } from './camera.js';
import * as scanner from './auto.js';
import { autoView } from './autoview.js';
import * as signal from './signal.js';
import * as tricks from './tricks.js';
import { WIDE, TALL } from './trickkit.js';
import { keepFresh } from './update.js';
import { VERSION } from './version.js';
import { isSearch, byName, look, prepare, EXAMPLES } from './finder.js';
import * as shelf from './folders.js';
import * as past from './history.js';
import { graph } from './graph.js';
import * as life from './life.js';
import * as builder from './decks.js';
import { gather } from './texts.js';
import { join as joinDecks, size as deckSize, identity, FORMATS } from './deck.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('show'), 3500); };

let set = null, owned = new Map(), scans = [], filter = 'all', waiting = 0;
// Every set you own cards from, loaded only for "All my sets": { sets: [{ code, name, cards }], home: card id -> set, usd, low, places }.
let everything = false, library = null, room = 300; // room: how many tiles of a long list are drawn
// "Any set": pages whose cards can be from different sets. On every page, a pocket names its card by its place in the list of the
// page's set, or by its Scryfall id if it is from another set (see anyset.js). `guests` are those cards, `others` the pages that
// do not belong to the open set.
const anySet = { code: ANY, name: 'Any set', cards: [], entries: [] }, mixed = s => s.set === ANY, guests = new Map();
let others = [];
// Pages that were scanned with "To Collection" off are in neither. They are only shown, and nothing on them counts until you add them (`out` on
// the page, see store.js). `fresh`: the ids of the pages scanned since the app was opened, which are in view whatever set is open.
let tray = [], collect = settings.get('collect') === '1'; const fresh = new Set();
// With "To Folder" on, the id of the folder that scans go into, besides the collection, and with "To Deck" that of the deck. `goal`: where a scan goes, as it is at that moment:
// { keep, to, deck }. A page that was scanned keeps `to` and `deck`, so that what you only tell later goes there too.
let filing = settings.get('toFolder'), building = settings.get('toDeck'); const deckInto = () => builder.byId(building) || null, goal = () => ({ keep: collect, to: filingInto()?.id || null, deck: deckInto()?.id || null }), sameGoal = (s, g) => !s.out === g.keep && (s.to || null) === g.to && (s.deck || null) === g.deck, filingInto = () => folders.find(f => f.id === filing) || null;
const withSet = c => c.set ? c : { ...c, set: homeOf(c).code, sn: homeOf(c).name }; // a card with its set, for where nothing else tells it
const cardAt = p => typeof p === 'string' ? guests.get(p) : set.cards[p];
const homeOf = c => library?.home.get(c.id) || (c.set && c.set !== set?.code ? { code: c.set, name: c.sn, cards: [c], entries: [], part: true } : set);
function helper(file) {
  const worker = new Worker(file, { type: 'module' }), jobs = new Map();
  worker.onmessage = ({ data }) => { const j = jobs.get(data.id); jobs.delete(data.id); data.error ? j.no(new Error(data.error)) : j.ok(data.result); };
  worker.onerror = () => { for (const j of jobs.values()) j.no(new Error('Recognition stopped. Reload the app.')); jobs.clear(); };
  return { worker, ask: (what, give = []) => new Promise((ok, no) => { const id = crypto.randomUUID(); jobs.set(id, { ok, no }); worker.postMessage({ id, ...what }, give); }) };
}
// One reads pages and cards. The other, from when it is first needed, finds out which printing a card is.
const { worker, ask } = helper('js/worker.js'); let teller = null;
let ready = null; // the card library being opened in the worker, or open

// ---------- collection ----------
const total = c => { const o = owned.get(c.id); return o ? o.n + o.f : 0; };
const foilOnly = c => c.finishes.length > 0 && !c.finishes.includes('nonfoil');
// `loose`: how many of the copies were counted from pages of a set that are not in the list any more.
async function setCount(card, n, f, loose = 0) {
  const o = { id: card.id, set: card.set || homeOf(card).code, n: Math.max(0, n), f: Math.max(0, f), ...(loose > 0 ? { loose } : {}) };
  if (o.n + o.f) { owned.set(card.id, o); await put('owned', o); } else { owned.delete(card.id); await del('owned', card.id); }
}
// The card in a pocket that is sure, as its id on Scryfall, or undefined if the page is of a set that is not open
const cardIn = (x, s) => x.status !== 'sure' ? null : typeof x.card === 'string' ? x.card : s.set === set?.code ? cardAt(x.card)?.id : undefined;
// Brings the cards of a page into the deck it was scanned for. Each pocket remembers what became of its card: `decked`, { deck, id, name, no }, with why it stayed out.
let sorting = Promise.resolve();
const toDeck = s => sorting = sorting.then(async () => {
  const open = () => s.slots.filter(x => { const id = cardIn(x, s); return id !== undefined && (x.decked?.id ?? null) !== id; }), ids = [...new Set(open().map(x => cardIn(x, s)).filter(Boolean))], d = builder.byId(s.deck); if (!d || !open().length || !alive(s)) return;
  const { facts } = ids.length ? await gather(ids) : { facts: new Map() }, out = { colors: [], enough: [] }, late = ids.filter(id => !facts.has(id));
  await inTurn(async () => {
    if (!alive(s)) return;
    for (const x of open()) {
      const id = cardIn(x, s), was = x.decked, f = facts.get(id); if (id && !f) continue;
      if (was && !was.no && was.name !== f?.name) builder.takeBack(s.deck, was.name);
      if (!id) { delete x.decked; continue; }
      const c = cardAt(x.card), [no] = was && was.name === f.name ? [was.no] : await builder.takeIn(s.deck, [{ facts: f, img: c.img, usd: mineOf(c).usd ?? cheapest(usdOf(c)) }]); x.decked = { deck: s.deck, id, name: f.name, ...(no ? { no } : {}) }; if (no && !was) out[no]?.push(front(f));
    }
    await db.put('scans', s); drawScans();
  });
  const names = l => `${l.slice(0, 3).join(', ')}${l.length > 3 ? ` and ${l.length - 3} more` : ''}`, say = [out.colors.length && `Not in the colors of your commander, so not in ${d.name}: ${names(out.colors)}.`, out.enough.length && `${d.name} has enough of: ${names(out.enough)}.`, late.length && `${many(late.length, 'card')} will go into ${d.name} once you are online.`].filter(Boolean);
  if (say.length) toast(say.join(' '));
}).catch(() => {});
addEventListener('online', () => { for (const s of [...tray, ...scans, ...others]) if (s.deck) toDeck(s); });
// What belongs together is stored at once, so that a page is never kept without its cards, or its cards without the page, also if the
// app is closed or the phone is full in between.
let pending = null, turned = []; // `turned`: [id, id], cards that turned out to be of another printing
const put = async (s, v) => { if (pending) pending[s].set(s === 'sets' ? v.code : v.id, v); else await db.put(s, v); };
const del = async (s, k) => { if (pending) pending[s].set(k, null); else await db.del(s, k); };
const setOf = async code => pending?.sets.get(code) || await db.get('sets', code);
async function together(job) {
  const all = pending = { sets: new Map(), scans: new Map(), owned: new Map() }; turned = [];
  try {
    const result = await job(), of = f => Object.fromEntries(Object.entries(all).map(([s, m]) => [s, f([...m])]));
    pending = null;
    // Those of a page that was scanned into a folder go there, and what was taken for another printing keeps its place
    let list = turned.reduce((l, [from, to]) => shelf.follow(l, from, to, guests.get(to)), folders);
    for (const s of all.scans.values()) if (s?.to) { list = shelf.sortIn(list, s, x => typeof x.card === 'string' ? x.card : s.set === set?.code ? cardAt(x.card)?.id : x.filed, [...scans, ...others, ...tray]); if (s.out) list = shelf.know(list, s.to, s.slots.filter(x => x.filed && x.status === 'sure' && (typeof x.card === 'string' || s.set === set?.code)).map(x => cardAt(x.card)).filter(Boolean).map(withSet)); }
    await db.change(of(l => l.map(([, v]) => v).filter(Boolean)), [], of(l => l.filter(([, v]) => !v).map(([k]) => k)));
    if (list !== folders) keepFolders(list);
    for (const s of all.scans.values()) if (s?.deck) toDeck(s);
    return result;
  } catch (e) { pending = null; await reload(); drawScans(); drawCards(); throw e; }
}
// Everything as it is stored.
async function reload() {
  owned = new Map((await db.all('owned')).map(o => [o.id, o]));
  const [all, out] = (await Promise.all([db.all('scans'), db.shown()])).map(l => l.sort(newest));
  scans = all.filter(s => s.set === set?.code); others = all.filter(s => s.set !== set?.code); tray = testing ? [] : out;
  for (const s of [...all, ...out]) for (const c of s.cards || []) guests.set(c.id, c);
}
const newest = (a, b) => b.id - a.id, alive = s => scans.includes(s) || others.includes(s) || tray.includes(s);
const forget = s => { const rest = l => l.filter(o => o !== s); scans = rest(scans); others = rest(others); tray = rest(tray); };
// A scan adds a card only if it was not owned yet, so scanning a page twice never double counts. If a pocket turns out to hold
// something else, the card it added goes again, unless another pocket has it too.
// The other pockets that hold this card, on any page of any set.
async function elsewhere(c, slot) {
  const code = c.set || homeOf(c).code, home = code === set.code ? set : await setOf(code), at = home?.cards.findIndex(o => o.id === c.id) ?? -1;
  return [...scans, ...others, ...tray].flatMap(page => page.slots.filter(x => x !== slot && x.status === 'sure' && (!page.out || x.added != null) && (x.card === c.id || (page.set === code && x.card === at))).map(slot => ({ page, slot })));
}
// A set that is not on this phone is kept with only the cards you have, until you choose it for scanning.
async function adopt(card) { const s = addCard(await setOf(card.set), card); if (s) await put('sets', s); }
// On pages without a set, `each` pocket is a copy of its own, so a second one counts too. `one` on the pocket says that it did. `twin` is
// the same pocket on the same page scanned with its set, if that has stood for this card so far (see twinOf): from now on this one does.
async function record(slot, pos, each = false, twin = null, more = false) {
  const was = cardAt(slot.added ?? slot.card);
  if (slot.added != null && slot.added !== pos) await takeBack(slot);
  if (typeof pos === 'string') await adopt(cardAt(pos));
  if (pos != null && slot.added !== pos) {
    const c = cardAt(pos), o = owned.get(c.id) || { n: 0, f: 0 };
    if (each && twin) { twin.slot.added = null; delete twin.slot.one; await put('scans', twin.page); slot.added = pos; slot.one = true; }
    else if (o.loose || each || !(o.n + o.f)) {
      // A copy without a page belongs in this pocket now, so that it goes if the pocket turns out to hold something else.
      await (o.loose && !more ? setCount(c, o.n, o.f, o.loose - 1) : foilOnly(c) ? setCount(c, o.n, o.f + 1, o.loose) : setCount(c, o.n + 1, o.f, o.loose));
      slot.added = pos; if (each) slot.one = true;
    }
    if (was && was.id !== c.id && front(was) === front(c) && !total(was)) turned.push([was.id, c.id]);
  }
  slot.card = pos;
}
// Says which card is in a pocket of page `s`. If the page is only shown, that counts nothing, unless this one card was added by itself.
const mark = (s, slot, pos, each, twin) => { delete slot.had; delete slot.kept; return s.out && slot.added == null ? void (slot.card = pos) : record(slot, pos, each || s.out, twin, s.out); };
const twinOf = (own, i, id) => { const x = own?.page.slots[i]; return x?.added != null && own.slots[i].status === 'sure' && own.slots[i].card === id ? { page: own.page, slot: x } : null; };
// The page of a set that is this very page without one, with its cards named by their ids, or null.
async function ownPage(s, among = [...scans, ...others]) {
  const pages = among.filter(o => !mixed(o)); if (s.auto || single(s) || !pages.length) return null;
  const lists = new Map((await db.all('sets')).map(l => [l.code, l.cards]));
  return likest(pages.map(o => byId(o, lists)), s);
}
async function takeBack(slot) {
    const c = cardAt(slot.added), o = c && owned.get(c.id);
    if (o) {
      // As many copies stay as the other pockets stand for. A number that these do not explain is one you set yourself.
      const rest = await elsewhere(c, slot), ones = rest.filter(h => h.slot.one).length, held = Math.max(ones + (rest.some(h => !h.slot.one && h.slot.added != null) ? 1 : 0), rest.length ? 1 : 0), have = o.n + o.f;
      const left = slot.one ? Math.max(have - 1, held) : have === held + 1 ? held : have;
      if (left < have) await (o.n ? setCount(c, o.n - 1, o.f, o.loose) : setCount(c, 0, o.f - 1, o.loose));
      // If the copy stays because of a pocket that found the card counted already, that pocket stands for it from now on.
      const heir = left && rest.every(h => h.slot.added == null) && (rest.find(h => !h.page.known) || rest[0]);
      if (heir) { heir.slot.added = heir.slot.card; await put('scans', heir.page); }
    }
    slot.added = null; delete slot.one;
}

// ---------- prices ----------
// Kept in the settings per set as { at, usd: { card id: [regular, foil, TCGplayer id] } } and refreshed daily, like Scryfall's own prices.
const DAY = 864e5, read = k => { try { return JSON.parse(settings.get(k)); } catch { return null; } };
const save = (k, v) => { try { settings.set(k, JSON.stringify(v)); } catch { /* storage full: prices just reload next time */ } };
// Saved data is only used if it still looks as expected.
const sane = (v, ok) => { try { return ok(v) ? v : null; } catch { return null; } };
const readPrices = k => sane(read(k), v => v.at && v.usd);
let rate = sane(read('rate'), v => v.at && v.cad > 0), prices = null, lowest = null;
const cad = v => v == null || !rate ? null : Math.round(v * rate.cad * 100) / 100; // whole cents, so that lists add up to their total
const money = v => v == null ? 'No price' : v.toLocaleString('en-CA', { style: 'currency', currency: 'CAD' });
const guestUsd = {}; // of cards from other sets
const usdOf = c => prices?.usd[c.id] || library?.usd[c.id] || guestUsd[c.id] || [];
const each = (c, foil) => cad(usdOf(c)[foil ? 1 : 0]);
// The version you own if you own one, otherwise the cheapest way to get the card.
function price(c) {
  const o = owned.get(c.id);
  if (o) return each(c, !o.n);
  const p = [each(c, false), each(c, true)].filter(v => v != null);
  return p.length ? Math.min(...p) : null;
}
const worth = c => { const o = owned.get(c.id); return o ? o.n * (each(c, false) ?? 0) + o.f * (each(c, true) ?? 0) : 0; };
// One request at a time, however many parts of the app ask for it.
const stale = x => !x || Date.now() - x.at > DAY;
let incoming = null;
const freshRate = () => incoming ||= fetchRate().then(v => { save('rate', rate = { ...v, at: Date.now() }); }).finally(() => { incoming = null; });
// Prices of single cards, kept with those of their set. If they cannot load, the cards show without. What is asked for at about the same time goes
// into one request, and nothing is asked for twice.
const asking = new Map(); // card id -> the request it is in
let gathering = null; // the request that still takes more cards
async function priceGuests(cards) {
  const need = cards.filter(c => !usdOf(c).length);
  for (const c of need) { const p = readPrices('prices:' + c.set)?.usd[c.id]; if (p) guestUsd[c.id] = p; }
  if (stale(rate)) freshRate().catch(() => {});
  const open = need.filter(c => !guestUsd[c.id]);
  for (const c of open.filter(c => !asking.has(c.id))) {
    if (!gathering) { const list = []; gathering = { list, done: new Promise(ok => setTimeout(ok, 100)).then(() => { gathering = null; return askPrices(list); }) }; }
    gathering.list.push(c); asking.set(c.id, gathering.done);
  }
  await Promise.all(open.map(c => asking.get(c.id)));
}
async function askPrices(cards) {
  const usd = await fetchCardPrices(cards.map(c => c.id)).catch(() => ({})), got = cards.filter(c => usd[c.id]);
  Object.assign(guestUsd, usd); for (const c of cards) asking.delete(c.id);
  for (const code of new Set(got.map(c => c.set))) { const old = readPrices('prices:' + code); save('prices:' + code, { at: old?.at || 1, // not the prices of the whole set, so still to be fetched
    usd: { ...old?.usd, ...Object.fromEntries(got.filter(c => c.set === code).map(c => [c.id, usd[c.id]])) } }); }
}
// The most valuable card in these pockets, for signal.js, which shows and says what it is worth. What is not known yet is waited for, but not long: its
// price, and which printing it is, if some of those that it could be have a price of another level.
const telling = new WeakMap(); // pocket -> { cards: the printings it could be, begin(): find out now, done: a promise, once it is known, or cannot be }
async function valueIn(pockets) {
  const sure = pockets.filter(x => x.status === 'sure'), cards = () => sure.map(x => cardAt(x.card)).filter(Boolean), could = x => telling.get(x)?.cards || [], late = new Promise(ok => setTimeout(ok, 2500)), wait = l => Promise.race([Promise.all(l), late]).catch(() => {});
  const all = [...cards(), ...sure.flatMap(could)];
  if (!rate || all.some(c => !usdOf(c).length)) await wait([priceGuests(all), rate ? null : freshRate()]);
  const open = sure.filter(x => new Set([cardAt(x.card), ...could(x)].filter(Boolean).map(c => signal.levelOf(price(c)))).size > 1);
  if (open.length) { await wait(open.map(x => { const t = telling.get(x); t.begin(); return t.done; })); if (cards().some(c => !usdOf(c).length)) await wait([priceGuests(cards())]); }
  const [best] = cards().map(c => ({ dollars: price(c), name: front(c) })).filter(v => v.dollars != null).sort((a, b) => b.dollars - a.dollars);
  return best ? { ...best, price: money(best.dollars) } : null;
}
async function refreshPrices(force) {
  if (set === anySet) { if (force || stale(rate)) await freshRate().catch(() => {}); return drawCards(); }
  const code = set.code, old = x => force || stale(x);
  const [r, p] = await Promise.allSettled([
    old(rate) ? freshRate() : null,
    old(prices) || Object.values(prices.usd)[0]?.length < 3 ? fetchPrices(code).then(usd => { const v = { at: Date.now(), usd }; save('prices:' + code, v); if (set.code === code) { prices = v; drawCards(); } }) : null]);
  drawCards();
  const ids = Object.values(prices?.usd || {}).map(v => v[2]).filter(Boolean);
  if (set.code === code && ids.length && (old(lowest) || !Object.keys(lowest.usd).length)) {
    // Optional extra: if it cannot load, the market price still shows.
    const usd = await fetchLowest(ids).catch(() => null);
    if (usd) { const v = { at: Date.now(), usd }; save('lowest:' + code, v); if (set.code === code) lowest = v; }
  }
  if (r.status === 'rejected' || p.status === 'rejected') { if (force || !rate || !prices) toast('Could not update prices. Check your connection.'); } else if (force) toast('Prices updated.');
}

// ---------- scanning ----------
// Binder page shape as [across, down], remembered per set. 1 by 1 is for single cards. Scans made before this choice existed are 3 by 3, and
// some are of pages of 4 by 3. With AUTO, whatever lies on the table is captured (see "the auto scanner"), whatever set is open.
const LAYOUTS = [[3, 3], [1, 1]], AUTO = 'auto';
let layout = LAYOUTS[0], auto = settings.get('auto') === '1';
const gridOf = s => s.grid || LAYOUTS[0], pockets = s => gridOf(s)[0] * gridOf(s)[1], single = s => !s.auto && pockets(s) === 1;
function useLayout(g) {
  auto = g === AUTO; if (!auto) layout = g;
  setShape(auto ? null : g); document.body.classList.toggle('auto', auto);
  for (const b of $('layout').children) { const on = b.dataset.g === String(g); b.classList.toggle('on', on); b.ariaPressed = String(on); }
  invite();
}
// What stands where the camera's picture will be.
function invite() {
  if (!set || cameraOn()) return;
  $('camText').textContent = testing ? 'Scanning is off during the test.' : auto ? 'Lay your cards on the table any way you like and hold the phone above them. Every card is captured by itself.' : single({ grid: layout }) ? 'Fit the card in the frame with the phone flat above it. Zoom with two fingers.' : 'Fit the page in the grid with the phone flat above it.';
  $('camStart').hidden = !!testing;
}
const MAX = 1280, SHARP = 2200; // longest side in pixels, of the copy that is read and of the photo that is kept
function shrink(src, w, h, most = MAX) {
  const k = Math.min(1, most / Math.max(w, h)), c = el('canvas', { width: Math.round(w * k), height: Math.round(h * k) });
  c.getContext('2d', { willReadFrequently: true }).drawImage(src, 0, 0, c.width, c.height);
  return c;
}
async function recognize(canvas, start, grid, code) {
  if ((code === ANY || grid.join() === '1,1') && !ready && !await openLibrary()) throw new Error('This needs the card library. Scan the page again when you have it.');
  await ready?.catch(() => {});
  const img = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  const before = [...tray.filter(s => s.set === code), ...scans].sort(newest)[0];
  return ask({ code, pixels: img.data.buffer, width: img.width, height: img.height, grid, start, next: before?.start != null ? before.start + pockets(before) : 0 }, [img.data.buffer]);
}
let coming = 0; // photos chosen but not handed over yet
const pagesLeft = () => waiting + coming, busyText = () => pagesLeft() ? `Reading ${pagesLeft()} page${pagesLeft() > 1 ? 's' : ''}…` : '', showBusy = () => { $('busy').textContent = busyText(); };
// Changes to pages are made one after the other, because each looks at what is there.
let queue = Promise.resolve();
const inTurn = job => queue = queue.then(job, job);
// The photo that is kept is sharper than the copy that is read, so that single cards can be shown from it. `into`: whether the page goes into the
// collection. That is as the switch was when the photo was taken, however long the reading takes.
function take(src, w, h, grid = layout, into = goal()) {
  const sharp = shrink(src, w, h, SHARP), photo = new Promise(ok => sharp.toBlob(ok, 'image/jpeg', .8));
  return { photo, read: scan(shrink(sharp, sharp.width, sharp.height), photo, grid, into) };
}
// Pockets as the library describes them become pockets of a page: each picture is taken for its likeliest printing.
function named(found, home, know) {
  const mine = new Set([...owned.values()].map(o => o.set)), pick = l => choosePrints(l, { home, mine }), best = pick(found);
  const name = c => { guests.set(c.id, c); know.set(c.id, c); return c.id; };
  return found.map((x, i) => {
    const b = best[i], first = b && name(b.card), rest = (x.candidates || []).map(c => [pick([{ status: 'check', prints: c.prints }])[0], c.score]).filter(([p]) => p).map(([p, score]) => ({ card: name(p.card), score }));
    return { status: b ? x.status : 'empty', card: b && x.status !== 'empty' ? first : null, behind: null, expected: null, score: x.score, margin: x.margin, pose: x.pose, contrast: x.contrast && Math.round(x.contrast * 100) / 100, clear: x.clear && Math.round(x.clear * 1000) / 1000, ...(b?.others ? { others: b.others, among: b.among } : {}), ...(b?.list ? { list: b.list } : {}),
      candidates: b ? [{ card: first, score: x.score }, ...rest.filter(c => c.card !== first)].slice(0, 6) : rest };
  });
}
// Pockets that hold no card of the open set, but one of another.
function fillIn(r, home, know) {
  for (const [i, x] of Object.entries(r.found || {})) {
    const was = r.slots[i], [y] = named([{ ...x, expected: set.cards[was.expected]?.id }], home, know), at = y.card == null ? -1 : set.cards.findIndex(c => c.id === y.card);
    if (y.status === 'sure') Object.assign(was, at >= 0 ? { status: 'sure', card: at } : { ...y, expected: was.expected });
  }
}
const cardsOn = (slots, know) => [...know.values()].filter(c => slots.some(x => x.card === c.id || x.candidates?.some(k => k.card === c.id)));
const DROPPED = 'That page was dropped because the set changed. Scan it again.', NOTHING = 'No binder page found. Get every pocket in frame, check the page shape, and try again.';
async function file(r, photo, grid, home, into) {
  if (set.code !== home && !r.any) throw new Error(DROPPED);
  const know = new Map(), s = { id: Date.now() + Math.random(), set: home, photo, grid, map: r.map };
  if (r.any) { // A page without a set, or one where nothing fits the open set
    Object.assign(s, { set: ANY, start: null, startSure: false, slots: named(r.any, home === ANY ? null : home, know) });
    if (!s.slots.some(x => x.card != null)) return toast('No cards found. Get every pocket in frame, check the page shape, and try again.');
  } else {
    if (r.aligned < 2) return toast(NOTHING);
    Object.assign(s, { start: r.start, startSure: r.startSure, slots: r.slots });
    doubt(s.start, s.slots);
    fillIn(r, home, know);
    if (s.start == null && !s.slots.some(x => x.status === 'sure')) return toast(`No cards from ${set.name} found. Get every pocket in frame, check the set and the page shape, and try again.`);
  }
  const doubtful = s.slots.flatMap((x, i) => { const { among, list } = x; delete x.among; delete x.list; return (among || list) && x.status === 'sure' ? [[i, { among, list }]] : []; });
  if (know.size) s.cards = cardsOn(s.slots, know);
  if (into.to) s.to = into.to; if (into.deck) s.deck = into.deck;
  await (into.keep ? keep(s) : lay(s));
  const [x] = s.slots, one = () => mixed(s) && single(s) && x.status === 'sure' && !x.byHand && cardAt(x.card), name = c => toast(`${front(c)}, ${c.sn}${s.out ? '' : ': added'}.`), card = one();
  if (card) name(card);
  else if (mixed(s) && set !== anySet) toast(`These cards are not from ${set.name}${s.out ? '' : ', but they are in My Collection now'}.`);
  arrived(s); const told = tellSets(s, doubtful); performAll(s).catch(() => {});
  told?.begin(); told?.done.then(() => { const now = one(); if (card && now && now.id !== card.id) name(now); });
  if (s.cards) priceGuests(s.cards).then(drawScans);
  return s.slots;
}
// The same page of the open set among `pages`, scanned before: the same place in the set, or the same cards if one of the two photos did not
// tell the place. If only that one did, `s` is told too.
const placed = s => s.start != null && s.startSure, listed = s => new Map([[s.set, set.cards]]);
function sameAs(s, pages) {
  const lists = listed(s), fits = pages.filter(o => o.set === s.set && gridOf(o).join() === gridOf(s).join());
  const before = (placed(s) && fits.find(o => placed(o) && o.start === s.start)) || likest(fits.filter(o => !placed(o) || !placed(s)).map(o => byId(o, lists)), byId(s, lists))?.page;
  if (before && placed(before) && !placed(s)) { Object.assign(s, { start: before.start, startSure: true }); s.slots.forEach((x, i) => { x.expected = before.slots[i].expected; }); }
  return before;
}
// Puts a page into the collection: one that was just scanned with "To Collection" on, or one that was only shown so far. Both count the same. If the
// same page is still shown from a scan before, that one makes way for it.
async function keep(s) {
  if (!mixed(s) && s.set !== set.code) throw new Error('The set was changed meanwhile. Try again.');
  if (mixed(s) && !s.auto && (!s.no || mixedPages().some(o => o.no === s.no))) s.no = nextNo(); // before anything is compared (see samePage)
  const old = shownAs(s), own = new Set(s.slots.filter(x => decided(x) || (s.out && x.added != null))), said = x => own.has(x);
  if (old) { await bringOver(old, s); old.slots.forEach((o, i) => { if (decided(o) && s.slots[i].byHand) own.add(s.slots[i]); }); s.no = old.no; heirs.set(old, s); }
  for (const x of s.slots) { delete x.had; delete x.kept; } delete s.again;
  if (s.out) for (const x of s.slots) if (x.added != null && !added(x)) { x.added = null; delete x.one; }
  forget(s); delete s.out;
  try { await (s.auto ? fileAuto(s) : mixed(s) ? fileMixed(s, old, said) : filePage(s, old, said)); } catch (e) { await reload(); throw e; }
}
// The page that is shown already and is the same as this one, or null. A single card may be another copy.
function shownAs(s) {
  const pages = tray.filter(o => o !== s && o.set === s.set);
  return s.auto || single(s) ? null : mixed(s) ? likest(pages, s) : sameAs(s, pages) || null;
}
// The same page in the collection, or null.
const keptAs = s => s.auto || single(s) ? null : mixed(s) ? likest(mixedPages().filter(mixed), s) : sameAs(s, scans) || null;
const leave = async s => { if (s) { forget(s); await del('scans', s.id); } };
// What a person decided on a page that is only shown, and that is not so in the collection yet
const decided = x => !!x.byHand && !x.had && !x.kept;
// Pockets that were said to be empty, or that only show the next page: the copy they had given goes
const giveBack = async s => { for (const x of s.slots) if (x.added != null && (x.status === 'behind' || (x.status === 'empty' && x.byHand))) await record(x, null); };
async function filePage(s, old, said) {
  const told = byId(s, listed(s)), before = sameAs(s, scans);
  if (before) await bringOver(before, s, said);
  const twins = others.filter(o => mixed(o) && !o.known && samePage(o, told));
  await together(async () => {
    for (const o of twins) await align(o, told, set);
    await leave(before); await leave(old);
    await giveBack(s);
    for (const slot of s.slots) if (slot.status === 'sure') await record(slot, slot.card);
    scans.push(s); scans.sort(newest); await put('scans', s);
  });
}
// Only shows a page. The same one scanned again takes the place of the first, also for a tap that was meant for that one (`heirs`). And all pages
// are read anew when a set is opened, so a page is known by its id.
const heirs = new WeakMap(), latest = s => heirs.has(s) ? latest(heirs.get(s)) : [...tray, ...scans, ...others].find(o => o.id === s.id) || s;
async function lay(s) {
  if (!mixed(s) && s.set !== set.code) throw new Error(DROPPED);
  s.out = true; if (mixed(s)) s.no = nextNo();
  const before = shownAs(s), kept = keptAs(s);
  // If you have this very page in the collection already, what you said about it holds here too, and its cards are not offered again.
  if (kept) { s.again = true; await bringOver(kept, s); for (const x of s.slots) if (x.byHand != null) x.kept = true; s.slots.forEach((x, i) => { delete x.added; delete x.one; x.had = x.status === 'sure' && kept.slots[i].status === 'sure' && x.card === kept.slots[i].card; }); }
  if (before) { await bringOver(before, s); before.slots.forEach((o, i) => { const x = s.slots[i]; if (decided(o) && x.byHand) { delete x.kept; delete x.had; } }); s.no = before.no || s.no; heirs.set(before, s); }
  await together(async () => {
    await leave(before);
    tray.push(s); tray.sort(newest); await put('scans', s);
    if (inBinder(s)) for (const [page, next] of [[pageNo(s.no - 1), s], [s, pageNo(s.no + 1)]]) if (page?.out && next) await emptyPockets(page, next);
  });
}
// Pages with cards from any set are numbered as they come. Those from a binder can show the next page through an empty pocket.
const inBinder = s => mixed(s) && !s.auto && !single(s), mixedPages = () => set === anySet ? scans : others;
const nextNo = () => Math.max(0, ...[...scans, ...others, ...tray].filter(mixed).map(o => o.no || 0)) + 1;
const pageNo = no => [...mixedPages(), ...tray].find(o => inBinder(o) && o.no === no);
// `o` was scanned without its set, and `own` is the same page with its set, `from`. The cards of `o` stay counted there, but where one was
// taken for that of another set, it is of this one. Returns whether there was any.
async function align(o, own, from) {
  let any = false;
  for (const [i, x] of o.slots.entries()) {
    const c = own.slots[i].status === 'sure' && own.cards.find(c => c.id === own.slots[i].card), was = x.status === 'sure' && cardAt(x.card);
    if (!c || !was || c.id === was.id || front(c) !== front(was)) continue;
    const card = { set: from.code, sn: from.name, ...c }, foil = owned.get(was.id)?.f && !owned.get(was.id).n && c.finishes.includes('foil');
    guests.set(c.id, card); o.cards = [...(o.cards || []).filter(k => k.id !== c.id), card]; any = true;
    await record(x, c.id, true, twinOf(own, i, c.id));
    const now = owned.get(c.id); if (foil && now?.n) await setCount(c, now.n - 1, now.f + 1, now.loose);
  }
  await put('scans', o);
  return any;
}
const buzz = s => navigator.vibrate?.(s.slots.some(x => x.status === 'check') ? [60, 60, 60] : 40);
// The same picture often came out in several sets, and then the likeliest is taken. What tells them apart is small: the set symbol and
// the line at the bottom. So once the page is filed, the official pictures are fetched and compared with the photo, about 0.3 MB for a card.
// The pocket is corrected to the one that fits best; if that is not clear, it still says that it could be of another set. Without
// internet, it stays as it is, and you can choose.
// `view`: the photo of the card alone, for one of the auto scanner's.
// If the card also came out in The List, only the symbol in the corner tells the two apart, so that is looked at after the set is known.
const SYMBOL = 1; // how clearly it has to be there: among 650 photos of cards that do not have it, none came near this
// It begins when begin() is called: at once, or, while the auto scanner watches, as soon as that has nothing else to do.
function tellSets(s, doubtful, view = null) {
  if (!doubtful.length || navigator.connection?.saveData) return null;
  let begin; const done = new Promise(ok => { begin = ok; }).then(() => tellAll(s, doubtful, view)).catch(() => {}), job = { begin, done };
  for (const [i, { among = [], list = [] }] of doubtful) { const x = s.slots[i], c = x && cardAt(x.card); if (c) telling.set(x, { ...job, cards: [...among, ...[c, ...among].map(c => twinOnList(c, list)).filter(Boolean)] }); }
  return job;
}
async function tellAll(s, doubtful, view) {
  const open = doubtful.map(([i, hints]) => ({ i, x: s.slots[i], ...hints })).filter(({ x }) => x), still = x => x.status === 'sure' && !x.byHand;
  await tellApart(s, open.filter(({ x, among }) => among && still(x) && x.others).map(({ i, x, among }) => ({ i, x, cards: among })), view);
  await tellApart(s, open.flatMap(({ i, x, list }) => { const c = list && still(x) && cardAt(x.card), twin = c && twinOnList(c, list); return twin ? [{ i, x, cards: [c, twin], corner: true }] : []; }), view);
}
async function tellApart(s, open, view) {
  const picture = async c => { const r = await fetch(c.img.replace('/small/', '/normal/')); if (!r.ok) throw new Error(r.status); return r.blob(); };
  const pockets = (await Promise.all(open.map(async o => ({ ...o, slot: view ? 0 : o.i, pose: o.x.pose, was: o.x.card, pictures: await Promise.all(o.cards.map(picture)).catch(() => null) })))).filter(p => p.pictures);
  if (!pockets.length) return;
  const answers = await (teller ||= helper('js/tellworker.js')).ask({ tell: { ...(view || { photo: s.photo, map: s.map, cols: gridOf(s)[0] }), pockets: pockets.map(({ slot, pose, pictures, corner }) => ({ slot, pose, pictures, corner })) } });
  await inTurn(async () => {
    if (!alive(s)) return;
    const own = mixed(s) && !s.known && !s.out ? await ownPage(s) : null;
    await together(async () => {
      for (const [n, { x, slot, cards, corner, was }] of pockets.entries()) {
        const { best, sure, lead } = answers[n], c = cards[best];
        if (!c || x.status !== 'sure' || x.byHand || x.card !== was || !s.slots.includes(x)) continue; // not clear, or changed meanwhile
        if (sure && !corner) delete x.others;
        if (c.id === was || corner && lead < SYMBOL) continue;
        guests.set(c.id, c); s.cards = [...(s.cards || []).filter(o => o.id !== c.id), c];
        await mark(s, x, c.id, mixed(s) && !s.known, twinOf(own, slot, c.id));
        x.candidates = x.candidates.map(k => k.card === was ? { ...k, card: c.id } : k);
      }
      await put('scans', s);
    });
    drawScans(); drawCards(); priceGuests(s.cards || []).then(drawScans);
  });
}
// A card that is seen through an empty pocket was counted on both pages. It stays counted on the one it is in. On a page that is only shown, one that
// you added yourself stays.
async function emptyPockets(page, next) {
  const through = seenThrough(page, next).filter(i => !page.out || page.slots[i].added == null);
  for (const i of through) { const x = page.slots[i]; Object.assign(x, { status: 'behind', behind: x.card }); delete x.others; await mark(page, x, null); }
  if (through.length) await put('scans', page);
}
// The same for pages from before the app knew this, or from a backup that is that old.
const checkEmptyPockets = () => inTurn(async () => {
  const pages = [...scans, ...others].filter(inBinder).sort((a, b) => a.no - b.no), pairs = pages.map((s, i) => [s, pages[i + 1]]).filter(([s, next]) => next?.no === s.no + 1 && seenThrough(s, next).length);
  if (!pairs.length) return;
  const was = copies();
  await together(async () => { for (const [s, next] of pairs) await emptyPockets(s, next); });
  drawScans(); if (everything) { await loadLibrary(); } drawCards();
  const less = was - copies();
  if (less) toast(`${many(less, 'card')} had been counted twice, because ${less === 1 ? 'it shows' : 'they show'} through an empty pocket. That is put right now.`);
}).catch(() => { /* next time */ });
// A page with all its cards named by their ids, with candidates.
const byId = (o, lists) => { const id = p => typeof p === 'number' ? lists.get(o.set)?.[p]?.id : p; return { ...o, page: o, cards: [...o.cards || [], ...lists.get(o.set) || []], slots: o.slots.map(x => ({ ...x, card: id(x.card), candidates: x.candidates?.map(c => ({ ...c, card: id(c.card) })) })) }; };
// The same card in the same pocket as before, but taken for that of another set this time: it stays what it was.
function samePrints(before, s, said = () => false) {
  const names = new Map([...before.cards || [], ...s.cards || []].map(c => [c.id, front(c)])), name = id => names.get(id);
  s.slots.forEach((x, i) => {
    if (said(x)) return;
    const was = before.slots[i].card, now = x.card ?? x.candidates?.[0]?.card;
    if (typeof was === 'string' && name(was) === name(now) && !before.slots[i].others) delete x.others; // the set is known
    if (typeof was !== 'string' || typeof now !== 'string' || was === now || !name(was) || name(was) !== name(now)) return;
    if (x.card === now) x.card = was;
    x.candidates = [{ ...x.candidates?.[0], card: was, score: x.candidates?.find(c => c.card === now)?.score ?? x.score }, ...(x.candidates || []).filter(c => c.card !== was && c.card !== now)];
  });
  const ids = new Set((s.cards || []).map(c => c.id));
  s.cards = [...s.cards || [], ...(before.cards || []).filter(c => !ids.has(c.id) && s.slots.some(x => x.card === c.id))];
}
function arrived(s) {
  last = [s]; fresh.add(s.id); drawScans(); buzz(s);
  if (cameraOn()) $('camStop').dataset.n = ++shots;
}
async function fileMixed(s, old, said) {
  // The same page again is not counted again, also if it was scanned with its own set open. A single card is: it may be another copy.
  const one = single(s), before = keptAs(s), own = await ownPage(s), shown = own ? null : await ownPage(s, tray); // shown: only shown with its set
  s.known = before ? before.known : !!own;
  if (before) await bringOver(before, s, said);
  else if (own) samePrints(own, s, said);
  s.no = before?.no || s.no;
  await together(async () => {
    await leave(before); await leave(old);
    await giveBack(s);
    for (const [i, slot] of s.slots.entries()) if (slot.status === 'sure') await record(slot, slot.card, !s.known, slot.added === slot.card ? null : twinOf(own || shown, i, slot.card));
    mixedPages().push(s); mixedPages().sort(newest); await put('scans', s);
    if (!one) for (const [page, next] of [[pageNo(s.no - 1), s], [s, pageNo(s.no + 1)]]) if (page && !page.out && next) await emptyPockets(page, next);
  });
}
// Every card that the auto scanner captured is one more copy.
const fileAuto = s => together(async () => {
  for (const x of s.slots) if (x.status === 'sure') await record(x, x.card, true);
  mixedPages().push(s); mixedPages().sort(newest); await put('scans', s);
});
// Scanned again: the new page replaces the old one, but not what was known, nor any photo that was better.
async function bringOver(before, s, said) {
  if (mixed(s)) samePrints(before, s, said);
  const better = merge(before.slots, s.slots, said);
  if (before.cards) { const ids = new Set((s.cards || []).map(c => c.id)); s.cards = [...s.cards || [], ...before.cards.filter(c => !ids.has(c.id))]; }
  // What the same page brought into a deck the first time does not go in again
  s.slots.forEach((x, i) => { const o = before.slots[i]; if (o?.decked && o.decked.deck === s.deck && o.decked.id === cardIn(x, s)) x.decked = o.decked; });
  if (!better.length) return;
  const cut = await crops(before, better);
  for (const i of better) { const o = before.slots[i]; Object.assign(s.slots[i], { shotScore: quality(o), shot: o.shot || await new Promise(ok => cut(i, 504).toBlob(ok, 'image/jpeg', .85)) }); }
  cut.done();
}
async function scan(canvas, shot, grid, into) {
  const home = set.code;
  waiting++; showBusy();
  try {
    const [r, photo] = await Promise.all([recognize(canvas, null, grid, home), shot]);
    return await inTurn(() => file(r, photo, grid, home, into));
  } catch (e) { toast(e.message); } finally { waiting--; showBusy(); }
}

// ---------- the auto scanner ----------
// auto.js watches the table and says which cards lie there, each of them once. Its cards go onto pages of their own kind (`auto`), which have no photo
// of a page, but in every pocket the photo of that card. One that it is not sure of waits there in orange, and turns green when it is. A page takes
// FULL cards, so that storing it again with every new one stays quick.
const FULL = 30;
let table = null; // while the camera watches: { engine, view, page, slots: key -> { page, slot }, told, later, seen, orange }
function watchTable() {
  if (table) return;
  const t = table = { engine: null, view: autoView(view), page: null, slots: new Map(), told: [], later: [], seen: Date.now(), orange: 0 };
  const label = (key, name) => { const c = cardAt(t.slots.get(key)?.slot.card), p = c && price(c); return [c ? front(c) : name, p ? money(p) : '', signal.levelOf(p || null)]; };
  const see = cards => {
    if (table !== t) return;
    t.view.see(cards, label);
    const now = Date.now(), open = cards.filter(c => c.state !== 'done').length;
    if (cards.length) t.seen = now; if (!cards.some(c => c.state === 'check')) t.orange = now;
    if (!open) tellNext(t); // nothing to do for the reader right now
    t.view.say(!cards.length ? now - t.seen > 1500 ? 'Hold the phone above your cards' : '' : now - t.orange > 4000 ? 'Orange card? Tilt the phone a little, or go closer' : '');
  };
  t.view.say('Getting ready\u2026');
  const go = async () => {
    if (!ready && !await openLibrary()) throw new Error('This needs the card library');
    await ready;
    if (table === t) t.engine = scanner.startAuto({ video: $('video'), ask, see, area: () => { const v = view(); return v && [v.x, v.y, v.w, v.h]; },
      take: got => capture(t, got, true), doubt: got => capture(t, got, false), drift: m => t.view.move(m), trouble: m => { t.view.say(m); } });
  };
  go().catch(e => { if (table === t) t.view.say(e.message); });
}
function stopTable() {
  const t = table; if (!t) return;
  table = null; t.engine?.stop(); t.view.close(); tellNext(t);
}
// Which of several printings it is takes longer to find out, and only matters at once if the price depends on it (see valueIn). The rest waits until there is time: one
// of them now and then while the camera watches, and all that are left when it is off.
async function tellNext(t) {
  if (t.telling || !t.later.length) return; t.telling = true;
  do { const { begin, done } = t.later.shift(); begin(); await done; } while (t.later.length && table !== t);
  t.telling = false;
}
// The little show of a scanned card (tricks.js), as soon as it is known what it is worth. picture: a canvas with the card. from(), to(): as there.
async function perform(slot, picture, from, to) { const v = await valueIn([slot]); if (!$('scan').hidden) tricks.play(signal.levelOf(v?.dollars), picture, from(), to); }
const tiny = async blob => { const b = await createImageBitmap(blob), c = el('canvas', { width: 252, height: 352 }); c.getContext('2d').drawImage(b, 0, 0, 252, 352); b.close(); return c; };
// All cards of a page that was just read, each from its pocket in the grid over the camera's picture, down to the button that counts the pages
async function performAll(s) {
  const sure = s.slots.flatMap((x, i) => x.status === 'sure' ? [i] : []); if (!tricks.on() || !sure.length) return;
  const cut = await crops(s, sure), pictures = sure.map(i => cut(i)), [cols, rows] = gridOf(s), cells = $('guide').children, live = cameraOn() && cells.length === s.slots.length; cut.done();
  const from = i => { const r = live && cells[i].getBoundingClientRect(); return r ? [r.left + r.width / 2, r.top + r.height / 2] : [innerWidth * (i % cols + .5) / cols, innerHeight * (.25 + .4 * (Math.floor(i / cols) + .5) / rows)]; };
  // All at once, and only the most valuable one takes its time
  const worths = (await Promise.all(sure.map(i => valueIn([s.slots[i]])))).map(v => v?.dollars ?? null), best = worths.indexOf(Math.max(...worths)); if ($('scan').hidden) return;
  sure.forEach((i, n) => tricks.play(signal.levelOf(worths[n]), pictures[n], from(i), live ? () => $('camStop') : null, n !== best));
}
// One card alone, as it is kept: straight, and without its surroundings.
async function cutOut({ photo, map, grid = [1, 1] }, pose) { const cut = await crops({ photo, map, grid, slots: [{ pose }] }), blob = await new Promise(ok => cut(0, 504).toBlob(ok, 'image/jpeg', .85)); cut.done(); return blob; }
// Takes in what auto.js found: a card that it is sure of, or one that it cannot tell. The same key means the same card on the table.
const capture = (t, { key, result, photo, map }, sure, into = goal()) => inTurn(async () => {
  const was = t.slots.get(key), old = was && alive(was.page) && was.page.slots.includes(was.slot) ? was : null;
  if (old && (!sure || old.slot.byHand || old.slot.status === 'sure')) return;
  const know = new Map(), home = set.code === ANY ? null : set.code;
  // The other cards of this scan help to tell from which set a card is.
  const x = result ? named([...t.told, result], home, know).at(-1) : { status: 'check', card: null, behind: null, expected: null, candidates: [] };
  if (sure && x.status !== 'sure') return; if (!sure) x.status = 'check'; // one good look is not enough for auto.js
  if (sure) t.told = [...t.told, result].slice(-40);
  const shot = await cutOut({ photo, map }, x.pose), { among, list } = x; delete x.among; delete x.list;
  Object.assign(x, { shot, shotScore: Math.max(.5, x.score || 0), seen: sure || null });
  let page = old?.page || t.page; const c = sure && cardAt(x.card), slot = old ? Object.assign(old.slot, x) : x;
  await together(async () => {
    if (!old && (!page || !alive(page) || page.slots.length >= FULL || !sameGoal(page, into))) {
      page = t.page = { id: Date.now() + Math.random(), set: ANY, auto: true, photo: null, map: null, grid: LAYOUTS[0], slots: [], cards: [], ...(into.keep ? {} : { out: true }), ...(into.to ? { to: into.to } : {}), ...(into.deck ? { deck: into.deck } : {}) };
      const list = into.keep ? mixedPages() : tray; list.push(page); list.sort(newest);
    }
    if (!old) page.slots.push(slot);
    const now = [...know.values()].filter(c => c.id === x.card || x.candidates.some(k => k.card === c.id)), ids = new Set(now.map(c => c.id));
    page.cards = [...page.cards.filter(c => !ids.has(c.id)), ...now];
    if (sure) await mark(page, slot, x.card, true);
    await put('scans', page); t.slots.set(key, { page, slot });
  });
  const told = sure && (among || list) && tellSets(page, [[page.slots.indexOf(slot), { among, list }]], { photo, map, cols: 1 }); if (told) t.later.push(told);
  last = [page]; fresh.add(page.id); drawScans();
  if (table === t) { t.view.add(key, shot, sure, () => { const s = t.slots.get(key); if (s && alive(s.page)) fix(s.page, s.page.slots.indexOf(s.slot)); }); if (sure) { shots++; signal.capture(slot); } }
  if (sure && tricks.on()) perform(slot, await tiny(shot), table === t ? () => { const on = t.view.place(key).on; return on && [on[0], on[1], on[2], on[3] / WIDE, on[4] / TALL, on[5]]; } : () => [innerWidth * (.2 + .6 * Math.random()), innerHeight * (.3 + .3 * Math.random())], table === t ? () => t.view.place(key).picture : null);
  if (c) { clearTimeout(t.price); t.price = setTimeout(() => priceGuests(page.cards).then(() => { drawScans(); }), 600); }
}).catch(e => toast(e.message));
// The same from a photo of a table. Returns the pockets, as a scan does.
async function takeTable(picture, into) {
  waiting++; showBusy();
  try {
    if (!await openLibrary()) throw new Error('This needs the card library. Choose the photo again when you have it.');
    await ready; const t = { page: null, slots: new Map(), told: [], later: [] }, found = await scanner.readTable({ picture, ask });
    if (!found.length) { toast('No cards found. Take the photo from above, with all cards in it.'); return []; }
    for (const [i, got] of found.entries()) await capture(t, { ...got, key: i }, got.sure, into);
    if (t.page) buzz(t.page); tellNext(t);
    return [...t.slots.values()].map(s => s.slot);
  } catch (e) { toast(e.message); } finally { waiting--; showBusy(); }
}

const num = p => p == null ? '?' : `#${cardAt(p)?.num ?? '?'}`;
const pageName = s => s.auto ? 'Auto scan' : single(s) ? `Single card ${s.no}` : `Mixed page ${s.no}`;
const from = s => { const l = setsOn(s.slots, cardAt); return !l.length ? '' : l.length < 3 ? `: ${l.join(', ')}` : `: cards from ${l.length} sets`; };
const title = s => mixed(s) ? `${pageName(s)}${from(s)}` : s.start == null ? 'Page order unknown' : `${s.start % pockets(s) ? '' : `Page ${s.start / pockets(s) + 1}, `}${num(s.start)} to ${num(Math.min(s.start + pockets(s) - 1, set.cards.length - 1))}`;
// What stands for a pocket in the list: a little picture of the card in it, of the one missing from it, or of the likely one, which gets a
// question mark. If the picture does not load, its name takes the place.
const slotCard = x => cardAt(x.status === 'sure' ? x.card : x.expected ?? (typeof x.card === 'string' ? x.card : null));
function mini(x) {
  const c = slotCard(x), said = c ? `${c.num} ${front(c)}${x.status === 'check' ? '?' : x.status === 'sure' ? '' : ', missing'}` : x.status === 'check' ? 'Check this one' : 'Empty', name = () => el('p', { textContent: said });
  return c?.img ? el('img', { src: c.img, alt: said, loading: 'lazy', onerror: e => e.target.replaceWith(name()) }) : name();
}
// The cards on a page that the app is sure of, or that you said are there.
const cardsOnPage = s => [...new Map(s.slots.filter(x => x.status === 'sure').map(x => cardAt(x.card)).filter(Boolean).map(c => [c.id, c])).values()];
let last = []; // the page scanned last since the app was opened, or the pages added last
function drawLast() {
  const b = $('last'), cards = [...new Map(last.filter(s => !s.out && (scans.includes(s) || (mixed(s) && others.includes(s)))).flatMap(cardsOnPage).filter(c => !last.some(s => s.to && folders.some(f => f.id === s.to && f.cards.includes(c.id)))).map(c => [c.id, c])).values()];
  b.hidden = !cards.length || !!testing;
  if (cards.length) { b.textContent = cards.length === 1 ? 'Add this card to a folder' : `Add these ${cards.length} cards to a folder`; b.onclick = () => toFolder(cards, null, () => { last = []; drawLast(); }); }
}
// "My Collection, To trade and Jin": where the cards of a page have gone
const whereTo = s => { const l = [s.out ? null : 'My Collection', folders.find(f => f.id === s.to)?.name, s.slots.some(x => x.decked && !x.decked.no) && builder.byId(s.deck)?.name].filter(Boolean); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0] || ''; };
// The pages of the open set, and with cards of any set those that are only shown or were scanned just now.
const inView = () => [...onlyShown(), ...scans, ...others.filter(s => mixed(s) && fresh.has(s.id))].sort(newest);
const onlyShown = () => tray.filter(s => mixed(s) || s.set === set?.code);
function drawScans() {
  drawLast(); drawTray();
  $('scans').replaceChildren(...inView().map(s => {
    // A page that looks the same stays as it is, so that its pictures do not blink with every scan.
    const key = JSON.stringify([title(s), s.out, fresh.has(s.id), whereTo(s), s.slots.map(x => [x.status, slotCard(x)?.id, s.out && added(x)])]), was = drawn.get(s);
    if (was?.key === key) return was.item;
    const n = k => s.slots.filter(x => x.status === k).length, unsure = n('check'), gone = n('empty') + n('behind');
    // The page itself opens with a tap on its name, and each card with one on its picture. Empty pockets are only on the page, and those to
    // check come first, so that you need not look for them. What the auto scanner captured last is in front.
    const order = [...s.slots.entries()].sort(([i, a], [j, b]) => (b.status === 'check') - (a.status === 'check') || (s.auto ? j - i : i - j));
    const item = el('div', { className: `scan${single(s) ? ' one' : ''}${s.out ? ' out' : ''}`, onclick: () => review(s) },
      el('div', { className: 'title' }, el('button', { className: 'about' }, el('b', { textContent: title(s) }), el('span', { textContent: `${many(n('sure'), 'card')}${mixed(s) ? gone && !single(s) ? `, ${gone} empty` : '' : `, ${gone} missing`}` }), unsure ? el('span', { className: 'ask', textContent: `, ${unsure} to check` }) : null, fresh.has(s.id) && whereTo(s) ? el('span', { className: 'in', textContent: `In ${whereTo(s)}` }) : null),
        s.out && news(s) ? el('button', { className: 'add', textContent: addable(s) ? 'Add' : 'Correct', ariaLabel: addable(s) ? `Add ${many(addable(s), 'card')} to My Collection` : CORRECT, onclick: e => { e.stopPropagation(); addPages([s]); } }) : null),
      el('div', { className: 'strip' }, ...order.map(([i, x]) => slotCard(x) || x.status === 'check' ? el('button', { className: `${x.status}${s.out && added(x) ? ' in' : ''}`, onclick: e => { e.stopPropagation(); fix(s, i); } }, mini(x)) : null)));
    drawn.set(s, { key, item });
    return item;
  }));
}
const drawn = new WeakMap(); // the pages in the list, as they were drawn last

// ---------- only shown, or in the collection ----------
// With "To Collection" off, a scan is only shown, until you add it: all that is shown, one page or one card. `addable`: how many cards of a page
// are sure and not in the collection.
// `news`: whether adding the page would change anything: a new card, or what you corrected on a page that you have already.
const news = s => addable(s) > 0 || (!!s.again && s.slots.some(decided)), CORRECT = 'Correct it in My Collection';
const addable = s => s.slots.filter(x => x.status === 'sure' && !added(x)).length, unclear = s => s.slots.filter(x => x.status === 'check').length;
// Whether a card of such a page is in the collection: it was added by itself, or this very page is there too (`had`). Not any more if you took its last
// copy out again.
const added = x => x.added != null ? total(cardAt(x.added)) > 0 : !!x.had && total(cardAt(x.card)) > 0;
const copies = () => [...owned.values()].reduce((t, o) => t + o.n + o.f, 0);
function drawTray() {
  const pages = onlyShown(), cards = pages.flatMap(s => s.slots.filter(x => x.status === 'sure' && !added(x))).map(x => cardAt(x.card)).filter(Boolean), sum = rate ? cards.reduce((t, c) => t + (price(c) ?? 0), 0) : 0, open = pages.reduce((t, s) => t + unclear(s), 0);
  $('tray').hidden = !pages.length; $('trayAdd').hidden = !pages.some(news);
  $('tray').querySelector('p').replaceChildren(...(cards.length ? [el('b', { textContent: many(cards.length, 'card') }), `${sum ? `, worth about ${money(sum)}` : ''}. Not in My Collection yet.${open ? ` ${open} more to check.` : ''}`] : open ? [el('b', { textContent: `${many(open, 'card')} to check` }), '. Tap the orange ones to say which they are.'] : pages.some(news) ? ['You have these cards already. What you corrected is not in My Collection yet.'] : ['These cards are in My Collection.']));
  $('trayAdd').textContent = !cards.length ? CORRECT : cards.length === 1 ? 'Add it to My Collection' : 'Add all to My Collection';
}
// The oldest first, as they were scanned. Whatever was added or cleared meanwhile is left alone, so that a second tap does nothing.
const addPages = pages => inTurn(async () => {
  const todo = [...new Set(pages.map(latest))].filter(s => tray.includes(s)).sort((a, b) => a.id - b.id), was = copies(), n = todo.reduce((t, s) => t + addable(s), 0), corrected = todo.some(s => s.again && s.slots.some(decided));
  if (!todo.length) return;
  try { for (const [i, s] of todo.entries()) { if (todo.length > 9) $('trayAdd').textContent = `Adding ${i + 1} of ${todo.length}\u2026`; await keep(s); fresh.add(s.id); } last = todo; } finally { drawScans(); drawCards(); if (everything) refreshLibrary(); }
  if (dlg.open) dlg.close();
  const come = copies() - was; toast(come > 0 && come >= n ? `${many(come, 'card')} added to My Collection.` : come > 0 ? `${many(come, 'card')} added. You had the others already.` : corrected ? 'My Collection has your corrections now.' : n === 1 ? 'You had it already.' : 'You had them all already.');
}).catch(e => toast(e.message));
// One card of a page that is only shown: one more copy. When the page is added, this card is not counted again. `again` opens its dialog anew.
const addOne = (page, slot, again) => inTurn(async () => {
  const s = latest(page), x = s === page ? slot : s.slots[page.slots.indexOf(slot)], open = () => s === page ? again() : fix(s, s.slots.indexOf(x));
  if (!alive(s) || !s.slots.includes(x) || x.status !== 'sure' || x.card !== slot.card) { dlg.close(); throw new Error('This page has changed meanwhile. Open it again.'); }
  if (!s.out || added(x)) return open(); // it was added meanwhile
  const c = cardAt(x.card), o = owned.get(c.id) || { n: 0, f: 0 };
  await together(async () => { if (typeof x.card === 'string') await adopt(c); await (foilOnly(c) ? setCount(c, o.n, o.f + 1, o.loose) : setCount(c, o.n + 1, o.f, o.loose)); Object.assign(x, { added: x.card, one: true }); await put('scans', s); });
  if (!addable(s) && !unclear(s)) { await keep(s); fresh.add(s.id); last = [s]; } // that was the last one, so the page goes with it, for its photo
  drawScans(); drawCards(); if (everything) refreshLibrary(); toast(`${front(c)} added to My Collection.`); open();
}).catch(e => toast(e.message));
const refreshLibrary = () => loadLibrary().then(() => { if (!$('cards').hidden) drawCards(); }, () => {});
// Takes a page out of the list, with its photo. With `cards`, also those it added to the collection. Returns how many that were.
async function dropPage(s, cards) {
  const n = cards ? s.slots.filter(x => x.added != null).length : 0;
  if (cards) for (const x of s.slots) if (x.added != null) await record(x, null);
  if (!mixed(s)) for (const x of s.slots) { const c = x.added != null && cardAt(x.added), o = c && owned.get(c.id); if (o) await setCount(c, o.n, o.f, (o.loose || 0) + 1); }
  await leave(s);
  return n;
}
function askClear() {
  const pages = onlyShown(), n = pages.reduce((t, s) => t + addable(s) + unclear(s), 0);
  const go = () => inTurn(() => together(async () => { for (const s of pages) if (tray.includes(s)) await dropPage(s); })).then(() => { drawScans(); dlg.close(); toast('Cleared. My Collection is unchanged.'); }, e => toast(e.message));
  if (!n) return go();
  show('Clear what is shown?', null, el('p', { textContent: `${n === 1 ? 'This card is' : `These ${n} cards are`} not in My Collection. If you clear ${n === 1 ? 'it, it is' : 'them, they are'} gone from here, and My Collection stays as it is.${pages.some(s => folders.some(f => f.id === s.to)) ? ' What is in a folder stays in there.' : ''}` }),
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: n === 1 ? 'Clear it' : 'Clear them', onclick: go }), el('button', { textContent: n === 1 ? 'Keep it' : 'Keep them', onclick: () => dlg.close() })));
}

// ---------- dialogs ----------
const dlg = $('dlg');
function show(name, back, ...body) {
  dlg.replaceChildren(el('div', { className: 'top' }, back && el('button', { textContent: 'Back', onclick: back }), el('h2', { textContent: name }), el('button', { textContent: 'Close', onclick: () => dlg.close() })), ...body.filter(Boolean));
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
const pic = c => c?.img ? el('img', { src: c.img, alt: '', loading: 'lazy' }) : el('div', { className: 'noimg' });

// Cuts single pockets out of a page photo and straightens them. The page's map is in pixels of the copy that was read. `which`: the places of the
// pockets that are needed, if not all.
async function crops(s, which = [...s.slots.keys()]) {
  const shots = s.slots.map((x, i) => which.includes(i) ? x.shot : null), [bmp, ...earlier] = await Promise.all([which.every(i => shots[i]) ? null : s.photo, ...shots].map(b => b && createImageBitmap(b))), big = bmp ? Math.max(1, Math.max(bmp.width, bmp.height) / MAX) : 1;
  const cut = (i, W = 252) => {
    const H = W * CARD_H / CARD_W; if (earlier[i] || !bmp) { const c = el('canvas', { width: W, height: H }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (earlier[i]) g.drawImage(earlier[i], 0, 0, W, H); return c; }
    const [cx, cy] = slotCentre(i, gridOf(s)[0]), p = s.slots[i].pose || { dx: 0, dy: 0, k: 1 }, w = CARD_W * p.k / 2, h = CARD_H * p.k / 2;
    const [a, b, d, e] = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => apply(s.map, cx + p.dx + x, cy + p.dy + y).map(v => v * big));
    // One card is small enough to treat as a parallelogram: how far one pixel to the right, and one down, move in the photo.
    const right = n => (b[n] - a[n] + d[n] - e[n]) / 2 / W, down = n => (e[n] - a[n] + d[n] - b[n]) / 2 / H, start = n => (a[n] + b[n] + d[n] + e[n]) / 4 - right(n) * W / 2 - down(n) * H / 2;
    const c = el('canvas', { width: W, height: H }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.setTransform(new DOMMatrix([right(0), right(1), down(0), down(1), start(0), start(1)]).inverse());
    g.drawImage(bmp, 0, 0);
    return c;
  };
  cut.done = () => { for (const b of [bmp, ...earlier]) b?.close(); };
  return cut;
}

async function review(s) {
  const crop = await crops(s, [...s.slots.keys()].filter(i => s.slots[i].status === 'check'));
  const tiles = s.slots.map((x, i) => {
    const c = cardAt(x.card ?? x.expected), missing = x.status === 'empty' || x.status === 'behind', away = typeof x.card === 'string';
    const label = x.status === 'check' ? 'Tap to check' : x.status === 'behind' ? mixed(s) ? `${front(cardAt(x.behind) || { name: 'A card' })} shows through from the page behind it` : `Missing. ${num(x.behind)} shows through` : missing ? mixed(s) ? '' : 'Missing' : `${(s.out && !added(x) && !total(c)) ? 'New' : (mixed(s) || s.out) && total(c) > 1 ? `Have ${total(c)}` : owned.get(c.id)?.f ? 'Foil' : 'Have'}${price(c) == null ? '' : `, ${money(price(c))}`}`;
    return el('button', { className: `tile ${missing ? 'missing' : x.status}`, onclick: () => fix(s, i) },
      x.status === 'check' ? crop(i) : pic(c), el('b', { textContent: x.status === 'check' ? s.auto ? 'Which card?' : `Pocket ${i + 1}` : c ? `#${c.num} ${c.name}` : 'Empty pocket' }), away && x.status === 'sure' ? el('em', { textContent: `${c.sn}${x.others ? ', or another set' : ''}` }) : null, el('em', { textContent: label }),
      missing && c ? el('span', { className: 'price', textContent: price(c) == null ? 'Buy' : `Buy, ${money(price(c))}` }) : null);
  });
  const first = el('input', { value: s.start == null ? '' : set.cards[s.start]?.num ?? '', ariaLabel: 'Number of the first card on this page', size: 4 });
  const redo = async () => {
    const home = set.code, at = set.cards.findIndex(c => c.num.toLowerCase() === first.value.trim().toLowerCase());
    if (at < 0) return toast('There is no card with that number in this set.');
    toast('Reading the page again…');
    try {
      const b = await createImageBitmap(s.photo), r = await recognize(shrink(b, b.width, b.height), at, gridOf(s), home);
      await inTurn(() => together(async () => {
        if (set.code !== home || !alive(s)) throw new Error('This page has changed meanwhile. Open it again.');
        const had = new Set(owned.keys()), know = new Map();
        fillIn(r, home, know);
        // Same place in the set: what you decided stays. Another place: the cards this page added are taken back first.
        if (at === s.start) for (const i of merge(s.slots, r.slots)) { const { shot, shotScore, seen } = s.slots[i]; Object.assign(r.slots[i], { shot, shotScore, seen }); }
        // It is the same photo, so a card that was removed is not back.
        if (at === s.start) s.slots.forEach((x, i) => { if (x.byHand === false) Object.assign(r.slots[i], { status: 'empty', card: null, byHand: false, seen: null }); });
        const was = s.slots;
        if (know.size) s.cards = [...(s.cards || []).filter(c => !know.has(c.id)), ...cardsOn(r.slots, know)];
        Object.assign(s, { slots: r.slots, start: at, startSure: true, map: r.map });
        for (let i = 0; i < r.slots.length; i++) { const next = r.slots[i], p = next.status === 'sure' ? next.card : null; next.added = was[i].added; if (was[i].one) next.one = true; next.card = next.status === 'check' ? next.card : null; if (next.status !== 'check') await mark(s, next, p); }
        await put('scans', s); drawScans(); review(s);
        const gone = [...had].filter(id => !owned.has(id)).length, came = [...owned.keys()].filter(id => !had.has(id)).length;
        toast(gone || came ? `Read again: ${came} added to your cards, ${gone} taken out.` : 'Read again. Your cards are unchanged.');
      }));
    } catch (e) { toast(e.message); }
  };
  show(title(s), null, s.startSure || mixed(s) ? null : el('p', { className: 'note', textContent: 'This page could sit in more than one place in the set. Enter the number of its first card below, then tap Reread.' }), el('div', { className: 'pockets', style: `--cols:${gridOf(s)[0]}` }, ...tiles),
    mixed(s) ? null : el('div', { className: 'row' }, el('label', {}, 'First card number', first), el('button', { textContent: 'Reread', onclick: redo })),
    el('div', { className: 'row' }, !s.out && cardsOnPage(s).length ? el('button', { className: 'fi', textContent: 'Add to folder', onclick: () => toFolder(cardsOnPage(s), () => review(s)) }) : null, s.out && news(s) ? el('button', { className: 'primary', textContent: addable(s) ? 'Add to My Collection' : CORRECT, onclick: () => addPages([s]) }) : null,
      el('button', { textContent: s.out ? 'Clear' : 'Remove from list', onclick: () => mixed(s) && !s.known && !s.out && s.slots.some(x => x.added != null) ? askDrop() : drop(false) })));
  const drop = cards => inTurn(() => together(() => alive(s) ? dropPage(s, cards) : 0)).then(n => { drawScans(); drawCards(); dlg.close(); toast(s.out ? 'Cleared. My Collection is unchanged.' : n ? `Removed, with its photo and ${many(n, 'card')}.` : 'Removed, with its photo. Your cards are unchanged.'); }, e => toast(e.message));
  // On a page without a set, each pocket was counted as a card of its own.
  const askDrop = () => show(`Remove ${pageName(s).toLowerCase()}?`, () => review(s), el('p', { textContent: `It added ${many(s.slots.filter(x => x.added != null).length, 'card')} to your collection.` }), el('div', { className: 'opts' },
    el('button', { className: 'opt', onclick: () => drop(true) }, el('span', {}, s.auto ? 'Remove the scan and its cards' : 'Remove the page and its cards', el('small', { textContent: 'For example to scan it again, or because the cards are gone.' }))),
    el('button', { className: 'opt', onclick: () => drop(false) }, el('span', {}, s.auto ? 'Remove only the scan' : 'Remove only the page', el('small', { textContent: `The cards stay. If you scan ${s.auto ? 'them' : 'the page'} again, they are counted again.` })))));
}

// What you decide about a pocket. The page may have been scanned again since it was opened, and then this one is gone.
// A scan with nothing left on it is gone too.
const change = (s, job) => inTurn(async () => {
  if (!alive(s)) { dlg.close(); throw new Error('This page has changed meanwhile. Open it again.'); }
  await together(async () => { await job(); if (s.slots.length) await put('scans', s); else await leave(s); });
  drawScans(); s.slots.length ? review(s) : dlg.close();
}).catch(e => toast(e.message));
// Next to the picture of a card: how many you have. Or if it is only shown, the button that adds this one.
function mine(s, x, again) {
  const c = cardAt(x.card), n = total(c);
  if (!s.out || added(x)) return counts(c, again);
  return el('div', {}, el('p', { className: 'note', textContent: n ? `You have ${n} already.` : 'Not in My Collection yet.' }), el('button', { className: 'primary', textContent: n ? 'Add one more' : 'Add to My Collection', onclick: () => addOne(s, x, again) }));
}

async function fix(s, i) {
  if (mixed(s) || typeof s.slots[i].card === 'string') return fixAny(s, i);
  const x = s.slots[i], crop = await crops(s, [i]);
  // `seen`: the photo shows this card. Not after "I have it now", until the page is scanned again.
  const choose = (p, seen = true) => change(s, async () => {
    if (p !== x.card || !seen) delete x.shot;
    await mark(s, x, p); Object.assign(x, { status: p == null ? 'empty' : 'sure', byHand: true, seen: p == null ? null : seen }); if (p == null) x.behind = null;
  });
  const option = p => { const c = set.cards[p]; return el('button', { className: 'opt', onclick: () => choose(p) }, pic(c), el('span', {}, c.name, el('small', { textContent: `#${c.num}${p === x.expected ? ', belongs in this pocket' : ''}` }))); };
  const list = el('div', { className: 'opts' });
  // Every version of the card that belongs here (or of the best guess), as pictures, then the other guesses.
  const version = p => {
    const c = set.cards[p], about = [p === x.expected && 'Belongs here', foilOnly(c) && 'Foil only'].filter(Boolean).join('. ');
    return el('button', { className: `tile${p === x.card ? ' sure' : ''}`, ariaLabel: `${c.name} #${c.num}`, onclick: () => choose(p) }, pic(c), el('b', { textContent: `#${c.num}` }),
      about ? el('em', { textContent: about }) : null, price(c) == null ? null : el('span', { className: 'price', textContent: money(price(c)) }));
  };
  const suggest = () => {
    const guesses = x.candidates.map(c => c.card).filter(p => set.cards[p]), main = set.cards[x.expected] ? x.expected : x.card ?? guesses[0];
    const same = main == null ? [] : [...set.cards.keys()].filter(p => front(set.cards[p]) === front(set.cards[main])).sort((a, b) => (b === main) - (a === main) || a - b);
    const others = guesses.filter(p => !same.includes(p)).slice(0, 4);
    list.replaceChildren(...(same.length ? [el('h3', { textContent: same.length > 1 ? `${front(set.cards[main])}: ${same.length} versions` : front(set.cards[main]) }), el('div', { className: 'pockets', style: '--cols:3' }, ...same.map(version))] : []),
      ...(others.length ? [el('h3', { textContent: 'Other guesses' }), ...others.map(option)] : []));
  };
  suggest();
  const search = el('input', { type: 'search', placeholder: 'Other: name or number' });
  // A card of another set, once the library is there
  const guest = c => el('button', { className: 'opt', onclick: () => change(s, async () => {
    guests.set(c.id, c); if (!s.cards?.some(o => o.id === c.id)) s.cards = [...s.cards || [], c];
    delete x.shot; await mark(s, x, c.id); Object.assign(x, { status: 'sure', byHand: true, seen: true, behind: null });
    priceGuests([c]).then(drawScans);
  }) }, pic(c), el('span', {}, front(c), el('small', { textContent: `${c.sn} #${c.num}` })));
  let typed = 0;
  search.oninput = async () => {
    const q = search.value.trim(), n = ++typed, own = match(q).slice(0, 12);
    if (!q) return suggest();
    list.replaceChildren(...own.map(option));
    const more = ready && q.length > 2 ? (await ask({ find: q }).catch(() => [])).filter(c => c.set !== set.code).slice(0, 12) : [];
    if (n === typed && more.length) list.append(el('h3', { textContent: 'From other sets' }), ...more.map(guest));
  };
  const need = x.status === 'empty' || x.status === 'behind' ? set.cards[x.expected] : null;
  if (need) {
    const have = total(need), why = x.status === 'behind' ? `Pocket ${i + 1} is empty. ${num(x.behind)} from a later page shows through.` : `Pocket ${i + 1} is empty.`;
    return show(`Missing: #${need.num} ${need.name}`, () => review(s),
      el('div', { className: 'pair' }, el('div', { style: 'flex:none;width:38%', className: 'tile' }, pic(need)), el('div', {}, el('p', { className: 'note', textContent: why }), have ? el('p', { textContent: `You already have ${have} of this card.` }) : null, s.out ? null : el('button', { textContent: 'I have it now', onclick: () => choose(x.expected, false) }))),
      ...elsewhereOn(need),
      el('details', {}, el('summary', { textContent: 'Not empty? Choose the card in this pocket' }), el('div', { className: 'pair' }, crop(i)), list, el('div', { className: 'row' }, search)));
  }
  show(`Pocket ${i + 1}`, () => review(s), el('div', { className: 'pair' }, crop(i), el('div', {}, el('button', { textContent: 'Empty pocket', onclick: () => choose(null) }), x.status === 'sure' ? mine(s, x, () => fix(s, i)) : null)),
    ...(x.status === 'sure' ? elsewhereOn(set.cards[x.card]) : []),
    el('p', { className: 'note', textContent: 'Which card is in this pocket?' }), list, el('div', { className: 'row' }, search));
}

// The same for a pocket that can hold a card of any set.
async function fixAny(s, i) {
  const x = s.slots[i], crop = await crops(s, [i]), c = cardAt(x.card), sure = x.status === 'sure' && !!c, list = el('div', { className: 'opts' });
  const choose = card => change(s, async () => {
    if (card) { guests.set(card.id, card); if (!s.cards?.some(o => o.id === card.id)) s.cards = [...s.cards || [], card]; }
    if ((card?.id ?? null) !== x.card && !s.auto) delete x.shot;
    await mark(s, x, card ? card.id : null, mixed(s) && !s.known, card && !s.out && mixed(s) && !s.known && card.id !== x.added ? twinOf(await ownPage(s), i, card.id) : null);
    Object.assign(x, { status: card ? 'sure' : 'empty', byHand: true, seen: card ? true : null, others: undefined });
    if (card) priceGuests([card]).then(drawScans);
  });
  const option = c => el('button', { className: 'opt', onclick: () => choose(c) }, pic(c), el('span', {}, front(c), el('small', { textContent: `${c.sn} #${c.num}` })));
  const version = v => el('button', { className: `tile${sure && v.id === x.card ? ' sure' : ''}`, ariaLabel: `${v.name}, ${v.sn} #${v.num}`, onclick: () => choose(v) }, pic(v), el('b', { textContent: v.sn }), el('em', { textContent: `#${v.num}` }), price(v) == null ? null : el('span', { className: 'price', textContent: money(price(v)) }));
  let prints = [];
  const suggest = () => {
    const guesses = (x.candidates || []).map(k => cardAt(k.card)).filter(o => o && (!c || front(o) !== front(c)));
    list.replaceChildren(...(c ? [el('h3', { textContent: `${front(c)}: ${sure ? 'which set?' : 'is this the card?'}` }), el('div', { className: 'pockets', style: '--cols:3' }, ...(prints.length ? prints : [c]).map(version))] : []), ...(guesses.length ? [el('h3', { textContent: c ? 'Other guesses' : 'Which card is it?' }), ...guesses.map(option)] : []));
  };
  suggest();
  if (c) ask({ versions: c.id, name: c.name }).then(l => { prints = l; for (const o of l) guests.set(o.id, guests.get(o.id) || o); if (!search.value) suggest(); return priceGuests(l); }).then(() => { if (!search.value) suggest(); }, () => {});
  const search = el('input', { type: 'search', placeholder: 'Other: name of the card' });
  let typed = 0;
  search.oninput = async () => { const q = search.value.trim(), n = ++typed; if (!q) return suggest(); const l = await ask({ find: q }).catch(() => []); if (n === typed) list.replaceChildren(...(l.length ? l.map(option) : [el('p', { className: 'note', textContent: 'No card with that name.' })])); };
  // What the auto scanner captured has no pocket that could be empty: the card goes out of the scan.
  const takeOff = () => change(s, async () => { await mark(s, x, null); s.slots.splice(s.slots.indexOf(x), 1); }), again = () => fixAny(s, s.slots.indexOf(x));
  const behind = x.status === 'behind' && cardAt(x.behind);
  show(s.auto ? sure ? front(c) : 'Which card is it?' : single(s) ? 'Single card' : `Pocket ${i + 1}`, () => review(s), el('div', { className: 'pair' }, crop(i), el('div', {}, s.auto ? el('button', { textContent: sure ? 'Take it out' : 'Not a card', onclick: takeOff }) : el('button', { textContent: single(s) ? 'No card' : 'Empty pocket', onclick: () => choose(null) }), sure ? mine(s, x, again) : null)),
    behind ? el('p', { className: 'note', textContent: `${front(behind)} is in the same pocket of the page you scanned next, so this pocket counts as empty. If you have a second one here, tap it below.` }) : null, list, el('div', { className: 'row' }, search), ...(sure ? elsewhereOn(c) : []));
}

function counts(c, again, whole = false) {
  const box = el('div'), draw = () => {
    const o = owned.get(c.id) || { n: 0, f: 0 };
    const line = (name, key) => el('div', { className: 'step' }, name, el('div', {},
      el('button', { textContent: '−', ariaLabel: `One less ${name}`, disabled: !o[key], onclick: () => change(key, -1) }), el('output', { textContent: o[key] }), el('button', { textContent: '+', ariaLabel: `One more ${name}`, onclick: () => change(key, 1) })));
    box.replaceChildren(...(foilOnly(c) ? [] : [line('Regular', 'n')]), ...(c.finishes.some(f => f !== 'nonfoil') ? [line('Foil', 'f')] : []),
      ...(o.n && !o.f && c.finishes.includes('foil') ? [el('button', { textContent: 'It is a foil', onclick: async () => { await setCount(c, o.n - 1, 1); draw(); drawCards(); } })] : []), ...(o.n + o.f || folders.some(f => f.info?.[c.id]) ? [folderButton(c, again, whole)] : []));
  };
  const change = async (k, d) => { const o = { n: 0, f: 0, ...owned.get(c.id) }; o[k] += d; if (c.sn) await adopt(c); await setCount(c, o.n, o.f); draw(); drawCards(); };
  draw(); return box;
}

const link = (href, ...kids) => el('a', { href, target: '_blank', rel: 'noopener', className: 'offer' }, ...kids);
const section = (...kids) => el('section', { className: 'store' }, ...kids);
const buyLine = (c, shop) => el('span', { className: 'buy', textContent: `${total(c) ? 'View' : 'Buy'} at ${shop}` });
// How the market price of a card went, green if it went up in that time and red if it went down (see history.js). All in Canadian dollars at
// today's rate, so that it shows the card and not the exchange rate.
const dayName = (d, long) => new Date(d * DAY).toLocaleDateString('en-CA', { timeZone: 'UTC', month: 'short', day: 'numeric', ...(long || d < Date.now() / DAY - 300 ? { year: 'numeric' } : {}) });
function valueOf(c) {
  const id = usdOf(c)[2], o = owned.get(c.id), box = el('section', { className: 'store value' });
  if (!id || !rate) return null;
  const today = Math.floor(Date.now() / DAY), dollars = cents => money(cad(cents / 100)), note = t => box.replaceChildren(el('h3', { textContent: 'Value' }), el('p', { className: 'note wait', textContent: t }));
  const draw = (lines, foil) => {
    const both = lines.every(l => l.length > 1), points = lines[+foil], ranges = past.rangesFor(points), range = ranges.find(r => r.name === read('span')) || ranges.find(r => r.name === '3M') || ranges.at(-1), part = past.within(points, range.days), { part: by, way } = past.change(part);
    const cents = part.map(p => p[1]), diff = Math.abs(cad(cents.at(-1) / 100) - cad(cents[0] / 100)), share = Math.round(Math.abs(by) * 100), time = range.long ? `in ${range.long}` : `since ${dayName(part[0][0], true)}`;
    const big = el('b'), more = el('span'), say = p => {
      big.textContent = p ? money(p[1]) : dollars(cents.at(-1));
      more.className = p ? '' : way > 0 ? 'up' : way < 0 ? 'down' : ''; more.textContent = p ? p[0] === today ? 'Today' : dayName(p[0], true) : way ? `${way > 0 ? '\u25b2' : '\u25bc'} ${diff >= .005 ? `${money(diff)} (${share || 'under 1'}%)` : `${share || 'Under 1'}%`} ${time}` : `No change ${time}`;
    };
    const lineOf = graph(part.map(([d, c]) => [d, c / 100 * rate.cad]), { money, day: d => d === today ? 'Today' : dayName(d), label: `Market price ${time}`, read: say }); if (way) lineOf.classList.add(way > 0 ? 'up' : 'down');
    box.replaceChildren(el('div', { className: 'head' }, el('h3', { textContent: 'Value' }), ranges.length > 1 || both ? el('div', { className: 'spans', role: 'group', ariaLabel: 'What the graph shows' }, both ? el('button', { textContent: 'Foil', className: `foil${foil ? ' on' : ''}`, ariaPressed: String(foil), onclick: () => draw(lines, !foil) }) : null, ...ranges.map(r => el('button', { textContent: r.name, className: r === range ? 'on' : '', ariaPressed: String(r === range), onclick: () => { save('span', r.name); draw(lines, foil); } }))) : null),
      el('p', { className: 'now' }, big, more), lineOf,
      el('p', { className: 'note' }, `Lowest ${dollars(Math.min(...cents))}, highest ${dollars(Math.max(...cents))}. TCGplayer market price of the ${foil ? 'foil' : 'regular card'}, at today\u2019s exchange rate.`));
    say(null);
  };
  note('Getting the past prices\u2026');
  past.load(id).then(files => {
    const lines = [0, 1].map(f => { const usd = usdOf(c)[f], l = files ? past.past(files, id, !!f) : []; return l.length || usd != null ? past.upTo(l, today, usd == null ? null : Math.max(1, Math.round(usd * 100))) : []; });
    // Of the finish you have, or of the one there is
    const foil = o ? !o.n : lines[0].length < 2;
    if (lines[+foil].length > 1) draw(lines, foil); else if (lines[+!foil].length > 1) draw(lines, !foil); else note('There are no past prices of this card yet.');
  }).catch(() => note('The graph could not be loaded. It needs internet the first time.'));
  return box;
}
// What a card has on other sites: its page on Scryfall, with rulings, legality and all other printings, and the shops.
const elsewhereOn = c => [valueOf(c), el('a', { className: 'away', href: webPage(c.set || homeOf(c).code, c), target: '_blank', rel: 'noopener', textContent: 'Open on Scryfall' }), shopsFor(c), tcgplayer(c)];
function tcgplayer(c) {
  const [n, f, id] = usdOf(c);
  const both = v => `${rate ? `${money(cad(v))} ` : ''}(US$${v.toFixed(2)})`, low = lowest?.usd[id] || library?.low[id] || [];
  const line = (name, market, cheapest) => market == null && cheapest == null ? [] : [el('b', { textContent: name }),
    ...(cheapest == null ? [] : [el('span', { className: 'in', textContent: `Lowest ${both(cheapest)}` })]), ...(market == null ? [] : [el('span', { textContent: `Market ${both(market)}` })])];
  const lines = [...line('Regular', n, low[0]), ...line('Foil', f, low[1])];
  return section(el('h3', { textContent: 'TCGplayer, in the US' }),
    link(id ? `https://www.tcgplayer.com/product/${id}` : `https://www.tcgplayer.com/search/magic/product?q=${encodeURIComponent(c.name)}`, ...(lines.length ? lines : [el('span', { textContent: 'No price' })]), buyLine(c, 'TCGplayer')),
    low.some(v => v != null) ? el('p', { className: 'note', textContent: 'Lowest is roughly the cheapest listing, whatever its condition, before shipping. Updated daily. Not every seller ships to Canada.' }) : null);
}
// ---------- where you are ----------
// The country, and province or state, of Shop Search (places.js). Whoever used Shop Search before there was a choice is in Canada; others get a first guess.
// `near`: the shops for it, once loaded. `money` is for Canadian dollars, `local` for the money of this place: an amount in that, or in another `currency`.
let place = asPlace(read('place')) || (read('market') ? asPlace({ country: 'CA' }) : guessPlace(Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.languages)), near = null, nearing = null;
const land = () => COUNTRIES[place.country], inCanada = () => place.country === 'CA', local = (v, currency = land().money) => v == null ? 'No price' : v.toLocaleString(land().locale, { style: 'currency', currency });
const toLocal = usd => { const r = perDollar(rate, place.country); return usd == null || !r ? null : Math.round(usd * r * 100) / 100; }, mineTo = v => v == null || inCanada() || !rate ? v : toLocal(v / rate.cad);
const loadNear = () => {
  if (near) return Promise.resolve(near); if (nearing?.country === place.country) return nearing.shops;
  const mine = nearing = { country: place.country }; // if another country is chosen meanwhile, that one counts
  return mine.shops = nearby(place).then(n => nearing === mine ? near = n : loadNear()).finally(() => { if (nearing === mine) nearing = null; });
};
const freshMoney = () => stale(rate) || !perDollar(rate, place.country) ? freshRate() : null; // a rate saved by an older version only has Canadian dollars
function showPlace() { if ($('place')) $('place').textContent = placeName(place); }
// Both choices in one window. Only Canada, the United States and Australia have a second one.
function choosePlace() {
  const was = place; let at = { ...place };
  const pick = (label, options, value, onchange) => el('label', { className: 'pick1' }, el('span', { textContent: label }), Object.assign(el('select', { onchange: e => onchange(e.target.value) }, ...options.map(([value, text]) => el('option', { value, textContent: text }))), { value })), rest = el('div');
  const second = () => { const c = COUNTRIES[at.country]; rest.replaceChildren(...(c.regions ? [pick(c.kind, [...(c.known ? [] : [['', 'All of it']]), ...Object.entries(c.regions)], at.region, v => { at.region = v; })] : [])); };
  second();
  show('Where are you?', null, el('p', { className: 'note', textContent: 'Shop Search shows the shops near you first, then the rest of your country.' }), pick('Country', Object.entries(COUNTRIES).map(([k, c]) => [k, c.name]), at.country, v => { at = asPlace({ country: v }); second(); }), rest,
    el('button', { className: 'primary wide', textContent: 'Done', onclick: () => { dlg.close(); if (at.country !== was.country || at.region !== was.region) moveTo(at); } }));
}
function moveTo(at) {
  if (at.country !== place.country) { near = nearing = null; }
  save('place', place = asPlace(at)); showPlace(); if (boxKind === 'cards') $('boxList').replaceChildren(); openBoxes();
}

// Who in your country has this very printing, and for how much, the cheapest first (cardshops.js). The shops are asked once this comes into view, and the
// list is drawn when all have answered, or after four seconds with those that have: otherwise rows would move under a finger.
function shopsFor(c) {
  const home = homeOf(c), box = el('section', { className: 'store shops' }), o = owned.get(c.id), both = c.finishes.includes('nonfoil') && c.finishes.some(f => f !== 'nonfoil'), n = () => near?.cards.length || 0;
  let foil = both ? !!o && !o.n : foilOnly(c), answers = null, busy = false, failed = false, open = [];
  const amount = (x, best) => el('span', { className: 'amount' }, best ? el('em', { textContent: 'cheapest \u2192 ' }) : null, local(x.price)), away = (x, kind, ...kids) => el('a', { href: x.url, target: '_blank', rel: 'noopener', className: `shop${kind}` }, ...kids);
  const row = (x, best) => {
    const [first, ...others] = x.grades, said = !first.grade ? '' : others.length ? x.grades.map(g => `${g.grade.toLowerCase()} ${local(g.price)}`).join(', ') : first.grade.toLowerCase();
    return away(x, best ? ' pick' : '', el('span', {}, el('b', { textContent: x.shop.name }), el('small', { textContent: [x.shop.city, said].filter(Boolean).join(', ') }), el('small', { textContent: x.free ? 'free shipping' : `${x.about ? 'about ' : ''}${local(x.total)} with shipping` }), abroad(x)), amount(x, best));
  };
  const list = () => {
    const r = compare(answers, foil, place, converter(place, rate)), names = l => l.map(x => x.shop.name).join(', '), none = !r.here.length && !r.played.length;
    return [...inParts(r.here, x => row(x, x.best && !busy)), ...(r.played.length ? [el('p', { className: 'note', textContent: 'Only in a worse condition:' }), ...r.played.map(x => row(x))] : []),
      none ? el('p', { className: 'note', textContent: busy ? 'Not in stock so far. Still asking\u2026' : n() ? `None of the ${n()} shops has ${foil && both ? 'the foil' : 'it'} in stock right now.` : noneRead() }) : null,
      r.quiet.length ? el('p', { className: 'note', textContent: `No answer from ${names(r.quiet)}.` }) : null,
      r.gone.length || r.none.length ? el('details', {}, el('summary', { textContent: r.gone.length ? `Sold out at ${many(r.gone.length, 'shop')}` : `Not listed at ${many(r.none.length, 'shop')}` }), ...r.gone.map(x => away(x, ' gone', el('span', {}, x.shop.name), el('span', { className: 'amount' }, el('small', { textContent: 'sold out' }), local(x.price)))),
        r.none.length ? el('p', { className: 'note', textContent: `Not listed at ${names(r.none)}.` }) : null) : null];
  };
  const draw = () => {
    open = [...box.querySelectorAll('details')].map(d => d.open);
    box.replaceChildren(el('div', { className: 'head' }, el('h3', { textContent: `${total(c) ? 'At' : 'Buy it at'} ${inCanada() ? 'Canadian shops' : `shops in ${countryOf(place)}`}` }), both && (!near || n()) ? el('div', { className: 'spans' }, el('button', { textContent: 'Foil', className: `foil${foil ? ' on' : ''}`, ariaPressed: String(foil), onclick: () => { foil = !foil; draw(); } })) : null),
      ...(failed ? [el('p', { className: 'note' }, 'The shops could not be asked. This needs internet. '), el('button', { textContent: 'Try again', onclick: start })] : !answers ? [el('p', { className: 'note', role: 'status', textContent: near ? `Asking ${n()} shops\u2026` : 'Asking the shops\u2026' })] : list().filter(Boolean)),
      near ? elsewhereLinks(c) : '', ...(answers && n() ? [el('p', { className: 'note', textContent: `Live prices, before tax. "Cheapest" counts sending this one card to ${areaOf(place)}, often as a letter without tracking. Where a shop tells that only at checkout, ${inCanada() ? '$3.50 for a letter or $15 for a parcel is assumed' : 'the amount is assumed'}.${inCanada() && place.region !== 'ON' ? ' "About" can also be what it costs to Ontario, where the price to your province is not known.' : ''}` })] : []));
    box.querySelectorAll('details').forEach((d, i, all) => { d.open = !!open[i - all.length + open.length]; });
  };
  const start = async () => {
    busy = true; failed = false; answers = null; draw(); let some = null;
    const slow = setTimeout(() => { if (some?.length) { answers = some; draw(); } }, 4e3);
    try { const [{ cards }] = await Promise.all([loadNear(), freshMoney()?.catch(() => {})]); if (cards.length) draw(); answers = !cards.length ? [] : await askShops({ name: c.name, num: c.num, code: c.set || home.code, set: home.name, main: home.part ? c.main : mainOf(home, c), tcg: [usdOf(c)[2]] }, cards, l => { some = [...l]; }); } catch { failed = true; } finally { clearTimeout(slow); busy = false; draw(); }
  };
  draw();
  if (window.IntersectionObserver) { const eye = new IntersectionObserver(([e]) => { if (e.isIntersecting) { eye.disconnect(); start(); } }, { root: dlg, rootMargin: '120px' }); eye.observe(box); } else start();
  return box;
}
// The other shops that sell single cards, as links only: their terms do not allow automated reading, or their pages do not permit it. A card's page at
// 401 Games has name, finish and set in its address. That is only reliable for the main version, which comes first in the set.
function elsewhereLinks(c) {
  const home = homeOf(c), main = !home.part && !BASIC.test(c.name) && mainOf(home, c), q = encodeURIComponent(front(c)), groups = linksFor(near.file, place, 'cards');
  const at = (shop, url) => shop === '401 Games' && main ? `https://store.401games.ca/products/${slug(c.name)}${foilOnly(c) ? '-foil' : ''}-${home.code}` : searchAt(url, q);
  return el('details', {}, el('summary', { textContent: `Look in ${groups.reduce((t, [, l]) => t + l.length, 0)} ${near.cards.length ? 'more ' : ''}shops` }), ...groups.map(([where, l]) => el('div', { className: 'more' }, el('b', { textContent: where }), ...l.map(([shop, city, url]) => el('a', { href: at(shop, url), target: '_blank', rel: 'noopener', textContent: city ? `${shop}, ${city}` : shop })))));
}
// Offers under headings when they are from more than one of: your province or state, the rest of the country, other countries. `rows` are in that order.
function inParts(offers, row) {
  const parts = [0, 1, 2].map(k => offers.filter(o => rankOf(o.shop, place) === k)), named = [`In ${areaOf(place)}`, place.region ? `Elsewhere in ${countryOf(place)}` : '', 'From other countries'], several = parts.filter(p => p.length).length > 1 || parts[2].length || (parts[1].length && place.region);
  return parts.flatMap((p, k) => p.length ? [...(several ? [el('h4', { textContent: named[k] })] : []), ...p.map(row)] : []);
}
// What a shop in another country asks in its own money, and that customs may come on top
const abroad = o => { if (!o.shop.away) return null; const c = COUNTRIES[o.shop.country]; return el('small', { textContent: [c.money === land().money ? `a shop in ${countryOf(o.shop)}` : `${local(o.own, c.money)} at the shop in ${countryOf(o.shop)}`, c.eu && land().eu ? '' : 'customs may be extra'].filter(Boolean).join(', ') }); };
const noneRead = () => `No shop in ${countryOf(place)} can be asked for live prices yet. The links below lead to shops there.`;
const mainOf = (home, c) => home.cards.find(o => front(o) === front(c))?.id === c.id; // the first of its name in the set

// ---------- box search ----------
// `boxes`: every set's sealed boxes and Commander decks, refreshed daily. `boxKind`: which of the two is shown.
// `market`: each shop's offers by product as { at, items }, read from the shops when this tab is opened and kept for two hours.
// `silent`: shops that gave no answer, and when. Their older prices are shown with their age, are never called the cheapest,
// and go after a day.
const FRESH = 72e5;
let boxes = sane(read('boxes'), v => v.at && v.sets.every(g => g.set && g.date != null && g.boxes && g.decks)), boxKind = 'boxes', loading = null, boxError = '';
const market = sane(read('market'), v => v.v === 4 && Object.values(v.shops).every(x => x.at && x.items)) || { v: 4, shops: {} }, silent = new Map();
let lists = sane(read('lists'), goodLists) || {}; // which lists of each shop to read, refreshed daily; optional
// Face to Face is asked product by product, only for the set on screen: name -> { at, busy, offer, failed }. Refresh sets `since`.
const ftf = new Map();
let since = 0, reading = 0, asked = 0;
// mtgcompare.app has a page for each regular set since 2018.
const comparePage = g => g.date < '2018' || /secret lair|promo|mystery|jumpstart|double feature|^time spiral|^(double|ultimate|iconic) masters$|^modern horizons$|^battlebond|^masters 25|^unstable/i.test(g.set) ? null
  : !land().compare ? null : `https://mtgcompare.app/${land().compare}/sets/${slug(g.set.replace(/^(Universes Beyond|Magic: The Gathering):\s*/i, ''))}`;

// Answers are shown together: when the last is in, or after six seconds and then every five. Otherwise rows would move under
// a finger, and the first shop to answer would look like the cheapest.
let patience = 0, partial = false, moved = 0;
const busy = () => !!loading || reading > 0 || [...ftf.values()].some(v => v.busy);
const begin = () => { if (!busy()) { partial = false; patience = Date.now() + 6e3; } };
const lookAgain = () => { clearTimeout(settle.t); if (busy()) settle.t = setTimeout(settle, Math.max(0, patience - Date.now())); };
function settle() {
  showAge();
  if (busy() && Date.now() < patience) return lookAgain();
  partial = busy();
  if (partial) patience = Date.now() + 5e3;
  moved = Date.now(); drawBoxes();
}
// Only one download at a time, however often the tab is opened meanwhile. A list from yesterday will do if today's is slow.
const loadBoxes = () => boxes && Date.now() - boxes.at < DAY ? null : loading ||= Promise.all([fetchBoxes(boxes ? 8e3 : 2e4), fetchLists().then(v => save('lists', lists = v), () => {})])
  .then(([list]) => { save('boxes', boxes = { at: Date.now(), sets: bySet(list) }); boxError = ''; }, e => { boxError = e.message; }).finally(() => { loading = null; });
const allSilent = () => near.boxes.length > 0 && near.boxes.every(s => silent.has(s.name));
async function openBoxes(force) {
  if (boxKind === 'cards') { drawSingles(); const at = wanted; return Promise.all([loadNear(), freshMoney()]).then(() => { if (boxKind === 'cards' && wanted === at) drawSingles(); }, () => {}); }
  if (!near) { const at = place; try { await loadNear(); } catch { return $('boxList').replaceChildren(el('p', { className: 'note', textContent: 'The list of shops could not be loaded. This needs internet. Then tap Refresh.' })); } if (place !== at || boxKind === 'cards') return openBoxes(force); }
  begin();
  const cutOff = allSilent(); // no shop answered: that was the phone's connection
  if (force || cutOff) since = Date.now();
  freshMoney()?.then(settle, () => {}); // for the US price, and for shops abroad
  const list = loadBoxes();
  if (list) { drawBoxes(); await list; }
  // A shop that gave no answer is tried again, but not more than once a minute.
  const due = !boxes || reading ? [] : near.boxes.filter(s => force || cutOff || (silent.has(s.name) ? Date.now() - silent.get(s.name) > 6e4 : !(Date.now() - market.shops[s.name]?.at < FRESH)));
  if (due.length) readMarket(due);
  drawBoxes();
}
// Today's lists, and the usual ones, so that one added in an update counts at once.
const listsOf = shop => shop.lists && [...new Set([...lists[shop.name] || [], ...shop.lists])];
async function readMarket(due) {
  begin(); reading = asked = due.length;
  const index = indexSets(boxes.sets);
  await Promise.all(due.map(async shop => {
    // Saved shop by shop, so that leaving halfway loses nothing: whatever is missing is read next time.
    try { market.shops[shop.name] = { at: Date.now(), items: matchShop(await readShop(shop, listsOf(shop)), index, perDollar(rate, shop.country) || COUNTRIES[shop.country].usd) }; silent.delete(shop.name); save('market', market); }
    catch { silent.set(shop.name, Date.now()); }
    reading--; settle();
  }));
  if (!$('boxes').hidden && near?.boxes.some(s => !market.shops[s.name] && !silent.has(s.name))) openBoxes(); // another country was chosen meanwhile
}
// Point Box Search at the set being scanned. "Star Trek Commander" is a set of its own on Scryfall; here it is a switch.
function pointBoxes(name) {
  if (!$('boxFind')) return;
  typedIn.sets = name.replace(/ Commander$/, ''); if (boxKind === 'cards') return;
  $('boxFind').value = typedIn.sets;
  if (/ Commander$/.test(name)) showKind('decks');
  if (!$('boxes').hidden) openBoxes();
}
const typedIn = { sets: '', cards: '' }; // what stands in the search box, for sets and for single cards
function showKind(kind) {
  const box = $('boxFind'), of = k => k === 'cards' ? 'cards' : 'sets', cards = kind === 'cards';
  if (of(kind) !== of(boxKind)) { typedIn[of(boxKind)] = box.value; box.value = typedIn[of(kind)]; }
  boxKind = kind; box.placeholder = cards ? 'Which card?' : 'Which set?'; box.ariaLabel = cards ? 'Search for a card' : 'Search for a set\u2019s boxes'; $('boxAge').parentElement.hidden = cards;
  for (const b of $('boxKind').children) b.classList.toggle('on', b.dataset.k === kind);
}
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };

function askFaceToFace(g, name, deck, usd) {
  const old = ftf.get(name);
  if (old?.busy || (old && old.at >= since && Date.now() - old.at < (old.failed ? 6e4 : FRESH))) return old;
  begin();
  const now = { at: Date.now(), busy: true, offer: null, failed: false };
  ftf.set(name, now);
  (deck ? lookUpDeck(g.set, deck, g.decks.filter(d => { const x = deckTitle(d[1]); return x.kind === 'deck' && x.edition === deck.edition; }).length) : lookUpBox(name))
    .then(p => {
      // The address is a guess, so a price far from the usual one means it is some other product.
      const o = p?.offers[0], x = o && usd && rate ? o.price / cad(usd) : 1;
      now.offer = o && x > .3 && x < 3.5 ? { price: o.price, stock: o.stock, url: p.url } : null;
    }).catch(() => { now.failed = true; }).finally(() => { now.busy = false; settle(); });
  return now;
}

function shopRow(o, best) {
  const small = [o.shop.city, o.text, o.lang && `${o.lang} cards`, o.note, o.old && `price from ${ago(o.at)}`].filter(Boolean).join(', ');
  return el('a', { href: o.url, target: '_blank', rel: 'noopener', className: `shop${best ? ' pick' : ''}` }, el('span', {}, el('b', { textContent: o.shop.name }), el('small', { textContent: small }), abroad(o)),
    el('span', { className: 'amount' }, best ? el('em', { textContent: 'cheapest \u2192 ' }) : null, local(o.price)));
}
const deckIn = name => boxKind === 'decks' ? deckTitle(name) : null;
function boxCard(g, [id, name, , usd], face) {
  const deck = deckIn(name), title = deck ? `${g.set} - ${deck.text}` : boxName(name), wait = busy();
  const into = converter(place, rate), offers = near.boxes.flatMap(shop => {
    const m = market.shops[shop.name], o = m?.items[id], age = Date.now() - m?.at;
    return o && age < DAY && (!wait || partial) ? [o, o.other].filter(Boolean).map(o => ({ ...o, shop, at: m.at, old: age > FRESH || silent.has(shop.name) })) : [];
  });
  if (face.offer && (!wait || partial)) offers.push({ ...face.offer, shop: near.faceToFace });
  // Once a set is out, a pre-order is not "in stock": it is listed last and never called the cheapest.
  const released = g.date <= new Date().toISOString().slice(0, 10), later = o => released && /pre-order/.test(o.note);
  const byPrice = (a, b) => !!a.old - !!b.old || later(a) - later(b) || a.total - b.total, all = offers.filter(o => into(1, o.shop) != null).map(o => ({ ...o, own: o.price, price: into(o.price, o.shop), ...delivered(o.shop, o.price, place, into) })).sort(byPrice);
  const here = all.filter(o => o.stock), out = all.filter(o => !o.stock), best = wait ? null : here.find(o => !o.lang && !o.old && !later(o) && !o.shop.away), groups = linksFor(near.file, place, 'boxes');
  const q = encodeURIComponent(`Magic ${deck ? `${g.set} Commander deck ${deck.deck}` : title.replace(' - ', ' ')}`), compare = comparePage(g), away = (url, text) => el('a', { href: url, target: '_blank', rel: 'noopener', textContent: text });
  return el('section', { className: 'box' }, el('h3', { textContent: deck ? deck.text : title.split(' - ').slice(1).join(' - ') || title }),
    ...inParts(here, o => shopRow(o, o === best)),
    here.length || !near.boxes.length ? null : el('p', { className: 'note', textContent: wait ? 'Checking shops…' : allSilent() ? 'Could not reach the shops.' : 'None of the shops checked has this in stock.' }),
    ...out.sort((a, b) => a.price - b.price).map(o => el('a', { href: o.url, target: '_blank', rel: 'noopener', className: 'shop gone' }, el('span', {}, o.shop.name), el('span', { className: 'amount' }, el('small', { textContent: o.other ? 'English sold out' : 'sold out' }), local(o.price)))),
    face.failed ? el('p', { className: 'note', textContent: 'No answer from Face to Face.' }) : null,
    el('div', { className: 'chips' }, compare ? away(compare, inCanada() ? 'Compare 180+ Canadian stores' : `Compare shops ${land().compare === 'eu' ? 'in the euro countries' : `in ${countryOf(place)}`}`) : null, away(`https://www.tcgplayer.com/product/${id}`, toLocal(usd) == null ? 'US market price' : `US market price: ${local(toLocal(usd))}${inCanada() ? ' CAD' : ''}`)),
    el('details', {}, el('summary', { textContent: `Look in ${groups.reduce((t, [, l]) => t + l.length, 0)} ${near.boxes.length ? 'more ' : ''}shops` }), ...groups.map(([where, shops]) => el('div', { className: 'more' }, el('b', { textContent: where }), ...shops.map(([shop, city, url]) => away(searchAt(url, q), city ? `${shop}, ${city}` : shop))))));
}
function showAge() {
  if (!near) return; const SHOPS = near.boxes;
  const at = list => list.map(s => market.shops[s.name]?.at).filter(Boolean), quiet = SHOPS.filter(s => silent.has(s.name)), heard = at(SHOPS.filter(s => !silent.has(s.name))), ever = at(SHOPS);
  $('boxAge').textContent = reading ? `Checking shops, ${asked - reading} of ${asked}…` : boxes && busy() ? 'Checking shops…' : SHOPS.length && quiet.length === SHOPS.length ? `Could not reach the shops.${ever.length ? ` Last checked ${ago(Math.max(...ever))}.` : ''}`
    : heard.length ? `Shops checked ${ago(Math.min(...heard))}${quiet.length ? `. No answer from ${quiet.map(s => s.name).join(', ')}` : ''}` : '';
  $('boxRefresh').disabled = !!(reading || loading);
}
// What each shop has of this set. A shop that does not list a box is not shown under that box, so this is where to see it was read.
function whoHas(goods) {
  const rows = [...near.boxes.map(shop => [shop, goods.map(([b]) => { const o = market.shops[shop.name]?.items[b[0]]; return o?.other || o; }), silent.has(shop.name)]), ...(near.faceToFace ? [[near.faceToFace, goods.map(([, face]) => face.offer), goods.some(([, face]) => face.failed)]] : [])];
  const say = offers => { const have = offers.filter(Boolean), here = have.filter(o => o.stock).length, out = have.length - here; return [here && `${here} in stock`, out && `${out} sold out`].filter(Boolean).join(', ') || 'none listed'; };
  return !rows.length ? '' : el('details', {}, el('summary', { textContent: `What each shop has (${rows.length} shops)` }), el('div', { className: 'more who' }, ...rows.map(([shop, offers, quiet]) =>
    el('a', { href: shop.site, target: '_blank', rel: 'noopener' }, shop.name, el('small', { textContent: busy() && !partial ? 'checking\u2026' : quiet ? 'no answer' : say(offers) })))));
}
// ---------- any card, by its name ----------
// Its printings, the cheapest first by market price. Each opens like a card of yours, with the shops that have it.
let wanted = { q: '', names: [], name: '', cards: null, more: 24, only: '', note: '' };
async function findSingle(name) {
  const q = $('boxFind').value.trim(), mine = wanted = { q, names: [], name: name || '', cards: null, more: 24, only: '', note: q.length < 2 && !name ? '' : 'Searching\u2026' };
  drawSingles(); if (!mine.note) return;
  try {
    if (!name) { mine.names = await findNames(q); if (wanted !== mine) return; const same = mine.names.find(n => slug(n) === slug(q) || slug(front({ name: n })) === slug(q)); if (same || mine.names.length === 1) mine.name = same || mine.names[0]; }
    if (!mine.name) mine.note = mine.names.length ? '' : 'No card has that in its name. Try another part of it.';
    else {
      const [{ cards, usd }] = await Promise.all([printings(mine.name), freshMoney()?.catch(() => {})]); if (wanted !== mine) return;
      Object.assign(guestUsd, usd); for (const c of cards) c.main = !cards.some(o => o.set === c.set && parseInt(o.num) < parseInt(c.num)); mine.cards = cards.map(c => ({ c, each: price(c) })).sort((a, b) => (a.each ?? Infinity) - (b.each ?? Infinity)); mine.note = cards.length ? '' : 'There is no printing of it on paper.';
    }
  } catch { mine.note = 'No answer. This needs internet. Try again in a moment.'; }
  if (wanted === mine) drawSingles();
}
function drawSingles() {
  const { names, name, cards, note } = wanted, choose = n => { $('boxFind').value = n; findSingle(n); scrollTo(0, 0); }, mine = wanted;
  // Basic lands have hundreds of printings, so a set can be named
  const grid = el('div'), filter = el('input', { type: 'search', placeholder: 'Which set or number?', ariaLabel: 'Only printings from this set, or with this number', value: mine.only, oninput: () => { mine.only = filter.value; mine.more = 24; fill(); } });
  const fill = () => {
    const q = mine.only.trim().toLowerCase().replace(/^#/, ''), l = cards.filter(({ c }) => !q || c.num.toLowerCase() === q || c.sn.toLowerCase().includes(q) || c.set === q);
    grid.replaceChildren(el('div', { className: 'pockets', style: '--cols:3' }, ...l.slice(0, mine.more).map(({ c, each }) => el('button', { className: 'tile', ariaLabel: `${c.sn} #${c.num}, ${local(mineTo(each))}`, onclick: () => openCard(c) }, pic(c), el('b', { textContent: local(mineTo(each)) }), el('span', { textContent: c.sn }), el('em', { textContent: `#${c.num}${foilOnly(c) ? ', foil only' : ''}` })))),
      ...(l.length > mine.more ? [el('button', { className: 'wide', textContent: `Show ${Math.min(24, l.length - mine.more)} more`, onclick: () => { mine.more += 24; fill(); } })] : l.length ? [] : [el('p', { className: 'note', textContent: 'No printing from a set like that.' })]));
  };
  $('boxList').replaceChildren(...(cards?.length ? [el('h2', { textContent: name }), el('p', { className: 'note', textContent: `${many(cards.length, 'printing')}, the cheapest first by market price. Tap one to see ${inCanada() ? 'which Canadian shops have it' : 'where to buy it'}.` }), ...(cards.length > 24 ? [filter] : []), grid] : []),
    ...(note ? [el('p', { className: 'note', role: 'status', textContent: note })] : !name && !names.length ? [el('p', { className: 'note', textContent: `Type the name of any Magic card. You get all its printings, and for each ${near?.cards.length ? `the live prices of ${near.cards.length} ${inCanada() ? 'Canadian shops' : `shops in ${countryOf(place)}`}` : 'the shops that may have it'}.` })] : []),
    ...(names.length > 1 || (names.length && !name) ? [el('h3', { textContent: name ? 'Other cards' : 'Which one?' }), el('div', { className: 'opts' }, ...names.filter(n => n !== name).map(n => el('button', { className: 'opt', textContent: n, onclick: () => choose(n) })))] : []));
  if (cards?.length) fill();
}
function drawBoxes() {
  if (boxKind === 'cards' || !near) return;
  showAge();
  if (!boxes) return $('boxList').replaceChildren(el('p', { className: 'note', textContent: loading || !boxError ? 'Loading boxes…' : `${boxError} Then tap Refresh.` }));
  const q = slug($('boxFind').value), what = boxKind === 'decks' ? 'Commander deck' : 'box', hits = boxes.sets.filter(g => g[boxKind]?.length && slug(g.set).includes(q)), one = hits.find(g => slug(g.set) === q) || (hits.length === 1 ? hits[0] : null);
  const others = hits.filter(g => g !== one).slice(0, 40).map(g => el('button', { className: 'opt', onclick: () => { $('boxFind').value = g.set; drawBoxes(); scrollTo(0, 0); } }, el('span', {}, g.set, el('small', { textContent: `${g.date.slice(0, 4)}, ${g[boxKind].length} ${what}${g[boxKind].length === 1 ? '' : what === 'box' ? 'es' : 's'}` }))));
  // Ordinary boxes before bundles, sealed boxes of decks before single decks, then by usual price.
  const usual = b => (boxKind === 'decks' ? deckTitle(b[1]).order : /\bbundle|fat pack/i.test(b[1]) ? 1 : 0) * 1e6 + (b[3] ?? b[2] ?? 1e5), open = [...$('boxList').querySelectorAll('details')].map(d => d.open), soon = one && one.date > new Date().toISOString().slice(0, 10);
  const goods = one ? [...one[boxKind]].sort((a, b) => usual(a) - usual(b)).map(b => [b, near.faceToFace ? askFaceToFace(one, b[1], deckIn(b[1]), b[3]) : {}]) : [];
  $('boxList').replaceChildren(...(one ? [el('h2', { textContent: `${one.set}, ${one.date.slice(0, 4)}` }), soon ? el('p', { className: 'note', textContent: `Not out yet. Releases ${new Date(`${one.date}T12:00`).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' })}, so these are pre-orders.` }) : '', near.boxes.length ? whoHas(goods) : el('p', { className: 'note', textContent: noneRead() }),
    ...goods.map(([b, face]) => boxCard(one, b, face)),
    el('p', { className: 'note', textContent: near.boxes.length ? `${inCanada() ? 'Canadian dollars, before tax. ' : 'Taxes can be extra. '}"Cheapest" counts delivery to ${areaOf(place)}. Where a shop works that out at checkout, ${land().sign}${land().parcel} is assumed. Prices can change, so check on the shop\u2019s page before you pay.` : 'Prices and delivery are on each shop\u2019s own page. Taxes can be extra.' })] : []),
    ...(others.length ? [el('h3', { textContent: one ? 'Related sets' : q ? 'Choose a set' : 'Newest sets' }), el('div', { className: 'opts' }, ...others)] : []),
    ...(hits.length ? [] : [el('p', { className: 'note', textContent: `No ${what === 'box' ? 'boxes' : 'Commander decks'} found for that set. Try part of its name.` })]));
  $('boxList').querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; });
  lookAgain();
}

// ---------- card list ----------
function match(q) {
  q = q.toLowerCase().replace(/^#/, '');
  const exact = [], rest = [];
  set.cards.forEach((c, p) => { if (c.num.toLowerCase() === q) exact.push(p); else if (c.name.toLowerCase().includes(q)) rest.push(p); });
  return [...exact, ...rest];
}

// Where each scanned card sits: card id -> { text: "Page 3, pocket 9" by its newest scan, s and i: the scan and pocket with the
// best photo of it, if there is one }.
function placesIn(list, listOf) {
  const m = new Map();
  for (const s of [...list].sort((a, b) => a.id - b.id)) s.slots.forEach((x, i) => {
    const cards = listOf(s.set) || [], id = typeof x.card === 'string' ? x.card : cards[x.card]?.id;
    if (x.status !== 'sure' || !id) return;
    const page = mixed(s) ? single(s) || s.auto ? '' : `${pageName(s)}, ` : s.start == null ? '' : typeof x.card === 'string' ? `${s.set.toUpperCase()} page ${Math.floor(s.start / pockets(s)) + 1}, ` : s.start % pockets(s) ? `Page starting at #${cards[s.start]?.num}, ` : `Page ${s.start / pockets(s) + 1}, `;
    const was = m.get(id) || { q: 0 }, q = shows(x) ? quality(x) : 0;
    m.set(id, { ...was, text: s.auto ? `Scanned ${shortDay(s.id)}` : single(s) ? pageName(s) : `${page}${page ? 'pocket' : 'Pocket'} ${i + 1}`, ...(q && q > was.q - .05 ? { s, i, q } : {}) });
  });
  return m;
}
async function loadLibrary() {
  const [sets, shots] = await Promise.all([db.all('sets'), db.all('scans')]), lib = { sets: [], home: new Map(), usd: {}, low: {}, places: new Map() };
  const lists = new Map(sets.map(s => [s.code, s.cards]));
  lib.places = placesIn(shots, code => lists.get(code));
  for (const { code, name, cards, entries, part } of sets.sort((a, b) => a.name.localeCompare(b.name))) {
    if (!cards.some(total)) continue;
    const home = { code, name, cards, entries, part };
    lib.sets.push(home);
    for (const c of cards) lib.home.set(c.id, home);
    Object.assign(lib.usd, readPrices('prices:' + code)?.usd); Object.assign(lib.low, readPrices('lowest:' + code)?.usd);
  }
  lib.ask = shots.flatMap(s => s.slots).filter(x => x.status === 'check').length;
  library = lib;
}
// Prices of the sets that are not open. One set at a time, to go easy on Scryfall.
async function refreshOthers(force) {
  // Sets of which only some cards are here are asked for together, card by card.
  const old = s => { const p = readPrices('prices:' + s.code); return force || !p || Date.now() - p.at > DAY || s.cards.some(c => !p.usd[c.id]); }, some = (library?.sets || []).filter(s => s.part && old(s));
  if (some.length) try {
    const usd = await fetchCardPrices(some.flatMap(s => s.cards.map(c => c.id)));
    for (const s of some) save('prices:' + s.code, { at: Date.now(), usd: Object.fromEntries(s.cards.map(c => [c.id, usd[c.id] || [null, null, null]])) });
  } catch { /* keep the prices we had */ }
  for (const { code, part } of library?.sets || []) {
    if (part) continue;
    const p = readPrices('prices:' + code);
    if (code === set.code || (!force && p && Date.now() - p.at < DAY)) continue;
    try {
      const usd = await fetchPrices(code); save('prices:' + code, { at: Date.now(), usd });
      save('lowest:' + code, { at: Date.now(), usd: await fetchLowest(Object.values(usd).map(v => v[2]).filter(Boolean)) });
    } catch { /* keep the prices we had */ }
  }
  if (everything) { await loadLibrary(); drawCards(); }
}
async function showEverything(on, inFolders = false) {
  on ||= !set || set === anySet || inFolders; $('scope').children[1].hidden = !set || set === anySet;
  if (on) await loadLibrary();
  everything = on; shelfOpen = inFolders;
  for (const b of $('scope').children) b.classList.toggle('on', b.dataset.s === (inFolders ? 'folders' : on ? 'all' : 'one'));
  $('filter').hidden = on; drawCards();
  if (on) refreshOthers();
}

const owns = o => [o.n && `${o.n}`, o.f && `${o.f} foil`].filter(Boolean).join(', ');
// Takes shadows and glare off a cut-out, by comparing it with the card's own print. Returns whether it is worth showing.
const prints = new Map(); // card id -> the fingerprint of its official picture
async function printOf(card) {
  if (!prints.has(card.id)) {
    const home = homeOf(card), fp = home.entries?.find(e => home.cards[e.card]?.id === card.id)?.fp || (card.img && await fetchPrint(card.img).catch(() => null));
    if (!fp) return null;
    prints.set(card.id, fp);
  }
  return prints.get(card.id);
}
function light(canvas, print, likeness) {
  if (!print) return true;
  const g = canvas.getContext('2d'), px = g.getImageData(0, 0, canvas.width, canvas.height), was = relight(px.data, canvas.width, canvas.height, print);
  g.putImageData(px, 0, 0);
  return !poor(was, likeness);
}
// Your own copy, cut out of the page it was scanned on.
function photo({ s, i, q }, card) {
  const b = el('button', { className: 'tile have', ariaExpanded: 'false', onclick: () => { const big = b.parentElement.classList.toggle('big'); b.ariaExpanded = String(big); b.lastChild.textContent = big ? 'Tap to make smaller' : 'Tap to enlarge'; } }, el('div', { className: 'noimg' }), el('b', { textContent: s.auto || single(s) ? 'Your card' : 'In your binder' }), el('em', { textContent: 'Tap to enlarge' }));
  Promise.all([crops(s, [i]), printOf(card)]).then(([cut, print]) => { const c = cut(i, 504); light(c, print, q); b.firstChild.replaceWith(c); cut.done(); }).catch(() => { b.disabled = true; b.lastChild.textContent = 'This photo could not be opened.'; });
  return b;
}
// One card: your photo of it and the official picture, how many you own, and the shops.
function openCard(c, place) {
  const o = owned.get(c.id);
  show(`#${c.num} ${c.name}`, null, everything || place ? el('p', { className: 'note', textContent: [everything && homeOf(c).name, place?.text].filter(Boolean).join('. ') }) : null,
    ...(place?.s ? [el('div', { className: 'pair both' }, photo(place, c), el('div', { className: 'tile' }, pic(c), el('b', { textContent: 'Official picture' }))), counts(c, () => openCard(c, place), true)] : [el('div', { className: 'pair' }, el('div', { style: 'flex:none;width:38%', className: 'tile' }, pic(c)), counts(c, () => openCard(c, place), true))]),
    o && !place?.s ? el('p', { className: 'note', textContent: `No photo of yours yet. Scan ${place ? 'this page again' : 'the page it is on'} to see it here.` }) : null, ...elsewhereOn(c));
}
function tile(c, place) {
  const o = owned.get(c.id), can = o || shelfOpen, from = homeOf(c), pick = e => { e.preventDefault(); e.currentTarget.classList.toggle('picked', choose(c)); };
  // The square at the bottom left of the picture selects the card, and the rest opens it. A finger needs more room than the square takes, and a key
  // press has no place (detail 0). Holding the card selects it too.
  const near = e => { const r = e.currentTarget.querySelector('.mark').getBoundingClientRect(); return e.detail > 0 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10; };
  return el('button', { className: `tile ${o ? 'have' : shelfOpen ? 'guest' : 'missing'}${picked.has(c.id) ? ' picked' : ''}`, onclick: e => can && near(e) ? pick(e) : openCard(c, place), oncontextmenu: can ? pick : null }, el('span', { className: 'face' }, pic(c), can ? el('span', { className: 'mark', title: 'Select' }) : null), el('b', { textContent: `#${c.num} ${c.name}` }),
    everything ? el('em', { textContent: from.name }) : null, place ? el('em', { textContent: place.text }) : null,
    el('em', { textContent: o ? `Have ${owns(o)}` : shelfOpen ? 'Not in My Collection' : 'Missing' }), el('span', { className: 'price', textContent: money(price(c)) }));
}
// ---------- folders ----------
// Cards put together under a name of yours, whether you own them or not (see folders.js). `shelfOpen`: the Folders view is shown, and in it the folder with the id
// `folder`, or all of them. `picked`: the cards you have selected, id -> card. They stay selected while you search, scroll or look at something else.
let folders = shelf.clean(read('folders')), shelfOpen = false, folder = null; const picked = new Map();
// Unlike prices, folders may not get lost without a word.
function keepFolders(list) {
  try { settings.set('folders', JSON.stringify(list)); } catch { toast('Not saved: your phone is out of storage space.'); return false; }
  folders = list; drawCollect(); return true;
}
const folderCards = f => { const mine = new Map(library.sets.flatMap(s => s.cards.filter(total)).map(c => [c.id, c])); return f.cards.map(id => mine.get(id) || f.info?.[id]).filter(Boolean); }, shelfWorth = c => total(c) ? worth(c) : price(c) ?? 0;
// Prices of those that are not yours are asked for when they are seen
const priceShelf = cards => { const open = cards.filter(c => !usdOf(c).length); if (open.length) priceGuests(open).then(() => { if (shelfOpen && !$('cards').hidden && open.some(c => usdOf(c).length)) drawCards(); }, () => {}); };
// On a card: the button, and which folders it is in.
// With `whole`, for the card itself and not for a pocket, also the button to remove it.
function folderButton(c, again, whole) {
  const on = shelf.holding(folders, c.id);
  return el('div', { className: 'infolder' }, el('div', { className: 'row' }, el('button', { className: 'fi', textContent: on.length ? 'Folders' : 'Add to folder', onclick: () => toFolder([c], again) }), whole && total(c) ? el('button', { className: 'ti', textContent: 'Remove card', onclick: () => removeCards([c], again) }) : null), on.length ? el('p', { className: 'note', textContent: `In ${on.map(f => f.name).join(', ')}` }) : null);
}
// Asks for the folder, for one card or many. A single card can be in several, so there a tap puts it in or takes it out, and you stay here.
function toFolder(cards, back = null, after = () => {}) {
  const ids = cards.map(c => c.id), one = cards.length === 1, what = one ? front(cards[0]) : many(cards.length, 'card');
  const name = el('input', { placeholder: folders.length ? 'Or a new folder' : 'Name, for example To trade', maxLength: 40, ariaLabel: 'Name of a new folder', enterKeyHint: 'done' });
  const put = (list, f) => {
    const there = ids.filter(id => f.cards.includes(id)).length, out = one && there;
    if (!keepFolders(out ? shelf.takeOut(list, f.id, ids) : shelf.know(shelf.add(list, f.id, ids), f.id, cards.filter(c => !total(c)).map(withSet)))) return;
    toast(out ? `${what} taken out of ${f.name}.` : there === ids.length ? `They are in ${f.name} already.` : `${what} added to ${f.name}.`);
    if (one) toFolder(cards, back, after); else { back ? back() : dlg.close(); after(); }
    if (!$('cards').hidden) drawCards();
  };
  const create = e => { e.preventDefault(); const { list, folder: f } = shelf.make(folders, name.value); if (f) put(list, one && f.cards.includes(ids[0]) ? { ...f, cards: [] } : f); else name.focus(); };
  show('Add to folder', back, el('p', { className: 'note', textContent: one ? `${what}. It can be in more than one folder.` : what }),
    el('div', { className: 'opts' }, ...folders.map(f => { const all = ids.every(id => f.cards.includes(id)); return el('button', { className: `opt${all ? ' in' : ''}`, ariaPressed: String(all), onclick: () => put(folders, f) }, el('span', { className: 'tick', textContent: all ? '\u2713' : '' }), el('span', {}, f.name, el('small', { textContent: many(f.cards.length, 'card') }))); })),
    el('form', { className: 'row', onsubmit: create }, name, el('button', { className: folders.length ? '' : 'primary', textContent: 'Create' })));
}
// Asks for a name, for a new folder or another name for one.
function askName(title, was, label, done) {
  const name = el('input', { value: was, placeholder: 'For example To trade', maxLength: 40, ariaLabel: 'Name of the folder', enterKeyHint: 'done' }), say = el('p', { className: 'note', role: 'status' });
  show(title, null, el('form', { className: 'row', onsubmit: e => { e.preventDefault(); const wrong = done(name.value); if (wrong) { say.textContent = wrong; name.focus(); } else dlg.close(); } }, name, el('button', { className: 'primary', textContent: label })), say);
  name.focus(); name.select();
}
const TAKEN = 'You already have a folder with that name.', NAMELESS = 'Give it a name first.';
const newFolder = () => askName('New folder', '', 'Create', name => { if (shelf.named(folders, name)) return TAKEN; const m = shelf.make(folders, name); if (!m.folder) return NAMELESS; if (keepFolders(m.list)) { folder = m.folder.id; drawCards(); } });
function drawFolders() {
  const f = folders.find(f => f.id === folder), bar = $('folderBar'), value = cards => rate ? `, ${money(cards.reduce((t, c) => t + shelfWorth(c), 0))}` : '';
  if (!f) folder = null;
  $('cards').classList.toggle('open', !!f); bar.hidden = !f; $('worth').textContent = '';
  if (!f) {
    $('found').textContent = ''; looking++; shown = [];
    $('sum').textContent = folders.length ? many(folders.length, 'folder') : 'No folders yet';
    $('list').replaceChildren(...folders.map(f => { const cards = folderCards(f); return el('button', { className: 'folder', onclick: () => { folder = f.id; $('find').value = ''; drawCards(); scrollTo(0, 0); } }, el('span', { className: 'fan' }, ...cards.slice(0, 3).map(c => c.img && el('img', { src: c.img, alt: '' }))), el('b', { textContent: f.name }), el('em', { textContent: `${many(cards.length, 'card')}${cards.length ? value(cards) : ''}` })); }),
      el('button', { className: 'folder new fi', textContent: 'New folder', onclick: newFolder }));
    priceShelf(folders.flatMap(folderCards)); $('listNote').textContent = folders.length ? '' : 'Put cards together that belong together, like cards to trade or a deck you are building. Every card you own has a button for it.';
    return;
  }
  const cards = folderCards(f), gone = f.cards.filter(id => !owned.has(id) && !f.info?.[id]), guestsIn = cards.filter(c => !total(c)).length; priceShelf(cards);
  bar.replaceChildren(el('button', { textContent: '\u2039 Folders', onclick: () => { folder = null; $('find').value = ''; drawCards(); } }), el('b', { textContent: f.name }),
    el('button', { textContent: 'Rename', onclick: () => askName('Rename folder', f.name, 'Save', name => { const list = shelf.rename(folders, f.id, name); if (!list) return shelf.tidy(name) ? TAKEN : NAMELESS; if (keepFolders(list)) drawCards(); }) }),
    el('button', { textContent: 'Delete', onclick: () => show(`Delete ${f.name}?`, null, el('p', { textContent: guestsIn ? `Only the folder goes. Cards you own stay in your collection. ${guestsIn === 1 ? 'One card is' : `${guestsIn} cards are`} only in folders, not in your collection.` : 'Only the folder goes. Its cards stay in your collection.' }), el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Delete the folder', onclick: () => { if (keepFolders(shelf.remove(folders, f.id))) { folder = null; dlg.close(); toast(`${f.name} is deleted.`); drawCards(); } } }), el('button', { textContent: 'Keep it', onclick: () => dlg.close() }))) }));
  $('sum').textContent = `${many(cards.length, 'card')}${guestsIn ? `, ${guestsIn} not in My Collection` : ''}`; $('worth').textContent = cards.length && rate ? `Worth about ${money(cards.reduce((t, c) => t + shelfWorth(c), 0))} CAD` : '';
  return showFound(cards, c => tile(c, library.places.get(c.id)), gone.length || cards.length ? 'No cards match.' : 'This folder is empty. Tap the squares on your cards to select some, then add them.').then(() => {
    if (gone.length && !$('find').value) $('listNote').replaceChildren(`${many(gone.length, 'card')} of this folder ${gone.length === 1 ? 'is' : 'are'} not in your collection any more. `, el('button', { textContent: 'Forget them', onclick: () => { if (keepFolders(shelf.takeOut(folders, f.id, gone))) drawCards(); } }));
  });
}
// ---------- selecting cards ----------
let shown = []; // the cards of the list, also those that are too many to be drawn
function choose(c) { if (!picked.delete(c.id)) picked.set(c.id, c); drawPicks(); return picked.has(c.id); }
// The bar at the bottom, as long as anything is selected and the cards are in view.
function drawPicks() {
  for (const id of picked.keys()) if (!owned.has(id) && !folders.some(f => f.info?.[id])) picked.delete(id);
  const n = picked.size, inside = shelfOpen && folders.find(f => f.id === folder);
  $('picks').hidden = !n || $('cards').hidden; document.body.classList.toggle('picking', !$('picks').hidden);
  $('picks').querySelector('b').textContent = `${n} selected`; $('pickOut').hidden = !inside || !inside.cards.some(id => picked.has(id)); $('pickGone').textContent = inside ? 'Remove' : n === 1 ? 'Remove card' : 'Remove cards';
}
function pickNone() { picked.clear(); drawPicks(); for (const e of $('list').querySelectorAll('.picked')) e.classList.remove('picked'); }

// ---------- removing cards ----------
// All copies of these cards go, for example because you traded them away. The pockets that held them are empty from then on (`byHand: false`, see
// pages.js), and a page with nothing left on it goes too.
const discard = cards => inTurn(() => together(async () => {
  const ids = new Set(cards.map(c => c.id)), places = new Map(cards.map(c => [c.set || homeOf(c).code, null]));
  for (const code of places.keys()) places.set(code, new Set(((code === set.code ? set : await setOf(code))?.cards || []).flatMap((c, i) => ids.has(c.id) ? [i] : [])));
  const gone = (page, at) => typeof at === 'string' ? ids.has(at) : at != null && !!places.get(page.set)?.has(at);
  for (const page of [...scans, ...others]) {
    let any = false;
    for (const x of page.slots) {
      if (gone(page, x.added)) { x.added = null; delete x.one; any = true; }
      if (x.status === 'sure' && gone(page, x.card)) { Object.assign(x, { status: 'empty', card: null, byHand: false, seen: null, behind: null, others: undefined }); delete x.shot; any = true; }
    }
    if (any && page.slots.some(x => x.status === 'sure' || x.status === 'check')) await put('scans', page);
    else if (any) await leave(page);
  }
  // On a page that is only shown, the card stays in view, and can be added again.
  for (const page of tray) { let any = false; for (const x of page.slots) if (gone(page, x.added)) { x.added = null; delete x.one; any = true; } if (any) await put('scans', page); }
  for (const c of cards) await setCount(c, 0, 0);
}));
// Asks first, because the only way back is to scan them again. `inside`: the folder that is open, because maybe you only meant that one.
function removeCards(cards, back = null, inside = null) {
  if (!cards.some(total)) { if (inside) return outOf(inside, cards.map(c => c.id)); if (keepFolders(shelf.leave(folders, cards.map(c => c.id)))) { pickNone(); toast(`${many(cards.length, 'card')} taken out of your folders.`); drawCards(); } return; } // only in folders, so there is nothing to lose
  const n = cards.length, one = n === 1, copies = cards.reduce((t, c) => t + total(c), 0), it = one ? 'it' : 'them', names = cards.slice(0, 8).map(c => front(c) + (total(c) > 1 ? ` (${total(c)} copies)` : ''));
  const go = () => discard(cards).then(() => { keepFolders(shelf.leave(folders, cards.map(c => c.id))); dlg.close(); drawScans(); drawCards(); toast(`${one ? front(cards[0]) : many(n, 'card')} removed.`); }).catch(e => toast(e.message));
  show(one ? `Remove ${front(cards[0])}?` : `Remove ${n} cards?`, back,
    el('p', { textContent: `${copies > n ? `${one && copies === 2 ? 'Both' : `All ${copies}`} copies leave` : one ? 'It leaves' : 'They leave'} your collection, your folders and your scanned pages. If you scan ${it} again, ${one ? 'it comes' : 'they come'} back.` }),
    copies > n ? el('p', { className: 'note', textContent: 'To remove only one copy, open the card and tap \u2212.' }) : null,
    one ? null : el('p', { className: 'note', textContent: names.join(', ') + (n > names.length ? ` and ${n - names.length} more` : '') }),
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: `Remove ${it}`, onclick: go }), inside ? el('button', { textContent: `Only out of ${inside.name}`, onclick: () => { dlg.close(); outOf(inside, cards.map(c => c.id)); } }) : null, el('button', { textContent: `Keep ${it}`, onclick: () => back ? back() : dlg.close() })));
}
function outOf(f, ids) {
  const out = f.cards.filter(id => ids.includes(id));
  if (out.length && keepFolders(shelf.takeOut(folders, f.id, out))) { pickNone(); toast(`${many(out.length, 'card')} taken out of ${f.name}.`); drawCards(); }
}

// What the search needs to know of your copies.
const mineOf = c => { const o = owned.get(c.id); return { n: o?.n || 0, f: o?.f || 0, usd: usdOf(c)[o && !o.n ? 1 : 0] ?? null, cad: price(c) }; };
// Shows those of `cards` that the search box asks for, as `draw` makes them. `none` is what to say if there are none.
let looking = 0;
async function showFound(cards, draw, none) {
  const q = $('find').value.trim(), turn = ++looking, say = t => { $('found').textContent = t; };
  let found = cards;
  if (isSearch(q)) {
    const r = await look(q, cards, mineOf, (n, all) => { if (turn === looking) say(`Getting the texts of your cards, ${n} of ${all}\u2026`); });
    if (turn !== looking) return; // you typed on meanwhile
    found = r.found; const mine = found.filter(total);
    say([`${many(found.length, 'card')} found${rate && mine.length ? `, ${mine.length < found.length ? 'yours are ' : ''}worth about ${money(mine.reduce((t, c) => t + worth(c), 0))}` : ''}.`, ...r.notes, r.lacking ? `${many(r.lacking, 'card')} could not be searched, because ${r.lacking === 1 ? 'its text is' : 'their texts are'} not on this phone yet. They come when you are online.` : ''].filter(Boolean).join(' '));
  } else { if (q) found = byName(cards, q); say(''); }
  shown = found; $('list').replaceChildren(...found.slice(0, room).map(draw));
  const rules = q && !found.length && !isSearch(q) && /[a-z]{3}/i.test(q) ? el('button', { textContent: `Look for \u201c${q}\u201d in the rules text`, onclick: () => searchFor(`o:"${q.replaceAll('"', '')}"`) }) : null;
  const more = () => { $('list').append(...found.slice(room, room += 300).map(draw)); note(); };
  const note = () => $('listNote').replaceChildren(...(!found.length ? [el('span', { textContent: `${none} ` })] : found.length > room ? [`The first ${room} of ${found.length}. `, el('button', { textContent: 'Show more', onclick: more })] : []), ...(rules ? [rules] : []));
  note();
}
const searchFor = q => { $('find').value = q; $('findKeys').hidden = false; drawCards(); };
const searchHelp = () => show('Search your cards', null, el('p', { textContent: 'Type a name or a number. Or search the way you do at Scryfall. Tap one to try it:' }),
  el('div', { className: 'opts' }, ...EXAMPLES.map(([q, what]) => el('button', { className: 'opt', onclick: () => { dlg.close(); searchFor(q); } }, el('span', {}, el('code', { textContent: q }), el('small', { textContent: what }))))),
  el('p', { className: 'note' }, 'Put them together as you like. Most of ', el('a', { href: 'https://scryfall.com/docs/syntax', target: '_blank', rel: 'noopener', textContent: 'Scryfall\u2019s search words' }), ' work here too, for the cards you have.'));
function drawEverything() {
  const mine = library.sets.flatMap(s => s.cards.filter(total)), copies = mine.reduce((t, c) => { const o = owned.get(c.id); return t + o.n + o.f; }, 0), n = library.sets.length;
  $('sum').textContent = `${mine.length} different cards from ${n} set${n === 1 ? '' : 's'}, ${copies} in total`;
  $('worth').textContent = rate ? `Worth about ${money(mine.reduce((t, c) => t + worth(c), 0))} CAD` : 'Prices not loaded yet';
  $('asOf').textContent = rate ? `TCGplayer prices, at $1 US = $${rate.cad.toFixed(2)} Canadian` : '';
  return showFound(mine, c => tile(c, library.places.get(c.id)), mine.length ? 'None of your cards match.' : 'No cards yet. Scan some, then add them to My Collection.');
}
function drawCards() {
  drawBackup(); drawPicks(); $('cards').classList.toggle('shelf', shelfOpen); $('folderBar').hidden = true;
  if (shelfOpen) return drawFolders();
  if (everything) return drawEverything();
  if (!set) { $('sum').textContent = 'Choose a set to see its cards.'; $('list').replaceChildren(); $('listNote').textContent = ''; return; }
  const have = set.cards.filter(total).length, places = placesIn([...scans, ...others], code => code === set.code ? set.cards : null);
  $('sum').textContent = `${have} of ${set.cards.length} cards, ${set.cards.length - have} missing`;
  $('worth').textContent = !prices || !rate ? 'Prices not loaded yet' : `Yours are worth about ${money(set.cards.reduce((t, c) => t + worth(c), 0))} CAD`;
  $('asOf').textContent = !prices || !rate ? '' : `TCGplayer prices from ${new Date(prices.at).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}, at $1 US = $${rate.cad.toFixed(2)} Canadian`;
  return showFound(set.cards.filter(c => filter === 'all' || (filter === 'have') === !!total(c)), c => tile(c, total(c) ? places.get(c.id) : null), 'No cards match.');
}
function download(blob, name) {
  const a = el('a', { href: URL.createObjectURL(blob), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
const day = t => new Date(t).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', year: 'numeric' }), today = () => new Date().toLocaleDateString('en-CA');
// Everything you own, set by set, with prices no more than a day old where they can be had. Regular and foil copies are apart.
async function inventory() {
  if (set) await Promise.race([Promise.all([refreshPrices(), refreshOthers()]), new Promise(ok => setTimeout(ok, 3e4))]);
  await loadLibrary();
  const sets = library.sets.map(s => ({ code: s.code, name: s.name, cards: s.cards.flatMap(c => {
    const o = owned.get(c.id) || { n: 0, f: 0 };
    return [[o.n, false], [o.f, true]].filter(([count]) => count).map(([count, foil]) => ({ id: c.id, num: c.num, name: front(c), foil, count, each: each(c, foil), official: c.img }));
  }) })), dates = library.sets.map(s => readPrices('prices:' + s.code)?.at).filter(at => at > DAY);
  return { sets, worth: rate && dates.length ? `Worth is TCGplayer\u2019s market price on ${day(Math.min(...dates))}, in Canadian dollars at $1 US = $${rate.cad.toFixed(4)}. It is a guide, not an offer to buy.` : 'Prices could not be loaded, so none are shown.' };
}
// A slow job behind a button, which says how far it is.
async function busily(button, job) {
  const label = [...button.childNodes], say = t => { button.textContent = t; };
  button.disabled = true; say('Preparing\u2026');
  try {
    while (pagesLeft()) { say(busyText()); await new Promise(ok => setTimeout(ok, 300)); }
    await queue.catch(() => {}); await loadLibrary();
    if (!library.sets.length) return toast('Nothing here yet. Scan a page first.');
    await job(say);
  } catch { toast('That did not work. Try again.'); } finally { button.disabled = false; button.replaceChildren(...label); }
}

const leftOut = () => library.ask ? el('p', { className: 'note', textContent: `${library.ask} pocket${library.ask === 1 ? ' is' : 's are'} still waiting for a tap to confirm the card (orange in the Scan tab), so ${library.ask === 1 ? 'it is' : 'they are'} not included.` }) : null;
// A spreadsheet. The .xlsx format is also what Google Sheets opens: it has no file format of its own.
const exportExcel = () => busily($('xlsx'), async () => {
  const { sets, worth } = await inventory(), file = `My Magic collection ${today()}.xlsx`;
  for (const c of sets.flatMap(s => s.cards)) if (c.foil) c.name += ' (foil)';
  download(collectionSheet(sets, `My whole collection, ${day(Date.now())}`, `Tap the + beside a set to drop down its cards. ${worth} Change a number under \u201cI own\u201d and the totals follow.`), file);
  show('Spreadsheet saved', null, el('p', { textContent: `Look for \u201c${file}\u201d in your Downloads. It opens in Google Sheets, so you do not need Excel. Tap the + beside a set to drop down its cards.` }), leftOut(),
    el('h3', { textContent: 'On your phone' }), el('p', { textContent: 'You need the free Google Sheets app, so install it first if you do not have it. Then tap the file in your Downloads. If you are asked, choose Sheets.' }),
    el('h3', { textContent: 'On a computer' }), el('ol', {}, el('li', { textContent: 'On your phone, open the Google Drive app, tap New (+), then Upload, and pick the file.' }), el('li', { textContent: 'On the computer, go to drive.google.com and double-click the file. It opens in your browser.' })),
    link('https://drive.google.com/drive/my-drive', 'Open Google Drive'));
});

// Your own photo of each card, small enough to send, or null where it did not come out well. Page photos are large, so only one
// is open at a time.
// Gives card id -> { photo, from }. `before`: the same of the page made last. What comes from the same place as then is taken from there, so that
// only new photos have to be cut out.
async function myPhotos(say, before) {
  const out = new Map(), pages = new Map(), cards = new Map(library.sets.flatMap(s => s.cards.map(c => [c.id, c]))), places = [...library.places].filter(([id, { s }]) => s && owned.has(id));
  const W = places.length > 1500 ? 189 : 252; // about 13 KB each, so 5 MB for 400 cards
  for (const [id, { s, i, q }] of places) {
    const from = [s.id, s.photo?.size, s.slots[i].shot?.size, i, W].join(), was = before.get(id);
    if (was?.from === from) out.set(id, was); else pages.set(s, [...pages.get(s) || [], [id, i, q, from]]);
  }
  const type = el('canvas', { width: 1, height: 1 }).toDataURL('image/webp').startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg'; // iPhones cannot write WebP
  let n = 0;
  for (const [s, list] of pages) {
    say(`Photos, page ${++n} of ${pages.size}\u2026`); await new Promise(ok => setTimeout(ok)); // so that this can be seen
    try {
      const cut = await crops(s, list.map(([, i]) => i));
      for (const [id, i, q, from] of list) { const c = cut(i, W); out.set(id, { photo: light(c, await printOf(cards.get(id)), q) ? c.toDataURL(type, .5) : null, from }); }
      cut.done();
    } catch { /* the official picture stands in */ }
  }
  return out;
}
// Which cards you miss of the sets you have cards from: code -> cards for the page. Of a set you never opened, only your own cards are on the phone, so
// its list is fetched. With more than 20 sets, those that you have most of; and not of collections of all kinds of reprints, which have thousands.
async function lackingCards(say) {
  let online = true; // once a list could not be fetched, only those on the phone are used
  const out = new Map(), mine = s => s.cards.filter(total), sets = [...library.sets].sort((a, b) => mine(b).length - mine(a).length).slice(0, 20);
  for (const [n, s] of sets.entries()) {
    say(`Checking set ${n + 1} of ${sets.length}\u2026`);
    const list = s.part ? await listCards(s.code, online, 700).catch(() => { online = false; return null; }) : s;
    if (!list || list.cards.length > 700) continue;
    out.set(s.code, lackOf(list.cards, mine(s), c => s.part ? cad(cheapest(list.usd[c.id])) : price(c)));
  }
  return out;
}
// A web page for friends: your sets, and under each card your own photo of it. Regular and foil copies share a line. What it was made of is kept (lastPage in
// store.js), so the last one is there at once, and a new one is only made when you want it. `page` in the settings says when that was, and of how many
// cards: { at, cards }.
const lastMade = () => testing ? null : sane(read('page'), v => v.at > 0 && v.cards >= 0);
const newSince = page => { const n = copies() - page.cards; return n > 0 ? many(n, 'new card') : n < 0 ? `${many(-n, 'card')} fewer` : ''; };
async function openPage() { const last = lastMade() && await db.lastPage().catch(() => null); if (last) showPage(last); else makePage($('page')); }
// button: the one that says how far it is, that of My Collection or the one beside the last page.
const makePage = button => busily(button, async say => {
  const last = testing ? null : await db.lastPage().catch(() => null), before = new Map(last?.sets.flatMap(s => s.cards.filter(c => c.from).map(c => [c.id, { photo: c.photo ?? null, from: c.from }])));
  const { sets, worth } = await inventory(), photos = await myPhotos(say, before), cards = new Map();
  for (const s of sets) {
    const mine = new Map();
    for (const { id, num, name, foil, count, each, official } of s.cards) {
      if (!mine.has(id)) { const own = photos.get(id); mine.set(id, { id, num, name, official, photo: own?.photo, poor: own?.photo === null, from: own?.from, kinds: [] }); }
      mine.get(id).kinds.push({ foil, count, each });
    }
    s.cards = [...mine.values()]; for (const [id, c] of mine) cards.set(id, c);
  }
  // Where the official picture stands in for a photo, it is fetched at once if scripts are off. So large ones only for a few.
  const without = [...cards.values()].filter(c => !c.photo).length;
  for (const c of cards.values()) if (c.photo || without <= 40) c.official &&= c.official.replace('/small/', '/normal/');
  const page = { at: Date.now(), cards: copies(), sets, lack: await lackingCards(say), worth, without, prices: last?.prices ?? true, list: last?.list ?? true };
  if (!testing) await db.lastPage(page).then(() => { save('page', { at: page.at, cards: page.cards }); drawBackup(); }, () => { /* no room: then it is made anew each time */ });
  // If its dialog was closed meanwhile, it does not push itself in front of what you are doing now
  if (button === $('page') || dlg.open && dlg.contains(button)) showPage(page); else toast('Your collection page is up to date.');
});
// The same page as a link that has all the cards in it (link.js), or null where they do not fit. cards/index.html is what it opens.
function linkOf({ at, sets, lack, prices, list }) {
  const n = (c, foil) => c.kinds.find(k => k.foil === foil)?.count || 0;
  try { return `${new URL('cards/', location.href)}#${pack({ at, rate: rate?.cad, prices, sets: sets.map(s => ({ code: s.code, lack: list && lack.get(s.code)?.length > 0, cards: s.cards.map(c => ({ num: c.num, n: n(c, false), f: n(c, true) })) })) })}`; } catch { return null; }
}
let pageAt = null; // the address of the page that is shown
const pageMade = $('pageMade'); // the line that says from when it is. While a page is being made, it is not in its button
function showPage(p) {
  const { at, sets, lack, worth, without, prices, list } = p, n = [...lack.values()].reduce((t, l) => t + l.length, 0), more = newSince(p), then = new Date(at), named = then.toLocaleDateString('en-CA');
  const page = collectionPage({ sets: sets.map(s => ({ ...s, missing: list ? lack.get(s.code) : null })), date: day(at), note: worth, money, prices }), file = new File([page], `My Magic collection ${named}.html`, { type: 'text/html' });
  const send = { files: [file], title: 'My Magic collection' }, save = () => { download(file, file.name); toast('Saving the page to Downloads.'); };
  const url = linkOf(p), copy = () => navigator.clipboard.writeText(url).then(() => toast('The link is copied. Paste it into a message.'), () => show('Your link', showPage.bind(null, p), el('p', { textContent: 'Copy this address and send it to your friends:' }), el('p', { className: 'address', textContent: url })));
  const change = what => { Object.assign(p, what); if (!testing) db.lastPage(p).catch(() => {}); showPage(p); }, again = el('button', { textContent: 'Update', onclick: () => makePage(again) });
  URL.revokeObjectURL(pageAt); pageAt = URL.createObjectURL(file);
  show('Your collection page', null,
    el('p', { className: 'note', textContent: `Made ${named === today() ? 'today' : `on ${shortDay(at)}`} at ${then.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' })}, ${more || 'no new cards'} since then.` }),
    el('iframe', { src: pageAt, title: 'Your collection page', className: 'preview', sandbox: 'allow-scripts' }),
    url ? el('div', { className: 'row' }, navigator.share ? el('button', { className: 'primary', textContent: 'Send link', onclick: () => navigator.share({ title: send.title, url }).catch(e => { if (e.name !== 'AbortError') copy(); }) }) : null, el('button', { className: navigator.share ? '' : 'primary', textContent: 'Copy link', onclick: copy })) : null,
    url ? el('p', { className: 'note', textContent: `With the link, friends see the official pictures and the prices of the day.${url.length > 1900 ? ` It is ${url.length.toLocaleString('en-CA')} letters long, and Discord takes no more than 2,000 in a message.` : ''} Your own photos are only in the file:` }) : null,
    el('div', { className: 'row' }, navigator.canShare?.(send) ? el('button', { textContent: 'Send file', onclick: () => navigator.share(send).catch(e => { if (e.name !== 'AbortError') save(); }) }) : null, el('button', { textContent: `Save (${(file.size / 1048576).toFixed(1)} MB)`, onclick: save })),
    el('div', { className: 'row fit' }, rate ? el('button', { textContent: prices ? 'Hide prices' : 'Show prices', onclick: () => change({ prices: !prices }) }) : null, n ? el('button', { textContent: list ? 'Hide missing cards' : 'Show missing cards', onclick: () => change({ list: !list }) }) : null),
    el('p', { className: 'note', textContent: `This is what friends will see. It opens in any browser, without this app or an account.${without ? ` ${without} of your cards ${without === 1 ? 'shows' : 'show'} the official picture, because there is no photo yet or it came out too dark or too bright. To fix that, scan the page again in good light: the best photo of each card is kept.` : ''}` }), leftOut(),
    n ? el('p', { className: 'note', textContent: list ? `It also lists the cards you are missing from ${lack.size < sets.length ? `${lack.size} of your ${sets.length} sets` : 'each of your sets'}, ${n.toLocaleString('en-CA')} in all, so that friends can offer them.` : 'The cards you are missing are not on it.' }) : null,
    el('div', { className: 'row foot' }, el('button', { textContent: 'Go back', onclick: () => dlg.close() }), again));
  dlg.querySelector('.top').lastChild.remove(); // Close: “Go back” at the bottom, within reach of the thumb, stands in for it
  dlg.addEventListener('close', () => { URL.revokeObjectURL(pageAt); pageAt = null; }, { once: true });
  backCloses();
}
// The phone's Back closes it too. Browsers do this for a dialog by themselves, but not any more after a tap into a page that is shown inside it, and then Back would leave the app. So
// the dialog gets a step in the history of its own.
let step = false;
function backCloses() {
  if (step) return; // it was only drawn anew
  step = true; history.pushState({ dialog: true }, '');
  dlg.addEventListener('close', () => { if (step) { step = false; history.back(); } }, { once: true });
}
addEventListener('popstate', () => { if (step) { step = false; dlg.close(); } });

async function exportCsv() {
  const sets = new Map((await db.all('sets')).map(s => [s.code, s])), rows = [['Name', 'Set code', 'Set name', 'Collector number', 'Foil', 'Quantity', 'Scryfall ID', 'Price each (CAD)']];
  for (const s of sets.values()) { const p = readPrices('prices:' + s.code), at = (c, k) => cad(p?.usd[c.id]?.[k])?.toFixed(2) ?? ''; for (const c of s.cards) { const o = owned.get(c.id); if (o?.n) rows.push([c.name, s.code.toUpperCase(), s.name, c.num, 'normal', o.n, c.id, at(c, 0)]); if (o?.f) rows.push([c.name, s.code.toUpperCase(), s.name, c.num, 'foil', o.f, c.id, at(c, 1)]); } }
  if (rows.length === 1) return toast('Nothing to export yet. Scan a page first.');
  const csv = rows.map(r => r.map(v => /[",\n]/.test(v) ? `"${String(v).replaceAll('"', '""')}"` : v).join(',')).join('\r\n');
  download(new Blob([csv], { type: 'text/csv' }), 'mtg-collection.csv');
}

// ---------- backup ----------
// `backup` in the settings says when the last one was made and what it held: { at, cards, pages }.
const lastBackup = () => sane(read('backup'), v => v.at > 0 && v.cards >= 0);
const newCards = last => Math.max(0, owned.size - last.cards), shortDay = t => new Date(t).toLocaleDateString('en-CA', { month: 'long', day: 'numeric' });
function drawBackup() {
  const last = lastBackup(), note = $('backedUp');
  if (!note) return;
  const n = last ? newCards(last) : 0;
  note.textContent = testing ? 'You are testing it now' : !owned.size ? 'Save or load your cards' : !last ? 'You have none yet' : n ? `${many(n, 'new card')} since ${shortDay(last.at)}` : `Made ${shortDay(last.at)}`;
  note.classList.toggle('due', !!testing || (owned.size > 0 && (!last || n > 0)));
  const page = lastMade(), more = page && newSince(page); pageMade.textContent = !page ? 'As a link, or with your photos' : more ? `${more} since ${shortDay(page.at)}` : `From ${shortDay(page.at)}`;
  if (testing) drawTest();
}
const allData = async () => { const [sets, shots, mine] = await Promise.all(['sets', 'scans', 'owned'].map(db.all)); return { sets, scans: shots, owned: mine }; };
function openBackup() {
  if (testing) return openTest();
  const last = lastBackup(), make = el('button', { className: 'primary', textContent: 'Make a backup', onclick: () => makeBackup(make) });
  show('Backup', null, el('p', { textContent: 'Your cards and page photos are only on this phone. A backup is one file with all of them. Keep it somewhere else, like Google Drive, and you can get everything back on this phone or a new one.' }),
    owned.size ? el('p', { className: 'note', textContent: last ? `Last backup: ${day(last.at)}. ${newCards(last) ? many(newCards(last), 'new card') : 'No new cards'} since then.` : 'You have no backup yet.' }) : null,
    el('div', { className: 'row' }, owned.size ? make : null, loadButton(openBackup)),
    settings.get('moved') === 'later' ? el('button', { className: 'opt', onclick: () => oldCards().then(old => old ? offerMove(old, openBackup) : toast(`There is nothing in ${oldApp}.`), () => toast('That did not work. Try again.')) }, el('span', {}, `Bring over my cards from ${oldApp}`, el('small', { textContent: 'Your old app, on this phone.' }))) : null,
    owned.size ? el('button', { className: 'opt erase', onclick: askErase }, el('span', {}, 'Erase, to test my backup', el('small', { textContent: 'Your real cards are set aside until the test is over.' }))) : null,
    el('p', { className: 'note', textContent: `This is version ${VERSION} of the app. It updates by itself.` }));
}
const makeBackup = button => busily(button, async say => {
  const data = await allData(), made = Date.now(), file = new File([await saveBackup({ ...data, folders, decks: builder.all(), open: set?.code, shapes: Object.fromEntries(data.sets.map(s => [s.code, read('grid:' + s.code)]).filter(([, g]) => g)) },
    { made, day: day(made), address: new URL('.', location).href, progress: (n, all) => say(`Page ${n} of ${all}\u2026`) })], `My Magic backup ${today()}.html`, { type: 'text/html' });
  const kept = () => { save('backup', { at: made, cards: data.owned.length, pages: data.scans.length }); drawBackup(); }, send = { files: [file], title: 'My Magic backup' };
  const keep = note => {
    download(file, file.name); kept();
    show('Backup saved', openBackup, note && el('p', { textContent: note }), el('p', { textContent: `Look for \u201c${file.name}\u201d in your Downloads. If this phone gets lost, so does that file, so put a copy in Google Drive:` }),
      el('ol', {}, el('li', { textContent: 'Open the Google Drive app and tap New (+), then Upload.' }), el('li', { textContent: 'Pick the file in your Downloads.' })), link('https://drive.google.com/drive/my-drive', 'Open Google Drive'));
  };
  const size = `${Math.max(.1, file.size / 1048576).toFixed(1)} MB`, sent = () => { kept(); show('Backup sent', openBackup, el('p', { textContent: `Check that \u201c${file.name}\u201d is where you sent it. In Google Drive, look under Recent.` }), link('https://drive.google.com/drive/recent', 'Open Google Drive')); };
  const share = () => navigator.share(send).then(sent, e => { if (e.name !== 'AbortError') keep('Your phone could not send the file directly, so it was saved instead.'); });
  show('Your backup is ready', openBackup, el('p', { textContent: `${summary(data)}, ${size} in all.` }),
    navigator.canShare?.(send) ? el('p', { className: 'note', textContent: 'Tap Send, pick Drive from the list, then tap Save.' }) : null,
    el('div', { className: 'opts' }, navigator.canShare?.(send) ? el('button', { className: 'primary', textContent: 'Send to Google Drive', onclick: share }) : null, el('button', { textContent: 'Save on this phone', onclick: () => keep() })));
});

const loadButton = back => el('button', { textContent: 'Load a backup', onclick: () => askBackup(back) });
// Asks for the file, the first time or after one that cannot be used.
function askBackup(back, wrong) {
  const input = el('input', { type: 'file', hidden: true, accept: '.html,.htm,.zip,text/html,application/zip,application/octet-stream', onchange: () => { if (input.files[0]) loadBackup(input.files[0], back); } });
  show('Load a backup', back, el('p', { textContent: wrong || 'Choose the file called \u201cMy Magic backup\u201d with a date.' }),
    /Android/.test(navigator.userAgent) ? el('p', { className: 'note', textContent: 'If it is in Google Drive, look for Drive in the list that opens. It can be behind the three lines at the top left.' }) : null,
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: wrong ? 'Choose another file' : 'Choose the file', onclick: () => input.click() }), input));
}
// Adds what is in `saved` to what is here, or puts it in its place.
async function takeIn(saved, replace) {
  const here = await allData(), { sets, scans: pages, owned: cards } = restore(here, saved, replace);
  // What is only shown stays, but what was added of it by itself is not in that collection.
  // And if the list of a set got longer, its cards stand elsewhere in it.
  const lists = l => new Map(l.map(s => [s.code, s.cards])), old = lists(here.sets), now = lists(sets), out = tray.map(s => {
    const fit = old.has(s.set) && now.has(s.set) ? refit(s, old.get(s.set), now.get(s.set)) : s;
    return replace && fit.slots.some(x => x.added != null) ? { ...fit, slots: fit.slots.map(({ one, ...x }) => ({ ...x, added: null })) } : fit;
  }).filter((s, i) => s !== tray[i]);
  await db.change({ sets, scans: [...pages, ...out], owned: cards }, replace ? ['owned'] : [], replace ? { scans: here.scans.map(s => s.id) } : {});
  for (const [code, g] of Object.entries(saved.shapes)) if (replace || !read('grid:' + code)) save('grid:' + code, g);
  keepFolders(replace ? saved.folders || [] : shelf.join(folders, saved.folders || []));
  builder.setAll(replace ? saved.decks || [] : joinDecks(builder.all(), saved.decks || []));
  await reload();
  const code = !set || replace ? saved.open : set.code, open = code === ANY ? anySet : await db.get('sets', code);
  if (open && !open.part) await useSet(open);
  if (everything) await showEverything(true, shelfOpen); else library = null;
}
async function loadBackup(file, back) {
  const bar = el('progress', { max: 1, value: 0 }), title = 'Load a backup';
  show(title, null, el('p', { textContent: 'Checking the file\u2026' }), bar);
  let saved, here;
  try {
    saved = await readBackup(file, (n, all) => { bar.value = n / all; });
    while (pagesLeft()) await new Promise(ok => setTimeout(ok, 300));
    here = await allData();
  } catch (e) { return bar.isConnected && dlg.open ? askBackup(back, e.message) : null; }
  if (!bar.isConnected || !dlg.open) return; // closed meanwhile
  const what = `Backup from ${day(saved.made)}: ${summary(saved)}.`, load = replace => inTurn(async () => {
    show(title, null, el('p', { textContent: 'Loading\u2026' }), el('progress'));
    await takeIn(saved, replace);
    if (testing) return testResult();
    if (!lastBackup() || replace) { save('backup', { at: saved.made, cards: saved.owned.length, pages: saved.scans.length }); drawBackup(); }
    if (set) checkEmptyPockets();
    dlg.close(); toast(`Done. You now have ${summary({ owned: [...owned.values()], scans: await db.all('scans') })}.`);
  }).catch(e => show(title, back, el('p', { textContent: `${e.message} Nothing was changed.` })));
  if (!here.owned.length && !here.scans.length) return show(title, back, el('p', { textContent: what }), el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Load it', onclick: () => load(false) })));
  const choose = () => show(title, back, el('p', { textContent: what }), el('p', { textContent: `This phone already has ${summary(here)}.` }),
    el('div', { className: 'opts' }, el('button', { className: 'opt', onclick: () => load(false) }, el('span', {}, 'Add what is missing here', el('small', { textContent: 'Everything on this phone stays.' }))),
      el('button', { className: 'opt', onclick: sure }, el('span', {}, 'Go back to this backup', el('small', { textContent: 'The cards and pages on this phone are replaced.' })))));
  const sure = () => show('Are you sure?', choose, el('p', { textContent: `The ${summary(here)} on this phone will be removed. You will have what is in the backup: ${summary(saved)}.` }),
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Yes, replace them', onclick: () => load(true) })));
  choose();
}

// ---------- the app before this one ----------
// Binder Scanner, at the same address, kept its cards in a database of its own on this phone. They can come over, once: `moved` in the
// settings is 'done' then, or 'later' if you did not want to yet. Its page looks at that too, and leads here once it is done.
const oldApp = 'Binder Scanner';
async function oldCards() {
  if (testing || settings.get('moved') === 'done') return null;
  const old = await db.binder();
  return old && (old.owned.length || old.scans.length) ? old : null;
}
function offerMove(old, back = null) {
  const title = 'Bring your cards over?', kept = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const go = () => inTurn(async () => {
    show(title, null, el('p', { textContent: 'Bringing them over\u2026' }), el('progress'));
    await takeIn({ ...old, open: localStorage.getItem('set'), shapes: Object.fromEntries(old.sets.map(s => [s.code, kept('grid:' + s.code)]).filter(([, g]) => g)) }, false);
    settings.set('moved', 'done');
    // Pages that were scanned with both apps
    await together(async () => { for (const s of [...scans, ...others]) if (mixed(s) && !s.known) { const own = await ownPage(s); if (own) await align(s, own, await setOf(own.set)); } });
    drawScans(); if (everything) await loadLibrary(); drawCards();
    show('All your cards are here', null, el('p', { textContent: `You now have ${summary({ owned: [...owned.values()], scans: [...scans, ...others] })}, all in this app.` }),
      el('p', { textContent: `You can remove ${oldApp} from your phone. If the phone offers to clear its data too, say no: both apps keep their cards in the same place.` }),
      el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Make a backup', onclick: openBackup })));
  }).catch(e => show(title, back, el('p', { textContent: `${e.message} Nothing was changed, and ${oldApp} still has everything.` })));
  show(title, back, el('p', { textContent: `Your old app, ${oldApp}, has ${summary(old)} on this phone. Bring them over, and you have everything in one app.` }),
    el('p', { className: 'note', textContent: 'A page that you scanned with both apps does not count twice.' }),
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Bring them over', onclick: go }), el('button', { textContent: 'Not now', onclick: () => { settings.set('moved', 'later'); set ? dlg.close() : chooseSet(); } })));
}

// ---------- trying out a backup ----------
// The app becomes empty, as on a new phone, and the backup is loaded into it. Nothing is deleted for that: the real cards stay
// in their own database (see store.js), and the app goes back to it afterwards. Scanning is off meanwhile, because what is
// scanned into a test would be lost.
const { testing } = db, ownSetting = k => k === 'set' || k === 'backup' || k === 'folders' || k === 'decks' || k.startsWith('grid:');
function askErase() {
  const last = lastBackup(), n = last && newCards(last), make = el('button', { className: last ? '' : 'primary', textContent: 'Make a backup', onclick: () => makeBackup(make) });
  if (!last) return show('Make a backup first', openBackup, el('p', { textContent: 'Then you can erase the app and load the backup, to see if everything comes back.' }), el('div', { className: 'row' }, make));
  show('Erase, for a test?', openBackup, el('p', { textContent: 'The app will be empty, like on a new phone. Then you load your backup, and the app checks if everything came back.' }),
    el('p', { textContent: 'Your real cards are not deleted. They are set aside on this phone until the test is over.' }),
    n ? el('p', { className: 'note', textContent: `Your last backup does not have your ${n === 1 ? 'newest card' : `${n} newest cards`}. Make a new one first if you want ${n === 1 ? 'it' : 'them'} in the test.` }) : null,
    el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Erase', onclick: () => startTest().catch(() => toast('That did not work. Nothing was changed.')) }), n ? make : null));
}
async function startTest() {
  while (pagesLeft()) await new Promise(ok => setTimeout(ok, 300));
  await queue.catch(() => {}); await db.clearTest();
  const kept = Object.fromEntries(settings.keys().filter(ownSetting).map(k => [k, settings.get(k)]));
  settings.set('test', JSON.stringify({ kept })); // first, so that nothing is lost if the app is closed right here
  for (const k in kept) settings.remove(k);
  location.reload();
}
function endTest() {
  for (const k of settings.keys().filter(ownSetting)) settings.remove(k);
  for (const [k, v] of Object.entries(testing.kept)) settings.set(k, v);
  settings.remove('test');
  location.reload();
}
// Always in view during a test, so that nobody takes it for the real thing.
function drawTest() {
  if (!$('test')) $('setBtn').before(el('div', { id: 'test', className: 'test' }, el('span', {}), el('button', { onclick: openTest })));
  $('test').firstChild.textContent = owned.size ? 'Test: this is what is in your backup.' : 'Test: the app is empty.'; $('test').lastChild.textContent = owned.size ? 'Finish' : 'Go on';
}
function openTest() {
  if (owned.size) return testResult();
  show('The app is empty now', null, el('p', { textContent: 'This is how it looks on a new phone. Load your backup to see if everything comes back.' }), el('p', { className: 'note', textContent: 'Your real cards are set aside on this phone. If you stop the test, they are back at once.' }),
    el('div', { className: 'row' }, Object.assign(loadButton(openTest), { className: 'primary' }), el('button', { textContent: 'Stop the test', onclick: endTest })));
}
async function testResult() {
  show('Test my backup', null, el('p', { textContent: 'Comparing everything with your real cards\u2026' }), el('progress'));
  try {
    const was = await db.real(), { cards, pages } = await lacking(await allData(), was), put = shelf.differing(folders, shelf.clean(JSON.parse(testing.kept.folders || '[]'))), all = !cards && !pages && !put;
    show(all ? 'Your backup works' : 'It works, but it is not up to date', null, el('p', { textContent: all ? `Everything came back exactly as it was: ${summary(was)}. Every card and photo was compared with your real ones.`
      : `The backup loads, but these are not in it, or have changed since: ${[cards && many(cards, 'card'), pages && many(pages, 'page'), put && many(put, 'folder')].filter(Boolean).join(' and ')}. Make a new backup after the test.` }),
    el('p', { textContent: 'Close this to look around in your backup. Or finish the test to go on with your real cards.' }), el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Finish the test', onclick: endTest })));
  } catch (e) { show('Test my backup', null, el('p', { textContent: `The cards could not be compared. ${e.message}` }), el('div', { className: 'row' }, el('button', { className: 'primary', textContent: 'Finish the test', onclick: endTest }))); }
}

// ---------- sets ----------
async function chooseSet() {
  if (testing && !owned.size) return openTest();
  const have = (await db.all('sets')).filter(s => !s.part), box = el('div', { className: 'sets' }), search = el('input', { type: 'search', placeholder: 'Set name or code', ariaLabel: 'Search sets' });
  let sets = have.map(s => ({ code: s.code, name: s.name, count: s.cards.length, date: '' }));
  const onPhone = await haveLibrary();
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    box.replaceChildren(...(q ? [] : [el('button', { className: 'opt any', onclick: () => pickSet(anySet) }, el('span', {}, 'Any set', el('small', { textContent: `Finds out by itself which set each card is from${onPhone ? '' : '. Needs one download first'}` })))]), ...sets.filter(s => !q || s.code === q || s.name.toLowerCase().includes(q)).sort((a, b) => (b.code === q) - (a.code === q)).slice(0, 60).map(s =>
      el('button', { className: 'opt', onclick: () => pickSet(s) }, el('span', {}, s.name, el('small', { textContent: `${s.code.toUpperCase()}, ${s.count} cards${have.some(h => h.code === s.code) ? ', on this phone' : ''}` })))));
  };
  search.oninput = draw; draw();
  show('Choose a set', null, have.length ? null : el('div', { className: 'row fresh' }, el('span', { textContent: 'Cards on another phone? Load your backup here.' }), loadButton(chooseSet)), search, box);
  try { const on = new Set(have.map(h => h.code)); sets = (await listSets()).sort((a, b) => on.has(b.code) - on.has(a.code) || b.date.localeCompare(a.date)); draw(); } catch (e) { toast(have.length ? 'Offline: showing sets on this phone.' : e.message); }
}
async function pickSet(s) {
  if (s === anySet) { if (!await openLibrary()) return; dlg.close(); return inTurn(() => useSet(anySet)); }
  let full = await db.get('sets', s.code);
  if (!full || full.part) {
    const mine = full;
    const bar = el('progress', { max: 1, value: 0 });
    show(s.name, null, el('p', { textContent: 'Getting this set ready. This happens once, then it is stored on your phone.' }), bar);
    try { const { prices: usd, ...rest } = await downloadSet(s, v => { bar.value = v; }); save('prices:' + s.code, { at: Date.now(), usd }); await inTurn(async () => { full = rest; for (const c of (await db.get('sets', s.code))?.cards || []) full = addCard(full, { ...c, set: s.code }) || full; await db.put('sets', full); }); } catch (e) { toast(e.message); return chooseSet(); }
  }
  dlg.close(); await inTurn(() => useSet(full)); if (!$('cards').hidden) showEverything(false);
}
// Gets the card library onto the phone, once, and has the worker open it, which takes a moment: whoever needs it waits for `ready`.
// Returns whether it is on the phone. Several photos may ask for it at the same time, but you are asked only once.
let opening = null;
const openLibrary = () => opening ||= bringLibrary().finally(() => { opening = null; });
async function bringLibrary() {
  if (!await haveLibrary() && !await getLibrary('To recognize cards from any set, the app needs to know every Magic card. It gets a small fingerprint of each one, once. After that it also works without internet.')) return false;
  if (!ready) unpackLibrary();
  renewLibrary();
  return true;
}
function unpackLibrary() {
  ready = ask({ library: true }).catch(e => { ready = null; toast('The card library could not be opened. Close the app, open it again, and try once more.'); throw e; });
  ready.catch(() => {});
}
// New cards come out all the time, so what is new is fetched once a day, and right after an update of the app, which may be about just that. If that is
// much, because every fingerprint got better, it asks first.
const libraryIsNew = () => { settings.set('library', Date.now()); settings.set('libraryFor', VERSION); };
async function renewLibrary() {
  if (Date.now() - settings.get('library') < DAY && settings.get('libraryFor') === VERSION || navigator.onLine === false) return;
  try {
    const size = await librarySize(), much = size > 3e6;
    if (much && dlg.open) return;
    libraryIsNew();
    if (!size || much && !await getLibrary('There is a better card library, which recognizes more cards. The one on your phone keeps working until this one is here.', size)) return;
    if (!much) await fetchLibrary();
    unpackLibrary();
  } catch { /* tomorrow */ }
}
async function getLibrary(why, size) {
  size ??= await librarySize().catch(() => null);
  const bar = el('progress', { max: 1, value: 0 }), stop = new AbortController();
  if (!await new Promise(ok => {
    const go = el('button', { className: 'primary', textContent: size ? `Download ${Math.round(size / 1e6)} MB` : 'Download', onclick: () => { dlg.onclose = null; ok(true); } });
    show('Get the card library', null, el('p', { textContent: why }), el('p', { className: 'note', textContent: 'Best done on Wi-Fi. It takes about a minute.' }), el('div', { className: 'row' }, go));
    dlg.onclose = () => { dlg.onclose = null; ok(false); };
  })) return false;
  show('Get the card library', null, el('p', { textContent: 'Downloading. You can leave this open.' }), bar);
  dlg.onclose = () => stop.abort();
  try { await fetchLibrary(v => { bar.value = v; }, stop.signal); libraryIsNew(); } catch (e) { toast(stop.signal.aborted ? 'Stopped. What was downloaded is kept for next time.' : e.message); return false; } finally { dlg.onclose = null; if (dlg.open) dlg.close(); }
  return true;
}
async function useSet(full) {
  const any = full === anySet;
  set = full; settings.set('set', full.code); prices = readPrices('prices:' + full.code); lowest = readPrices('lowest:' + full.code);
  if (!any) worker.postMessage({ code: full.code, entries: full.entries });
  await reload();
  const shape = read('grid:' + full.code)?.join(); $('setBtn').textContent = full.name; $('pick').disabled = !!testing;
  layout = LAYOUTS.find(g => g.join() === shape) || LAYOUTS[0]; useLayout(auto ? AUTO : layout);
  $('scope').children[1].hidden = any; if (any) await showEverything(true, shelfOpen);
  drawScans(); drawCards(); refreshPrices(); if (!any) pointBoxes(full.name);
  const waiting = new Set(tray.flatMap(s => s.slots.map(x => x.card)));
  priceGuests([...guests.values()].filter(c => owned.has(c.id) || waiting.has(c.id))).then(drawScans);
  // With the library on the phone, cards of other sets are found on this set's pages too.
  if (!testing && (any || await haveLibrary())) openLibrary();
}

// Closing the camera shows what it brought. The auto scanner needs the card library, so it asks for that first.
let shots = 0;
async function openCamera() {
  if (testing || cameraOn()) return;
  if (auto && !await openLibrary()) return;
  if (auto && !set) await inTurn(() => useSet(anySet));
  shots = 0; delete $('camStop').dataset.n;
  await startCamera(() => { stopTable(); tricks.clear(); invite(); if (shots) scrollTo({ top: ['last', 'tray', 'scans'].map($).find(e => !e.hidden).getBoundingClientRect().top + scrollY - document.querySelector('header').offsetHeight - 8, behavior: 'smooth' }); });
  if (cameraOn() && auto) watchTable();
}
$('camStart').onclick = openCamera;
// The phone's own share menu, with the address of this app. Where there is none, the address is copied.
if ($('share')) $('share').onclick = async () => {
  const url = new URL('.', location).href, send = { title: document.title, text: 'Scan your Magic cards, build decks, count life and find the best prices.', url };
  try { if (navigator.canShare?.(send)) return await navigator.share(send); await navigator.clipboard.writeText(url); toast('The link is copied. Paste it into a message.'); } catch (e) { if (e.name !== 'AbortError') show('Share this app', null, el('p', { textContent: 'Send this address to your friend:' }), el('p', {}, el('b', { textContent: url }))); }
};
// Where the browser can put the app on the home screen, a button offers it.
addEventListener('beforeinstallprompt', e => { e.preventDefault(); $('install').hidden = false; $('install').lastChild.onclick = () => { $('install').hidden = true; e.prompt(); }; });
addEventListener('appinstalled', () => { $('install').hidden = true; });
if ($('boxes')) { // Missing for a few minutes after an update, if the phone still holds the old page.
  let typing;
  $('boxFind').oninput = () => { clearTimeout(typing); typing = setTimeout(() => boxKind === 'cards' ? findSingle() : boxes ? drawBoxes() : openBoxes(), 400); };
  $('boxRefresh').onclick = () => openBoxes(true); showPlace(); if ($('placeEdit')) $('placeEdit').onclick = choosePlace;
  $('boxKind').onclick = e => { if (e.target.dataset.k) { showKind(e.target.dataset.k); openBoxes(); } };
  // A tap that lands just after new prices came in was meant for what was there before.
  $('boxList').addEventListener('click', e => { if (boxKind !== 'cards' && Date.now() - moved < 500) { e.preventDefault(); e.stopPropagation(); } }, true);
  const back = () => { if (!document.hidden && !$('boxes').hidden) openBoxes(); };
  document.addEventListener('visibilitychange', back); addEventListener('online', back);
}
// "Auto" starts at once: the camera comes on, and cards are captured as soon as they are in view.
$('layout').onclick = e => {
  const { g } = e.target.dataset, shape = LAYOUTS.find(l => l.join() === g);
  if (g === AUTO) { save('auto', 1); useLayout(AUTO); cameraOn() ? watchTable() : openCamera(); }
  else if (shape) { settings.remove('auto'); stopTable(); useLayout(shape); if (set) save('grid:' + set.code, shape); }
};
keepZoom({ get: settings.get, set: save }); useLayout(auto ? AUTO : layout);
function drawCollect() {
  const f = filingInto(), d = deckInto(), of = d && FORMATS[d.format].size, note = $('toDeck').lastElementChild;
  $('toDeck').ariaChecked = String(!!d); note.hidden = !d; note.textContent = d ? `${d.name}, ${deckSize(d)}${of ? `/${of}` : ''}` : '';
  $('collect').ariaChecked = String(collect); $('toFolder').ariaChecked = String(!!f); $('toFolder').lastElementChild.textContent = f?.name || ''; $('toFolder').lastElementChild.hidden = !f;
}
const collecting = on => { collect = on; save('collect', on ? 1 : 0); }, fileInto = id => { filing = id; id ? settings.set('toFolder', id) : settings.remove('toFolder'); };
$('collect').onclick = () => { collecting(!collect); if (!collect && deckInto()?.from === 'mine') buildInto(null); drawCollect(); toast(collect ? 'On: what you scan goes straight into My Collection.' : filingInto() ? `Off: what you scan goes only into ${filingInto().name}.` : 'Off: what you scan is only shown, until you add it.'); };
const buildInto = id => { building = id; id ? settings.set('toDeck', id) : settings.remove('toDeck'); };
// Which deck scans go into. One of cards you own needs them in the collection too; one in free form does not.
$('toDeck').onclick = () => {
  if (deckInto()) { buildInto(null); drawCollect(); return toast('Off: what you scan goes into no deck.'); }
  const choose = d => { if (d.from === 'mine') collecting(true); buildInto(d.id); drawCollect(); dlg.close(); toast(`On: what you scan goes into ${d.name}${d.from === 'mine' ? ' and My Collection' : ''}.${identity(d) == null ? '' : ' Only cards in the colors of your commander.'}`); }, list = [...builder.all()].sort((a, b) => b.at - a.at);
  show('Which deck?', null, el('p', { className: 'note', textContent: list.length ? 'What you scan goes in there. With a commander, only cards in its colors do.' : 'You have no decks yet. Make one in the Deck Builder first.' }),
    el('div', { className: 'opts' }, ...list.map(d => { const face = d.cards.find(c => d.lead.includes(c.id)), of = FORMATS[d.format].size; return el('button', { className: 'opt', onclick: () => choose(d) }, face?.img ? el('img', { src: face.img, alt: '' }) : null, el('span', {}, d.name, el('small', { textContent: `${FORMATS[d.format].name}, ${of ? `${deckSize(d)} of ${of}` : many(deckSize(d), 'card')}${d.format === 'commander' ? face ? `, ${front(face)}` : ', no commander yet, so every color goes in' : ''}` }))); })),
    el('div', { className: 'row' }, el('button', { className: list.length ? '' : 'primary', textContent: 'Open the Deck Builder', onclick: () => { dlg.close(); if (cameraOn()) $('camStop').click(); goIn('decks'); } })));
};
// Which folder scans go into, whether they go into the collection or not
$('toFolder').onclick = () => {
  if (filingInto()) { fileInto(null); drawCollect(); return toast('Off: what you scan goes into no folder.'); }
  const name = el('input', { placeholder: folders.length ? 'Or a new folder' : 'Name, for example To trade', maxLength: 40, ariaLabel: 'Name of a new folder', enterKeyHint: 'done' });
  const choose = f => { fileInto(f.id); drawCollect(); dlg.close(); toast(`On: what you scan goes into ${f.name}${collect ? ' and My Collection' : ', and not into My Collection'}.`); };
  show('Which folder?', null, el('p', { className: 'note', textContent: `${folders.length ? '' : 'You have no folders yet. Make one here. '}What you scan goes in there.${collect ? ' It goes into My Collection too, because "To Collection" is on.' : ' If you want it in My Collection too, switch on "To Collection".'}` }),
    el('div', { className: 'opts' }, ...folders.map(f => el('button', { className: 'opt', onclick: () => choose(f) }, el('span', {}, f.name, el('small', { textContent: many(f.cards.length, 'card') }))))),
    el('form', { className: 'row', onsubmit: e => { e.preventDefault(); const { list, folder: f } = shelf.make(folders, name.value); if (!f) name.focus(); else if (keepFolders(list)) choose(f); } }, name, el('button', { className: folders.length ? '' : 'primary', textContent: 'Create' })));
};
$('trayAdd').onclick = () => addPages(onlyShown()); $('trayClear').onclick = askClear;
signal.start(toast, settings, valueIn); tricks.start(toast, settings);
$('shoot').onclick = () => { const photo = grab(SHARP); if (photo) signal.photo(take(photo, photo.width, photo.height).read); };
$('pick').onclick = () => $('file').click();
$('file').onchange = async () => {
  const grid = layout, into = goal(), files = [...$('file').files], reads = [];
  coming += files.length; showBusy();
  for (const f of files) { try { const b = await createImageBitmap(f); coming--; if (auto) { const r = takeTable(b, into); reads.push(r); await r; b.close(); continue; } const t = take(b, b.width, b.height, grid, into); reads.push(t.read); await t.photo; b.close(); } catch { coming--; showBusy(); reads.push(null); toast(`Could not open ${f.name}.`); } }
  $('file').value = ''; signal.batch(reads);
};
$('setBtn').onclick = chooseSet; $('csv').onclick = exportCsv; if ($('xlsx')) $('xlsx').onclick = exportExcel; if ($('page')) $('page').onclick = openPage; if ($('backup')) $('backup').onclick = openBackup; $('reprice').onclick = async () => { if (!set) return; await refreshPrices(true); if (everything) await refreshOthers(true); if (set === anySet) toast('Prices updated.'); };
$('scope').onclick = e => { const { s } = e.target.dataset; if (!s) return; folder = null; room = 300; if (s === 'folders' || shelfOpen) $('find').value = ''; showEverything(s !== 'one', s === 'folders'); };
$('pickEnd').onclick = pickNone;
// Selects all cards of the list, for example all that a search found, or if they are, none of them.
$('pickAll').onclick = () => { const mine = shelfOpen ? shown : shown.filter(total), all = mine.every(c => picked.has(c.id)); for (const c of mine) all ? picked.delete(c.id) : picked.set(c.id, c); drawPicks(); drawCards(); };
$('pickInto').onclick = () => toFolder([...picked.values()], null, pickNone);
const openFolder = () => shelfOpen && folders.find(f => f.id === folder) || null;
$('pickOut').onclick = () => { const f = openFolder(); if (f) outOf(f, [...picked.keys()]); };
$('pickGone').onclick = () => removeCards([...picked.values()], null, openFolder()); 
// Names are looked up letter by letter. A search in Scryfall's way waits for a short pause, so that half-typed words do not count.
let pause;
$('find').oninput = () => { clearTimeout(pause); room = 300; if (isSearch($('find').value)) pause = setTimeout(drawCards, 350); else drawCards(); };
$('find').onfocus = () => { if ($('findKeys')) $('findKeys').hidden = false; const cards = everything ? library?.sets.flatMap(s => s.cards.filter(total)) : set?.cards; if (cards?.length) prepare(cards); };
if ($('findKeys')) {
  $('findHelp').onclick = searchHelp;
  // The keys go with the keyboard, but not at once: everything below moves up then, and a tap on a card would miss it.
  $('find').onblur = () => setTimeout(() => { if (document.activeElement !== $('find') && !$('find').value) $('findKeys').hidden = true; }, 400);
  $('findKeys').onpointerdown = e => e.preventDefault(); // the keyboard stays
  $('findKeys').onclick = e => {
    const f = $('find'), k = e.target.dataset.k; if (!k) return;
    let at = f.selectionEnd ?? f.value.length; if (f.value[at] === '"' && (f.value.slice(0, at).match(/"/g) || []).length % 2) at++; // after the quotes it was in
    const word = `${/(^|[\s(-])$/.test(f.value.slice(0, at)) ? '' : ' '}${k}${k === 'or' ? ' ' : ''}`; f.setRangeText(word, at, at, 'end'); if (k.endsWith('""')) f.setSelectionRange(at + word.length - 1, at + word.length - 1);
    f.focus(); f.oninput();
  };
}
let visited = false; // My Collection opens with all your cards
document.querySelectorAll('nav button').forEach(b => b.onclick = () => {
  document.querySelectorAll('nav button').forEach(o => o.classList.toggle('on', o === b));
  for (const t of ['scan', 'cards']) $(t).hidden = b.dataset.tab !== t;
  drawPicks();
  if (b.dataset.tab === 'cards' && !visited) { visited = true; return showEverything(true); }
  everything ? showEverything(true, shelfOpen) : drawCards();
});
$('filter').onclick = e => { if (!e.target.dataset.f) return; filter = e.target.dataset.f; for (const b of $('filter').children) b.classList.toggle('on', b === e.target); drawCards(); };

// ---------- the menu ----------
// The app opens with it. Its buttons lead to the tools, of which everything about scanning is the first. `goIn` leads into one. Going in is a step in the history, so that the phone's Back leads to the menu
// again. Loading the page anew, as an update does, stays where you were.
const INSIDE = 'mega:inside', memory = (() => { try { return sessionStorage; } catch { return null; } })(), atMenu = () => document.body.classList.contains('atMenu');
let enter, part = 'scan'; const entered = new Promise(ok => { enter = ok; }); // questions like "Choose a set" wait for it
// where: 'scan', the scanner with your collection, 'shops', Shop Search, or 'decks', the Deck Builder.
function goIn(where, step = true) {
  part = where; document.body.classList.remove('atMenu'); for (const [k, c] of [['shops', 'inShops'], ['decks', 'inDecks']]) document.body.classList.toggle(c, where === k); $('menu').hidden = true; memory?.setItem(INSIDE, where); if (step) history.pushState({ inside: where, depth: 1 }, ''); scrollTo(0, 0); $('decks').hidden = where !== 'decks'; $('boxes').hidden = where !== 'shops';
  if (where !== 'scan') { $('scan').hidden = $('cards').hidden = true; drawPicks(); where === 'shops' ? openBoxes() : builder.open(); } else { document.querySelector('nav .on').click(); enter(); }
}
function goOut() { if (cameraOn()) $('camStop').click(); if (dlg.open) dlg.close(); document.body.classList.add('atMenu'); document.body.classList.remove('inShops', 'inDecks'); $('menu').hidden = false; memory?.removeItem(INSIDE); scrollTo(0, 0); }
$('toScan').onclick = () => goIn('scan'); $('toShops').onclick = () => goIn('shops'); $('toDecks').onclick = () => goIn('decks'); $('toLife').onclick = life.open;
$('home').onclick = () => history.state?.inside ? history.go(-(history.state.depth || 1)) : goOut();
addEventListener('popstate', () => { const to = history.state?.inside, now = to || history.state?.dialog; if (!now && !atMenu()) goOut(); else if (to && (atMenu() || to !== part)) goIn(to, false); else if (to === 'decks') builder.show(); });
life.start();
// Your own photo of a card, from its place (see placesIn), as an address for a picture, or null. Those of one page are cut out together, one page at a time, and only once.
const cutouts = new Map(), toCut = new Map(); let cutting = null;
const photoOf = ({ s, i }) => {
  const key = [s.id, i, s.slots[i].shot?.size, s.photo?.size].join(); if (!cutouts.has(key)) cutouts.set(key, new Promise(ok => { toCut.set(s, [...toCut.get(s) || [], [i, ok]]); }));
  cutting ||= (async () => {
    await new Promise(ok => setTimeout(ok, 30));
    while (toCut.size) {
      const [page, l] = [...toCut][0]; toCut.delete(page);
      try { const cut = await crops(page, l.map(([at]) => at)); for (const [at, ok] of l) ok(await new Promise(got => cut(at, 300).toBlob(b => got(b && URL.createObjectURL(b)), 'image/jpeg', .85))); cut.done(); } catch { for (const [, ok] of l) ok(null); }
    }
    cutting = null;
  })();
  return cutouts.get(key);
};
// What the Deck Builder needs of the rest: your cards and their prices, and the window
builder.start({ mine: async () => { await loadLibrary(); return library.sets.flatMap(s => s.cards.filter(total).map(card => { const place = library.places.get(card.id); return { card, n: total(card), place: place?.s ? place : null }; })); }, usd: c => mineOf(c).usd ?? cheapest(usdOf(c)), own: mineOf, rate: () => rate, freshRate, cad, money, prices: fetchCardPrices, show, close: () => dlg.close(), toast, changed: drawCollect, photo: photoOf }); drawCollect();
if (memory?.getItem(INSIDE) && !life.isOpen()) goIn(['shops', 'decks'].find(k => k === memory.getItem(INSIDE)) || 'scan', !history.state?.inside && !history.state?.dialog);

(async () => {
  owned = new Map((await db.all('owned')).map(o => [o.id, o]));
  if (testing) drawTest();
  navigator.storage?.persist?.();
  keepFresh(() => !life.isOpen() && !dlg.open && !picked.size && (atMenu() || !$('scan').hidden) && !cameraOn() && !pagesLeft() && !testing && !$('find').value && document.activeElement?.tagName !== 'INPUT').catch(() => {});
  const last = settings.get('set') === ANY ? anySet : settings.get('set') && await db.get('sets', settings.get('set'));
  const old = settings.get('moved') ? null : await oldCards().catch(() => null); // that question comes first, and leads on to the sets
  const open = last && !last.part; if (open) await useSet(last); await entered;
  if (!open && !old) chooseSet();
  if (set && !testing) checkEmptyPockets();
  if (old) offerMove(old);
  // So that a search in the rules text is quick, and works without internet later
  if (!testing) setTimeout(() => { if (navigator.onLine !== false && owned.size) prepare([...owned.keys()].map(id => ({ id }))); }, 2e4);
})();
