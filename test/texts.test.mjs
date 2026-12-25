// node --test texts.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const JS = fs.existsSync(new URL('texts.js', import.meta.url)) ? './' : '../js/', { factsOf } = await import(JS + 'facts.js');

// Time stands still while anything is being done and then jumps to the next alarm, so that hours pass at once.
let clock = 0, alarms = [], date = Date.UTC(2026, 11, 25), number = 0;
performance.now = () => clock; Date.now = () => date + clock;
globalThis.setTimeout = (f, ms = 0) => { const a = { at: clock + Math.max(0, ms), n: number++, f }; alarms.push(a); return a; };
globalThis.clearTimeout = a => { alarms = alarms.filter(x => x !== a); };
const calm = () => new Promise(ok => setImmediate(ok)), wait = ms => new Promise(ok => setTimeout(ok, ms));
async function pass(p) {
  let done = false; const end = Promise.resolve(p).finally(() => { done = true; }); end.catch(() => {});
  for (await calm(); !done; await calm()) { const a = alarms.sort((x, y) => x.at - y.at || x.n - y.n).shift(); assert.ok(a, 'waits for ever'); clock = Math.max(clock, a.at); a.f(); }
  return end;
}
// How long something takes, in seconds.
const timed = async p => { const t = clock, v = await pass(p); return [(clock - t) / 1000, v]; };

// As much of IndexedDB as is needed. The disk outlives a restart of the app. `room` false: every change is refused. `none`: there is no database.
let disk = new Map(), room = true, none = false;
const copy = v => structuredClone(v), db = { close() {}, transaction: () => { const puts = [], t = {}; queueMicrotask(() => { if (puts.length && !room) { t.error = new DOMException('full', 'QuotaExceededError'); return t.onabort(); } for (const v of puts) disk.set(v.id, v); t.oncomplete(); });
  return Object.assign(t, { objectStore: () => ({ getAll: () => ({ result: [...disk.values()].map(copy) }), put: v => { puts.push(copy(v)); } }) }); } };
globalThis.indexedDB = { open() { const r = { result: db }; queueMicrotask(() => none ? r.onerror() : r.onsuccess()); return r; } };

// Scryfall: knows all ids below 9000 and takes 0.2 s. `how(n, ids)` says how the nth request goes. All requests are noted, and never two at once.
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, ids = (from, to) => Array.from({ length: to - from }, (_, i) => id(from + i)), nr = i => +i.slice(-12);
const card = i => ({ id: i, name: `Card ${nr(i)}`, oracle_text: `Draw ${edition} cards.`, type_line: 'Sorcery', legalities: { modern: 'legal' }, ...nr(i) === 8666 && { card_faces: 7 } });
let requests = [], how = () => 'ok', edition = 1, busy = 0;
globalThis.fetch = async (url, { method, body, signal }) => {
  assert.equal(url, 'https://api.scryfall.com/cards/collection'); assert.equal(method, 'POST'); assert.equal(busy++, 0, 'two requests at once');
  try {
    const want = JSON.parse(body).identifiers.map(i => i.id), q = { began: clock, ids: want }, way = how(requests.push(q) - 1, want.map(nr));
    assert.ok(want.length && want.length <= 75, `${want.length} cards in a request`);
    if (way === 'gone') { throw new TypeError('Failed to fetch'); }
    await Promise.race([way === 'silent' ? new Promise(() => {}) : wait(way > 1000 ? way - 1000 : 200), new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)))]);
    q.ended = clock;
    if (way >= 400 && way < 1000) return { ok: false, status: way, json: async () => ({ object: 'error' }) };
    return { ok: true, status: 200, json: async () => { if (way === 'cut') throw new TypeError('network error'); return { data: want.filter(i => nr(i) < 9000).map(card), not_found: want.filter(i => nr(i) >= 9000 && nr(i) !== 9999).map(i => ({ id: i })) }; } };
  } finally { busy--; }
};
let online = true; Object.defineProperty(globalThis, 'navigator', { value: { get onLine() { return online; } }, configurable: true });

