// Examples for the net that puts corners in place: node genc.mjs split fromChunk toChunk dir. A chunk: 40 pictures of 640 by 480; of every card in them (and of some places
// without one) what is around it, laid flat by its true outline: 124 by 148 pixels, one per mm, from (-30.5, -30) on, in logs as outline.js has them, in a byte each.
import fs from 'fs'; import { makeTable, look, mapOf, at, corners, useReady, rng } from './table2.mjs';
const O = await import('../autoscan/js/outline.js'), [split, from, to, dir, secs = '1e9'] = process.argv.slice(2), W = 640, H = 480, PER = 40, CW = 124, CH = 148, t0 = performance.now(); if (split === 'train') useReady(); fs.mkdirSync(dir, { recursive: true });
const fit = (q, a = [[0, 0], [63, 0], [63, 88], [0, 88]]) => { const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, ax = x1 - x2, ay = y1 - y2, bx = x3 - x2, by = y3 - y2, d = ax * by - bx * ay, g = (sx * by - bx * sy) / d, h = (ax * sy - sx * ay) / d; return [(x1 - x0 + g * x1) / 63, (x3 - x0 + h * x3) / 88, x0, (y1 - y0 + g * y1) / 63, (y3 - y0 + h * y3) / 88, y0, g / 63, h / 88, 1]; };
let n = 0, cardsMade = 0;
for (let c = +from; c < +to; c++) {
  if (fs.existsSync(`${dir}/${c}.json`)) continue; if (performance.now() - t0 > secs * 1000) break;
  const r = rng(c * 7717 + 9), U = (a, b) => a + (b - a) * r(), N = s => s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()), out = [], list = []; let world = null;
  for (let i = 0; i < PER; i++) {
    if (i % 5 === 0) world = await makeTable(c * 100 + i + 5e6, { split, cards: 0, strange: split === 'dev' && r() < .3 });
    const w = Math.exp(U(Math.log(44), Math.log(r() < .3 ? 420 : 200))), z = 63 * .78 * W / w, room = (W / w) * (H / w) / 1.4;
    await world.deal(Math.max(1, Math.min(14, Math.round(room * U(.25, 1.2)))), r() < .25 ? 'tight' : r() < .3 ? 'rows' : r() < .15 ? 'heap' : 'loose'); world.relight();
    const tilt = r() < .4 ? Math.abs(N(.1)) : w > 260 ? U(.1, .5) : U(.15, 1.08), way = U(0, 6.28), cam = { x: w > 160 ? world.cards[0].x + N(25) : N(25), y: w > 160 ? world.cards[0].y + N(25) : N(25), z, pitch: tilt * Math.cos(way), yaw: tilt * Math.sin(way), roll: U(0, 6.28), W: 2560, H: 1920, focal: U(.66, .95) }; cam.z *= cam.focal / .78;
    const sm = r() < .35 ? U(4, 36) : 0, sa = U(0, 6.28), im = look(world, cam, { ow: W, oh: H, fine: 1, smear: sm ? [sm * Math.cos(sa), sm * Math.sin(sa)] : null, noiseSeed: c * 100 + i }), ph = O.develop(im), G = mapOf(cam);
    const rects = [...world.cards, ...world.things.filter(q => q.tall)].map(k => ({ x: k.x, y: k.y, c: Math.cos(k.t), s: Math.sin(k.t), hw: k.hw ?? 31.5, hh: k.hh ?? 44 }));
    const seenOf = (k, m) => { let s = 0; for (let b = 0; b < 12; b++) for (let a = 0; a < 9; a++) { const u = (a + .5) * 7 - 31.5, v = (b + .5) / 12 * 88 - 44, X = k.x + u * Math.cos(k.t) - v * Math.sin(k.t), Y = k.y + u * Math.sin(k.t) + v * Math.cos(k.t), [px, py] = at(G, X, Y); if (px >= 0 && py >= 0 && px < cam.W && py < cam.H && !rects.some((o, j) => j > m && Math.abs((X - o.x) * o.c + (Y - o.y) * o.s) < o.hw && Math.abs(-(X - o.x) * o.s + (Y - o.y) * o.c) < o.hh)) s++; } return s / 108; };
    const places = world.cards.map((k, m) => ({ k, seen: seenOf(k, m), card: 1 })).filter(p => p.seen > .6);
    for (let t = 0; t < 2; t++) { const th = world.things.filter(q => !q.tall), q = th.length && r() < .7 ? th[Math.floor(r() * th.length)] : { x: U(-160, 160), y: U(-130, 130), t: U(0, 6.28) }, k = { x: q.x, y: q.y, t: q.t }; if (world.cards.every(o => Math.hypot(o.x - k.x, o.y - k.y) > 45)) { const s = seenOf(k, 1e9); if (s > .8) places.push({ k, seen: s, card: 0 }); } }
    for (const { k, seen, card } of places) {
      const q = corners(k).map(p => at(G, ...p).map(v => v / 4)), M = fit(q), size = Math.sqrt(Math.abs((q[2][0] - q[0][0]) * (q[3][1] - q[1][1]) - (q[2][1] - q[0][1]) * (q[3][0] - q[1][0])) / 2 / 5544); if (size < .3) continue;
      let l = 0; while (l < 4 && size / 2 ** l > 1.5) l++; const { d, w: lw, h: lh } = ph.levels[l], f = 1 / 2 ** l, buf = Buffer.alloc(CW * CH * 3); let o = 0;
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++, o += 3) { const X = x - 30, Y = y - 29.5, zz = f / (M[6] * X + M[7] * Y + M[8]), u = Math.max(0, Math.min(lw - 1.001, (M[0] * X + M[1] * Y + M[2]) * zz - .5)), v = Math.max(0, Math.min(lh - 1.001, (M[3] * X + M[4] * Y + M[5]) * zz - .5)), a = u | 0, b = v | 0, e = u - a, g = v - b, p = (b * lw + a) * 3, p2 = p + lw * 3; for (let j = 0; j < 3; j++) { const val = (d[p + j] * (1 - e) + d[p + 3 + j] * e) * (1 - g) + (d[p2 + j] * (1 - e) + d[p2 + 3 + j] * e) * g; buf[o + j] = Math.max(0, Math.min(255, j ? (val + 1) * 127.5 : (val - 2.6) * 85)); } }
      out.push(buf); list.push([card, +seen.toFixed(2), +size.toFixed(3), +tilt.toFixed(2)]); cardsMade += card;
    }
  }
  fs.writeFileSync(`${dir}/${c}.raw`, Buffer.concat(out)); fs.writeFileSync(`${dir}/${c}.json`, JSON.stringify(list)); n++;
}
console.log(n, 'chunks,', cardsMade, 'cards in', (performance.now() - t0) / 1000 | 0, 's');
