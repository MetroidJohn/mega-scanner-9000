// The auto scanner's own worker: gets one picture of the camera after another from auto.js, has watch.js look at it, and cuts out the cards that should be read.
//
// In:  { picture: ImageBitmap, time, area, id }, and { id, answer }: what was read of a card that was sent out.
// Out: { ready }; for each picture { id, cards } at once, then { reads: [{ id, pixels, width, height, corners }] }; { what: 'take' or 'doubt', key, answer, extra }: a card
//      that is counted, or not known, and the piece of the picture that it was read from, for photoworker.js; { trouble }.
// Or, for a single photo: { table: ImageBitmap } comes in, and { reads }, { progress: [done, all] } and at last { found } go out.
import { makeWatch } from './watch.js';
import { readSpots } from './spot.js';
import { LONG } from './outline.js';
import { cutOut, photoOf } from './cutout.js';
import { readPhoto } from './photo.js';

// Two ways to get at the pixels of a picture: the phone's graphics chip makes it smaller and hands it over, or the browser does it all by itself. Which one is quicker differs a
// lot, so both are tried a few times, and the better one stays.
const canvas = own => new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: own, alpha: false }), both = () => ({ ways: [true, false].map(own => ({ c: canvas(own), ms: [] })), best: null }), small = both(), cut = both(), TRIES = 5;
const READS = 6;                                      // cards that are being read at the same time, at most
let watch = null, net = null, size = null; const out = new Map(); let ids = 0;

const ready = fetch(new URL('./spot.bin', import.meta.url)).then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); }).then(readSpots).then(n => { net = n; postMessage({ ready: true }); }).catch(() => postMessage({ trouble: 'The card finder could not be started. It needs internet the first time, and a browser that is not too old.' }));

// Part of the picture as pixels: x, y, w, h of it, made W by H.
function pixels(by, picture, x, y, w, h, W, H) {
  const way = by.best || by.ways.reduce((a, b) => b.ms.length < a.ms.length ? b : a), { c } = way, t = performance.now();
  if (c.canvas.width !== W || c.canvas.height !== H) { c.canvas.width = W; c.canvas.height = H; }
  c.imageSmoothingQuality = 'medium'; c.drawImage(picture, x, y, w, h, 0, 0, W, H); const img = c.getImageData(0, 0, W, H);
  if (!by.best) { way.ms.push(performance.now() - t); if (by.ways.every(w => w.ms.length >= TRIES)) by.best = by.ways.sort((a, b) => middle(a.ms) - middle(b.ms))[0]; }
  return img;
}
const middle = l => [...l].sort((a, b) => a - b)[l.length >> 1];

async function look({ picture, time, area, id: number }) {
  const { width: W, height: H } = picture, k = Math.max(1, Math.max(W, H) / LONG), w = Math.round(W / k), h = Math.round(H / k);
  if (size !== `${W} ${H}`) { size = `${W} ${H}`; if (watch) watch.turned(w, h); else watch = makeWatch({ net, width: w, height: h }); }
  const { cards, read, take, doubt } = watch.picture(pixels(small, picture, 0, 0, W, H, w, h), { time, area: area && area.map(v => v / k) }), reads = [];
  postMessage({ id: number, cards: cards.map(({ quad, ...c }) => ({ ...c, corners: quad.map(p => p.map(v => v * k)) })), times: watch.times });       // auto.js gets the next picture ready meanwhile
  for (const card of read) {
    if (out.size >= READS) break;
    const { x, y, w, h, scale } = cutOut(card.quad.map(p => p.map(v => v * k)), W, H), img = pixels(cut, picture, x, y, w, h, Math.round(w * scale), Math.round(h * scale)), id = ++ids, shapes = watch.shapes(card);
    out.set(id, { ticket: watch.asked(card), left: shapes.length, answers: [], img: { data: img.data, width: img.width, height: img.height } });
    for (const q of shapes) reads.push({ id, pixels: img.data.slice().buffer, width: img.width, height: img.height, corners: q.map(p => [(p[0] * k - x) * img.width / w, (p[1] * k - y) * img.height / h]), hint: card.hint });
  }
  picture.close();
  if (reads.length) postMessage({ reads }, reads.map(r => r.pixels));
  tell('take', take); tell('doubt', doubt);
}
const tell = (what, list) => { for (const { card, answer, extra } of list) postMessage({ what, key: card.key, answer, extra }); };

// ---------- a single photo ----------
const waiting = new Map();
const readOne = m => new Promise(ok => { const id = ++ids; waiting.set(id, ok); postMessage({ reads: [{ id, ...m }] }, [m.pixels]); });
async function whole(picture) {
  const { width, height } = picture, cards = await readPhoto({ net, width, height, pixels: (x, y, w, h, W, H) => pixels(cut, picture, x, y, w, h, W, H), read: readOne, progress: (...n) => postMessage({ progress: n }) }), found = [];
  picture.close(); for (const c of cards) found.push({ sure: c.sure, ...await photoOf(c.answer, c.extra) });
  postMessage({ found });
}

onmessage = async ({ data }) => {
  await ready;
  try {
    if (data.picture) await look(data);
    else if (data.table) await whole(data.table);
    else if (waiting.has(data.id)) { waiting.get(data.id)(data.answer); waiting.delete(data.id); }
    else if (out.has(data.id)) { const o = out.get(data.id); o.answers.push(data.answer); if (!--o.left) { out.delete(data.id); tell('take', watch.heard(o.ticket, o.answers, o.img).take); } }
  } catch (e) { postMessage({ trouble: e.message }); }
};
