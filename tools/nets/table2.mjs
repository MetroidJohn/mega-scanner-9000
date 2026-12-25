// Simulated table with Magic cards, seen by a phone. makeTable(seed, options) draws up a table: what it is made of, the cards on it, the lamps.
// look(world, camera, window, time) renders any part of the photo at any size, so a film costs only what is looked at.
// World: mm on the table. Camera: { x, y, z (mm above the table), pitch, yaw, roll (rad), focal (part of the long side), W, H }.
import fs from 'fs'; import { createRequire } from 'module';
export const S = process.env.NETS_DIR || './' /* a folder with the card pictures, see README.md */, LIB = S + 'lib/', sharp = createRequire(S + 'npm/x.js')('sharp');
sharp.concurrency(1); sharp.cache(false);
export const rng = seed => { let a = Math.imul(seed + 1, 0x9E3779B1) >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
export const mul3 = (A, B) => [0, 1, 2].flatMap(i => [0, 1, 2].map(j => A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]));
export const inv3 = ([a, b, c, d, e, f, g, h, i]) => { const M = [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d], k = 1 / (a * M[0] + b * M[3] + c * M[6]); return M.map(v => v * k); };
export const at = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, step = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const GRAIN = 1 << 18, grains = (() => { const r = rng(9); return Float32Array.from({ length: GRAIN }, () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r())); })();

// ---------- pictures: with smaller and smaller copies, so that far cards do not flicker ----------
const looks = JSON.parse(fs.readFileSync(LIB + 'looks.json', 'utf8')).map(k => k.key.split('|').slice(1));
const mine = { train: j => j % 10 !== 3 && j % 10 !== 7, dev: j => j % 10 === 3, test: j => j % 10 === 7 }, pools = {};
const sorts = all => ({ all, borderless: all.filter(j => looks[j][1] === 'borderless'), white: all.filter(j => looks[j][1] === 'white'), rare: all.filter(j => looks[j][2] === '1' || looks[j][0] === 'future' || !['black', 'white', 'borderless'].includes(looks[j][1])) }), pool = split => pools[split] ||= sorts(looks.map((_, j) => j).filter(mine[split]));
const half = ({ d, w, h }) => { const W = w >> 1, H = h >> 1, o = new Uint8Array(W * H * 3); for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < 3; c++, i++) { const p = (2 * y * w + 2 * x) * 3 + c; o[i] = (d[p] + d[p + 3] + d[p + w * 3] + d[p + w * 3 + 3] + 2) >> 2; } return { d: o, w: W, h: H }; };
const kept = new Map();
let ready = null; export const useReady = () => { const ids = JSON.parse(fs.readFileSync(LIB + 'single/tmp/pool.json')); ready = { f: fs.openSync(LIB + 'single/tmp/pool.raw', 'r'), at: new Map(ids.map((j, i) => [j, i])) }; pools.train = sorts(ids); };
export async function picture(file) {
  if (ready?.at.has(file)) { const n = 146 * 204 * 3, d = Buffer.allocUnsafe(n); fs.readSync(ready.f, d, 0, n, ready.at.get(file) * n); const levels = [{ d, w: 146, h: 204 }]; while (levels.at(-1).w > 40) levels.push(half(levels.at(-1))); return levels; }                  // file: a number in lib/img, or a path
  if (kept.has(file)) return kept.get(file);
  const { data, info } = await sharp(typeof file === 'number' ? `${LIB}img/${file}.jpg` : file).removeAlpha().raw().toBuffer({ resolveWithObject: true }), levels = [{ d: data, w: info.width, h: info.height }];
  while (levels.at(-1).w > 40) levels.push(half(levels.at(-1)));
  if (kept.size > 600) kept.delete(kept.keys().next().value);
  kept.set(file, levels); return levels;
}
// The larger pictures, with their Scryfall ids: [{ file, id, name, set, num }]
let big = null;
export const bigOnes = () => big ||= ['tdm', 'tmt', 'dmu', 'usg'].flatMap(s => { const cards = JSON.parse(fs.readFileSync(`${S}data/${s}.json`)); return fs.readdirSync(`${S}data/${s}`).filter(f => f.endsWith('-n.jpg')).map(f => { const c = cards[parseInt(f)]; return { file: `${S}data/${s}/${f}`, id: c.id, name: c.name, set: c.set, num: c.collector_number, ill: c.illustration_id || c.card_faces?.[0]?.illustration_id }; }); });

