// Finds every card in a picture, whichever way it lies: loose on a table, side by side, a little over each other, near or far.
//
//   const net = await readSpots(bytes of spot.bin)       also for corners.js
//   findSpots(net, photo)  -> [{ x, y, w, a, p }], the likeliest first
//
// photo: a picture of 640 pixels on its longest side, from develop of outline.js. x, y: the middle of a card, w: how wide it is, in the picture's pixels;
// a: the direction from its middle to its top edge, in radians, 0 being to the right and a quarter turn down; p: how sure, 0 to 1. A card seen at a slant is
// no rectangle, so this only says where it is: outline.js then moves the corners into place.
//
// A small net, trained on drawn tables (cards of all kinds on wood, cloth and playmats, with sleeves, shadows and glare, and things that are no cards),
// looks at the whole picture at once, first closely, then from further and further away, then closely again with that in mind. For every place 8 pixels
// apart it says how likely the middle of a card is there, how far off, how large, and which way it lies. The heavy part is a page of WebAssembly
// (tools/spot.c), which needs a tenth of the time of plain JavaScript; its bytes are in front of the weights in spot.bin.

const STEP = 8;
const NAMES = ['L1', 'L2', 'L3', 'A1', 'D1', 'D2', 'D3', 'E1', 'E2', 'P1', 'U1', 'P2', 'U2', 'U3', 'H', 'C1', 'C2', 'C3', 'C4', 'C5', 'C6'];       // the last six are the net of corners.js

// The file: how long the program is, the program; for each layer how wide it looks, its inputs, outputs and step; for each layer what is added and the
// scale of the weights, per output; then all weights in one byte each, by row, column, input and output.
export async function readSpots(buffer) {
  const [size] = new Uint32Array(buffer, 0, 1), start = 4 + Math.ceil(size / 4) * 4, head = new Uint32Array(buffer, start, 4 * NAMES.length), net = { at: 256, all: null, run: null, rooms: new Map() }; let f = start + head.byteLength, b = f, need = 0;
  NAMES.forEach((_, i) => { const [k, a, c] = head.subarray(4 * i); b += 8 * c; need += (k * k * a + 1) * c; });
  const memory = new WebAssembly.Memory({ initial: Math.ceil((need + 6.4e6) / 16384) }), { instance } = await WebAssembly.instantiate(new Uint8Array(buffer, 4, size), { env: { memory } });
  net.all = new Float32Array(memory.buffer); net.run = instance.exports.layer;
  NAMES.forEach((name, i) => {
    const [k, a, c, s] = head.subarray(4 * i), scale = new Float32Array(buffer.slice(f + 4 * c, f + 8 * c)), n = k * k * a, bytes = new Int8Array(buffer, b, n * c), B = take(net, c), W = take(net, n * c);
    net.all.set(new Float32Array(buffer.slice(f, f + 4 * c)), B); f += 8 * c; b += n * c;
    for (let q = 0, t = W; q < c; q += 16) { const wide = Math.min(16, c - q); for (let j = 0; j < n; j++) for (let z = q; z < q + wide; z++) net.all[t++] = bytes[j * c + z] * scale[z]; }   // in the order in which the program reads them
    net[name] = { k, a, c, s, B, W };
  });
  net.patch = { x: { at: take(net, 48 * 64 * 3), w: 48, h: 64, c: 3 } };      // corners.js always looks at a window of this size
  for (const [name, w, h, c] of [['C1', 24, 32, 16], ['C2', 12, 16, 32], ['C3', 6, 8, 48], ['C4', 3, 4, 64], ['C5', 1, 1, 96], ['C6', 1, 1, 16]]) net.patch[name] = { at: take(net, w * h * c), w, h, c };
  net.start = net.at;
  return net;
}
// Room for n numbers in the program's memory.
export function take(net, n) { const at = net.at; net.at += Math.ceil(n / 4) * 4; if (net.at > net.all.length) throw new Error('This picture is too large for the card finder.'); return at; }