// The app, started (again): it only remembers what is on the disk.
let copies = 0;
const still = async () => { while (alarms.length) await pass(wait(6e4)); }; // what the app did before has come to its end
async function start() { await still(); requests = []; return (await import(`${JS}texts.js?${copies++}`)).gather; }
async function empty() { await still(); disk = new Map(); room = true; none = false; online = true; how = () => 'ok'; edition = 1; return start(); }
const later = s => pass(wait(s * 1000)), asked = () => requests.flatMap(q => q.ids.map(nr));

test('the first time everything is fetched, and after that nothing', async () => {
  let gather = await empty(); const seen = []; how = n => n ? 'ok' : 3000; // the first answer takes 2 s
  const { facts, lacking } = await pass(gather([...ids(0, 200), id(3)], { progress: (...p) => seen.push(p.join('/')) }));
  assert.equal(lacking, 0); assert.deepEqual([...facts.keys()], ids(0, 200)); assert.deepEqual(facts.get(id(7)), factsOf(card(id(7))));
  assert.deepEqual(seen, ['0/200', '75/200', '150/200', '200/200']);
  assert.deepEqual(requests.map(q => q.ids.length), [75, 75, 50]);
  for (const [i, q] of requests.entries()) if (i) { assert.ok(q.began - requests[i - 1].began >= 500, 'more than two requests per second'); assert.ok(q.began - requests[i - 1].ended >= 100, 'no pause'); }
  const [s, again] = await timed(gather(ids(0, 200), { progress: () => assert.fail('nothing to fetch') }));
  assert.equal(s, 0); assert.equal(again.facts.get(id(7)), facts.get(id(7)), 'the same record'); assert.equal(requests.length, 3);
  gather = await start(); online = false; how = () => 'gone';
  const [t, there] = await timed(gather(ids(0, 200)));
  assert.equal(t, 0); assert.deepEqual([there.facts, there.lacking], [facts, 0]); assert.equal(requests.length, 0);
});

test('what has arrived is kept when the app is closed in between', async () => {
  let gather = await empty(); gather(ids(0, 300)); await later(1);
  assert.equal(disk.size, 150);
  requests = []; how = () => 'gone'; online = false; gather = (await import(`${JS}texts.js?${copies++}`)).gather;
  const r = await pass(gather(ids(0, 300))); assert.deepEqual([r.facts.size, r.lacking], [150, 150]);
});

test('two calls at once ask for a card only once, and none waits longer than it has to', async () => {
  const gather = await empty(), a = gather(ids(0, 300)), b = timed(gather(ids(250, 300))), c = gather(ids(100, 500));
  const [s, few] = await b; assert.equal(few.lacking, 0); assert.equal(s, .2);
  assert.deepEqual((await pass(Promise.all([a, c]))).map(r => [r.facts.size, r.lacking]), [[300, 0], [400, 0]]);
  assert.deepEqual(asked().sort((x, y) => x - y), Array.from({ length: 500 }, (_, i) => i)); assert.equal(requests.length, 7);
});

test('a small search does not stand in line behind a big one, whichever came first', async () => {
  let gather = await empty(), big = gather(ids(0, 1000)); await later(.1);
  let [s, r] = await timed(gather(ids(900, 950))); assert.equal(r.lacking, 0); assert.ok(s < 1, `${s} s`);
  assert.equal((await pass(big)).lacking, 0); assert.deepEqual([requests.length, new Set(asked()).size], [14, 1000]);
  gather = await empty(); const small = timed(gather(ids(900, 1100))); await later(.3); big = gather(ids(0, 1000));
  [s, r] = await small; assert.equal(r.lacking, 0); assert.ok(s < 1.5, `${s} s`); assert.equal((await pass(big)).lacking, 0); assert.equal(new Set(asked()).size, asked().length);
});

test('half of the requests fail', async () => {
  for (const way of [500, 'gone', 'cut', 400]) {
    const gather = await empty(); how = n => n % 2 ? 'ok' : way;
    const { facts, lacking } = await pass(gather(ids(0, 500))); assert.deepEqual([facts.size, lacking], [500, 0], String(way)); assert.equal(requests.length, 14);
  }
});

