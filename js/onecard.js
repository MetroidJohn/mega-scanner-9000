// Looks up ONE card whose outline is known, for the Auto Scanner: many cards lie on a table, and all are to be known within a second or two.
//
// searchPage of search.js finds a card that lies up to 5 mm off, by trying 27 places and fitting many looks one by one, and it has to be told
// which way is up. Here the outline is right to about 1 mm, so one look at the place itself, both ways up together, is enough to drop nearly
// all of them. Only the few best are then fitted in their own best place, until none of the rest could still come near. That and kernel.js
// make it some fifty times faster; what is compared, and how, is the same as in search.js.
//
// Units: mm on the card, (0, 0) its middle. A pose { x, y, k, t, e, s } says how a card lies on the outline, as in search.js.
import { CARD_W, CARD_H, PITCH_X, PITCH_Y, describe } from './recognize.js';
import { LIMITS, kinOf } from './search.js';
import kernel from './kernel.js';

const GX = 32, GY = 48, PX = 8, PY = 12, PIECES = PX * PY, NUMBERS = 16 * 24 * 3, OFF = 14, AROUND = 6, EPS = .5; // as in search.js
const PPM = 3, RIM = 4;                              // the straightened card: pixels per mm, and mm shown around it
const WIDE = (CARD_W + 2 * RIM) * PPM, TALL = (CARD_H + 2 * RIM) * PPM, LINE = WIDE + 1;
// looks: how many are compared closely, of all ways up together; few: how many the plain first look keeps for its second half; fit: how many are
// fitted at most, and gain: how many points that may still bring one; wider: how many get a second look if no one is sure; same: the score from
// which on `check` says yes.
const LOOKS = 200, FEW = 4000, FIT = 12, GAIN = 45, WIDER = 120, SAME = .7;

