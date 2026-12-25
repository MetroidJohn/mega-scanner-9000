// The camera. Its picture fills the whole screen. For a binder page or a single card there is a grid of that shape on it, and a photo is what is
// in the grid, plus a little around it. The auto scanner has no grid: it looks at all that is on the screen.
//
//   setShape([across, down])  gives the grid the shape of the page, or takes it away: setShape(null)
//   startCamera(closed)       starts it, or says that it is not available. `closed` is called when it is off again
//   stopCamera()              stops it. "Done", the phone's Back and leaving the app do that too
//   cameraOn()                whether it is on
//   grab(most)                a photo as a canvas, at most `most` pixels on its longest side, or null while there is no picture.
//                             Its `grid` is where the grid was: [x, y, width, height] in the photo's pixels
//   keepZoom({ get, set })    where the zoom that you choose with two fingers is remembered. Before setShape
//   view()                    what of the picture is on the screen: { x, y, w, h } in the picture's own pixels, and `k`: how many of them go into
//                             one of the screen's. Null while there is no picture
//
// While it is on, <body> has the class `live`, for which css/style.css gives the whole screen to the picture and puts the grid and the buttons
// on it. When the screen turns, the picture's width and height swap, so they are looked up again each time.

const $ = id => document.getElementById(id);

// A 4:3 picture is all that a phone's camera sees, and 16:9 the same without its edges. `resizeMode` keeps the browser from making 4:3
// out of 16:9, which shows even less. The sizes are for a phone held sideways; held upright, it swaps them by itself. 2560 is enough
// for the photo that is kept, and with more than 3840 the picture on the screen may stutter.
const PICTURE = { width: { ideal: 2560, max: 3840 }, height: { ideal: 1920 }, aspectRatio: { ideal: 4 / 3 }, resizeMode: 'none' };

const POCKET_W = 67, POCKET_H = 92; // mm from one card to the next, as in recognize.js
const MORE = .0625;                 // what a photo keeps around the grid on each side, as a part of the grid
// A page fills the grid from about 25 cm at least, where the picture's long side is 360 mm of the table. For a page of 3 by 3 the whole picture
// does that by itself on most phones, or even from 30 cm. For a single card, the phone would have to be 10 cm above it: too close to focus, and
// in the way of the light. So its frame takes only FRAME of the room, and the picture is enlarged for the rest.
const LONG_SIDE = 360, FRAME = .64;

let stream = null, starting = false, page = 0, zoom = 1, lit = false, back = null; // page: how wide the page is, in mm, or 0 without a grid
export const cameraOn = () => !!stream;

// How many times the picture has to be enlarged for that, after it has been made to cover the screen. W, H: its size in pixels, w, h: the
// screen's, wide: how wide the grid is on it, and mm: how wide the page is.
export const enlarge = (W, H, w, h, wide, mm) => Math.max(1, wide * LONG_SIDE / (mm * Math.max(W, H)) / Math.max(w / W, h / H));
// How many of the picture's pixels go into one of the screen's.
const scale = (W, H, w, h, zoom) => Math.min(W / w, H / h) / zoom;
// The part of a W by H picture that a photo keeps when it covers a w by h screen, enlarged `zoom` times, with the grid at [x, y, width, height]
// on it: what is in the grid, and MORE on each side where the camera has that. Its `grid` is where the grid is in that part. The picture grows
// from the middle of the grid, so that a card in it stays there.
export function cut(W, H, w, h, [gx, gy, gw, gh], zoom) {
  const k = scale(W, H, w, h, zoom), whole = scale(W, H, w, h, 1);
  const side = (at, size, screen, all) => { const from = all / 2 + (at + size / 2 - screen / 2) * whole - size / 2 * k, more = size * k * MORE, a = Math.max(0, from - more), b = Math.min(all, from + size * k + more); return [a, b - a, from - a]; };
  const [x, cw, left] = side(gx, gw, w, W), [y, ch, top] = side(gy, gh, h, H);
  return { x, y, w: cw, h: ch, k, grid: [left, top, gw * k, gh * k] };
}
// The part of it that is on that screen.
export function seen(W, H, w, h, zoom = 1) { const k = scale(W, H, w, h, zoom); return { x: (W - w * k) / 2, y: (H - h * k) / 2, w: w * k, h: h * k, k }; }

// ---------- the view ----------
// Where the grid is on the picture: [x, y, width, height] in the screen's pixels.
const place = () => { const a = $('cam').getBoundingClientRect(), b = $('guide').getBoundingClientRect(); return [b.left - a.left, b.top - a.top, b.width, b.height]; };
function fit() {
  const { videoWidth: W, videoHeight: H } = $('video'), { offsetWidth: w, offsetHeight: h } = $('cam'), wide = $('guide').offsetWidth, b = $('zoom');
  if (!W || (page && !wide)) return;
  usual = page ? enlarge(W, H, w, h, wide, page) : 1; zoom = page ? within(usual * pinch) : 1;
  const [x, y, gw, gh] = place(), shift = page ? [(x + gw / 2 - w / 2) * (1 - zoom), (y + gh / 2 - h / 2) * (1 - zoom)] : [0, 0]; // from the middle of the grid
  $('cam').style.setProperty('--zoom', zoom); $('cam').style.setProperty('--shift', shift.map(v => `${v.toFixed(1)}px`).join()); b.hidden = zoom < 1.05; b.textContent = `${zoom.toFixed(1)}\u00d7`; b.ariaLabel = `Zoom ${zoom.toFixed(1)}. Tap for the usual zoom`;
}
export function setShape(shape) {
  const [cols, rows] = shape || [0, 0], box = $('cam').style;
  remember(); if (!shape) fingers.clear();
  page = cols * POCKET_W; name = `zoom:${shape}`; pinch = +kept.get(name) || 1; box.setProperty('--fill', cols * rows === 1 ? FRAME : 1);
  if (shape) { box.setProperty('--ratio', page / (rows * POCKET_H)); box.setProperty('--cols', cols); }
  $('guide').replaceChildren(...Array.from({ length: cols * rows }, () => document.createElement('i'))); // one <i> per pocket: signal.js lights them up
  $('guide').hidden = !stream || !shape;
  refit();
}
export function view() {
  const { videoWidth: W, videoHeight: H } = $('video'), { offsetWidth: w, offsetHeight: h } = $('cam');
  return stream && W && w ? seen(W, H, w, h, zoom) : null;
}

