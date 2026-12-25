// How the camera's picture moves: from tiny grey copies of one picture after another, so quick that it keeps up with the camera. The auto scanner takes a moment to
// find the cards in a picture; meanwhile the phone has moved on, and with this the outlines move along.
//
//   const drift = makeDrift(w, h)       the size of the copies, about 96 by 72
//   drift.feed(id, grey)                the next picture: w * h numbers. ids go up
//   drift.since(id, ahead)              how the picture has moved since that one, as nine numbers in the copy's pixels: x' = (m0 x + m1 y + m2) / (m6 x + m7 y + m8), and
//                                       y' likewise with m3, m4, m5; null if that is not known, because it moved too fast or everything has changed.
//                                       ahead: how many pictures further the screen will be by the time that this is shown
//   drift.between(a, b)                 the same from one earlier picture to another
//
// The table is flat, so its picture moves like a flat thing seen in perspective: eight numbers. They are found by least squares on what changes from one copy to the
// next; on a coarse copy only a shift, a turn and a size, then on finer ones all of them. What does not fit in, such as a hand, soon counts for little.
const LEVELS = 3, UNIT = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const mul = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j])), one = m => m.map(v => v / m[8]);
const inv = ([a, b, c, d, e, f, g, h, i]) => one([e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]);

// A copy without the slow changes from place to place, so that shade and exposure do not matter; then half the size, twice. Of each, the places where something is to be
// seen, with the slopes there.
function prepare(grey, w, h) {
  const R = 6, W = w + 1, S = new Float32Array(W * (h + 1)), L = new Float32Array(w * h); let d = new Float32Array(w * h); const out = [];
  for (let i = 0; i < L.length; i++) L[i] = Math.log(grey[i] + 14);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0, t = 0; x < w; x++, i++) { t += L[i]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + t; }
  for (let y = 0, i = 0; y < h; y++) { const a = Math.max(0, y - R), b = Math.min(h, y + R + 1); for (let x = 0; x < w; x++, i++) { const c = Math.max(0, x - R), e = Math.min(w, x + R + 1); d[i] = L[i] - (S[b * W + e] - S[a * W + e] - S[b * W + c] + S[a * W + c]) / ((b - a) * (e - c)); } }
  for (let n = 0; n < LEVELS; n++) {
    const at = [], k = 2 / w; let sum = 0; const g = new Float32Array(w * h);
    for (let y = 1; y < h - 1; y++) for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) sum += g[i] = Math.abs(d[i + 1] - d[i - 1]) + Math.abs(d[i + w] - d[i - w]);
    const bar = .7 * sum / (w * h); for (let y = 1; y < h - 1; y++) for (let x = 1 + (n ? 0 : y & 1), i = y * w + x; x < w - 1; x += n ? 1 : 2, i += n ? 1 : 2) if (g[i] > bar) at.push(i);
    // Eight slopes for each such place: shift right and down, size, turn; stretch, skew, and the two of perspective
    const J = new Float32Array(at.length * 8), px = new Float32Array(at.length), py = new Float32Array(at.length), v = new Float32Array(at.length);
    at.forEach((i, q) => { const X = (d[i + 1] - d[i - 1]) / 2, Y = (d[i + w] - d[i - w]) / 2, x = (i % w - (w - 1) / 2) * k, y = ((i / w | 0) - (h - 1) / 2) * k, r = X * x + Y * y, o = q * 8; px[q] = x; py[q] = y; v[q] = d[i]; J[o] = X; J[o + 1] = Y; J[o + 2] = r; J[o + 3] = Y * x - X * y; J[o + 4] = X * x - Y * y; J[o + 5] = X * y + Y * x; J[o + 6] = -x * r; J[o + 7] = -y * r; });
    out.push({ d, w, h, k, J, px, py, v });
    const a = w >> 1, b = h >> 1, e = new Float32Array(a * b); for (let y = 0, i = 0; y < b; y++) for (let x = 0; x < a; x++, i++) { const p = 2 * y * w + 2 * x; e[i] = (d[p] + d[p + 1] + d[p + w] + d[p + w + 1]) / 4; } d = e; w = a; h = b;
  }
  return out;
}

