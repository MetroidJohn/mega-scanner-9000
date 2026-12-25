// Pictures and outlines of cards: what the nets of spot.js and corners.js look at, and what a card looks like, to know it again in the next picture.
//
//   const photo = develop(img)              img: { data: RGBA, width, height }, 640 pixels on its longest side
//   boxAt(spot)                             -> the corners of an upright rectangle where spot.js found a card
//   face(photo, quad, hidden)               -> 264 numbers: colours and brightness of 8 by 11 pieces, without shade and tint. hidden: optional, which of the 88 pieces
//                                              something lies on (under of view.js); they say nothing, and null comes back if hardly any other is left
//   alike(a, b)                             -> { same: -1 to 1, over: whether one of them is upside down }
//   partly(a, b, hidden)                    -> the same for a face that was made with `hidden`: how alike the rest is, the same way up
//   around(photo, quad, others)             -> the table next to a card, in 20 pieces, NaN where one of the others lies or the picture ends
// quad: four corners in pixels, clockwise from the card's own top left.
const GX = 8, GY = 11;
export const LONG = 640;
// The photo as brightness and two colour differences in logs, so that shade and tint only add something; then halved again and again.
const LOG = Float32Array.from({ length: 256 }, (_, i) => Math.log(i + 14)), R3 = LOG.map(v => v * .3), G59 = LOG.map(v => v * .59), B11 = LOG.map(v => v * .11);
export function develop({ data, width: w, height: h }) {
  const d = new Float32Array(w * h * 3), levels = [{ d, w, h }];
  for (let i = 0, p = 0; i < d.length; i += 3, p += 4) { const r = data[p], g = data[p + 1], b = data[p + 2], y = LOG[g]; d[i] = R3[r] + G59[g] + B11[b]; d[i + 1] = LOG[r] - y; d[i + 2] = LOG[b] - y; }
  while (levels.length < 5) {
    const a = levels[levels.length - 1], w = a.w >> 1, h = a.h >> 1, d = new Float32Array(w * h * 3), W = a.w * 3, e = a.d;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0, p = 2 * y * W, q = p + W; x < w; x++, i += 3, p += 6, q += 6) { d[i] = (e[p] + e[p + 3] + e[q] + e[q + 3]) * .25; d[i + 1] = (e[p + 1] + e[p + 4] + e[q + 1] + e[q + 4]) * .25; d[i + 2] = (e[p + 2] + e[p + 5] + e[q + 2] + e[q + 5]) * .25; }
    levels.push({ d, w, h });
  }
  return { levels, f: 1, w, h, short: Math.min(w, h) };
}

