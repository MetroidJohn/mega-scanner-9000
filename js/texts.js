// The texts of your cards, for the search: of each card what factsOf in facts.js keeps. Scryfall is asked for a card once, and then it stays
// on the phone, so that a search also works without internet. All of it can be fetched again at any time, so it is in no backup, and it has
// a database of its own: if anything goes wrong there, your cards and the rest of the app do not notice.
import { factsOf, FACTS } from './facts.js';
import { myTurn, shutOut } from './pace.js';
const BATCH = 75, DAY = 864e5, wait = ms => new Promise(ok => setTimeout(ok, ms));
// Is it done within so many seconds? They are counted one by one, so that they are not all used up when the phone was locked in between.
const within = async (p, seconds) => { const all = p.then(() => true); let done; while (!done && seconds-- > 0) done = await Promise.race([all, wait(1e3)]); return !!done; };

// What Scryfall said about each card: { id, got, v, f }. `got` is when, `v` the FACTS of that time. Without `f`, it does not know the card.
const known = new Map(), unsaved = new Map(); // by id. `unsaved` is what is still to be written
const fresh = e => e.v === FACTS && Math.abs(Date.now() - e.got) < (e.f ? 30 : 7) * DAY; // abs, as the phone's clock can have been wrong

let db = null, loading = null;
const open = () => db ??= new Promise((ok, no) => {
  const r = indexedDB.open('card-facts', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('cards', { keyPath: 'id' });
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); db = null; }; ok(r.result); }; r.onerror = () => no(r.error);
});
async function run(mode, fn) {
  try {
    const t = (await open()).transaction('cards', mode), q = fn(t.objectStore('cards'));
    await new Promise((ok, no) => { t.oncomplete = ok; t.onabort = () => no(t.error); });
    return q?.result;
  } catch (e) { db = null; throw e; } // the connection can get lost, above all on iPhones: the next try opens a new one
}
const load = () => loading ??= run('readonly', s => s.getAll()).then(l => { for (const e of l) if (!known.has(e.id)) known.set(e.id, e); }, () => { loading = null; });
// If the phone is out of storage, or a private window has no database, the search works from memory, and the next call tries again.
async function save() {
  while (unsaved.size) {
    const some = [...unsaved.values()].slice(0, BATCH);
    try { await run('readwrite', s => { for (const e of some) s.put(e); }); } catch { return; }
    for (const e of some) unsaved.delete(e.id);
  }
}

// A kind of card that factsOf cannot read yet must not cost the others in the same answer: it counts as unknown.
const read = c => { try { return c && factsOf(c); } catch { return undefined; } };
function keep(ids, { data, not_found }) {
  const cards = new Map(data.map(c => [c.id, c])), none = new Set(not_found.map(c => c.id)), got = Date.now();
  for (const id of ids) if (cards.has(id) || none.has(id)) {
    const e = { id, got, v: FACTS, f: read(cards.get(id)) ?? known.get(id)?.f }; // what has gone from Scryfall keeps the text it had
    known.set(id, e); unsaved.set(id, JSON.parse(JSON.stringify(e))); // a copy, because the app adds things of its own to a record
  }
}

// Scryfall answers for 75 cards at a time and allows two such requests per second. Whoever asks more often is shut out for 30 seconds, and
// for good if it happens a lot. So there is only ever one request under way, and all who wait for cards wait for the same one.
const GAP = 550, SHUT = 31e3, TRIES = 3, UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/; // one id that is no UUID, and Scryfall refuses all 75
const wanted = new Set(), old = new Set(); // ids that a search waits for, and ids that only need to be renewed
let turn = null, ready = 0, shut = 0, fails = 0, spare = 5; // `spare`: requests left for renewing, until the app is started again
async function post(ids, signal) {
  const r = await fetch('https://api.scryfall.com/cards/collection', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifiers: ids.map(id => ({ id })) }), signal });
  if (r.status === 429) { shut = performance.now() + SHUT; shutOut(); }
  if (!r.ok) throw new Error(`Scryfall answered ${r.status}`);
  return r.json();
}
async function ask() {
  await wait(ready - performance.now()); if (navigator.onLine !== false) await myTurn();
  const from = wanted.size ? wanted : old, ids = [...from].slice(0, BATCH), stop = new AbortController(), began = performance.now();
  let pause = 100, off = false;
  if (from === old) spare--;
  try {
    const answer = post(ids, stop.signal);
    if (!await within(answer, 20)) stop.abort();
    keep(ids, await answer);
    for (const id of ids) from.delete(id);
    fails = 0;
  } catch {
    // Another try after a short pause often helps, but not if the phone is offline or Scryfall has shut it out.
    off = navigator.onLine === false; fails = off || performance.now() < shut ? TRIES : fails + 1;
    if (fails >= TRIES) { wanted.clear(); old.clear(); }
    else { pause = 500 * fails; for (const id of ids) { from.delete(id); from.add(id); } } // to the end of the line, in case Scryfall stumbles over one of these
  }
  ready = off ? 0 : Math.max(began + GAP, performance.now() + pause);
  await save();
}
const next = () => turn ??= ask().finally(() => { turn = null; });
// What no search waits for goes on in the background, above all the renewing.
async function carryOn() { while (wanted.size || (old.size && spare > 0)) await next(); }

// Gives { facts, lacking }: a Map of the cards' ids and records, and how many are not to be had. What is not on the phone yet is fetched, and
// only then progress(done, all) is called. It never fails: a search works with what is there, and the next one tries again to get the rest.
export async function gather(ids, { progress = () => {} } = {}) {
  ids = [...new Set(ids)];
  await load(); save();
  const mine = [], stale = [], line = [...wanted];
  if (performance.now() >= shut) for (const id of ids) { // while it is shut out, a search takes what is there
    const e = known.get(id);
    if (e ? fresh(e) : !UUID.test(id)) continue;
    if (!e?.f) mine.push(id); else if (spare > 0) stale.push(e);
  }
  for (const e of stale.sort((a, b) => a.got - b.got)) old.add(e.id); // the oldest first, so that every card gets its turn
  // A search in one set does not stand in line behind the whole collection, whichever of them came first.
  wanted.clear(); for (const id of mine.length < line.length ? [...mine, ...line] : [...line, ...mine]) wanted.add(id);
  while (mine.length) {
    progress(ids.filter(id => known.has(id)).length, ids.length);
    if (!mine.some(id => wanted.has(id))) break;
    // A search waits 10 seconds for an answer, and only 2 if there was none the last time. What comes later is there for the next search.
    if (!await within(next(), fails >= TRIES ? 2 : 10)) { fails = TRIES; break; }
  }
  carryOn();
  const facts = new Map();
  for (const id of ids) { const f = known.get(id)?.f; if (f) facts.set(id, f); }
  return { facts, lacking: ids.length - facts.size };
}