// One layer: x and what comes back are { at, w, h, c }, c numbers for each of w by h places. Each layer has its own room, which it keeps for the next picture.
// Below 0 becomes 0, but not in the last layer.
export function layer(net, rooms, name, x, last = false) {
  const { k, a, c, s, B, W } = net[name], w = Math.ceil(x.w / s), h = Math.ceil(x.h / s), out = rooms[name] ||= { at: take(net, w * h * c), w, h, c };
  net.run(x.at * 4, x.w, x.h, a, out.at * 4, c, W * 4, B * 4, k, s, last ? 0 : 1);
  return out;
}
const plus = ({ all }, x, y) => { for (let i = 0, n = x.w * x.h * x.c, a = x.at, b = y.at; i < n; i++) all[b + i] += all[a + i]; return y; };           // y becomes x + y
function grown({ all }, x, y) {                      // y becomes y + x, x being at half the detail
  for (let j = 0, o = y.at; j < y.h; j++) for (let i = 0; i < y.w; i++) for (let c = 0, p = x.at + ((j >> 1) * x.w + (i >> 1)) * x.c; c < x.c; c++) all[o++] += all[p++];
  return y;
}
function think(net, rooms) {
  const x = rooms.x, go = (n, x) => layer(net, rooms, n, x), on = (n, x) => plus(net, x, go(n, x));
  const a = on('A1', go('L3', go('L2', go('L1', x)))), d = on('D3', on('D2', go('D1', a))), e = on('E2', go('E1', d));
  return layer(net, rooms, 'H', on('U3', on('U2', grown(net, go('P2', on('U1', grown(net, go('P1', e), d))), a))), true);
}

// What the net looks at: the photo of outline.js at half its size, or at a quarter of it, without the brightness of the whole.
function put(net, { d, w, h }) {
  const size = `${w} ${h}`; if (!net.rooms.has(size)) { if (net.rooms.size > 3) { net.rooms.clear(); net.at = net.start; } net.rooms.set(size, { x: { at: take(net, w * h * 3), w, h, c: 3 } }); }
  const { all } = net, rooms = net.rooms.get(size), n = w * h * 3; let sum = 0; for (let i = 0; i < n; i += 3) sum += d[i]; sum /= w * h;
  for (let i = 0, o = rooms.x.at; i < n; i += 3, o += 3) { all[o] = (d[i] - sum) * 1.5; all[o + 1] = d[i + 1] * 2; all[o + 2] = d[i + 2] * 2; }
  return rooms;
}

// large: whether to look for cards that fill much of the picture, too: a quarter more work.
export function findSpots(net, photo, least = .25, large = true) {
  const cut = Math.log(least / (1 - least)), found = [];
  // Twice: the second time at a quarter of the size, for the large ones.
  for (const level of large ? [1, 2] : [1]) {
    const f = 2 ** level, { at, w, h, c } = think(net, put(net, photo.levels[level])), { all } = net, heat = (i, j) => i < 0 || j < 0 || i >= w || j >= h ? -1e9 : all[at + (j * w + i) * c];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const v = heat(i, j); if (v < cut) continue;
      let top = true; for (let y = -1; y < 2 && top; y++) for (let x = -1; x < 2; x++) if (heat(i + x, j + y) > v) { top = false; break; }
      if (!top) continue;
      const [, dx, dy, size, c2, s2, c1, s1] = all.subarray(at + (j * w + i) * c), a = Math.atan2(s2, c2) / 2, up = Math.cos(a) * c1 + Math.sin(a) * s1, wide = 60 * Math.exp(size);       // the way the card lies, and then which end is up
      if (level > 1 && wide < 55) continue;
      found.push({ x: (i * STEP + .5 + dx * STEP) * f, y: (j * STEP + .5 + dy * STEP) * f, w: wide * f, a: up < 0 ? a + Math.PI : a, p: 1 / (1 + Math.exp(-v)) });
    }
  }
  const keep = [];
  for (const t of found.sort((a, b) => b.p - a.p)) if (keep.every(k => Math.hypot(k.x - t.x, k.y - t.y) > .35 * Math.min(k.w, t.w))) keep.push(t);
  return keep;
}