// ---------- zooming with two fingers ----------
// As in the phone's own camera: fingers apart make the picture larger, together smaller. `pinch` is how much larger than usual you want it, and it is
// remembered for each shape of the grid. The auto scanner always shows as much of the table as it can.
const MOST = 6, within = z => Math.min(MOST, Math.max(1, z)), fingers = new Map(); let kept = { get: () => null, set() {} }, name = '', usual = 1, pinch = 1, from = null, chosen = false;
export function keepZoom(store) { kept = store; }
const apart = () => { const [[a, b], [c, d]] = fingers.values(); return Math.hypot(a - c, b - d); };
function down(e) {
  if (!page || e.pointerType !== 'touch') return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]); begin();
}
function drag(e) {
  if (!fingers.has(e.pointerId)) return;
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  if (from) { pinch = within(from.zoom * apart() / from.apart) / usual; chosen = true; fit(); }
}
function up(e) { if (fingers.delete(e.pointerId)) { remember(); begin(); } }
// Two fingers go on from the zoom there is: also after a third one, in another mode, or once the phone has been turned.
function begin() { from = fingers.size === 2 ? { apart: Math.max(20, apart()), zoom } : null; }
function refit() { fit(); begin(); }
function remember() { if (chosen) kept.set(name, +pinch.toFixed(3)); chosen = false; }
const asUsual = () => { pinch = 1; kept.set(name, 1); fit(); }, TOUCH = [['pointerdown', down], ['pointermove', drag], ['pointerup', up], ['pointercancel', up]];

// ---------- the whole screen ----------
// Without the bars of the browser and of the phone, where that is possible: not on an iPhone. The phone's Back leaves it, and the camera with it.
let full = false;
async function fill() {
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { return; /* not on this phone, or the tap was too long ago */ }
  if (!stream) return void document.exitFullscreen().catch(() => {});
  full = true;
}
const left = () => { if (full && !document.fullscreenElement) { full = false; if (stream) done(); } };
// The auto scanner needs no touch, so without this the screen would go dark after half a minute.
let awake = null;
async function stayAwake() {
  try { const lock = await navigator.wakeLock.request('screen'); if (stream) awake = lock; else lock.release(); } catch { /* not on this phone, or it saves its battery */ }
}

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
  $('video').hidden = !on; if (!on) $('zoom').hidden = true; $('guide').hidden = !on || !page; $('camMsg').hidden = on; $('shoot').disabled = !on;
  $('camStop').hidden = !on; document.body.classList.toggle('live', on);
  if (!on) $('light').hidden = true;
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
    closed = whenClosed; show(true); scrollTo(0, 0); v.onresize = refit; watch = new ResizeObserver(refit); watch.observe($('cam')); watch.observe($('guide')); fit(); $(page ? 'shoot' : 'camStop').focus({ preventScroll: true });
    document.addEventListener('fullscreenchange', left); if (document.documentElement.requestFullscreen) fill(); stayAwake();
    $('camStop').onclick = done; $('zoom').onclick = asUsual; for (const [k, f] of TOUCH) $('cam').addEventListener(k, f);
    findLight(); setTimeout(findLight, 1000); // some phones only know of their light a little later
    if (window.CloseWatcher) { back = new CloseWatcher(); back.onclose = done; } // the phone's Back
    track().onended = stopCamera; // taken away, for instance by a call
    document.addEventListener('visibilitychange', leave);
  } catch { stopCamera(); $('camText').textContent = 'The camera is not available. Allow camera access in your browser settings, or use From photos.'; } finally { starting = $('camStart').disabled = false; }
}
export function stopCamera() {
  const was = stream;
  if (stream) end(stream);
  stream = null; back?.destroy(); back = null; watch?.disconnect(); watch = null; awake?.release().catch(() => {}); awake = null;
  if (full) { full = false; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  remember(); fingers.clear(); from = null; for (const [k, f] of TOUCH) $('cam').removeEventListener(k, f);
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
  const v = $('video'), W = v.videoWidth, H = v.videoHeight, screen = $('cam').getBoundingClientRect(), on = place();
  if (!stream || !W || !on[2]) return null;
  const { x, y, w, h, grid } = cut(W, H, screen.width, screen.height, on, zoom), s = Math.min(1, most / Math.max(w, h));
  const width = Math.round(w * s), height = Math.round(h * s), photo = Object.assign(document.createElement('canvas'), { width, height });
  photo.getContext('2d', { willReadFrequently: true }).drawImage(v, x, y, w, h, 0, 0, width, height);
  photo.grid = grid.map(n => n * s);
  v.classList.remove('flash'); void v.offsetWidth; v.classList.add('flash');
  return photo;
}
