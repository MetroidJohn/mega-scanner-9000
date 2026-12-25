// The auto scanner's own worker: gets one picture of the camera after another from auto.js, has watch.js look at it, cuts out the cards that should be read,
// and makes the photo of a card that is counted.
//
// In:  { picture: ImageBitmap, time, area }, and { id, answer }: what was read of a card that was sent out.
// Out: { ready }, then for each picture { cards, reads: [{ id, pixels, width, height, corners }] }, and { take } or { doubt } as auto.js hands them on; { trouble }.
// Or, for a single photo: { table: ImageBitmap } comes in, and { reads }, { progress: [done, all] } and at last { found } go out.
import { makeWatch } from './watch.js';
import { readSpots } from './spot.js';
import { readFinder } from './single.js';
import { LONG } from './outline.js';
import { cutOut, straight } from './cutout.js';
import { readPhoto } from './photo.js';

const canvas = () => { const c = new OffscreenCanvas(1, 1); return c.getContext('2d', { willReadFrequently: true, alpha: false }); }, small = canvas(), cut = canvas(), print = canvas();
const READS = 6;                                      // cards that are being read at the same time, at most
let watch = null, nets = null, size = null; const out = new Map(); let ids = 0;

const bytes = f => fetch(new URL(`./${f}`, import.meta.url)).then(r => { if (!r.ok) throw new Error(); return r.arrayBuffer(); });
const ready = Promise.all([bytes('spot.bin').then(readSpots), bytes('single.bin').then(readFinder)]).then(([net, near]) => { nets = { net, nets: near }; postMessage({ ready: true }); })
  .catch(() => postMessage({ trouble: 'The card finder could not be started. It needs internet the first time, and a browser that is not too old.' }));

// Part of the picture as pixels: x, y, w, h of it, made W by H.
function pixels(c, picture, x, y, w, h, W, H) {
  if (c.canvas.width !== W || c.canvas.height !== H) { c.canvas.width = W; c.canvas.height = H; }
  c.imageSmoothingQuality = 'medium'; c.drawImage(picture, x, y, w, h, 0, 0, W, H); return c.getImageData(0, 0, W, H);
}

async function look({ picture, time, area }) {
  const { width: W, height: H } = picture, k = Math.max(1, Math.max(W, H) / LONG), w = Math.round(W / k), h = Math.round(H / k);
  if (size !== `${W} ${H}`) { size = `${W} ${H}`; watch = makeWatch({ ...nets, width: w, height: h }); out.clear(); }       // the phone was turned
  const { cards, read, take, doubt } = watch.picture(pixels(small, picture, 0, 0, W, H, w, h), { time, area: area && area.map(v => v / k) }), reads = [];
  for (const card of read) {
    if (out.size >= READS) break;
    const { x, y, w, h, scale, corners } = cutOut(card.quad.map(p => p.map(v => v * k)), W, H), img = pixels(cut, picture, x, y, w, h, Math.round(w * scale), Math.round(h * scale)), id = ++ids;
    watch.asked(card); out.set(id, { card, watch, img: { data: img.data.slice(), width: img.width, height: img.height } });
    reads.push({ id, pixels: img.data.buffer, width: img.width, height: img.height, corners, hint: card.hint });
  }
  picture.close();
  postMessage({ cards: cards.map(({ quad, ...c }) => ({ ...c, corners: quad.map(p => p.map(v => v * k)) })), reads, times: watch.times }, reads.map(r => r.pixels));
  for (const t of take) await send('take', t); for (const d of doubt) await send('doubt', d);
}
// The card straightened out of the photo it was read from, as a picture of its own.
async function made({ answer, extra }) {
  const { art, looks, turn, corners, ...result } = answer, { data, width, height, map } = straight(extra, corners);
  print.canvas.width = width; print.canvas.height = height; print.putImageData(new ImageData(data, width, height), 0, 0);
  return { result: { ...result, pose: { dx: 0, dy: 0, k: 1, t: 0, e: 0, s: 0 } }, photo: await print.canvas.convertToBlob({ type: 'image/jpeg', quality: .9 }), map, width, height };
}
const send = async (what, t) => postMessage({ [what]: { key: t.card.key, ...await made(t) } });

// ---------- a single photo ----------
const waiting = new Map();
const readOne = m => new Promise(ok => { const id = ++ids; waiting.set(id, ok); postMessage({ reads: [{ id, ...m }] }, [m.pixels]); });
async function whole(picture) {
  const { width, height } = picture, cards = await readPhoto({ ...nets, width, height, pixels: (x, y, w, h, W, H) => pixels(cut, picture, x, y, w, h, W, H), read: readOne, progress: (...n) => postMessage({ progress: n }) }), found = [];
  picture.close(); for (const c of cards) found.push({ sure: c.sure, ...await made(c) });
  postMessage({ found });
}

onmessage = async ({ data }) => {
  await ready;
  try {
    if (data.picture) await look(data);
    else if (data.table) await whole(data.table);
    else if (waiting.has(data.id)) { waiting.get(data.id)(data.answer); waiting.delete(data.id); }
    else if (out.has(data.id)) { const { card, watch: of, img } = out.get(data.id); out.delete(data.id); if (of === watch) watch.heard(card, data.answer, img); }
  } catch (e) { postMessage({ trouble: e.message }); }
};