const BOX = [[-31.5, -44], [31.5, -44], [31.5, 44], [-31.5, 44]];
export const boxAt = ({ x, y, w, a }) => { const t = a + Math.PI / 2, c = Math.cos(t) * w / 63, s = Math.sin(t) * w / 63; return BOX.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); };
// The map from mm on the card, (0, 0) being its top left corner, to pixels.
export function toMap([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, d = ax * by - bx * ay, g = (sx * by - bx * sy) / d, h = (ax * sy - sx * ay) / d;
  return [(x1 - x0 + g * x1) / 63, (x3 - x0 + h * x3) / 88, x0, (y1 - y0 + g * y1) / 63, (y3 - y0 + h * y3) / 88, y0, g / 63, h / 88, 1];
}
// Could this be a card? Four right-hand turns, no side much shorter than the one across, and not too thin: from very low a card is still a third as wide as it is long.
export function sound(q) {
  const side = q.map(([x, y], i) => { const [u, v] = q[(i + 1) % 4]; return Math.hypot(x - u, y - v); }), [a, b, c, d] = side, tall = (b + d) / (a + c);
  return tall > .45 && tall < 4 && Math.min(a, c) > .5 * Math.max(a, c) && Math.min(b, d) > .5 * Math.max(b, d) && q.every(([x, y], i) => { const [u, v] = q[(i + 1) % 4], [s, t] = q[(i + 2) % 4]; return (u - x) * (t - v) > (v - y) * (s - u); });
}

// Averages of the photo (in logs: brightness and two colour differences) over nx by ny pieces of the window from (x0, y0) to (x1, y1), in card mm.
function pieces(photo, H, x0, y0, x1, y1, nx, ny, out, o = 0) {
  const N = 3, dx = (x1 - x0) / nx / N, dy = (y1 - y0) / ny / N, scale = Math.sqrt(Math.abs(H[0] * H[4] - H[1] * H[3])) / Math.abs(H[6] * 31.5 + H[7] * 44 + H[8]);
  let l = 0, k = 1; while (l < 4 && scale * Math.max(dx, dy) * k > 1.7) { l++; k /= 2; }
  const { d, w, h } = photo.levels[l], W = w * 3;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o += 3) {
    let a = 0, b = 0, c = 0, n = 0;
    for (let q = 0; q < N; q++) for (let p = 0; p < N; p++) {
      const x = x0 + (i * N + p + .5) * dx, y = y0 + (j * N + q + .5) * dy, z = k / (H[6] * x + H[7] * y + H[8]), u = (H[0] * x + H[1] * y + H[2]) * z | 0, v = (H[3] * x + H[4] * y + H[5]) * z | 0;
      if (u < 0 || v < 0 || u >= w || v >= h) continue;
      const e = v * W + u * 3; a += d[e]; b += d[e + 1]; c += d[e + 2]; n++;
    }
    if (n * 2 < N * N) out[o] = out[o + 1] = out[o + 2] = NaN; else { out[o] = a / n; out[o + 1] = b / n; out[o + 2] = c / n; }
  }
  return out;
}

// What all cards have in common, borders and a text box, is taken away: the mean of 2,187 cards, a byte per number.
const COMMON = Float32Array.from(Int8Array.from(atob('6/v/Cfv/C/sBEvgAFvj/Gfn/FfoA6f3+6PoD//oHCvwGCPsDBfsEC/sFBfoH2fsD8v0ADwIDFwX+Dwj6DAr7Fwb+EwIC4P4D9/z/DwT+EQn7BQz4BA35EQr7FAX/5v0C8PoAAQb+AQz89Qr69Qz6BAr8Awf/3v4D3/z/6AX+6gn74Qn54Ar66wf76QX+yv8A2/n8APv+Bfv+/fn9/fn8Cfn8Cvr80v748f79Pv0JP/4JNPwHM/wHQf0JRvwK7f8B//38S/8IS/8IPf4FPP4GS/0JUP4J9f8A4/76Q/4GRP8GNv8DNv4DRP0FQ/4E4f/7gQT/s/8BpwIAhAP5hAP5oQL/rQL8kwb8'), c => c.charCodeAt(0)), v => v * 0.1423 / 127), UPSIDE = upside(COMMON);
// The same upside down.
export function upside(f) { const n = f.length / 3, o = new Float32Array(f.length); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = f[(n - 1 - i) * 3 + c]; return o; }