// ---------- the photo ----------
// The exact map from mm on the card, from its top left corner, to four points clockwise.
function mapTo([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) {
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, det = ax * by - bx * ay, g = (sx * by - bx * sy) / det, h = (ax * sy - sx * ay) / det;
  return [(x1 - x0 + g * x1) / CARD_W, (x3 - x0 + h * x3) / CARD_H, x0, (y1 - y0 + g * y1) / CARD_W, (y3 - y0 + h * y3) / CARD_H, y0, g / CARD_W, h / CARD_H, 1];
}
const apply = (M, x, y) => { const z = M[6] * x + M[7] * y + M[8]; return [(M[0] * x + M[1] * y + M[2]) / z, (M[3] * x + M[4] * y + M[5]) / z]; };

// Where the straightened card's columns are cut: the rim, 16 cells of colour, the rim. Within a piece, steps in the photo are all alike.
const CUTS = Int32Array.from([0, ...Array.from({ length: 17 }, (_, i) => Math.round((RIM + CARD_W * i / 16) * PPM)), WIDE]), ROWS = Int8Array.from({ length: TALL }, (_, y) => { const j = Math.floor(((y + .5) / PPM - RIM) / CARD_H * 24); return j < 0 || j > 23 ? -1 : j; });
const many = Int32Array.from({ length: 16 * 24 }, (_, i) => (CUTS[i % 16 + 2] - CUTS[i % 16 + 1]) * ROWS.reduce((t, j) => t + (j === i >> 4), 0) * 256);

// The card straightened: sums of its brightness in V.light, so that the average of any box costs four lookups, and of the colours of 16 by 24
// cells in V.part. All in whole numbers: brightness in 1/16, colours in 1/256.
function straighten({ data, width: w, height: h }, M, { light, part }) {
  const px = data.byteOffset & 3 ? new Uint32Array(Uint8Array.from(data).buffer) : new Uint32Array(data.buffer, data.byteOffset, w * h), mx = (w - 1) * 65536 - 1, my = (h - 1) * 65536 - 1;
  part.fill(0);
  for (let y = 0; y < TALL; y++) {
    const Y = (y + .5) / PPM - RIM, line = ROWS[y], U = M[1] * Y + M[2], V = M[4] * Y + M[5], Z = M[7] * Y + M[8];
    let o = (y + 1) * LINE + 1, up = o - LINE, sum = 0, X = .5 / PPM - RIM, z = 1 / (M[6] * X + Z), u = ((M[0] * X + U) * z - .5) * 65536, v = ((M[3] * X + V) * z - .5) * 65536;
    for (let c = 0; c < 18; c++) {
      const from = CUTS[c], n = CUTS[c + 1] - from; X = (CUTS[c + 1] + .5) / PPM - RIM; z = 1 / (M[6] * X + Z);
      const u1 = ((M[0] * X + U) * z - .5) * 65536, v1 = ((M[3] * X + V) * z - .5) * 65536, du = (u1 - u) / n | 0, dv = (v1 - v) / n | 0; let r = 0, g = 0, b = 0;
      for (let i = 0, fu = u | 0, fv = v | 0; i < n; i++, fu = fu + du | 0, fv = fv + dv | 0) {
        // Beyond the edge of the photo, its last pixels stand in
        const x = fu < 0 ? 0 : fu > mx ? mx : fu, y = fv < 0 ? 0 : fv > my ? my : fv, p = (y >> 16) * w + (x >> 16) | 0, a = x >> 8 & 255, e = y >> 8 & 255, k3 = a * e >> 8, k1 = a - k3, k2 = e - k3, k0 = 256 - a - k2;
        // Four pixels, each one number; red and blue are far enough apart in it to be multiplied together
        const A = px[p], B = px[p + 1], C = px[p + w], D = px[p + w + 1], rb = (Math.imul(A & 0xff00ff, k0) + Math.imul(B & 0xff00ff, k1) | 0) + (Math.imul(C & 0xff00ff, k2) + Math.imul(D & 0xff00ff, k3) | 0) | 0;
        const G = (A >> 8 & 255) * k0 + (B >> 8 & 255) * k1 + (C >> 8 & 255) * k2 + (D >> 8 & 255) * k3 | 0, R = rb & 0xffff, S = rb >>> 16;
        r = r + R | 0; g = g + G | 0; b = b + S | 0; sum = sum + (R * 77 + G * 151 + S * 28 >> 12) | 0;
        light[o] = light[up] + sum | 0; o++; up++;
      }
      if (c && c < 17 && line >= 0) { const q = (line * 16 + c - 1) * 4; part[q] += r; part[q + 1] += g; part[q + 2] += b; }
      u = u1; v = v1;
    }
  }
}
// The same by the kernel, which gets the part of the photo that the card is in; a large card is left to the plain way. Then the average colours
// are in V.colours.
function straight(img, M, V, Q) {
  const { data, width: w, height: h } = img, K = Q.kernel; let xa = w, ya = h, xb = 0, yb = 0;
  if (K) for (const [x, y] of [[-RIM, -RIM], [CARD_W + RIM, -RIM], [CARD_W + RIM, CARD_H + RIM], [-RIM, CARD_H + RIM]]) { const [u, v] = apply(M, x, y); xa = Math.min(xa, u); ya = Math.min(ya, v); xb = Math.max(xb, u); yb = Math.max(yb, v); }
  xa = Math.max(0, Math.min(w - 2, Math.floor(xa) - 2)); ya = Math.max(0, Math.min(h - 2, Math.floor(ya) - 2)); xb = Math.max(xa + 2, Math.min(w, Math.ceil(xb) + 3)); yb = Math.max(ya + 2, Math.min(h, Math.ceil(yb) + 3));
  const n = xb - xa, m = yb - ya, { photo, map } = Q;
  if (!K || !(n * m * 4 <= photo.length)) straighten(img, M, V);
  else {
    for (let y = ya, o = 0; y < yb; y++, o += n * 4) photo.set(data.subarray((y * w + xa) * 4, (y * w + xb) * 4), o);
    for (let i = 0; i < 3; i++) { map[i] = M[i] - xa * M[6 + i]; map[3 + i] = M[3 + i] - ya * M[6 + i]; map[6 + i] = M[6 + i]; }
    V.part.fill(0); K.straighten(photo.byteOffset, n, m, map.byteOffset, Q.cuts.byteOffset, Q.rows.byteOffset, WIDE, TALL, PPM, RIM, V.light.byteOffset, V.part.byteOffset);
  }
  for (let q = 0; q < many.length; q++) for (let c = 0; c < 3; c++) V.colours[q * 3 + c] = V.part[q * 4 + c] / many[q];
}

// ---------- fingerprints ----------
const LOG = Float32Array.from({ length: 4097 }, (_, i) => Math.log(i / 16 + OFF)), PART = Float32Array.from({ length: 400 }, (_, i) => 1 / i);
const cells = new Float32Array(GX * GY), flat = new Float32Array(GX * GY), sums = new Float32Array((GX + 1) * (GY + 1));
const VIEW = Int16Array.from({ length: PIECES * 64 }, (_, n) => { const p = n >> 6, i = n & 63, clamp = (v, m) => Math.max(0, Math.min(m - 1, v)); return clamp((p / PX | 0) * 4 - 2 + (i >> 3), GY) * GX + clamp(p % PX * 4 - 2 + (i & 7), GX); });

// The pattern of every piece of a card lying at p, 8 numbers each, in u; which rows of `worth` it uses, by how strong it is; and in `bare` by how
// much u has to be multiplied to get what the photo really showed. This is look48 of search.js.
function seen({ light }, p, lib, out) {
  const Q = lib.quick;
  const wide = CARD_W * p.k * (1 + p.e) * PPM, tall = CARD_H * p.k * (1 - p.e) * PPM, ax = wide * Math.cos(p.t) / GX, ay = wide * Math.sin(p.t) / GX, bx = -tall * Math.sin(p.t + p.s) / GY, by = tall * Math.cos(p.t + p.s) / GY;
  const hx = wide / GX / 2, hy = tall / GY / 2, x0 = WIDE / 2 + p.x * PPM - (GX - 1) / 2 * ax - (GY - 1) / 2 * bx + .501, y0 = TALL / 2 + p.y * PPM - (GX - 1) / 2 * ay - (GY - 1) / 2 * by + .501; // a trace more than half, so that no rounding falls either way
  const { pattern, faint, contexts: C, photoSteps } = lib, { u, row, bare } = out, W = GX + 1;
  if (Q.kernel) { Q.kernel.seen(light.byteOffset, WIDE, TALL, x0, y0, ax, ay, bx, by, hx, hy, C, u.byteOffset, row.byteOffset, bare.byteOffset); return out; }
  for (let j = 0, i = 0; j < GY; j++) {
    let x = x0 + j * bx, y = y0 + j * by, t = 0;
    for (let n = 0; n < GX; n++, i++, x += ax, y += ay) {
      let xa = Math.floor(x - hx) | 0, xb = Math.floor(x + hx) | 0, ya = Math.floor(y - hy) | 0, yb = Math.floor(y + hy) | 0;
      if (xa < 0) xa = 0; else if (xa > WIDE - 1) xa = WIDE - 1;
      if (ya < 0) ya = 0; else if (ya > TALL - 1) ya = TALL - 1;
      if (xb > WIDE) xb = WIDE; if (xb <= xa) xb = xa + 1;
      if (yb > TALL) yb = TALL; if (yb <= ya) yb = ya + 1;
      const a = ya * LINE, b = yb * LINE, v = LOG[(light[b + xb] - light[a + xb] - light[b + xa] + light[a + xa] | 0) * PART[(xb - xa) * (yb - ya)] + .5 | 0];
      cells[i] = v; t += v; sums[(j + 1) * W + n + 1] = sums[j * W + n + 1] + t;
    }
  }
  for (let y = 0, i = 0; y < GY; y++) {
    const ya = y > AROUND ? y - AROUND : 0, yb = y + AROUND < GY ? y + AROUND + 1 : GY, A = ya * W, B = yb * W;
    for (let x = 0; x < GX; x++, i++) { const xa = x > AROUND ? x - AROUND : 0, xb = x + AROUND < GX ? x + AROUND + 1 : GX; flat[i] = cells[i] - (sums[B + xb] - sums[A + xb] - sums[B + xa] + sums[A + xa]) * PART[(yb - ya) * (xb - xa)]; }
  }
  for (let q = 0, o = 0; q < PIECES; q++, o += 8) {
    let l = 0, a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0, a5 = 0, a6 = 0, a7 = 0;
    for (let i = 0, e = 0, f = q * 64; i < 64; i++, e += 8) {
      const v = flat[VIEW[f + i]]; l += v * v;
      a0 += v * pattern[e]; a1 += v * pattern[e + 1]; a2 += v * pattern[e + 2]; a3 += v * pattern[e + 3]; a4 += v * pattern[e + 4]; a5 += v * pattern[e + 5]; a6 += v * pattern[e + 6]; a7 += v * pattern[e + 7];
    }
    l = 1 / (Math.sqrt(l) + EPS); const s = l * Math.sqrt(a0 * a0 + a1 * a1 + a2 * a2 + a3 * a3 + a4 * a4 + a5 * a5 + a6 * a6 + a7 * a7), k = l / (s + faint); bare[q] = 1 / k;
    u[o] = a0 * k; u[o + 1] = a1 * k; u[o + 2] = a2 * k; u[o + 3] = a3 * k; u[o + 4] = a4 * k; u[o + 5] = a5 * k; u[o + 6] = a6 * k; u[o + 7] = a7 * k;
    let c = 0; while (c < C - 1 && s >= photoSteps[c]) c++; row[q] = c * C * 40;
  }
  return out;
}

// How well a look fits, in points; r: how alike each piece is.
function points({ u, row }, lib, look, r) {
  const { typical: T, kind, worth, close } = lib; let t = 0;
  for (let q = 0, o = 0, at = look * PIECES; q < PIECES; q++, o += 8, at++) {
    const code = close[at], c = code * 8, v = u[o] * T[c] + u[o + 1] * T[c + 1] + u[o + 2] * T[c + 2] + u[o + 3] * T[c + 3] + u[o + 4] * T[c + 4] + u[o + 5] * T[c + 5] + u[o + 6] * T[c + 6] + u[o + 7] * T[c + 7];
    let b = (v + 1) * 20 | 0; if (b < 0) b = 0; else if (b > 39) b = 39;
    t += worth[row[q] + kind[code] * 40 + b]; if (r) r[q] = v;
  }
  return t;
}

// The same for many looks at once.
function rate(a, lib, looks) {
  const { kernel: K, looks: some, rates } = lib.quick; if (!K) return looks.map(l => points(a, lib, l, null));
  some.set(looks); K.rate(a.u.byteOffset, a.row.byteOffset, lib.close.byteOffset, some.byteOffset, looks.length, rates.byteOffset); return Array.from(rates.subarray(0, looks.length));
}

// ---------- the first look ----------
const seen16 = new Float32Array(NUMBERS);
// The short prints of the card as it lies and upside down: then the same cells come in the opposite order. Whole numbers, with room for `ways` prints.
function shortPrints({ colours }, ways, lib) {
  const x = describe(colours, 16, 24, null, seen16), { W, base, D, quick: Q } = lib, { less, prints } = Q, N = x.length, v = Q.sum;
  ways.forEach((upside, w) => {
    for (let i = 0, j = upside ? N - 3 : 0; i < N; i += 3, j += upside ? -3 : 3) { less[i] = x[j] - base[i]; less[i + 1] = x[j + 1] - base[i + 1]; less[i + 2] = x[j + 2] - base[i + 2]; }
    if (Q.kernel) Q.kernel.shorten(less.byteOffset, Q.W.byteOffset, D, v.byteOffset);
    else { v.fill(0); for (let i = 0, o = 0; i < N; i++, o += D) { const a = less[i]; for (let d = 0; d < D; d += 4) { v[d] += a * W[o + d]; v[d + 1] += a * W[o + d + 1]; v[d + 2] += a * W[o + d + 2]; v[d + 3] += a * W[o + d + 3]; } } }
    let l = 0; for (const a of v) l += a * a;
    l = 127 / Math.sqrt(l); for (let d = 0; d < D; d++) prints[w * D + d] = Math.round(v[d] * l);
  });
  return prints;
}

// ---------- fitting ----------
const STEP = [.5, .5, .012, .012, .01, .014], NAMES = ['x', 'y', 'k', 't', 'e', 's'], M6 = 6;
// What is needed to move a card that lies at p a little: how each piece changes when all of it moves to the right or down (by .5 mm), and
// how each piece moves when the card is moved, sized, turned or skewed. A piece is so small that this is all that happens to it.
function around(V, p, at, lib) {
  const [a, b, c, d] = [['x', 1], ['x', -1], ['y', 1], ['y', -1]].map(([n, s], i) => seen(V, { ...p, [n]: p[n] + s * .5 }, lib, lib.quick.near[i]).u), gx = a.map((v, i) => (v - b[i]) / 2), gy = c.map((v, i) => (v - d[i]) / 2);
  const mx = new Float32Array(PIECES * M6), my = new Float32Array(PIECES * M6), gg = new Float32Array(PIECES * 3), ct = Math.cos(p.t), st = Math.sin(p.t), cs = Math.cos(p.t + p.s), ss = Math.sin(p.t + p.s);
  for (let q = 0; q < PIECES; q++) {
    const X = ((q % PX + .5) / PX - .5) * CARD_W * p.k * (1 + p.e), Y = ((Math.floor(q / PX) + .5) / PY - .5) * CARD_H * p.k * (1 - p.e), x1 = X * ct, y1 = X * st, x2 = -Y * ss, y2 = Y * cs;
    const vx = [1, 0, (x1 + x2) / p.k, -(y1 + y2), x1 - x2, -y2], vy = [0, 1, (y1 + y2) / p.k, x1 + x2, y1 - y2, x2];
    for (let i = 0; i < M6; i++) { mx[q * M6 + i] = vx[i] * STEP[i] / .5; my[q * M6 + i] = vy[i] * STEP[i] / .5; }
    for (let k = q * 8; k < q * 8 + 8; k++) { gg[q * 3] += gx[k] * gx[k]; gg[q * 3 + 1] += gx[k] * gy[k]; gg[q * 3 + 2] += gy[k] * gy[k]; }
  }
  return { gx, gy, gg, mx, my };
}
const likes = new Float32Array(PIECES), A = Array.from({ length: M6 }, () => new Float64Array(M6 + 1));
// One step of least squares from p towards the place where this look fits best; pieces that do not agree count for little.
function closer({ gx, gy, gg, mx, my }, p, at, lib, look) {
  const { typical: T, close } = lib, { u } = at; for (const l of A) l.fill(0);
  for (let q = 0; q < PIECES; q++) {
    const r = likes[q], w = r > 0 ? r * r : 0; if (w < .01) continue;
    const c = close[look * PIECES + q] * 8, o = q * 8, m = q * M6; let ex = 0, ey = 0;
    for (let k = 0; k < 8; k++) { const e = T[c + k] - u[o + k]; ex += e * gx[o + k]; ey += e * gy[o + k]; }
    const xx = gg[q * 3] * w, xy = gg[q * 3 + 1] * w, yy = gg[q * 3 + 2] * w; ex *= w; ey *= w;
    for (let i = 0; i < M6; i++) { const X = mx[m + i], Y = my[m + i], a = X * xx + Y * xy, b = X * xy + Y * yy, l = A[i]; l[M6] += X * ex + Y * ey; for (let j = i; j < M6; j++) l[j] += a * mx[m + j] + b * my[m + j]; }
  }
  let trace = 0; for (let i = 0; i < M6; i++) { trace += A[i][i]; for (let j = 0; j < i; j++) A[i][j] = A[j][i]; }
  for (let i = 0; i < M6; i++) A[i][i] += trace / M6 * .05 + 1e-6;
  for (let i = 0; i < M6; i++) for (let j = 0; j < M6; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let c = i; c <= M6; c++) A[j][c] -= f * A[i][c]; }
  const out = { ...p }; for (let i = 0; i < M6; i++) out[NAMES[i]] += Math.max(-2, Math.min(2, A[i][M6] / A[i][i])) * STEP[i];
  return out;
}