test('when nothing works any more, the search goes on with what is there, and the next one tries again', async () => {
  for (const way of [500, 'gone', 'cut']) {
    const gather = await empty(); how = n => n < 2 ? 'ok' : way;
    const [s, r] = await timed(gather(ids(0, 300))); assert.deepEqual([r.facts.size, r.lacking], [150, 150]); assert.equal(requests.length, 5, 'three tries'); assert.ok(s < 4, `${s} s`);
    if (way === 500) assert.deepEqual([3, 4].map(i => requests[i].began - requests[i - 1].ended), [500, 1000], 'a longer pause after each failure');
    const [t] = await timed(gather(ids(0, 300))); assert.equal(requests.length, 6, 'one more try'); assert.ok(t < 1, `${t} s`);
    how = () => 'ok'; assert.equal((await pass(gather(ids(0, 300)))).lacking, 0); assert.equal(requests.length, 8);
  }
});

test('cards that Scryfall stumbles over do not hold up the others', async () => {
  const gather = await empty(); how = (n, want) => want.includes(10) ? 500 : 'ok';
  const { facts, lacking } = await pass(gather(ids(0, 300))); assert.deepEqual([facts.size, lacking, facts.has(id(10))], [225, 75, false]);
});

test('without internet nobody waits', async () => {
  let gather = await empty(); await pass(gather(ids(0, 75)));
  gather = await start(); online = false; how = () => 'gone';
  for (let i = 1; i < 4; i++) { const [s, r] = await timed(gather(ids(0, 100))); assert.equal(s, 0); assert.deepEqual([r.facts.size, r.lacking], [75, 25]); assert.equal(requests.length, i); }
  online = true; how = () => 'ok'; assert.equal((await pass(gather(ids(0, 100)))).lacking, 0);
});

test('after "too many requests" there is silence for half a minute', async () => {
  const gather = await empty(); how = n => n === 1 ? 429 : 'ok';
  assert.equal((await pass(gather(ids(0, 300)))).lacking, 225); assert.equal(requests.length, 2);
  await later(20); const [s, r] = await timed(gather(ids(0, 300))); assert.deepEqual([s, r.lacking, requests.length], [0, 225, 2]);
  await later(12); assert.equal((await pass(gather(ids(0, 300)))).lacking, 0); assert.equal(requests.length, 5);
});

test('a connection that says nothing', async () => {
  const gather = await empty(); how = n => n ? 'silent' : 'ok'; await pass(gather(ids(0, 75)));
  const [s, r] = await timed(gather(ids(0, 100))); assert.deepEqual([r.facts.size, r.lacking], [75, 25]); assert.ok(s <= 11, `${s} s`);
  for (let i = 0; i < 3; i++) assert.ok((await timed(gather(ids(0, 100))))[0] <= 2);
  how = () => 'ok'; await later(30); assert.equal((await pass(gather(ids(0, 100)))).lacking, 0);
});

test('a slow answer is there for the next search, and the rest follows in the background', async () => {
  const gather = await empty(); how = n => n ? 'ok' : 1000 + 14e3;
  assert.equal((await pass(gather(ids(0, 200)))).lacking, 200);
  await later(8); const [s, r] = await timed(gather(ids(0, 200))); assert.deepEqual([s, r.lacking, requests.length], [0, 0, 3]);
});

test('what Scryfall does not know is asked for again after a week', async () => {
  let gather = await empty(); const all = [...ids(0, 10), id(9001), id(9002), 'no-id', undefined, id(9999)];
  assert.equal((await pass(gather(all))).lacking, 5); assert.deepEqual(asked(), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9001, 9002, 9999]);
  assert.equal((await pass(gather(all))).lacking, 5); assert.deepEqual(requests[1].ids.map(nr), [9999], 'it was in neither list'); assert.equal(requests.length, 2);
  gather = await start(); date += 6 * 864e5; assert.equal((await pass(gather(all.slice(0, 12)))).lacking, 2); assert.equal(requests.length, 0);
  date += 864e5; assert.equal((await pass(gather(all.slice(0, 12)))).lacking, 2); assert.deepEqual(asked(), [9001, 9002]);
});

