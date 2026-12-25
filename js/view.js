// Where a table is, seen from the camera: from cards that lie on it, whose size is known.
//
// Table: mm, flat. Card: { x, y, t }, its middle and its turn. Picture: px, the camera looking through its middle.
// View: { R: 3 by 3 turn, T: where the table's (0, 0) is from the camera, f: focal length in px, cx, cy }. Six numbers say it all, so a view fitted to one
// or two cards also holds a hand's breadth further, which a free homography does not.

export const CARD = [[-31.5, -44], [31.5, -44], [31.5, 44], [-31.5, 44]];
export const outline = ({ x, y, t }) => { const c = Math.cos(t), s = Math.sin(t); return CARD.map(([a, b]) => [x + a * c - b * s, y + a * s + b * c]); };
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));   // an angle between -180 and 180 degrees

// What part of card a card b lies on, or under.
export function shared(a, b) {
  const c = Math.cos(b.t), s = Math.sin(b.t), C = Math.cos(a.t), S = Math.sin(a.t); if (Math.hypot(a.x - b.x, a.y - b.y) > 108) return 0; let n = 0;
  for (let j = 0; j < 9; j++) for (let i = 0; i < 7; i++) { const u = i * 9 - 27, v = (j + .5) * 88 / 9 - 44, x = a.x + u * C - v * S - b.x, y = a.y + u * S + v * C - b.y; if (Math.abs(x * c + y * s) < 31.5 && Math.abs(y * c - x * s) < 44) n++; }
  return n / 63;
}

// Which of the 8 by 11 pieces of card a (face of outline.js) lie under one of these cards, at least in part.
export function under(a, on) {
  const out = new Uint8Array(88), C = Math.cos(a.t), S = Math.sin(a.t);
  for (const b of on) { if (Math.hypot(a.x - b.x, a.y - b.y) > 108) continue; const c = Math.cos(b.t), s = Math.sin(b.t); for (let i = 0; i < 88; i++) { const u = (i % 8 + .5) * 61 / 8 - 30.5, v = ((i >> 3) + .5) * 86 / 11 - 43, x = a.x + u * C - v * S - b.x, y = a.y + u * S + v * C - b.y; if (Math.abs(x * c + y * s) < 34.5 && Math.abs(y * c - x * s) < 47) out[i] = 1; } }
  return out;
}
// What part of an outline, in pixels, lies in a picture of w by h.
export function within(quad, w, h) {
  let q = quad; for (const [i, side, at] of [[0, 1, 0], [0, -1, w], [1, 1, 0], [1, -1, h]]) {
    q = q.flatMap((a, n) => { const b = q[(n + 1) % q.length], p = side * (a[i] - at) >= 0, r = side * (b[i] - at) >= 0, t = (at - a[i]) / (b[i] - a[i] || 1e-9), m = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; return p ? r ? [b] : [m] : r ? [m, b] : []; });
    if (q.length < 3) return 0;
  }
  return Math.min(1, Math.abs(area(q) / area(quad)));
}

export const see = ({ R, T, f, cx, cy }, x, y) => { const z = R[6] * x + R[7] * y + T[2]; return [f * (R[0] * x + R[1] * y + T[0]) / z + cx, f * (R[3] * x + R[4] * y + T[1]) / z + cy]; };
// The place on the table that is seen at a pixel.
export function hit({ R, T, f, cx, cy }, u, v) {
  const a = (u - cx) / f, b = (v - cy) / f, p = R[0] - a * R[6], q = R[1] - a * R[7], r = a * T[2] - T[0], s = R[3] - b * R[6], t = R[4] - b * R[7], w = b * T[2] - T[1], d = p * t - q * s;
  return [(r * t - q * w) / d, (p * w - r * s) / d];
}
// The card whose corners are at these four places on the table, as nearly as a card can be.
export function lying(q) {
  const x = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, y = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4; let c = 0, s = 0;
  CARD.forEach(([a, b], i) => { const u = q[i][0] - x, v = q[i][1] - y; c += a * u + b * v; s += a * v - b * u; });
  return { x, y, t: Math.atan2(s, c) };
}
export const onTable = (view, quad) => lying(quad.map(([u, v]) => hit(view, u, v)));

const turnBy = (R, [a, b, c]) => {                    // R after a further small turn about the camera's three axes
  const l = Math.hypot(a, b, c) || 1e-12, s = Math.sin(l) / l, k = (1 - Math.cos(l)) / (l * l), M = [1 - k * (b * b + c * c), k * a * b - s * c, k * a * c + s * b, k * a * b + s * c, 1 - k * (a * a + c * c), k * b * c - s * a, k * a * c - s * b, k * b * c + s * a, 1 - k * (a * a + b * b)];
  return [0, 1, 2].flatMap(i => [0, 1, 2].map(j => M[3 * i] * R[j] + M[3 * i + 1] * R[3 + j] + M[3 * i + 2] * R[6 + j]));
};
function solve(A, n) {                                // A: n rows of n + 1 numbers
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
    if (Math.abs(A[p][i]) < 1e-12) return null;
    [A[i], A[p]] = [A[p], A[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; if (f) for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; }
  }
  return A.map((r, i) => r[n] / r[i]);
}