// ---------- the first look at all cards there are ----------
// Two looks side by side in one number, so that one multiplication does for both: no sum of products can grow beyond 16 bits, because
// all prints are only so long. Made once for a library, of the numbers that tell most.
const HALF = 32, BLOCK = 4096;
function packed({ n, first }) {
  const m = n + 1 >> 1, out = new Int32Array(m * HALF);
  for (let d = 0, o = 0; d < HALF; d++) for (let i = 0; i < m; i++, o++) out[o] = first[d * n + 2 * i] + (2 * i + 1 < n ? first[d * n + 2 * i + 1] : 0) * 65536;
  return out;
}
// The looks most like the print that begins at q[at], as [score, look], some `want` of them: by the better half of the numbers, then the best of them by all.
function likely(q, at, lib, want) {
  const { n, first, D, quick: Q } = lib, m = n + 1 >> 1, two = Q.two ||= packed(lib), sum = Q.pairs ||= new Int32Array(m), count = new Int32Array(1024), out = []; sum.fill(0);
  for (let s = 0; s < m; s += BLOCK) for (let d = 0, e = Math.min(m, s + BLOCK); d < HALF; d += 4) {
    const q0 = q[at + d], q1 = q[at + d + 1], q2 = q[at + d + 2], q3 = q[at + d + 3], a = d * m, b = a + m, c = b + m, g = c + m;
    for (let i = s; i < e; i++) sum[i] = (sum[i] + Math.imul(q0, two[a + i]) | 0) + (Math.imul(q1, two[b + i]) + Math.imul(q2, two[c + i]) | 0) + Math.imul(q3, two[g + i]) | 0;
  }
  // How many reach each height, and from which on there are few enough
  for (let i = 0; i < m; i++) { const v = sum[i], lo = v << 16 >> 16, hi = v - lo >> 16; if (lo > 0) count[lo >> 5]++; if (hi > 0) count[hi >> 5]++; }
  let bar = 1023, some = 0; while (bar > 0 && some + count[bar] < FEW) some += count[bar--]; bar = bar + 1 << 5;
  for (let i = 0; i < m; i++) { const v = sum[i], lo = v << 16 >> 16, hi = v - lo >> 16; if (lo >= bar) out.push([lo, 2 * i]); if (hi >= bar && 2 * i + 1 < n) out.push([hi, 2 * i + 1]); }
  for (let d = HALF; d < D; d++) { const a = q[at + d], o = d * n; for (const c of out) c[0] += a * first[o + c[1]]; }
  return out.sort((a, b) => b[0] - a[0]).slice(0, want);
}
// The same for the first `ways` prints, two at a time if the kernel does it: a list for each
function likeliest(q, ways, lib, want) {
  const { n, first, D, quick: { kernel: K, wide, list, len } } = lib, out = []; if (!K) { for (let w = 0; w < ways; w++) out.push(likely(q, w * D, lib, want)); return out; }
  wide.set(q.subarray(0, 2 * D)); if (ways < 2) wide.fill(0, D);
  K.scan(first.byteOffset, n, D, wide.byteOffset, want, ROOM, list.byteOffset, len.byteOffset);
  for (let w = 0; w < ways; w++) { const l = []; for (let i = 0, o = w * ROOM * 2; i < len[w]; i++, o += 2) l.push([list[o], list[o + 1]]); out.push(l.sort((a, b) => b[0] - a[0]).slice(0, want)); }
  return out;
}

