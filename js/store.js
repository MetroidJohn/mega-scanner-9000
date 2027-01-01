// Mega Scanner began as the beta of Binder Scanner (github.com/MetroidJohn/mtg-binder-scanner). Both are at metroidjohn.github.io,
// where they could see each other's data, so each has databases and settings of its own. These have kept the name from back then,
// because the cards scanned with the beta are in them.
const NAME = 'beta', PRE = 'beta:';
export const settings = {
  get: k => localStorage.getItem(PRE + k), set: (k, v) => localStorage.setItem(PRE + k, v), remove: k => localStorage.removeItem(PRE + k),
  keys: () => Object.keys(localStorage).filter(k => k.startsWith(PRE)).map(k => k.slice(PRE.length)),
};

// Everything is kept on this phone, in IndexedDB. Stores: sets, scans, owned.
// While a backup is tried out, the app uses an empty database of its own, and the real one is not touched. Then `test` in
// the settings holds { kept }: the settings to put back afterwards.
export const testing = (() => { try { return JSON.parse(settings.get('test')); } catch { return null; } })();
const REAL = NAME, TEST = `${NAME}-test`, STORES = ['sets', 'scans', 'owned'];
const connect = name => new Promise((ok, no) => {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('sets', { keyPath: 'code' }); r.result.createObjectStore('scans', { keyPath: 'id' }); r.result.createObjectStore('owned', { keyPath: 'id' }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const open = connect(testing ? TEST : REAL);
if (!testing) indexedDB.deleteDatabase(TEST);
// A failed change always ends in an abort, and only then is the reason known.
const done = t => new Promise((ok, no) => { t.oncomplete = () => ok(); t.onabort = () => no(new Error(t.error?.name === 'QuotaExceededError' ? 'Not saved: your phone is out of storage space.' : 'Not saved. Try again.', { cause: t.error })); });
const run = async (store, mode, fn) => {
  const t = (await open).transaction(store, mode), q = fn(t.objectStore(store));
  await done(t);
  return q.result;
};
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
// A page with `out` was scanned but not added to the collection: it is only shown. Whoever asks for the pages does not get it, so that it never counts
// and never gets into a list, an export or a backup. `shown` has those pages.
const everything = s => run(s, 'readonly', o => o.getAll());
export const all = async s => (await everything(s)).filter(v => !v.out);
export const shown = async () => (await everything('scans')).filter(s => s.out);
export const put = (s, v) => run(s, 'readwrite', o => o.put(v));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
// Many changes at once, of which either all happen or none: { store: records to put }. `empty` lists the stores to clear first, and
// `gone` holds what to delete: { store: keys }.
export async function change(records, empty = [], gone = {}) {
  const t = (await open).transaction(Object.keys(records), 'readwrite'), end = done(t);
  try {
    for (const s of empty) t.objectStore(s).clear();
    for (const s in gone) for (const k of gone[s]) t.objectStore(s).delete(k);
    for (const s in records) for (const v of records[s]) t.objectStore(s).put(v);
  } catch (e) { end.catch(() => {}); t.abort(); throw e; }
  return end;
}
// Before a test: makes sure that its database is empty.
export async function clearTest() {
  const d = await connect(TEST), t = d.transaction(STORES, 'readwrite'), end = done(t);
  for (const s of STORES) t.objectStore(s).clear();
  await end.finally(() => d.close());
}
// The collection that a database holds, as { sets, scans, owned }.
async function contents(d) {
  const t = d.transaction(STORES), end = done(t), q = STORES.map(s => t.objectStore(s).getAll());
  await end.finally(() => d.close());
  return Object.fromEntries(STORES.map((s, i) => [s, q[i].result.filter(v => !v.out)]));
}
// During a test: what the real database holds.
export const real = async () => contents(await connect(REAL));
// The page for friends as it was made last, so that it is there at once: what makePage in app.js keeps. Gives it, or takes a new one. It has a database of
// its own, because it can be made anew at any time: it is in no backup, and nothing else has to wait for it.
export async function lastPage(page) {
  const d = await new Promise((ok, no) => { const r = indexedDB.open(`${NAME}-page`, 1); r.onupgradeneeded = () => r.result.createObjectStore('page'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const t = d.transaction('page', page ? 'readwrite' : 'readonly'), end = done(t), s = t.objectStore('page'), q = page ? s.put(page, 'last') : s.get('last');
  await end.finally(() => d.close());
  return page || q.result || null;
}
// The pictures for the life counter (mats.js): { id, blob }. In a database of their own too, and in no backup.
const onMats = async (mode, fn) => {
  const d = await new Promise((ok, no) => { const r = indexedDB.open(`${NAME}-mats`, 1); r.onupgradeneeded = () => r.result.createObjectStore('mats', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const t = d.transaction('mats', mode), end = done(t), q = fn(t.objectStore('mats')); await end.finally(() => d.close()); return q.result;
};
export const mats = { all: () => onMats('readonly', s => s.getAll()), put: v => onMats('readwrite', s => s.put(v)), remove: id => onMats('readwrite', s => s.delete(id)) };
// What Binder Scanner has on this phone, or null if it was never used here. It is only read.
export async function binder() {
  const d = await new Promise((ok, no) => {
    const r = indexedDB.open('binder');
    r.onupgradeneeded = () => r.transaction.abort(); // it is not there, and is not to be made either
    r.onsuccess = () => ok(r.result); r.onerror = () => r.error?.name === 'AbortError' ? ok(null) : no(r.error);
  });
  return d && contents(d);
}