// Moves a view so that these cards are seen where they are: pairs of { card, quad, w (weight) }. Least squares, step by step; a card that does not fit
// soon counts for little. calm: how strongly the camera is held to looking straight down, which one card alone says little about.
// Returns { ...view, off }: off is by how many mm the corners still miss, on average.
export function fitView(view, pairs, { steps = 6, calm = 4e-3, loose = 3 } = {}) {
  let { R, T, f, cx, cy } = view, off = 0;
  const pts = pairs.flatMap(({ card, quad, w = 1 }) => outline(card).map((p, i) => [p[0], p[1], quad[i][0], quad[i][1], w]));
  for (let n = 0; n <= steps; n++) {
    const A = Array.from({ length: 6 }, () => new Float64Array(7)), mm = T[2] / f; let sum = 0, all = 0;   // mm: mm per px, near enough
    for (const [x, y, u, v, w0] of pts) {
      const a = R[0] * x + R[1] * y, b = R[3] * x + R[4] * y, c = R[6] * x + R[7] * y, X = a + T[0], Y = b + T[1], Z = c + T[2], iz = f / Z, eu = u - cx - X * iz, ev = v - cy - Y * iz, e = Math.hypot(eu, ev) * mm, w = w0 / (1 + (e / loose) ** 2);
      sum += w * e; all += w;
      const px = X / Z * iz, py = Y / Z * iz, Ju = [-px * b, iz * c + px * a, -iz * b, iz, 0, -px], Jv = [-iz * c - py * b, py * a, iz * a, 0, iz, -py];
      for (let i = 0; i < 6; i++) { for (let j = 0; j < 6; j++) A[i][j] += w * (Ju[i] * Ju[j] + Jv[i] * Jv[j]); A[i][6] += w * (Ju[i] * eu + Jv[i] * ev); }
    }
    off = sum / (all || 1);
    if (n === steps) break;
    // The table's normal, R's third column, is (0, 0, 1) for a camera that looks straight down; a turn by (-y, x) of it more or less puts it there.
    const hold = calm * (A[0][0] + A[1][1]) / 2 + 1e-9;
    A[0][0] += hold; A[1][1] += hold; A[0][6] += hold * R[5]; A[1][6] -= hold * R[2];
    for (let i = 0; i < 6; i++) A[i][i] *= 1 + 1e-6;
    const d = solve(A, 6); if (!d) break;
    const big = Math.max(1, Math.hypot(d[0], d[1], d[2]) / .35);
    R = turnBy(R, d.slice(0, 3).map(v => v / big)); T = [T[0] + d[3], T[1] + d[4], Math.max(20, T[2] + d[5])];
  }
  return { R, T, f, cx, cy, off };
}

// A first view from cards of which nothing is known but their corners: the first, or likeliest, lies at (0, 0), and the others where they are then seen. As that
// changes the view, and the view the places, it takes some rounds. Returns { view, cards }.
export function firstView(quads, { f, cx, cy }, rounds = 12) {
  const q = quads[0], w = Math.sqrt(Math.abs(area(q)) / 5544), m = middle(q), t = Math.atan2(q[1][1] - q[0][1] + q[2][1] - q[3][1], q[1][0] - q[0][0] + q[2][0] - q[3][0]), Z = f / w;
  const lay = (view, steps) => {
    let cards = [{ x: 0, y: 0, t: 0 }]; view = fitView(view, [{ card: cards[0], quad: q }], { steps }); if (quads.length < 2) return view;
    for (let n = 0; n < rounds; n++) { cards = quads.map((q, i) => i ? onTable(view, q) : cards[0]); view = fitView(view, quads.map((quad, i) => ({ card: cards[i], quad })), { steps: 2 }); }
    return view;
  };
  const one = lay({ R: [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1], T: [(m[0] - cx) * Z / f, (m[1] - cy) * Z / f, Z], f, cx, cy }, 8), two = lay(mirrored(one, m), 8);
  const view = two.off < .8 * one.off || (two.off < one.off && two.R[8] > one.R[8]) ? two : one;
  return { view, cards: quads.map(q => onTable(view, q)) };
}
// A flat card looks much the same whether it is tilted towards the camera or as much away from it, and a fit may end up at the wrong one of the two. This is the other one: the
// table's normal on the other side of the line from the camera to the pixel m.
function mirrored(view, m) {
  const { R, f, cx, cy } = view, N = [R[2], R[5], R[8]], l = Math.hypot((m[0] - cx) / f, (m[1] - cy) / f, 1), L = [(m[0] - cx) / f / l, (m[1] - cy) / f / l, 1 / l], d = 2 * (N[0] * L[0] + N[1] * L[1] + N[2] * L[2]), M = L.map((v, i) => d * v - N[i]);
  const axis = [N[1] * M[2] - N[2] * M[1], N[2] * M[0] - N[0] * M[2], N[0] * M[1] - N[1] * M[0]], sin = Math.hypot(...axis), turn = Math.atan2(sin, N[0] * M[0] + N[1] * M[1] + N[2] * M[2]);
  return sin < 1e-6 ? view : { ...view, R: turnBy(R, axis.map(v => v / sin * turn)) };
}
// How far apart the tilts of two views are, in radians.
export const between = (a, b) => Math.acos(Math.max(-1, Math.min(1, a.R[2] * b.R[2] + a.R[5] * b.R[5] + a.R[8] * b.R[8])));
export const area = q => q.reduce((t, [x, y], i) => t + x * q[(i + 1) % q.length][1] - y * q[(i + 1) % q.length][0], 0) / 2;
export const middle = ([a, b, c, d]) => {             // where the diagonals cross: also at a slant the card's own middle
  const x1 = c[0] - a[0], y1 = c[1] - a[1], x2 = d[0] - b[0], y2 = d[1] - b[1], n = x1 * y2 - y1 * x2, k = Math.abs(n) < 1e-9 ? .5 : ((b[0] - a[0]) * y2 - (b[1] - a[1]) * x2) / n;
  return [a[0] + k * x1, a[1] + k * y1];
};