// How copy B has moved against copy A, starting from a guess; coordinates from -1 to 1 across. Returns the move, and how well it explains what is seen, 0 to 1.
const M = Array.from({ length: 8 }, () => new Float64Array(9));
function step(A, B, H) {
  let fits = 0;
  for (let n = LEVELS - 1; n >= 0; n--) {
    const { w, h, k, J, px, py, v } = A[n], e = B[n].d, cx = (w - 1) / 2, cy = (h - 1) / 2, N = px.length, D = n === LEVELS - 1 ? 4 : 8, res = new Float32Array(N);
    if (N < 40) return { H, fits: 0 };
    for (let round = 0; round < (n ? 4 : 2); round++) {
      let spread = 0, count = 0, sum = 0, all = 0;
      for (let q = 0; q < N; q++) {
        const x = px[q], y = py[q], z = 1 / (H[6] * x + H[7] * y + H[8]), a = (H[0] * x + H[1] * y + H[2]) * z / k + cx, b = (H[3] * x + H[4] * y + H[5]) * z / k + cy;
        if (!(a >= 0 && b >= 0 && a < w - 1 && b < h - 1)) { res[q] = 99; continue; }
        const i = a | 0, j = b | 0, s = a - i, t = b - j, p = j * w + i, r = (e[p] * (1 - s) + e[p + 1] * s) * (1 - t) + (e[p + w] * (1 - s) + e[p + w + 1] * s) * t - v[q]; res[q] = r; spread += r < 0 ? -r : r; count++;
      }
      if (count < 30) return { H, fits: 0 };
      const tol = 1 / (1.4 * spread / count + .004); for (let i = 0; i < D; i++) M[i].fill(0);
      for (let q = 0, o = 0; q < N; q++, o += 8) {
        const r = res[q]; if (r === 99) continue; const f = 1 / (1 + (r * tol) ** 2); sum += f * v[q] * v[q]; all += f * r * r;
        for (let i = 0; i < D; i++) { const g = f * J[o + i], m = M[i]; for (let j = i; j < D; j++) m[j] += g * J[o + j]; m[8] -= g * r; }
      }
      const trace = (M[2][2] + M[3][3]) / 2;
      for (let i = 0; i < D; i++) { for (let j = 0; j < i; j++) M[i][j] = M[j][i]; M[i][i] = M[i][i] * 1.001 + 1e-9 + (i > 3 ? trace * .02 : 0); }
      for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) if (j !== i) { const f = M[j][i] / M[i][i]; if (f) { for (let c = i; c < D; c++) M[j][c] -= f * M[i][c]; M[j][8] -= f * M[i][8]; } }
      const s = Array.from({ length: 8 }, (_, i) => i < D ? Math.max(-.15, Math.min(.15, M[i][8] / M[i][i] * k)) : 0);
      // a small move of the first copy, before the one that is known so far
      H = one(mul(H, [1 + s[2] + s[4], -s[3] + s[5], s[0], s[3] + s[5], 1 + s[2] - s[4], s[1], s[6], s[7], 1])); fits = sum / (sum + all + 1e-9);
      if (Math.hypot(s[0], s[1]) < .02 * k && Math.hypot(s[2], s[3]) < .01 * k) break;
    }
  }
  return { H, fits };
}

export function makeDrift(w, h) {
  let last = null, way = UNIT; const at = new Map(), k = 2 / w, IN = [k, 0, -(w - 1) / w, 0, k, -(h - 1) / w, 0, 0, 1], OUT = inv(IN);          // at: the whole move up to each picture
  const far = m => Math.max(...[[-1, -h / w], [1, -h / w], [1, h / w], [-1, h / w]].map(([x, y]) => { const z = m[6] * x + m[7] * y + m[8]; return z > .3 ? Math.hypot((m[0] * x + m[1] * y + m[2]) / z - x, (m[3] * x + m[4] * y + m[5]) / z - y) : 9; }));
  return {
    feed(id, grey) {
      const now = prepare(grey, w, h);
      if (last) {
        let best = step(last.now, now, way); if (best.fits < .6 && way !== UNIT) { const other = step(last.now, now, UNIT); if (other.fits > best.fits) best = other; }
        if (best.fits > .4 && far(best.H) < .9) { way = best.H; at.set(id, one(mul(way, at.get(last.id)))); } else { at.clear(); way = UNIT; at.set(id, UNIT); }      // lost: from here on anew
      } else at.set(id, UNIT);
      last = { now, id }; for (const key of at.keys()) { if (at.size < 120) break; at.delete(key); }
    },
    since(id, ahead = 0) {
      if (!last || !at.has(id)) return null;
      const m = mul(at.get(last.id), inv(at.get(id))); return one(mul(OUT, mul(mul(way.map((v, i) => UNIT[i] + (v - UNIT[i]) * ahead), m), IN)));
    },
    between: (a, b) => at.has(a) && at.has(b) ? one(mul(OUT, mul(mul(at.get(b), inv(at.get(a))), IN))) : null,
  };
}
