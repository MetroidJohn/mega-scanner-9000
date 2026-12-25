// The camera. Its picture fills the whole screen, with a grid of the shape of the binder page on it, and a photo is what is in the grid, plus
// a little around it.
//
//   setShape([across, down])  gives the grid the shape of the page
//   startCamera(closed)       starts it, or says that it is not available. `closed` is called when it is off again
//   stopCamera()              stops it. "Done", the phone's Back and leaving the app do that too
//   cameraOn()                whether it is on
//   grab(most)                a photo as a canvas, at most `most` pixels on its longest side, or null while there is no picture.
//                             Its `grid` is where the grid was: [x, y, width, height] in the photo's pixels
//
// While it is on, <body> has the class `live`, for which css/style.css gives the whole screen to the picture and puts the grid and the buttons
// on it. A page of 4 by 3 is photographed with the phone held sideways: `wide`. When the screen turns, the picture's width and height swap, so
// they are looked up again each time.

const $ = id => document.getElementById(id);

// A 4:3 picture is all that a phone's camera sees, and 16:9 the same without its edges. `resizeMode` keeps the browser from making 4:3
// out of 16:9, which shows even less. The sizes are for a phone held sideways; held upright, it swaps them by itself. 2560 is enough
// for the photo that is kept, and with more than 3840 the picture on the screen may stutter.
const PICTURE = { width: { ideal: 2560, max: 3840 }, height: { ideal: 1920 }, aspectRatio: { ideal: 4 / 3 }, resizeMode: 'none' };

const POCKET_W = 67, POCKET_H = 92; // mm from one card to the next, as in recognize.js
const MORE = .0625;                 // what a photo keeps around the grid on each side, as a part of the grid
// A page fills the grid from about 25 cm at least, where the picture's long side is 360 mm of the table. For a page of 3 by 3 the whole picture
// does that by itself on most phones, or even from 30 cm. For a single card, the phone would have to be 10 cm above it: too close to focus, and
// in the way of the light. So the picture is enlarged for that.
const LONG_SIDE = 360;

let stream = null, starting = false, shape = [3, 3], page = [], zoom = 1, side = 0, locked = false, lit = false, back = null;
export const cameraOn = () => !!stream;

// How many times the picture has to be enlarged for that, after it has been made to cover the screen. W, H: its size in pixels, w, h: the
// screen's, wide: how wide the grid is on it, and mm: how wide the page is.
export const enlarge = (W, H, w, h, wide, mm) => Math.max(1, wide * LONG_SIDE / (mm * Math.max(W, H)) / Math.max(w / W, h / H));
// The part of a W by H picture that a photo keeps when it covers a w by h screen, enlarged `zoom` times, with the grid at [x, y, width, height]
// on it: what is in the grid, and MORE on each side where the camera has that. Its `grid` is where the grid is in that part.
export function cut(W, H, w, h, [gx, gy, gw, gh], zoom) {
  const k = Math.min(W / w, H / h) / zoom; // how many of the picture's pixels go into one of the screen's
  const side = (at, size, screen, all) => { const from = all / 2 + (at - screen / 2) * k, more = size * k * MORE, a = Math.max(0, from - more), b = Math.min(all, from + size * k + more); return [a, b - a, from - a]; };
  const [x, cw, left] = side(gx, gw, w, W), [y, ch, top] = side(gy, gh, h, H);
  return { x, y, w: cw, h: ch, k, grid: [left, top, gw * k, gh * k] };
}