// ---------- a table ----------
const T = 512;
export async function makeTable(seed, { split = 'train', cards = null, ground = null, spread = null, wraps = null, strange = false, glare = null, shadows = null, clutter = null, big = false } = {}) {
  const r = rng(seed * 3 + { train: 0, dev: 1, test: 2 }[split]), U = (a, b) => a + (b - a) * r(), chance = p => r() < p, pick = a => a[Math.floor(r() * a.length)], N = s => s * Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.2832 * r()), P = pool(split);
  const tile = Float32Array.from({ length: 65536 }, () => r()), noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), a0 = x - i, b0 = y - j, a = a0 * a0 * (3 - 2 * a0), b = b0 * b0 * (3 - 2 * b0), j0 = (j & 255) << 8, j1 = (j + 1 & 255) << 8, i0 = i & 255, i1 = i + 1 & 255; return (tile[j0 + i0] * (1 - a) + tile[j0 + i1] * a) * (1 - b) + (tile[j1 + i0] * (1 - a) + tile[j1 + i1] * a) * b; };
  const hue = (s, v) => { const t = U(0, 6), c = v * s, f = k => { const q = (t + k) % 6; return v - c * clamp(q < 3 ? 2 - q : q - 4, 0, 1); }; return [f(0) * 255, f(4) * 255, f(2) * 255].map(v => Math.max(3, v)); }, grey = (a, b) => { const v = U(a, b); return [v, v * U(.94, 1.03), v * U(.88, 1.06)]; };
  const tex = new Float32Array(T * T * 3), fill = f => { for (let y = 0, o = 0; y < T; y++) for (let x = 0; x < T; x++, o += 3) { const c = f(x, y); tex[o] = c[0]; tex[o + 1] = c[1]; tex[o + 2] = c[2]; } };
  const tone = [0, 0, 0], mix = (a, b, t) => { tone[0] = a[0] + (b[0] - a[0]) * t; tone[1] = a[1] + (b[1] - a[1]) * t; tone[2] = a[2] + (b[2] - a[2]) * t; return tone; }, rgb = c => `rgb(${c.map(v => Math.round(clamp(v, 0, 255))).join()})`;
  const svg = async body => { const d = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${T}" height="${T}">${body}</svg>`)).ensureAlpha().raw().toBuffer(); for (let i = 0, o = 0; i < d.length; i += 4, o += 3) { const a = d[i + 3] / 255; if (a) for (let c = 0; c < 3; c++) tex[o + c] = tex[o + c] * (1 - a) + d[i + c] * a; } };
  const words = n => Array.from({ length: n }, () => Array.from({ length: Math.floor(U(2, 10)) }, () => String.fromCharCode(97 + Math.floor(r() * 26))).join('')).join(' ');
  const sheet = (x, y, a, b, t) => { const c = chance(.6) ? grey(170, 250) : hue(U(.1, .9), U(.15, .95)), ink = chance(.7) ? grey(10, 90) : hue(U(.3, 1), U(.1, .8)); let s = `<g transform="translate(${x},${y}) rotate(${t})"><rect x="${-a / 2}" y="${-b / 2}" width="${a}" height="${b}" fill="${rgb(c)}"/>`; const lh = U(6, 14); for (let yy = -b / 2 + 14; yy < b / 2 - 6; yy += lh) if (chance(.8)) s += `<text x="${-a / 2 + 6}" y="${yy}" font-family="${pick(['DejaVu Sans', 'DejaVu Serif', 'FreeSans'])}" font-size="${chance(.12) ? lh * 2 : lh * .75}" fill="${rgb(ink)}">${words(Math.floor(a / lh / 3))}</text>`; if (chance(.4)) s += `<rect x="${U(-a / 2, 0)}" y="${U(-b / 2, 0)}" width="${a * U(.2, .5)}" height="${b * U(.2, .5)}" fill="${rgb(hue(U(.2, 1), U(.2, .9)))}"/>`; return s + '</g>'; };
  const kinds = {
    wood() { const a = pick([[196, 122, 58], [150, 92, 48], [222, 184, 130], [120, 74, 44], [176, 160, 140], [92, 60, 40], [205, 110, 40], [190, 100, 35], [170, 85, 30]]).map(v => v * U(.8, 1.15)), dark = a.map((v, c) => v * U(.25, .75) * (1 - c * .1)), f = U(.02, .09), st = U(.02, .1), plank = chance(.6) ? U(110, 300) : 1e9, sharpen = U(1, 3); fill((x, y) => { const p = Math.floor(y / plank), w = noise(x * .006 + p * 9, y * .012) * 26; let t = noise(x * f * st + p * 31, (y + w) * f) * .55 + noise(x * f * 3 * st + 9, (y + w) * f * 3.3 + p * 7) * .3 + noise(x * f * 9 * st, y * f * 9) * .15; t = clamp(.5 + (t - .5) * sharpen, 0, 1); if (y % plank < 2) t *= .3; return mix(dark, a, t); }); },
    cloth() { const a = chance(.6) ? hue(U(.1, .9), U(.1, .95)) : grey(15, 240), b = a.map(v => v * U(.55, .9)), f = U(.35, 1.6), m = U(.3, 1); fill((x, y) => mix(a, b, clamp(m * (.5 + .25 * (Math.sin(x * f) + Math.sin(y * f))) + .5 * noise(x * .012, y * .012) + .25 * noise(x * .5, y * .5) - .2, 0, 1))); },
    plain() { const a = chance(.3) ? grey(200, 250) : chance(.4) ? grey(12, 50) : chance(.5) ? grey(50, 200) : hue(U(.1, .9), U(.15, .95)), b = a.map(v => v * U(.75, .95)); fill((x, y) => mix(a, b, noise(x * .01, y * .01) * .7 + noise(x * .7, y * .7) * .3)); },
    dark() { const a = grey(8, 34), b = a.map(v => v * U(1.1, 2)); fill((x, y) => mix(a, b, noise(x * .02, y * .02) * .5 + noise(x * .6, y * .6) * .5)); },
    async mat() {
      const put = async (x0, y0, w, soft) => { const [m] = await picture(chance(.5) && P.borderless.length ? pick(P.borderless) : pick(P.all)), sx = 116 / w, h = Math.min(76 / sx, T); for (let y = Math.max(0, y0 | 0); y < Math.min(T, y0 + h); y++) for (let x = Math.max(0, x0 | 0); x < Math.min(T, x0 + w); x++) { const u = 15 + (x - x0) * sx, v = 26 + (y - y0) * sx, i = u | 0, j = v | 0, a = u - i, b = v - j, p = (j * m.w + i) * 3, q = p + m.w * 3, o = (y * T + x) * 3, e = Math.min(x - x0, x0 + w - x, y - y0, y0 + h - y), k = soft ? clamp(e / soft, 0, 1) : 1; for (let c = 0; c < 3; c++) { const z = (m.d[p + c] * (1 - a) + m.d[p + 3 + c] * a) * (1 - b) + (m.d[q + c] * (1 - a) + m.d[q + 3 + c] * a) * b; tex[o + c] = tex[o + c] * (1 - k) + z * k; } } };
      await put(0, 0, 790, 0); for (let k = Math.floor(U(1, 7)); k-- > 0;) await put(U(-120, 400), U(-80, 420), U(90, 330), chance(.55) ? U(8, 50) : 0);
      const g = U(0, .25); for (let i = 0; i < tex.length; i++) tex[i] *= 1 - g + 2 * g * tile[(i * 7) & 65535];
      if (chance(.35)) { const c = rgb(grey(150, 255)), k = U(1, 3), w = U(90, 118); await svg(Array.from({ length: 6 }, (_, i) => `<rect x="${20 + i % 3 * (w + 30)}" y="${20 + Math.floor(i / 3) * (w * 1.45 + 30)}" width="${w}" height="${w * 1.4}" rx="${U(0, 8)}" fill="none" stroke="${c}" stroke-width="${k}" opacity=".7"/>`).join('')); }
    },
    async stuff() { await kinds[pick(['wood', 'plain', 'cloth'])](); let s = ''; for (let k = Math.floor(U(3, 9)); k-- > 0;) { const x = U(0, T), y = U(0, T), q = r(); s += q < .55 ? sheet(x, y, U(60, 260), U(60, 260), chance(.5) ? N(4) : U(0, 180)) : q < .75 ? `<ellipse cx="${x}" cy="${y}" rx="${U(20, 80)}" ry="${U(20, 80)}" fill="${rgb(hue(U(0, 1), U(.05, .95)))}" stroke="${rgb(grey(10, 240))}" stroke-width="${U(0, 8)}"/>` : `<rect x="${x}" y="${y}" width="${U(80, 300)}" height="${U(10, 26)}" rx="${U(0, 12)}" fill="${rgb(hue(U(0, 1), U(.05, .95)))}" transform="rotate(${U(0, 180)},${x},${y})"/>`; } await svg(s); },
    tiles() { const a = chance(.5) ? grey(60, 240) : hue(U(.1, .8), U(.2, .9)), b = chance(.5) ? a.map(v => v * U(.8, 1)) : grey(10, 240), line = grey(20, 240), p = U(24, 190), q = chance(.6) ? p : p * U(.3, 2), w = U(1, 6), m = U(.05, .4); fill((x, y) => { const i = Math.floor(x / p), j = Math.floor(y / q); if (x % p < w || y % q < w) return line; const k = (i + j) % 2 ? a : b, t = 1 - m * noise(x * .06 + i * 17, y * .06 + j * 13); tone[0] = k[0] * t; tone[1] = k[1] * t; tone[2] = k[2] * t; return tone; }); },
    speckle() { const a = chance(.5) ? grey(10, 250) : hue(U(.1, .9), U(.2, 1)), b = chance(.5) ? grey(10, 250) : hue(U(.1, .9), U(.2, 1)), f = U(.08, .8); fill((x, y) => mix(a, b, clamp(1.6 * (noise(x * f, y * f) - .5) + .5 * noise(x * f * 2.7, y * f * 2.7) + .25, 0, 1))); },
    basket() { const a = hue(U(.3, .6), U(.4, .9)), b = a.map(v => v * .45), p = U(14, 34); fill((x, y) => { const i = Math.floor(x / p), j = Math.floor(y / p), v = (i + j) % 2, d = v ? (y % p) / p : (x % p) / p, e = v ? (x % p) / p : (y % p) / p; return mix(b, a, clamp(Math.sin(d * 3.14) * (.55 + .45 * Math.sin(e * 9.4 * 1.5) ** 2) + .25 * noise(x * .4, y * .4) - .1, 0, 1)); }); },
    async keyboard() { const c = grey(12, 60), k = grey(20, 90), ink = rgb(grey(150, 250)), p = U(28, 40); fill(() => c); let s = ''; for (let j = 0; j * p < T; j++) for (let i = -1; i * p < T; i++) { const x = i * p + (j % 4) * p * .3, w = p * .86; s += `<rect x="${x}" y="${j * p}" width="${w}" height="${w}" rx="4" fill="${rgb(k)}"/><text x="${x + 6}" y="${j * p + 15}" font-size="13" font-family="DejaVu Sans" fill="${ink}">${String.fromCharCode(65 + Math.floor(r() * 26))}</text>`; } await svg(s); },
    stripes() { const c = Array.from({ length: 5 }, () => chance(.4) ? grey(10, 245) : hue(U(.2, 1), U(.15, .95))), w = Array.from({ length: 5 }, () => U(5, 60)), sum = w.reduce((a, b) => a + b); fill((x, y) => { let t = x % sum, i = 0; while (t > w[i] && i < 4) t -= w[i++]; const k = .75 + .35 * noise(x * .5, y * .5) * noise(x * .02, y * .02) + .1 * Math.sin(y * 1.3); tone[0] = c[i][0] * k; tone[1] = c[i][1] * k; tone[2] = c[i][2] * k; return tone; }); },
  };
  ground ||= strange ? pick(['basket', 'keyboard', 'stripes']) : pick(['wood', 'wood', 'wood', 'cloth', 'cloth', 'plain', 'plain', 'dark', 'dark', 'mat', 'mat', 'mat', 'stuff', 'stuff', 'tiles', 'speckle']);
  await kinds[ground]();
  const th = chance(.5) ? N(.08) + (chance(.3) ? 1.5708 : 0) : U(0, 6.28), s = U(.8, 2.1);
  const world = { seed, ground, tex, cs: Math.cos(th) * s, sn: Math.sin(th) * s, ox: U(100, 400), oy: U(100, 400), shine: chance(.4) ? U(.1, .8) : 0, noise, cards: [], things: [] };

  // ---------- the cards ----------
  const wrapOf = wraps || pick([['none'], ['none'], ['none'], ['clear'], ['colour'], ['none', 'clear', 'colour']]), sleeve = { c: chance(.45) ? grey(8, 45) : chance(.2) ? grey(200, 245) : hue(U(.2, 1), U(.12, .9)), a: U(1.6, 4.4), b: U(2.2, 6.5), p: U(.2, .8), haze: U(0, .12), edge: chance(.7) ? grey(150, 255) : grey(5, 60) };
  const foil = () => { const a = U(0, 6.28); return [Math.cos(a), Math.sin(a), U(.05, .5), U(0, 6), U(8, 80), U(-25, 25), U(80, 1500)]; }, light = U(0, 6.28), high = U(.3, 1.8);
  world.add = async (c) => {                            // c: { x, y, t, file, info?, from?, to?, wrap?, foil? }
    const wrap = c.wrap || pick(wrapOf), card = { from: -1e9, to: 1e9, wrap, foil: c.foil ?? (chance(.12) ? foil() : null), dim: U(.72, 1.05), lift: U(0, 12), rad: U(2.6, 3.4), sleeve, lx: Math.cos(light) * high, ly: Math.sin(light) * high, soft: U(.4, 2.6), dark: U(.15, .7), ...c, pic: await picture(c.file) };
    world.cards.push(card); return card;
  };
  const any = () => { const z = r(), l = z < .74 ? P.all : z < .87 ? P.borderless : z < .94 ? P.white : P.rare; return pick(l); }; world.any = any; world.foil = foil;
  world.deal = async (n, spread) => {
  world.cards = []; world.things = [];
  const way = spread || pick(['loose', 'loose', 'loose', 'rows', 'tight', 'fan', 'heap']), turn = U(0, 6.28); world.spread = way;
  const put = [];
  if (way === 'rows' || way === 'tight') { const gx = way === 'tight' ? U(63, 65) : U(65, 82), gy = way === 'tight' ? U(88, 90.5) : U(90, 110), cols = Math.ceil(Math.sqrt(n * 1.3)), j0 = way === 'tight' ? .006 : U(.004, .06), rows = Math.ceil(n / cols), upside = chance(.4) ? .5 : 0; for (let i = 0; i < n; i++) { const a = (i % cols - (cols - 1) / 2) * gx + N(j0 * 30), b = (Math.floor(i / cols) - (rows - 1) / 2) * gy + N(j0 * 30); put.push([a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn), turn + N(j0) + (chance(upside) ? Math.PI : 0)]); } }
  else if (way === 'fan') { const dx = U(18, 45), dy = U(-6, 6), da = N(.08); for (let i = 0; i < n; i++) { const a = (i - n / 2) * dx, b = (i - n / 2) * dy; put.push([a * Math.cos(turn) - b * Math.sin(turn), a * Math.sin(turn) + b * Math.cos(turn), turn + (i - n / 2) * da]); } }
  else { const near = way === 'heap' ? U(30, 60) : U(66, 96), room = near * Math.sqrt(n) * .62 + 20, lined = chance(.35); for (let i = 0; i < n; i++) for (let k = 0; k < 60; k++) { const a = U(-room, room) * 1.2, b = U(-room, room); if (k < 59 && put.some(([x, y]) => Math.hypot(x - a, y - b) < near * (1 - k / 120))) continue; put.push([a, b, lined ? turn + N(.15) + (chance(.2) ? Math.PI : 0) : U(0, 6.28)]); break; } }
  // a pile: the card on top, and the edges of those below it to one side
  if (way !== 'fan' && way !== 'heap' && n > 1 && chance(.3)) { const [x, y, t] = put[n - 1], a = U(0, 6.28), h = U(3, 14); for (let k = 7; k > 0; k--) world.things.push({ x: x + Math.cos(a) * h * k / 7 + N(.5), y: y + Math.sin(a) * h * k / 7 + N(.5), t: t + N(.02), hw: 31.5, hh: 44, rad: 3, c: k % 2 ? grey(200, 240) : grey(8, 40) }); }
  const bigs = big ? bigOnes() : null, back = chance(.5) ? grey(20, 60) : hue(U(.2, 1), U(.12, .9)); for (const [x, y, t] of put) { const b = bigs && pick(bigs); await world.add({ x, y, t, file: b ? b.file : any(), info: b }); }
  // things that are no cards: also sleeves and cards that lie face down, alone or as a pile
  if (chance(clutter === 0 ? 0 : .3)) for (let k = Math.floor(U(1, 4)); k-- > 0;) { const brown = chance(.35), hw = brown ? 31.5 : U(32.5, 34), c = brown ? [U(20, 45), U(12, 30), U(8, 20)] : back; world.things.push({ x: N(130), y: N(110), t: chance(.5) ? U(0, 6.28) : turn, hw, hh: hw * 1.385, rad: brown ? 3 : 1.5, c, inner: brown ? [U(90, 140), U(60, 90), U(30, 50)] : chance(.4) ? c.map(v => v * U(.7, 1.4)) : null, oval: brown || chance(.25) ? hue(U(.2, .9), U(.2, .8)) : null }); }
  if (chance(clutter === 0 ? 0 : .3)) { const hh = U(45, 160), hw = chance(.6) ? U(31, 36) : U(44, 48), n = Math.floor(hh / U(1.2, 3)), x = N(130), y = N(110), t = U(0, 6.28); world.things.push({ x, y, t, hw: hw + 4, hh: hh + 4, rad: 2, c: grey(8, 40) }, { x, y, t, hw, hh, rad: .5, c: grey(150, 230), lines: Array.from({ length: n }, () => [U(-1, 1), 1, U(.2, .9), chance(.6) ? grey(60, 250) : grey(5, 60)]) }); }
  for (let k = clutter ?? (chance(.35) ? Math.floor(U(1, 5)) : 0); k-- > 0;) { const q = r(), t = U(0, 6.28), x = N(150), y = N(120); world.things.push(q < .25 ? { x, y, t, hw: 37, hh: 77, rad: 9, c: grey(8, 60), inner: chance(.6) ? grey(4, 25) : hue(U(0, 1), U(.2, 1)) } : q < .6 ? { x, y, t, hw: U(20, 60), hh: U(25, 90), rad: U(0, 3), c: chance(.5) ? grey(170, 250) : hue(U(.1, .9), U(.1, .95)), lines: chance(.7) ? Array.from({ length: Math.floor(U(2, 14)) }, () => [U(-.9, .9), U(.2, .9), U(.6, 4), chance(.5) ? grey(20, 120) : hue(U(0, 1), U(0, 1))]) : null } : q < .8 ? { x, y, t, hw: 32, hh: 32, rad: 32, c: hue(U(0, .8), U(.1, .9)) } : { x: x * .5, y: y * .5, t, hw: 8, hh: 8, rad: 1.5, c: hue(U(.3, 1), U(.3, .9)), tall: true }); }
  };
  await world.deal(cards ?? 0, spread);

  // ---------- light ----------
  world.page = null;
  world.relight = () => {
  world.light = { g: [N(.0012), N(.0012)], x: N(200), y: N(200), r: U(350, 1500),
    shade: Array.from({ length: shadows ?? (chance(.38) ? 1 + Math.floor(r() * 2) : 0) }, () => { const th = U(0, 6.28); return { x: N(160), y: N(140), c: Math.cos(th), s: Math.sin(th), a: U(30, 140), b: U(60, 300), soft: chance(.4) ? U(3, 12) : U(12, 90), k: U(.2, .75), own: chance(.4) }; }),   // own: the phone's, moves with it
    spots: Array.from({ length: glare ?? (chance(.45) ? 1 + Math.floor(r() * 2) : 0) }, () => { const th = U(0, 3.14), b = chance(.5); return { x: N(150), y: N(130), high: U(.3, .8), c: Math.cos(th), s: Math.sin(th), a: b ? U(35, 130) : U(5, 30), b: b ? U(35, 130) : U(9, 60), k: b ? U(15, 110) : U(90, 380) }; }) };
  const expo = chance(.75) ? U(.8, 1.35) : U(.35, .8), warm = chance(.55) ? [1, U(.82, .97), U(.55, .88)] : [U(.86, 1), U(.92, 1), U(.88, 1.06)];
  world.shot = { gain: warm.map(v => v * expo), fog: chance(.5) ? U(0, 6) : U(0, 22), curve: Float32Array.from({ length: 1025 }, (g => (_, i) => 255 * (i / 1024) ** g)(U(.85, 1.2))), grain: chance(.75) ? U(1, 6) : U(6, 14), blur: chance(.8) ? U(.3, 1.2) : U(1.2, 3) };   // blur in pixels of a photo of 1280
  };
  world.relight();
  return world;
}

