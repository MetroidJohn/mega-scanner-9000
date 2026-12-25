// Follows the movement of the camera's picture for auto.js, in a worker of its own: autoworker.js is busy for longer than a picture lasts.
//
// In:  { frame: VideoFrame, id }: every picture of the camera, or as many as there is time for. { base: id }: the picture that the outlines on the screen belong to.
// Out: { ms } after each frame, how long it took; and { base, move, before }: how the picture has moved since that one, nine numbers in its own pixels (see drift.js), and
//      how it had moved from the base before to this one; null if that is not known.
import { makeDrift } from './drift.js';
const LONG = 96;                                      // pixels of the copies on their longest side
let drift = null, size = '', w = 0, h = 0, W = 0, H = 0, base = null, canvas = null, room = new Uint8Array(0);

// The frame as a grey copy. Two ways, and which one is quicker differs from phone to phone, so both are tried a few times: have the browser make it smaller, or take
// some of its pixels as they are.
const ways = [{ ms: 0, n: 0, go: drawn }, { ms: 0, n: 0, go: taken }]; let way = null;
async function copy(frame) {
  const t = performance.now(), use = way || (ways[1].n < ways[0].n ? ways[1] : ways[0]); let grey = null;
  try { grey = await use.go(frame); } catch { /* not in this format */ }
  if (!grey) { ways[1].n = 99; ways[1].ms = 1e9; grey = await drawn(frame); }
  else if (!way) { if (use.n) use.ms += performance.now() - t; use.n++; }                  // the first time does not count
  if (!way && ways[0].n > 4 && ways[1].n > 4) way = ways[0].ms < ways[1].ms ? ways[0] : ways[1];
  return grey;
}
async function drawn(frame) {
  canvas ||= new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true, alpha: false }); if (canvas.canvas.width !== w || canvas.canvas.height !== h) { canvas.canvas.width = w; canvas.canvas.height = h; }
  canvas.imageSmoothingQuality = 'medium'; canvas.drawImage(frame, 0, 0, w, h); const d = canvas.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = d[4 * i] * .3 + d[4 * i + 1] * .59 + d[4 * i + 2] * .11; return g;
}
async function taken(frame) {
  const { width, height } = frame.visibleRect; if (!/^(I420|NV12|RGB|BGR)/.test(frame.format) || width !== W || height !== H || frame.rotation || frame.flip) return null;
  const n = frame.allocationSize(); if (room.length < n) room = new Uint8Array(n);
  const [{ offset, stride }] = await frame.copyTo(room), colour = frame.format[0] !== 'I' && frame.format[0] !== 'N', step = colour ? 4 : 1, from = offset + (colour ? 1 : 0), g = new Float32Array(w * h), kx = W / w, ky = H / h, N = 4;
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i++) { let s = 0; for (let b = 0; b < N; b++) { const row = from + ((j + (b + .5) / N) * ky | 0) * stride; for (let a = 0; a < N; a++) s += room[row + ((k + (a + .5) / N) * kx | 0) * step]; } g[i] = s / (N * N); }
  return g;
}

// From the copy's pixels to the picture's.
const large = m => { if (!m) return null; const kx = W / w, ky = H / h; return [m[0], m[1] * kx / ky, m[2] * kx, m[3] * ky / kx, m[4], m[5] * ky, m[6] / kx, m[7] / ky, m[8]]; };
const tell = before => postMessage({ base, move: large(drift?.since(base, .5)), before });

let line = Promise.resolve();
onmessage = ({ data }) => { line = line.then(async () => {
  if (data.frame) {
    const t = performance.now(), { frame, id } = data, now = `${frame.displayWidth} ${frame.displayHeight}`;
    if (now !== size) { size = now; W = frame.displayWidth; H = frame.displayHeight; const k = LONG / Math.max(W, H); w = Math.round(W * k); h = Math.round(H * k); drift = makeDrift(w, h); base = null; }
    try { drift.feed(id, await copy(frame)); } finally { frame.close(); }
    if (base != null) tell(); postMessage({ ms: performance.now() - t });
  } else { const before = base == null || !drift ? null : large(drift.between(base, data.base)); base = data.base; tell(before); }
}).catch(e => postMessage({ trouble: e.message })); };