// ---------- the view ----------
const wide = () => shape[0] > shape[1];
// Where the grid is on the picture: [x, y, width, height] in the screen's pixels.
const place = () => { const a = $('cam').getBoundingClientRect(), b = $('guide').getBoundingClientRect(); return [b.left - a.left, b.top - a.top, b.width, b.height]; };
function fit() {
  const { videoWidth: W, videoHeight: H } = $('video'), { offsetWidth: w, offsetHeight: h } = $('cam'), wide = $('guide').offsetWidth;
  if (W && wide) $('cam').style.setProperty('--zoom', zoom = enlarge(W, H, w, h, wide, page[0]));
}
function draw() {
  const [cols, rows] = side ? [shape[1], shape[0]] : shape, box = $('cam').style;
  page = side ? [cols * POCKET_H, rows * POCKET_W] : [cols * POCKET_W, rows * POCKET_H]; // as it is seen on the screen
  box.setProperty('--ratio', page[0] / page[1]); box.setProperty('--cols', cols);
  // One <i> per pocket in the page's own order, also for a page on its side: signal.js lights them up in that order.
  $('guide').replaceChildren(...Array.from({ length: cols * rows }, (_, i) => {
    const e = document.createElement('i'), col = i % shape[0], row = Math.floor(i / shape[0]);
    if (side) e.style.gridArea = side > 0 ? `${col + 1}/${shape[1] - row}` : `${shape[0] - col}/${row + 1}`;
    return e;
  }));
  document.body.classList.toggle('wide', wide()); document.body.classList.toggle('aside', !!side);
  fit();
}
export function setShape(g) { shape = g; side = 0; draw(); turnScreen(); }

// ---------- a phone held sideways, for 4 by 3 ----------
// An installed app may turn the screen itself, even with auto-rotate off. A page in the browser may not, and then nothing happens.
function turnScreen() {
  const want = !!stream && wide();
  if (want === locked) return;
  locked = want;
  try { if (want) screen.orientation.lock('landscape').catch(() => {}); else screen.orientation.unlock(); } catch { /* not on this phone */ }
}
// In the browser, the screen stays upright when auto-rotate is off or the phone lies too flat to notice that it was turned. The picture
// stays upright with it, so the page lies on its side in it, and would not be recognised. Gravity tells, as soon as the phone leans a
// little towards you: `side` is 1 when its top points to the left, -1 to the right, and 0 when all is as the screen says. The grid is
// drawn for that then, and the photo is put upright.
const pull = { x: 0, y: 0 };
function lean({ accelerationIncludingGravity: g }) {
  if (g?.x == null) return;
  for (const k in pull) pull[k] += (g[k] - pull[k]) * .1; // so that a shaky hand does not count
  const x = Math.abs(pull.x), y = Math.abs(pull.y), upright = innerHeight > innerWidth && !screen.orientation?.angle;
  const now = !wide() || !upright || (y > 1 && y > 2 * x) ? 0 : x > 1 && x > 2 * y ? Math.sign(pull.x) : side;
  if (now !== side) { side = now; draw(); }
}

// ---------- the whole screen ----------
// Without the bars of the browser and of the phone, where that is possible: not on an iPhone. The phone's Back leaves it, and the camera with it.
// Only then may a page in the browser turn the screen.
let full = false;
async function fill() {
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return; /* not on this phone, or the tap was too long ago */ }
  if (!stream) return void document.exitFullscreen().catch(() => {});
  full = true; locked = false; turnScreen();
}
const left = () => { if (full && !document.fullscreenElement) { full = false; if (stream) done(); } };

