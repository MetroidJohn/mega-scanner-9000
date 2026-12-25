// Training scenes for the finder of cards: node gen.mjs train|dev fromChunk toChunk dir [seconds]. A chunk: 48 pictures of 320 by 240, raw, and their cards.
import fs from 'fs'; import { makeTable, look, mapOf, at, corners, useReady, rng } from './table2.mjs';
const [split, from, to, dir, secs = '1e9'] = process.argv.slice(2), W = 320, H = 240, PER = 48, t0 = performance.now(); if (split === 'train') useReady(); fs.mkdirSync(dir, { recursive: true });
let n = 0;
for (let c = +from; c < +to; c++) {
  if (fs.existsSync(`${dir}/${c}.json`)) continue; if (performance.now() - t0 > secs * 1000) break;
  const r = rng(c * 7919 + 5), U = (a, b) => a + (b - a) * r(), N = s => s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()), out = Buffer.alloc(PER * W * H * 3), list = []; let world = null;
  for (let i = 0; i < PER; i++) {
    if (i % 6 === 0) world = await makeTable(c * 100 + i, { split, cards: 0, strange: split === 'dev' && r() < .3 });
    const w = Math.exp(U(Math.log(22), Math.log(r() < .3 ? 290 : 100))), z = 63 * .78 * W / w, room = (W / w) * (H / w) / 1.4, none = r() < .07;
    await world.deal(none ? 0 : Math.max(1, Math.min(26, Math.round(room * U(.25, 1.5)))), w > 110 && r() < .5 ? 'rows' : r() < .15 ? 'tight' : null); world.relight();
    const tilt = r() < .45 ? Math.abs(N(.1)) : w > 150 ? U(.1, .5) : U(.15, 1.02), way = U(0, 6.28), cam = { x: w > 80 && world.cards.length ? world.cards[0].x + N(25) : N(25), y: w > 80 && world.cards.length ? world.cards[0].y + N(25) : N(25), z, pitch: tilt * Math.cos(way), yaw: tilt * Math.sin(way), roll: U(0, 6.28), W: 2560, H: 1920, focal: U(.66, .95) }; cam.z *= cam.focal / .78;
    const sm = r() < .3 ? U(4, 40) : 0, sa = U(0, 6.28), im = look(world, cam, { ow: W, oh: H, fine: 2, alpha: false, smear: sm ? [sm * Math.cos(sa), sm * Math.sin(sa)] : null, noiseSeed: c * 100 + i }); im.data.copy(out, i * W * H * 3);
    const G = mapOf(cam), rects = [...world.cards.map(k => ({ x: k.x, y: k.y, c: Math.cos(k.t), s: Math.sin(k.t), hw: 31.5, hh: 44 })), ...world.things.filter(q => q.tall).map(k => ({ x: k.x, y: k.y, c: Math.cos(k.t), s: Math.sin(k.t), hw: k.hw, hh: k.hh }))];
    list.push(world.cards.map((k, j) => { const q = corners(k).map(p => at(G, ...p).map(v => v / 8)); let inside = 0, seen = 0; for (let b = 0; b < 12; b++) for (let a = 0; a < 9; a++) { const u = (a + .5) * 7 - 31.5, v = (b + .5) / 12 * 88 - 44, X = k.x + u * Math.cos(k.t) - v * Math.sin(k.t), Y = k.y + u * Math.sin(k.t) + v * Math.cos(k.t), [px, py] = at(G, X, Y); if (px < 0 || py < 0 || px >= cam.W || py >= cam.H) continue; inside++; if (!rects.some((o, m) => m > j && Math.abs((X - o.x) * o.c + (Y - o.y) * o.s) < o.hw && Math.abs(-(X - o.x) * o.s + (Y - o.y) * o.c) < o.hh)) seen++; } return [...q.flat().map(v => +v.toFixed(2)), +(inside / 108).toFixed(3), +(seen / 108).toFixed(3)]; }).filter(k => k[8] > .05));
  }
  fs.writeFileSync(`${dir}/${c}.raw`, out); fs.writeFileSync(`${dir}/${c}.json`, JSON.stringify(list)); n++;
}
console.log(n, 'chunks in', (performance.now() - t0) / 1000 | 0, 's');