// ---------- the camera ----------
export function mapOf({ x, y, z, pitch = 0, yaw = 0, roll = 0, focal = .78, W, H }) {     // table mm to photo px
  const f = focal * Math.max(W, H), Ro = mul3([1, 0, 0, 0, Math.cos(pitch), -Math.sin(pitch), 0, Math.sin(pitch), Math.cos(pitch)], mul3([Math.cos(yaw), 0, Math.sin(yaw), 0, 1, 0, -Math.sin(yaw), 0, Math.cos(yaw)], [Math.cos(roll), -Math.sin(roll), 0, Math.sin(roll), Math.cos(roll), 0, 0, 0, 1]));
  // looks at (x, y) from a distance z
  const G = mul3([f, 0, W / 2, 0, f, H / 2, 0, 0, 1], [Ro[0], Ro[1], -(Ro[0] * x + Ro[1] * y), Ro[3], Ro[4], -(Ro[3] * x + Ro[4] * y), Ro[6], Ro[7], z - (Ro[6] * x + Ro[7] * y)]); return G.map(v => v / G[8]);
}
export const corners = c => { const cs = Math.cos(c.t), sn = Math.sin(c.t); return [[-31.5, -44], [31.5, -44], [31.5, 44], [-31.5, 44]].map(([a, b]) => [c.x + a * cs - b * sn, c.y + a * sn + b * cs]); };
export const there = (c, time) => time >= c.from && time < c.to;