// ---------- on and off ----------
const end = s => s.getTracks().forEach(t => t.stop()), track = () => stream.getVideoTracks()[0];
async function open() {
  const media = navigator.mediaDevices, ask = (id, size) => media.getUserMedia({ audio: false, video: { ...(id ? { deviceId: { exact: id } } : { facingMode: 'environment' }), ...size } });
  // With several lenses at the back, the browser may take the wide one. Camera 0 is the main one on Android, but the names only show
  // after you have allowed the camera, so the very first time it may have to be opened again.
  const main = async () => (await media.enumerateDevices().catch(() => [])).find(d => / 0, facing back/.test(d.label))?.deviceId, id = await main();
  const s = await ask(id, PICTURE).catch(e => { if (e.name === 'NotAllowedError') throw e; return ask(null, { width: { ideal: 1920 } }); }), better = id ? null : await main();
  if (!better || better === s.getVideoTracks()[0].getSettings().deviceId) return s;
  end(s);
  return ask(better, PICTURE);
}
function show(on) {
  $('video').hidden = $('guide').hidden = !on; $('camMsg').hidden = on; $('shoot').disabled = !on;
  // Not without a way back: "Done" is missing for a few minutes after an update, if the phone still holds the old page.
  if ($('camStop')) { $('camStop').hidden = !on; document.body.classList.toggle('live', on); }
  if ($('light') && !on) $('light').hidden = true;
  turnScreen();
}
let closed = null, watch = null;
export async function startCamera(whenClosed) {
  if (stream || starting) return;
  starting = $('camStart').disabled = true;
  try {
    stream = await open();
    const v = $('video');
    v.srcObject = stream; await v.play();
    if (document.hidden || !$('cam').offsetWidth) return stopCamera(); // the app or this tab was left meanwhile
    closed = whenClosed; show(true); scrollTo(0, 0); v.onresize = fit; watch = new ResizeObserver(fit); watch.observe($('cam')); watch.observe($('guide')); fit(); $('shoot').focus({ preventScroll: true });
    document.addEventListener('fullscreenchange', left); if (document.documentElement.requestFullscreen) fill();
    if ($('camStop')) $('camStop').onclick = done;
    if ($('light')) { findLight(); setTimeout(findLight, 1000); } // some phones only know of their light a little later
    if (window.CloseWatcher) { back = new CloseWatcher(); back.onclose = done; } // the phone's Back
    track().onended = stopCamera; // taken away, for instance by a call
    document.addEventListener('visibilitychange', leave); addEventListener('devicemotion', lean);
  } catch { stopCamera(); $('camText').textContent = 'The camera is not available. Allow camera access in your browser settings, or use From photos.'; } finally { starting = $('camStart').disabled = false; }
}
export function stopCamera() {
  const was = stream;
  if (stream) end(stream);
  stream = null; back?.destroy(); back = null; watch?.disconnect(); watch = null;
  if (full) { full = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  removeEventListener('devicemotion', lean); pull.x = pull.y = 0; if (side) { side = 0; draw(); }
  show(false);
  if (was) closed?.();
}
const done = () => { stopCamera(); $('camStart').focus({ preventScroll: true }); }, leave = () => { if (document.hidden && stream) stopCamera(); };

// ---------- the flashlight ----------
// The phone's own light sits next to its lens, so the shadows it throws are out of sight, and it brightens the one of the phone.
function findLight() {
  const b = $('light');
  if (!stream || !b.hidden || !track().getCapabilities?.().torch) return;
  b.hidden = false; b.onclick = () => light(!lit); if (lit) light(true); // on again if it was on before
}
async function light(on) {
  try { await track().applyConstraints({ advanced: [{ torch: on }] }); lit = on; } catch { /* stays as it was */ }
  $('light').classList.toggle('on', lit); $('light').setAttribute('aria-pressed', lit);
}

// ---------- a photo ----------
export function grab(most = 2200) {
  const v = $('video'), W = v.videoWidth, H = v.videoHeight, view = $('cam').getBoundingClientRect(), on = place();
  if (!stream || !W || !on[2]) return null;
  const { x, y, w, h, grid } = cut(W, H, view.width, view.height, on, zoom), s = Math.min(1, most / Math.max(w, h));
  const pw = Math.round(w * s), ph = Math.round(h * s), [width, height] = side ? [ph, pw] : [pw, ph], photo = Object.assign(document.createElement('canvas'), { width, height }), c = photo.getContext('2d', { willReadFrequently: true });
  c.translate(width / 2, height / 2); c.rotate(-side * Math.PI / 2); c.drawImage(v, x, y, w, h, -pw / 2, -ph / 2, pw, ph);
  const [gx, gy, gw, gh] = grid.map(n => n * s);
  photo.grid = side > 0 ? [gy, pw - gx - gw, gh, gw] : side < 0 ? [ph - gy - gh, gx, gh, gw] : [gx, gy, gw, gh]; // turned along with the photo
  v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash');
  return photo;
}
