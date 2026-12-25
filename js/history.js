// How the market price of a card went. The past prices are in small files on the `history` branch, two for every 1000 TCGplayer product ids:
// base/N.json, which changes about once a month, and tail/N.json with the days that came after it (see tools/price_history.py). They stay on
// the phone, so that the next card of the same set needs no download, and a card you have looked at has its graph without internet too.
const HOME = 'https://raw.githubusercontent.com/MetroidJohn/mega-scanner-9000/history/', STORE = 'price-history', FRESH = 12 * 36e5;

const files = new Map();
// The two files that a card is in, as { base, tail }, or null if there are none.
export function load(id) {
  const n = Math.floor(id / 1000);
  if (!files.has(n)) files.set(n, read(n).catch(e => { files.delete(n); throw e; }));
  return files.get(n);
}
async function read(n) {
  const store = globalThis.caches ? await caches.open(STORE).catch(() => null) : null;
  const kept = async name => { const r = await store?.match(HOME + name).catch(() => null); return r ? { at: +r.headers.get('x-at'), data: await r.json() } : null; };
  const get = async name => {
    const r = await fetch(HOME + name, { signal: AbortSignal.timeout?.(2e4) });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('Could not load the past prices.');
    const text = await r.text(), data = JSON.parse(text);
    if (!Array.isArray(data.days) || !data.cards) throw new Error('The past prices are damaged.');
    await store?.put(HOME + name, new Response(text, { headers: { 'x-at': String(Date.now()) } })).catch(() => {}); // no room: next time again
    return data;
  };
  const last = await kept(`tail/${n}.json`), tail = last && Date.now() - last.at < FRESH ? last.data : await get(`tail/${n}.json`).catch(e => { if (last) return last.data; throw e; });
  if (!tail) return null;
  const old = (await kept(`base/${n}.json`))?.data, base = old?.base === tail.base ? old : await get(`base/${n}.json`).catch(e => { if (old) return old; throw e; });
  return { base, tail };
}

// ---------- pure functions ----------
// Points are [day, US cents], a day being the number of days since 1970, the oldest first.
export function past({ base, tail }, id, foil) {
  const end = base?.days.at(-1) ?? 0, of = (part, after) => { const l = part?.cards[id]?.[foil ? 1 : 0] || []; return l.length ? part.days.flatMap((d, i) => d > after && l[i] ? [[d, l[i]]] : []) : []; };
  return [...of(base, 0), ...of(tail, end)];
}
// With the price of today, which the app knows already.
export const upTo = (points, today, cents) => cents == null ? points : [...points.filter(([d]) => d < today), [today, cents]];
export const RANGES = [{ days: 30, name: '1M', long: '1 month' }, { days: 91, name: '3M', long: '3 months' }, { days: 365, name: '1Y', long: '1 year' }, { days: Infinity, name: 'All' }];
// Those that make a difference for these points: a new card has no year yet.
export function rangesFor(points) { const span = points.length ? points.at(-1)[0] - points[0][0] : 0; return RANGES.filter(r => r.days < span || r.days === Infinity); }
// The points of the last `days` days. It begins exactly there, with the price as it was then.
export function within(points, days) {
  const from = points.at(-1)[0] - days, i = points.findLastIndex(([d]) => d <= from);
  return i < 0 ? points : [[from, points[i][1]], ...points.slice(i + 1)];
}
// What a range did: { by: cents, part: of the first price, way: 1 up, -1 down, 0 the same }
export function change(points) { const a = points[0][1], b = points.at(-1)[1]; return { by: b - a, part: (b - a) / a, way: Math.sign(b - a) }; }
// The scale: from, to, and two to four round numbers in between. A price that hardly moved must not look like a wild ride, so the scale
// spans at least a fifth of it.
export function scale(values) {
  const low = Math.min(...values), high = Math.max(...values), room = Math.max(high - low, high * .2, .04) * 1.16, mid = (low + high) / 2, from = Math.max(0, mid - room / 2), to = from + room;
  const step = [1, 2, 2.5, 5, 10].map(k => k * 10 ** Math.floor(Math.log10(room / 3))).find(s => room / s <= 4.2), ticks = [];
  for (let v = Math.ceil(from / step - 1e-9) * step; v <= to + 1e-9; v += step) ticks.push(+v.toFixed(4));
  return { from, to, ticks };
}