const kept2 = {}, buffer = (name, n) => { if (!kept2[name] || kept2[name].length < n) kept2[name] = new Float32Array(n); return kept2[name].subarray(0, n); };
// The part { x, y, w, h } (photo px) of the photo, made { ow, oh } px large. smear: [dx, dy] how far the picture moves while the shutter is open, photo px.
// Returns { data: RGB or RGBA, width, height }. fine: samples per pixel and direction.
export function look(world, cam, { x: wx = 0, y: wy = 0, w: ww = cam.W, h: wh = cam.H, ow, oh, fine = 1, alpha = true, time = 0, smear = null, noiseSeed = 0 }) {
  const W = ow * fine, H = oh * fine, k = W / ww, G0 = mapOf(cam), G = mul3([k, 0, -wx * k, 0, H / wh, -wy * H / wh, 0, 0, 1], G0), Gi = inv3(G), n = W * H;
  const C = buffer('C', n * 3), gloss = buffer('gloss', n), { tex, cs, sn, ox, oy, shine, noise } = world, M = 2 * T - 1, mid = at(Gi, W / 2, H / 2), right = at(Gi, W / 2 + 1, H / 2), pm = Math.hypot(right[0] - mid[0], right[1] - mid[1]);   // mm per pixel, near the middle
  const long = Math.max(cam.W, cam.H) / 1280;                // photo px per px of a 1280 px photo
  for (let y = 0, i = 0, o = 0; y < H; y++) { let a = Gi[0] * .5 + Gi[1] * (y + .5) + Gi[2], b = Gi[3] * .5 + Gi[4] * (y + .5) + Gi[5], q = Gi[6] * .5 + Gi[7] * (y + .5) + Gi[8]; for (let x = 0; x < W; x++, i++, o += 3, a += Gi[0], b += Gi[3], q += Gi[6]) {
    const X = a / q, Y = b / q, u = X * cs - Y * sn + ox, v = X * sn + Y * cs + oy, iu = Math.floor(u), iv = Math.floor(v), e = u - iu, f = v - iv, k0 = (1 - e) * (1 - f), k1 = e * (1 - f), k2 = (1 - e) * f, k3 = e * f;
    let x0 = iu & M, x1 = iu + 1 & M, y0 = iv & M, y1 = iv + 1 & M; if (x0 >= T) x0 = M - x0; if (x1 >= T) x1 = M - x1; if (y0 >= T) y0 = M - y0; if (y1 >= T) y1 = M - y1; y0 *= T; y1 *= T;
    const p = (y0 + x0) * 3, p1 = (y0 + x1) * 3, p2 = (y1 + x0) * 3, p3 = (y1 + x1) * 3; C[o] = tex[p] * k0 + tex[p1] * k1 + tex[p2] * k2 + tex[p3] * k3; C[o + 1] = tex[p + 1] * k0 + tex[p1 + 1] * k1 + tex[p2 + 1] * k2 + tex[p3 + 1] * k3; C[o + 2] = tex[p + 2] * k0 + tex[p1 + 2] * k1 + tex[p2 + 2] * k2 + tex[p3 + 2] * k3; gloss[i] = shine;
  } }
  // f(o, i, u, v) for the pixels around a rectangle at (cx, cy) turned by t; u, v in mm from its middle
  const around = (cx, cy, t, hw, hh, f) => {
    const c = Math.cos(t), s = Math.sin(t), q = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([a, b]) => at(G, cx + a * c - b * s, cy + a * s + b * c)), xs = q.map(p => p[0]), ys = q.map(p => p[1]);
    const x0 = clamp(Math.floor(Math.min(...xs) - 2), 0, W), x1 = clamp(Math.ceil(Math.max(...xs) + 2), 0, W), y0 = clamp(Math.floor(Math.min(...ys) - 2), 0, H), y1 = clamp(Math.ceil(Math.max(...ys) + 2), 0, H);
    for (let y = y0; y < y1; y++) { let i = y * W + x0, a = Gi[0] * (x0 + .5) + Gi[1] * (y + .5) + Gi[2], b = Gi[3] * (x0 + .5) + Gi[4] * (y + .5) + Gi[5], q = Gi[6] * (x0 + .5) + Gi[7] * (y + .5) + Gi[8]; for (let x = x0; x < x1; x++, i++, a += Gi[0], b += Gi[3], q += Gi[6]) { const X = a / q - cx, Y = b / q - cy; f(i * 3, i, X * c + Y * s, -X * s + Y * c); } }
  };
  const far = (u, v, hw, hh, rad) => { const a = Math.abs(u) - hw + rad, b = Math.abs(v) - hh + rad; return (a > 0 && b > 0 ? Math.hypot(a, b) : a > b ? a : b) - rad; };
  const blend = (o, c, k) => { C[o] += (c[0] - C[o]) * k; C[o + 1] += (c[1] - C[o + 1]) * k; C[o + 2] += (c[2] - C[o + 2]) * k; };
  const slab = (cx, cy, t, hw, hh, rad, c, k = 1, sh = 0) => around(cx, cy, t, hw + pm, hh + pm, (o, i, u, v) => { const a = clamp(.5 - far(u, v, hw, hh, rad) / pm, 0, 1); if (a) { blend(o, c, a * k); gloss[i] += (sh - gloss[i]) * a; } });
  const shadow = (cx, cy, t, hw, hh, dx, dy, soft, dark) => around(cx + dx, cy + dy, t, hw + soft, hh + soft, (o, i, u, v) => { const a = 1 - dark * step(.5 - far(u, v, hw, hh, 3) / (2 * soft)); C[o] *= a; C[o + 1] *= a; C[o + 2] *= a; });
  const thing = q => { shadow(q.x, q.y, q.t, q.hw, q.hh, 1, 1, q.tall ? 5 : 2, .5); slab(q.x, q.y, q.t, q.hw, q.hh, q.rad, q.c, 1, .3); if (q.inner) slab(q.x, q.y, q.t, q.hw - 2.5, q.hh - 3, Math.max(1, q.rad - 3), q.inner, 1, q.oval ? .8 : 1); if (q.oval) slab(q.x, q.y, q.t, q.hw * .72, q.hh * .55, q.hw * .72, q.oval, 1, .8); for (const [a, b, c, d] of q.lines || []) slab(q.x - a * q.hh * Math.sin(q.t), q.y + a * q.hh * Math.cos(q.t), q.t, b * q.hw, Math.min(c, q.hh * .1), 0, d, .9, .3); };
  for (const q of world.things) if (!q.tall) thing(q);
  for (const c of world.cards) if (there(c, time)) {
    const { x, y, t, wrap, sleeve: z } = c, L = wrap === 'none' ? 0 : z.a * z.p, Rr = wrap === 'none' ? 0 : z.a - L, B = wrap === 'none' ? 0 : Math.min(2, z.b * .3), To = wrap === 'none' ? 0 : z.b - B, hw = 31.5 + (L + Rr) / 2, hh = 44 + (To + B) / 2, mx = (Rr - L) / 2, my = (B - To) / 2, cc = Math.cos(t), ss = Math.sin(t), cx = x + mx * cc - my * ss, cy = y + mx * ss + my * cc;
    shadow(cx, cy, t, hw, hh, c.lx, c.ly, c.soft, c.dark);
    if (wrap === 'colour') slab(cx, cy, t, hw, hh, 1.5, z.c, 1, .8); if (wrap === 'clear') slab(cx, cy, t, hw, hh, 1.5, [200, 200, 205], .14, .9);
    let l = 0; while (l < c.pic.length - 1 && c.pic[l].w / 63 * pm > 1.6) l++; const m = c.pic[l], d = m.d, fo = c.foil, swing = fo ? (cam.x - x) * .02 + cam.yaw * 14 : 0, swing2 = fo ? (cam.y - y) * .02 + cam.pitch * 14 : 0;
    around(x, y, t, 31.5 + pm, 44 + pm, (o, i, u, v) => {
      const k = clamp(.5 - far(u, v, 31.5, 44, c.rad) / pm, 0, 1); if (!k) return; let a = u + 31.5, b = v + 44;
      { const ca = clamp(a, 3.4, 59.6), cb = clamp(b, 3.4, 84.6), da = a - ca, db = b - cb; if (da && db) { const h = Math.hypot(da, db); if (h > 2.5) { a = ca + da * 2.5 / h; b = cb + db * 2.5 / h; } } }     // the pictures have white corners: keep to the border
      const px = clamp(a / 63 * m.w - .5, 0, m.w - 1.01), py = clamp(b / 88 * m.h - .5, 0, m.h - 1.01), x0 = px | 0, y0 = py | 0, fx = px - x0, fy = py - y0, p = (y0 * m.w + x0) * 3, q = p + m.w * 3; let glow = 0, zz = 0;
      if (fo) { zz = (u * fo[0] + v * fo[1]) * fo[2] + fo[3] + swing; glow = fo[4] * Math.exp(-((u * fo[1] - v * fo[0] - fo[5] - swing * 10 - swing2 * 10) ** 2) / fo[6]); }
      for (let e = 0; e < 3; e++) { let g = ((d[p + e] * (1 - fx) + d[p + 3 + e] * fx) * (1 - fy) + (d[q + e] * (1 - fx) + d[q + 3 + e] * fx) * fy) * c.dim + c.lift; if (glow) g += glow * (1 + Math.sin(zz + e * 2.1)); C[o + e] += (g - C[o + e]) * k; }
      gloss[i] += (.9 - gloss[i]) * k;
    });
    if (wrap !== 'none') around(cx, cy, t, hw + pm, hh + pm, (o, i, u, v) => { const q = far(u, v, hw, hh, 1.5), k = clamp(.5 - q / pm, 0, 1); if (!k) return; blend(o, [200, 200, 205], z.haze * k); if (Math.abs(q + .25) < .3) blend(o, z.edge, .4 * k); });
  }
  for (const q of world.things) if (q.tall) thing(q);
  // hands and other things that pass over the table: world.over(time) gives [{ x, y, t, hw, hh, rad, c }]
  for (const q of world.over?.(time) || []) thing(q);

  // ---------- light: two coarse fields, one that multiplies and one that adds where something shines ----------
  const Z = 8 * fine, lw = Math.ceil(W / Z) + 2, lh = Math.ceil(H / Z) + 2, Mu = buffer('Mu', lw * lh), Ad = buffer('Ad', lw * lh), L = world.light;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const [X, Y] = at(Gi, x * Z, y * Z), wob = noise(X * .02 + 50, Y * .02 + 50) - .5; let m = Math.max(.25, 1 + L.g[0] * X + L.g[1] * Y) / (1 + ((X - L.x) ** 2 + (Y - L.y) ** 2) / L.r ** 2), a = 0;
    for (const s of L.shade) { const sx = X - s.x - (s.own ? cam.x : 0), sy = Y - s.y - (s.own ? cam.y : 0), u = Math.abs(sx * s.c + sy * s.s) - s.a, v = Math.abs(-sx * s.s + sy * s.c) - s.b, d = (u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v)) + wob * 12; m *= s.k + (1 - s.k) * step(d / s.soft + .5); }
    for (const s of L.spots) { const gx = s.x * (1 - s.high) + cam.x * s.high, gy = s.y * (1 - s.high) + cam.y * s.high, u = (X - gx) * s.c + (Y - gy) * s.s, v = -(X - gx) * s.s + (Y - gy) * s.c; a += s.k * Math.exp(-2 * ((u / s.a) ** 2 + (v / s.b) ** 2) * (1 + wob)); }
    Mu[y * lw + x] = m; Ad[y * lw + x] = a;
  }
  const { gain, fog, curve, grain, blur } = world.shot;
  for (let y = 0, i = 0; y < H; y++) { const gy = y / Z, jy = gy | 0, d = gy - jy; for (let x = 0; x < W; x++, i++) {
    const gx = x / Z, jx = gx | 0, c = gx - jx, t = jy * lw + jx, m = (Mu[t] * (1 - c) + Mu[t + 1] * c) * (1 - d) + (Mu[t + lw] * (1 - c) + Mu[t + lw + 1] * c) * d, ad = ((Ad[t] * (1 - c) + Ad[t + 1] * c) * (1 - d) + (Ad[t + lw] * (1 - c) + Ad[t + lw + 1] * c) * d) * gloss[i] + fog, o = i * 3;
    const p = (C[o] * m + ad) * gain[0], q = (C[o + 1] * m + ad) * gain[1], w = (C[o + 2] * m + ad) * gain[2]; C[o] = p > 255 ? 255 : p; C[o + 1] = q > 255 ? 255 : q; C[o + 2] = w > 255 ? 255 : w;
  } }
  // ---------- blur: the lens, and the hand that moves ----------
  const box = (rad, dx, dy) => { const taps = 2 * Math.ceil(rad) + 1; if (rad < .3) return; const D = buffer('D', n * 3); D.set(C); for (let y = 0, o = 0; y < H; y++) for (let x = 0; x < W; x++, o += 3) { let a = 0, b = 0, c = 0; for (let q = 0; q < taps; q++) { const e = taps > 1 ? (q / (taps - 1) * 2 - 1) * rad : 0, u = x + e * dx, v = y + e * dy, x0 = clamp(Math.round(u), 0, W - 1), y0 = clamp(Math.round(v), 0, H - 1), p = (y0 * W + x0) * 3; a += D[p]; b += D[p + 1]; c += D[p + 2]; } C[o] = a / taps; C[o + 1] = b / taps; C[o + 2] = c / taps; } };
  const soft = blur * long * k * 1.2; if (soft > .35) { box(soft, 1, 0); box(soft, 0, 1); }
  if (smear) { const len = Math.hypot(...smear) * k / 2; if (len > .4) box(len, smear[0] / Math.hypot(...smear), smear[1] / Math.hypot(...smear)); }
  // ---------- to the size asked for, with grain ----------
  const ch = alpha ? 4 : 3, out = alpha ? new Uint8ClampedArray(ow * oh * 4) : Buffer.allocUnsafe(ow * oh * 3), g0 = grain * Math.min(1, k / fine * long) * .8 + .3, r = rng(noiseSeed + 77); let p0 = Math.floor(r() * GRAIN), q0 = Math.floor(r() * GRAIN);
  for (let y = 0, o = 0; y < oh; y++) for (let x = 0; x < ow; x++, o += ch) { const g = grains[p0 = p0 + 5 & GRAIN - 1] * g0; for (let c = 0; c < 3; c++) { let v = 0; if (fine === 1) v = C[(y * W + x) * 3 + c]; else { for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) v += C[((y * fine + j) * W + x * fine + i) * 3 + c]; v /= fine * fine; } v = curve[v * 4.01 | 0]; v += (g + grains[q0 = q0 + 9 & GRAIN - 1] * g0 * .5) * (.5 + v / 255); out[o + c] = v < 0 ? 0 : v > 255 ? 255 : v; } if (alpha) out[o + 3] = 255; }
  return { data: out, width: ow, height: oh };
}