test('old records are used at once and renewed afterwards, a few at a time, the oldest first', async () => {
  let gather = await empty(); await pass(gather(ids(500, 1000))); date += 864e5; await pass(gather(ids(0, 1000)));
  gather = await start(); date += 40 * 864e5; edition = 2;
  const text = r => [...r.facts.values()].filter(f => f.faces[0].text === 'Draw 2 cards.').length;
  const [s, r] = await timed(gather(ids(0, 1000))); assert.deepEqual([s, r.lacking, text(r)], [0, 0, 0]);
  await later(20); assert.deepEqual([requests.length, text(await pass(gather(ids(0, 1000))))], [5, 375]); assert.deepEqual(asked(), ids(500, 875).map(nr));
  await later(20); assert.equal(requests.length, 5, 'no more until the next start');
  for (const more of [375, 250]) { gather = await start(); await pass(gather(ids(0, 1000))); await later(20); assert.equal(asked().length, more); }
  assert.equal(text(await pass(gather(ids(0, 1000)))), 1000);
  // Another version of factsOf, a clock that was wrong, and a card that has gone from Scryfall in the meantime
  gather = await start(); disk.get(id(1)).v = 0; disk.get(id(2)).got += 900 * 864e5; disk.set(id(9001), { ...disk.get(id(3)), id: id(9001), v: 0 });
  assert.equal((await pass(gather([...ids(0, 10), id(9001)]))).lacking, 0); await later(5); assert.deepEqual(asked().sort(), [1, 2, 9001]);
  gather = await start(); assert.equal((await pass(gather([...ids(0, 10), id(9001)]))).lacking, 0); await later(5); assert.equal(requests.length, 0);
});

test('a search never waits for the renewing', async () => {
  let gather = await empty(); await pass(gather(ids(0, 300))); gather = await start(); date += 40 * 864e5;
  await pass(gather(ids(0, 300))); await later(.1); assert.equal(requests.length, 1); const [s, r] = await timed(gather(ids(0, 310))); assert.equal(r.lacking, 0); assert.ok(s < 1.5, `${s} s`);
  assert.deepEqual(requests[1].ids.map(nr), [300, 301, 302, 303, 304, 305, 306, 307, 308, 309]);
});

test('a phone without room, and one without a database', async () => {
  let gather = await empty(); room = false;
  const r = await pass(gather(ids(0, 200))); assert.deepEqual([r.lacking, disk.size, requests.length], [0, 0, 3]);
  for (const f of r.facts.values()) f.own = { n: 1 };
  assert.equal((await timed(gather(ids(0, 200))))[0], 0); assert.equal(disk.size, 0);
  room = true; await pass(gather(ids(0, 200))); await later(1); assert.deepEqual([disk.size, requests.length], [200, 3]);
  assert.ok([...disk.values()].every(e => e.f.name && !e.f.own), 'only what is from Scryfall is kept');
  gather = await empty(); none = true; assert.equal((await pass(gather(ids(0, 100)))).lacking, 0); assert.equal((await pass(gather(ids(0, 100)))).lacking, 0); assert.equal(requests.length, 2);
  await pass(gather(ids(0, 100))); none = false; await pass(gather(ids(0, 100))); await later(1); assert.equal(disk.size, 100);
  gather = await start(); none = true; online = false; how = () => 'gone'; assert.equal((await pass(gather(ids(0, 100)))).lacking, 100); none = false; assert.equal((await pass(gather(ids(0, 100)))).lacking, 0, 'read at the second try');
  gather = await start(); online = true; how = () => 'ok'; edition = 2; none = true; await pass(gather(ids(0, 100))); none = false; assert.equal((await pass(gather(ids(0, 100)))).facts.get(id(1)).faces[0].text, 'Draw 2 cards.', 'the newer one counts');
  await empty(); const idb = globalThis.indexedDB; delete globalThis.indexedDB; gather = await start(); assert.equal((await pass(gather(ids(0, 100)))).lacking, 0); globalThis.indexedDB = idb;
});

test('a card that cannot be read does not cost the others', async () => {
  const gather = await empty(), r = await pass(gather(ids(8600, 8700))); assert.deepEqual([r.lacking, r.facts.has(id(8666)), requests.length], [1, false, 2]);
});