// ---------- the kernel ----------
// kernel.c does the long sums several times faster, but only on arrays in a memory of its own. So the library's large arrays move there, for
// everyone who uses them, and what is worked on here lies there too. Where the kernel cannot run, the plain functions do it all.
const ROOM = 4096, PHOTO = 1024 * 1024 * 2;         // looks a list has room for while it is made; bytes for the part of the photo that a card is in
function prepare(lib, use = true) {
  if (lib.K !== 8 || lib.D % 16) throw new Error('This library needs a newer version of the app.');
  let K = null, buffer, top = 0; const { n, D } = lib, size = n * (D + PIECES) + PHOTO + 8 * LINE * (TALL + 1) + 8 * NUMBERS * D + 1e6;
  if (use) try {
    const pages = Math.ceil(size / 65536), memory = new WebAssembly.Memory({ initial: pages, maximum: pages });
    K = new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(kernel), c => c.charCodeAt(0))), { env: { memory } }).exports; buffer = memory.buffer; top = K.__heap_base.value;
  } catch { K = null; }
  const make = (Kind, n) => { if (!K) return new Kind(n); top = top + 15 & ~15; const a = new Kind(buffer, top, n); top += a.byteLength; return a; }, put = (Kind, from) => { const a = make(Kind, from.length); a.set(from); return a; };
  const numbers = () => ({ u: make(Float32Array, PIECES * 8), row: make(Int32Array, PIECES), bare: make(Float32Array, PIECES) });
  const Q = { kernel: K, spare: Array.from({ length: FIT }, numbers), views: [0, 1].map(() => ({ light: make(Int32Array, LINE * (TALL + 1)), part: make(Int32Array, 16 * 24 * 4), colours: new Float32Array(NUMBERS) })), at: [0, 1, 2, 3].map(numbers), near: [0, 1, 2, 3].map(numbers), own: numbers(),
    less: make(Float32Array, NUMBERS), sum: make(Float32Array, D), prints: new Int8Array(2 * D), looks: make(Int32Array, ROOM), rates: make(Float32Array, ROOM) };
  if (K) {
    Object.assign(Q, { photo: make(Uint8Array, PHOTO), map: make(Float64Array, 9), cuts: put(Int32Array, CUTS), rows: put(Int8Array, ROWS), W: put(Float32Array, lib.W), wide: make(Int16Array, 2 * D), list: make(Int32Array, 4 * ROOM), len: make(Int32Array, 2) });
    lib.first = put(Int8Array, lib.first); lib.close = put(Uint8Array, lib.close);
    [[LOG, Float32Array], [PART, Float32Array], [lib.pattern, Float32Array], [lib.typical, Float32Array], [lib.worth, Float32Array], [Int32Array.from(lib.kind, k => k * 40), Int32Array], [[lib.faint], Float32Array], [lib.photoSteps, Float32Array]].forEach(([from, Kind], k) => new Kind(buffer, K.table(k), from.length).set(from));
  }
  return Q;
}
// ---------- looking up ----------
const FULL = 90, RANGE = 330, share = t => Math.max(0, 1 + (t - FULL) / RANGE), FLAT = { x: 0, y: 0, k: 1, t: 0, e: 0, s: 0 }, OVER = { ...FLAT, t: Math.PI }; // points and scores as in search.js; a card that lies as its outline says, or upside down