// How the table is tilted, from how large the cards on it seem: spots of spot.js, { x, y, w, p }. Seen at depth Z, a card's area shrinks with Z cubed, and on a plane 1 / Z
// grows evenly across the picture; so w to the power of 2/3 does too. last: the view a moment ago, if there was one, and how many cards it was
// made from: the tilt cannot have changed much.
// Returns a view of a table with these cards; only where on the table it looks is left open.
export function planeOf(spots, { f, cx, cy }, last, cards = 6) {
  const A = Array.from({ length: 3 }, () => new Float64Array(4)), pts = spots.map(s => [(s.x - cx) / f, (s.y - cy) / f, s.w ** (2 / 3), s.p]), mean = pts.reduce((t, p) => t + p[2] * p[3], 0) / pts.reduce((t, p) => t + p[3], 0); let a = 0, b = 0, c = mean;
  const n0 = last ? [last.R[2] / last.R[8], last.R[5] / last.R[8]] : [0, 0], hold = last ? .15 * cards : .012;
  for (let n = 0; n < 4; n++) {                       // one that does not fit, because it lies higher or is no card, soon counts for little
    for (const r of A) r.fill(0);
    for (const [x, y, s, p] of pts) { const e = (s - a * x - b * y - c) / mean, w = n ? p / (1 + (e / .1) ** 2) : p, v = [x, y, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += w * v[i] * v[j]; A[i][3] += w * v[i] * s; } }
    for (let i = 0; i < 2; i++) { A[i][i] += hold; A[i][3] += hold * n0[i] * c; }
    const r = solve(A, 3); if (!r) break; [a, b, c] = r; if (!(c > 0)) { a = b = 0; c = mean; break; }
  }
  // The table's normal, then two directions on the table, and how far away it is
  const tilt = Math.hypot(a, b) / c, k = tilt > 1.6 ? 1.6 / tilt : 1, l = Math.hypot(a * k, b * k, c), N = [a * k / l, b * k / l, c / l], h = Math.hypot(N[2], N[0]), X = [N[2] / h, 0, -N[0] / h], Y = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
  // In the middle: w = 63 f sqrt(d / Z^3) with d = Z N[2]
  const Z = 63 * f * Math.sqrt(N[2]) / c ** 1.5; return { R: [X[0], Y[0], N[0], X[1], Y[1], N[1], X[2], Y[2], N[2]], T: [0, 0, Z], f, cx, cy };
}
// The outline that a card at this spot has in such a view. Its size is mostly that of all the others.
export function spotOn(view, { x, y, w, a }) {
  const [px, py] = hit(view, x, y), [qx, qy] = hit(view, x + 2 * Math.cos(a), y + 2 * Math.sin(a)), quad = outline({ x: px, y: py, t: Math.atan2(qy - py, qx - px) + Math.PI / 2 }).map(p => see(view, ...p));
  const own = w / Math.sqrt(Math.abs(area(quad)) / 5544) / 63, k = Math.max(.6, Math.min(1.7, own)) ** .5, m = [x, y]; return quad.map(p => p.map((v, i) => m[i] + (v - m[i]) * k));
}