export const LEAST = 12;                              // so many pieces have to be open for a card that is partly covered to be known again
const raw = new Float32Array(GX * GY * 3);
export function face(photo, quad, hidden = null) {
  pieces(photo, toMap(quad), 1, 1, 62, 87, GX, GY, raw);
  const out = new Float32Array(raw.length), n = GX * GY; let l = 0, open = n;
  if (hidden) for (let i = 0; i < n; i++) if (hidden[i]) raw[i * 3] = raw[i * 3 + 1] = raw[i * 3 + 2] = NaN;
  for (let c = 0; c < 3; c++) {
    let mean = 0, m = 0; for (let i = 0; i < n; i++) if (!Number.isNaN(raw[i * 3 + c])) { mean += raw[i * 3 + c]; m++; } if (m < (hidden ? LEAST : n * .6)) return null; mean /= m; open = hidden ? m : n;
    if (!hidden) for (let i = 0; i < n; i++) if (Number.isNaN(raw[i * 3 + c])) raw[i * 3 + c] = mean;
    // Without most of what is around each piece, a shadow or glare over half the card counts for little.
    let sum = 0, q = 0; for (let y = 0; y < GY; y++) for (let x = 0; x < GX; x++) { const w = raw[(y * GX + x) * 3 + c]; if (w !== w) continue; let s = 0, k = 0; for (let v = Math.max(0, y - 2); v <= Math.min(GY - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(GX - 1, x + 2); u++) { const o = raw[(v * GX + u) * 3 + c]; if (o === o) { s += o; k++; } } const e = w - .8 * s / k; out[(y * GX + x) * 3 + c] = e; sum += e; q += e * e; }
    sum /= open; const k = (c ? .6 : 1) / (Math.sqrt(Math.max(0, q / open - sum * sum)) + .04); for (let i = 0; i < n; i++) { if (raw[i * 3 + c] !== raw[i * 3 + c]) continue; const v = Math.max(-2.5, Math.min(2.5, (out[i * 3 + c] - sum) * k)); out[i * 3 + c] = v; l += v * v; }
  }
  l = Math.sqrt(open / n) / Math.sqrt(l || 1); let a = 0, b = 0; for (let i = 0; i < out.length; i++) { out[i] *= l; a += out[i] * COMMON[i]; b += out[i] * UPSIDE[i]; }
  const m = a < b ? UPSIDE : COMMON; l = 0; for (let i = 0; i < out.length; i++) { if (hidden?.[i / 3 | 0]) continue; out[i] -= m[i]; l += out[i] ** 2; }           // whichever way up it seems to be
  l = 1 / Math.sqrt(l || 1); for (let i = 0; i < out.length; i++) out[i] *= l;
  return out;
}
export function partly(a, b, hidden) { let s = 0, l = 0; for (let i = 0; i < a.length; i++) if (!hidden[i / 3 | 0]) { s += a[i] * b[i]; l += b[i] ** 2; } return s / Math.sqrt(l || 1); }
// over: true or false looks only that way round.
export function alike(a, b, over) {
  let s = 0, t = 0; const n = a.length, m = n / 3;
  if (over !== true) for (let i = 0; i < n; i++) s += a[i] * b[i];
  if (over !== false) for (let i = 0; i < m; i++) { const j = (m - 1 - i) * 3, k = i * 3; t += a[k] * b[j] + a[k + 1] * b[j + 1] + a[k + 2] * b[j + 2]; }
  return over === true || (over === undefined && t > s) ? { same: t, over: true } : { same: s, over: false };
}

// Pieces next to the card, 5 to 15 mm from its edge: above, below, left and right.
const RIM = [[0, -15, 63, -5, 4, 1], [0, 93, 63, 103, 4, 1], [-15, 0, -5, 88, 1, 6], [68, 0, 78, 88, 1, 6]];
const strip = new Float32Array(20 * 3);
export function around(photo, quad, others = []) {
  const H = toMap(quad), out = new Float32Array(20 * 3); let o = 0;
  for (const [x0, y0, x1, y1, nx, ny] of RIM) {
    pieces(photo, H, x0, y0, x1, y1, nx, ny, strip);
    for (let j = 0, i = 0; j < ny; j++) for (let k = 0; k < nx; k++, i += 3, o += 3) {
      const x = x0 + (k + .5) * (x1 - x0) / nx, y = y0 + (j + .5) * (y1 - y0) / ny, z = H[6] * x + H[7] * y + H[8], u = (H[0] * x + H[1] * y + H[2]) / z, v = (H[3] * x + H[4] * y + H[5]) / z, hidden = others.some(q => within(q, u, v));
      for (let c = 0; c < 3; c++) out[o + c] = hidden ? NaN : strip[i + c];
    }
  }
  return out;
}
const within = (q, x, y) => q.every(([a, b], i) => { const [c, d] = q[(i + 1) % 4]; return (c - a) * (y - b) - (d - b) * (x - a) > -.08 * Math.hypot(c - a, d - b) ** 2; });      // with a little room
