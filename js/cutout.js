// Cuts a card out of a photo: first a piece of the photo with the card in it, then the card straightened and the right way up, and at last as a JPEG.
import * as R from './recognize.js';

const MOST = 900, MARGIN = 2;                         // the photo of a card is at most this many pixels high, and shows this much (mm) around a pocket of 67 by 92
// Where to cut around these corners in a photo of W by H, a few mm more on every side, and how much smaller to make it, so that the card is not larger than needed.
export function cutOut(quad, W, H) {
  const xs = quad.map(p => p[0]), ys = quad.map(p => p[1]), side = i => Math.hypot(quad[i][0] - quad[(i + 1) % 4][0], quad[i][1] - quad[(i + 1) % 4][1]), tall = Math.max(side(1), side(3)), more = tall * .09 + 2;
  const x = Math.max(0, Math.floor(Math.min(...xs) - more)), y = Math.max(0, Math.floor(Math.min(...ys) - more)), w = Math.max(8, Math.min(W, Math.ceil(Math.max(...xs) + more)) - x), h = Math.max(8, Math.min(H, Math.ceil(Math.max(...ys) + more)) - y);
  const scale = Math.min(1, MOST / tall), kx = Math.round(w * scale) / w, ky = Math.round(h * scale) / h;
  return { x, y, w, h, scale, corners: quad.map(([u, v]) => [(u - x) * kx, (v - y) * ky]) };
}
// img: { data: RGBA, width, height }. corners: the card's in it, from its own top left. Returns { data, width, height, map }; map: page mm (one pocket) to its pixels.
export function straight({ data: d, width: W, height: H }, corners) {
  R.setGrid([1, 1]);
  const side = i => Math.hypot(corners[i][0] - corners[(i + 1) % 4][0], corners[i][1] - corners[(i + 1) % 4][1]), k = Math.min(MOST / (92 + 2 * MARGIN), Math.max(2.5, Math.max((side(0) + side(2)) / 126, (side(1) + side(3)) / 176))), width = Math.round((67 + 2 * MARGIN) * k), height = Math.round((92 + 2 * MARGIN) * k);
  const M = R.fitMap([[2, 2], [65, 2], [65, 90], [2, 90]], corners, true), out = new Uint8ClampedArray(width * height * 4), mx = W - 1.001, my = H - 1.001;
  for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 4) {
    const X = (x + .5) / k - MARGIN, Y = (y + .5) / k - MARGIN, z = 1 / (M[6] * X + M[7] * Y + M[8]), u = Math.max(0, Math.min(mx, (M[0] * X + M[1] * Y + M[2]) * z - .5)), v = Math.max(0, Math.min(my, (M[3] * X + M[4] * Y + M[5]) * z - .5));
    const i = u | 0, j = v | 0, a = u - i, b = v - j, p = (j * W + i) * 4, q = p + W * 4, k0 = (1 - a) * (1 - b), k1 = a * (1 - b), k2 = (1 - a) * b, k3 = a * b;
    for (let c = 0; c < 3; c++) out[o + c] = d[p + c] * k0 + d[p + 4 + c] * k1 + d[q + c] * k2 + d[q + 4 + c] * k3;
    out[o + 3] = 255;
  }
  return { data: out, width, height, map: [k, 0, MARGIN * k, 0, k, MARGIN * k, 0, 0, 1] };
}
// What the app gets of a card: what was read (`answer`, as worker.js gives it for auto.js), and the card out of the piece of the picture that it was read from (`extra`), as a JPEG.
let print = null;
export async function photoOf({ art, looks, turn, corners, ...result }, extra) {
  const { data, width, height, map } = straight(extra, corners); print ||= new OffscreenCanvas(1, 1).getContext('2d', { alpha: false });
  print.canvas.width = width; print.canvas.height = height; print.putImageData(new ImageData(data, width, height), 0, 0);
  return { result: { ...result, pose: { dx: 0, dy: 0, k: 1, t: 0, e: 0, s: 0 } }, photo: await print.canvas.convertToBlob({ type: 'image/jpeg', quality: .9 }), map, width, height };
}