// Fits a look, that has `score` points at p0, in its own best place. a: what is seen at p0. Returns { score, p }.
function fit(V, w, p0, a, lib, look, score) {
  const { own } = lib.quick; let p = p0, q = p0, now = a; points(a, lib, look, likes);
  for (let r = 0; r < 2; r++) {
    q = closer(w, q, now, lib, look); now = seen(V, q, lib, own); const s = points(now, lib, look, likes);
    if (s <= score) break;
    score = s; p = q;
  }
  return { score, p };
}

// How strongly the photo shows the patterns of this look, next to how strongly its print does.
function contrast(V, p, lib, look) {
  const { u, bare } = seen(V, p, lib, lib.quick.own), { typical: T, close, strong } = lib; let t = 0;
  for (let q = 0; q < PIECES; q++) { const c = close[look * PIECES + q] * 8, o = q * 8; let a = 0, l = 0; for (let k = 0; k < 8; k++) { a += u[o + k] * T[c + k]; l += T[c + k] ** 2; } t += a * bare[q] / Math.sqrt(l || 1); }
  return Math.max(0, t / PIECES / (strong[look] / 8));
}

// What is given out about a card that lies at p on the outline begun at corner `turn`: { turn, map, pose, corners }, seen the right way up.
function placed(corners, turn, side, p) {
  const M = mapTo([0, 1, 2, 3].map(i => corners[(i + turn) % 4])), c = [(PITCH_X - CARD_W) / 2, (PITCH_Y - CARD_H) / 2], half = turn !== side;
  const { x, y, k, t, e, s } = half ? { ...p, x: -p.x, y: -p.y, t: p.t - Math.PI } : p, w = CARD_W * k * (1 + e) / 2, h = CARD_H * k * (1 - e) / 2, ax = w * Math.cos(t), ay = w * Math.sin(t), bx = -h * Math.sin(t + s), by = h * Math.cos(t + s);
  const map = [0, 3, 6].flatMap(i => [M[i], M[i + 1], M[i + 2] - M[i] * c[0] - M[i + 1] * c[1]]);
  return { turn, map: map.map(v => v / map[8]), pose: { dx: x, dy: y, k, t, e, s }, corners: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => apply(M, CARD_W / 2 + x + a * ax + b * bx, CARD_H / 2 + y + a * ay + b * by)) };
}

// Far enough ahead of all others to be sure? A little stricter than search.js with a poor match: among thousands of cards that the library does
// not hold, tokens for instance, nearly all that were taken for another one had less than .7.
const sure = (score, margin) => margin >= .1 + Math.max(0, .7 - score) * 1.5;
// Fits the best of the looks found, each in its own best place, until none of the rest could still come near; then they are in order again.
function settle(found, at, lib) {
  found.sort((a, b) => b.score - a.score); let best = -1e9, n = 0; const fits = new Map();
  for (; n < Math.min(FIT, found.length); n++) {
    const f = found[n]; if (n > 1 && f.score + GAIN < best - .1 * RANGE) break;
    const { V } = at[f.turn], { p } = f; let w = fits.get(p); if (!w) { const a = p === at[f.turn].p ? at[f.turn].a : seen(V, p, lib, lib.quick.spare[fits.size]); fits.set(p, w = { a, ...around(V, p, a, lib) }); }
    Object.assign(f, fit(V, w, p, w.a, lib, f.look, f.score)); if (f.score > best) best = f.score;
  }
  found.sort((a, b) => b.score - a.score); return n;
}
// How many points the best look is ahead of the best one with other art.
const ahead = ([b, ...rest], lib) => { const other = rest.find(f => lib.art[f.look] !== lib.art[b.look]); return other ? b.score - other.score : 99; };
// Not sure: then perhaps the outline is not as good as it should be, and the better looks are tried in more places around it.
function wider(found, at, turns, lib) {
  for (const turn of turns) {
    const { V, p: p0 } = at[turn], mine = found.slice(0, WIDER).filter(f => f.turn === turn), looks = mine.map(f => f.look); if (!mine.length) continue;
    for (const k of [0, -.03, .03]) for (const y of [0, -1.4, 1.4]) for (const x of [0, -1.4, 1.4]) if (x || y || k) {
      const p = { ...p0, x: x, y: y, k: 1 + k }, rated = rate(seen(V, p, lib, lib.quick.near[0]), lib, looks);
      mine.forEach((f, i) => { if (rated[i] > f.score) { f.score = rated[i]; f.p = p; } });
    }
  }
  return settle(found, at, lib);
}

// img: { data: RGBA, width, height }. corners: the card's four corners in the photo, clockwise, right to about 1 mm. lib: the open library.
// turns: which of them may be the card's own top left one, by number. If the first side is a short one, that is 0 or 2; else 1 or 3. hint: looks
// that are compared closely in any case, such as the candidates of an earlier picture of this card.
// Returns what searchPage of search.js does for a pocket, and also: turn, the number of the corner that is the card's own top left; map, from
// page mm of a page with this one pocket to the photo, the right way up, which `pose` belongs to; and corners, the outline as it was
// found more exactly, from the card's own top left.
export function lookUp(img, corners, lib, { turns = [0, 2], hint = [] } = {}) {
  const at = [], list = [], Q = lib.quick ||= prepare(lib);
  for (const side of [0, 1]) {
    const mine = turns.filter(t => t % 2 === side), V = Q.views[side]; if (!mine.length) continue;
    straight(img, mapTo([0, 1, 2, 3].map(i => corners[(i + side) % 4])), V, Q);
    const first = likeliest(shortPrints(V, mine.map(t => t > 1), lib), mine.length, lib, LOOKS);
    mine.forEach((turn, w) => {
      const p = turn > 1 ? OVER : FLAT; at[turn] = { V, p, a: seen(V, p, lib, Q.at[turn]) };
      for (const [first_, look] of first[w]) list.push({ first: first_, look, turn });
      for (const look of hint) if (look >= 0 && look < lib.n && !first[w].some(c => c[1] === look)) list.push({ first: 1e9, look, turn });
    });
  }
  list.sort((a, b) => b.first - a.first); if (list.length > LOOKS) list.length = LOOKS;
  const found = turns.flatMap(turn => { const mine = list.filter(c => c.turn === turn), rated = rate(at[turn].a, lib, mine.map(c => c.look)); return mine.map(({ look }, i) => ({ look, turn, score: rated[i], p: at[turn].p })); }).sort((a, b) => b.score - a.score);
  if (!found.length) return { status: 'empty', look: null, score: 0, margin: 0, ...placed(corners, turns[0], turns[0] % 2, at[turns[0]].p), contrast: 0, candidates: [], fitted: 0 }; // not even a trace of a picture
  let n = settle(found, at, lib);
  if (ahead(found, lib) < .15 * RANGE && share(found[0].score) < .8) n += wider(found, at, turns, lib);
  const [b] = found, margin = ahead(found, lib) / RANGE, score = share(b.score), side = b.turn % 2;
  const status = sure(score, margin) ? 'sure' : score < LIMITS.empty ? 'empty' : 'check', arts = new Set(), first = [], more = [];
  for (const f of found) { const a = lib.art[f.look]; (arts.has(a) ? more : first).push({ look: f.look, score: share(f.score) }); arts.add(a); if (first.length > 5) break; }
  return { status, look: status === 'empty' ? null : b.look, kin: kinOf(found, lib), score, margin, ...placed(corners, b.turn, side, b.p), contrast: contrast(at[b.turn].V, b.p, lib, b.look), candidates: first.concat(more).slice(0, 6), fitted: n };
}

// Is the card with these corners (as for lookUp, in another picture) still the one that shows this look? Much quicker than looking it up.
// Returns { same, score, turn }. A no means another card, or one that cannot be made out here: below .5 it is hardly ever that card, in between it
// may be blurred or covered.
export function check(img, corners, lib, look, { turns = [0, 2] } = {}) {
  let best = null; const Q = lib.quick ||= prepare(lib); if (!(look >= 0 && look < lib.n)) return { same: false, score: 0, turn: turns[0] };
  for (const side of [0, 1]) {
    const mine = turns.filter(t => t % 2 === side), V = Q.views[side]; if (!mine.length) continue;
    straight(img, mapTo([0, 1, 2, 3].map(i => corners[(i + side) % 4])), V, Q);
    for (const turn of mine) { const p = turn > 1 ? OVER : FLAT, a = seen(V, p, lib, Q.at[turn]), score = points(a, lib, look, null); if (!best || score > best.score) best = { turn, V, p, a, score }; }
  }
  const { V, p, a, turn, score: s } = best, { score } = fit(V, around(V, p, a, lib), p, a, lib, look, s);
  return { same: share(score) >= SAME, score: share(score), turn };
}
export const parts = { mapTo, apply, straighten, straight, seen, points, rate, shortPrints, around, closer, likely, likeliest, fit, placed, contrast, share, prepare, likes, FLAT, OVER, WIDE, TALL, LINE, PPM, RIM };
