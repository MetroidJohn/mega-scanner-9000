// Tells how a photo turned out, by a sound and by lighting up the grid over the camera: while you hold the phone over the binder, you
// cannot see the list of pages below, and you may already be turning to the next one.
//
//   start(toast, settings, worth)  puts the button for the sound into the camera view. Once, when the app starts. worth(pockets) promises the most
//                           valuable card in them, as { dollars, price: as it is written, name }, or null if there is no price
//   photo(read)             a photo was just taken with the camera: a soft click now, and the answer once it has been read
//   batch(reads)            several pictures were chosen: one answer for all, by sound only, once the last has been read
//   capture(pocket)         the auto scanner captured a card: a ping
//
// `read` is a promise of the page's pockets, as a scan keeps them, or of nothing if there was no page to keep. The answers:
//   good  all cards were recognized: a ping, and their pockets light up green
//   look  some pockets need a tap: two lower, softer notes, and those pockets light up orange
//   none  no page or no card was found: one short low note
// Then what the card is worth, or the most valuable one of a page, shows for a moment at the bottom, in the color of its level. Instead of the ping,
// MetroidJohn can say it.
const $ = id => document.getElementById(id), wait = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- the sounds ----------
// Made of struck notes, as on a glockenspiel: [starts at, pitch in Hz, loudness, dies away in], times in seconds.
const NOTES = {
  shot: [[0, 2400, .13, .003], [.04, 1700, .13, .004]],
  good: [[0, 1568, .25, .09], [0, 3136, .08, .05], [0, 4328, .03, .012]],
  look: [[0, 659, .22, .07], [.15, 523, .26, .08]],
  none: [[0, 262, .2, .06], [0, 523, .24, .05], [0, 785, .16, .035]], // the higher two are for small speakers, which hardly play the lowest
};
// One of them as samples, less than half a second. A note swells for three swings, and the end fades out: a sudden start or stop cracks.
export function samples(name, rate) {
  const notes = NOTES[name], out = new Float32Array(rate * Math.min(.48, Math.max(...notes.map(([at, , , fade]) => at + 6 * fade)))), last = out.length - 1;
  for (const [at, hz, loud, fade] of notes) for (let i = Math.ceil(at * rate); i < last; i++) { const t = i / rate - at; out[i] += loud * Math.min(1, t * hz / 3) * Math.exp(-t / fade) * Math.sin(2 * Math.PI * hz * t); }
  return out.map((v, i) => v * Math.min(1, (last - i) / last * 5));
}

// ---------- playing them ----------
// What the button goes through. The voice takes the place of the ping, but not of the other sounds. Without its files there is no such choice, so
// to be rid of it, delete them. At CLIP_GAIN it is about as loud as the ping.
const NO_PRICE = 'own.wav', VOICES = [1, 2, 3, 4, 5, 6].map(n => `price-${n}.mp3`);
// What a card is worth, in six levels that begin at so many dollars. Each has a line that he says and a color (.v1 to .v6 in css/style.css):
// "Eh?!" red, "Well hello." blue, "Hold up now." bronze, "Holy smokes!" silver, "Katching!" rainbow, "Ding dong pookie, ding dong!" gold.
const LEVELS = [0, 1, 5, 10, 25, 50];
export const levelOf = dollars => dollars == null ? 0 : LEVELS.filter(v => Math.round(dollars * 100) >= v * 100).length; // to the cent, as it is written; 0: no price
export const voiceFor = dollars => VOICES[levelOf(dollars) - 1] || NO_PRICE;
const CLIP_GAIN = .85, SPEAKER = '<path d="M4 9v6h4l5 4V5L8 9z"/>';
const CHOICES = {
  own: { name: 'MetroidJohn says what it is worth', next: 'ping', icon: '<circle cx="12" cy="12" r="9"/><path d="M9 8.5v1M15 8.5v1M7 13h10a5 5 0 0 1-10 0z"/>' },
  ping: { name: 'normal ping', next: 'off', icon: SPEAKER + '<path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>' },
  off: { name: 'off', next: 'own', icon: SPEAKER + '<path d="M17 9.5l5 5M22 9.5l-5 5"/>' },
};
let choice = 'ping', audio = null, idle = 0, last = null, loading = null, worth = async () => null;
const made = {}, clips = {};

// Phones allow no sound before the first tap, so this also runs in every tap that leads to one. It ends once there can be sound, which
// may be never, or it fails.
async function wake() {
  if (!audio) {
    if (navigator.audioSession) navigator.audioSession.type = 'ambient'; // iPhone: along with your music, instead of stopping it
    audio = new AudioContext();
  }
  clearTimeout(idle); idle = setTimeout(rest, 6e4); // an open sound output costs battery
  await audio.resume();
}
const tryWake = () => { wake().catch(() => {}); };
const hush = () => { last?.gain.setTargetAtTime(0, audio.currentTime, .01); last = null; };
function rest() { last?.disconnect(); last = null; audio?.suspend().catch(() => {}); }

async function play(name, clip) {
  if (choice === 'off' || document.hidden) return;
  const asked = Date.now();
  try {
    await wake();
    if (Date.now() - asked > 1000) return; // only allowed now, and too late to mean anything
    const own = choice === 'own' && clips[clip], node = audio.createBufferSource(), loud = audio.createGain();
    if (!own && !made[name]) { const s = samples(name, audio.sampleRate); made[name] = audio.createBuffer(1, s.length, audio.sampleRate); made[name].getChannelData(0).set(s); }
    if (name !== 'shot') { hush(); last = loud; } // a clip that is still playing makes way
    node.buffer = own || made[name]; loud.gain.value = own ? CLIP_GAIN : 1;
    node.connect(loud).connect(audio.destination); node.start(0, 0, 5);
  } catch { /* no sound on this phone, or not now */ }
}
// The clips are fetched once, when they may be needed. Until they are here, or if one cannot be played, there is the normal ping.
const load = () => loading ||= (async () => {
  await Promise.all([...VOICES, NO_PRICE].map(async f => {
    try {
      const r = await fetch(`sounds/${f}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) clips[f] = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await r.arrayBuffer());
    } catch { /* offline, or not a sound */ }
  }));
  if (!Object.keys(clips).length) { loading = null; if (choice === 'own') { choice = 'ping'; draw(); } }
})();
// What a card is worth: seen in any case, and said if the voice is chosen. Both at the same moment, and the voice lets itself finish. Of cards that
// come together, or while the last one is still told, the most valuable one is next.
let best = null, over = 0, due = 0, sign = null;
async function tell(pockets) {
  const found = await worth(pockets).catch(() => null) || { dollars: null };
  if (!best || (found.dollars ?? -1) > (best.dollars ?? -1)) best = found;
  clearTimeout(due);
  due = setTimeout(() => {
    const { dollars, price, name } = best, clip = voiceFor(dollars), voice = choice === 'own'; best = null;
    over = performance.now() + (voice ? 1000 * (clips[clip]?.duration ?? .2) + 80 : 700);
    if (voice) play('good', clip);
    if (dollars != null) show(levelOf(dollars), price, name);
  }, Math.max(120, over - performance.now()));
}
function show(level, price, name) {
  sign.replaceChildren(Object.assign(document.createElement('b'), { className: `v${level}`, textContent: price }), Object.assign(document.createElement('span'), { textContent: name }));
  sign.classList.remove('go'); void sign.offsetWidth; sign.classList.add('go'); // if the last one is still there, this one starts anew
}

// ---------- the button ----------
function draw() { const c = CHOICES[choice], b = $('sound'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${c.icon}</svg>`; b.ariaLabel = `Sound: ${c.name}`; }
export function start(toast, settings, value) {
  worth = value; sign = Object.assign(document.createElement('p'), { className: 'pop' }); sign.setAttribute('aria-hidden', 'true'); $('scan').append(sign);
  if (!window.AudioContext) return; // light only
  const kept = settings.get('sound'), b = Object.assign(document.createElement('button'), { id: 'sound', className: 'sound' });
  if (CHOICES[kept]) choice = kept;
  $('cam').append(b); draw();
  b.onclick = async () => {
    const was = choice;
    let { next } = CHOICES[was];
    if (next === 'off') load(); else tryWake(); // before anything else, while the tap counts
    if (next === 'own') { await load(); if (choice !== was) return; if (!Object.keys(clips).length) next = 'ping'; } // more taps while it loads are one
    choice = next; draw(); toast(b.ariaLabel);
    if (next === 'off') hush(); else play('good', next === 'own' ? 'price-2.mp3' : null);
    try { settings.set('sound', next); } catch { /* storage full: until the app is closed */ }
  };
  for (const id of ['camStart', 'shoot', 'pick', 'layout']) $(id).addEventListener('click', () => { if (choice !== 'off') tryWake(); if (choice === 'own') load(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else if (audio && choice !== 'off') tryWake(); });
}

// ---------- the answers ----------
let dim = 0, turn = Promise.resolve();
// The grid has one <i> for each pocket, in the order of the page. Its shape may have been changed since the photo.
function light(pockets = []) {
  const grid = [...$('guide').children];
  clearTimeout(dim); for (const cell of grid) cell.className = '';
  if (grid.length !== pockets.length) return;
  void $('guide').offsetWidth; // if the last light is still on, this one starts anew
  grid.forEach((cell, i) => { cell.className = pockets[i].status; });
  dim = setTimeout(light, 1500);
}
export function kind(pockets) {
  const has = status => pockets?.some(x => x.status === status);
  return has('check') ? 'look' : has('sure') ? 'good' : 'none';
}
// One after the other, in the order the photos were taken, and each with half a second to itself.
const answer = (reads, inView) => turn = turn.then(async () => {
  const pages = await Promise.all(reads), kinds = pages.map(kind), worst = ['none', 'look', 'good'].find(k => kinds.includes(k));
  if (!worst) return;
  // A card without a clear answer needs you, so that is heard first
  if (worst !== 'good' || choice !== 'own') play(worst);
  if (pages.flat().some(x => x?.status === 'sure')) { if (worst !== 'good') over = Math.max(over, performance.now() + 450); tell(pages.flat().filter(Boolean)); }
  if (inView) light(pages[0]);
  await wait(500);
}).catch(() => {});
export function photo(read) { light(); play('shot'); answer([read], true); }
export const batch = reads => { answer(reads, false); };
// Cards that are captured at the same moment are heard one after the other, like coins, but no more than a second of them.
let free = 0;
export function capture(pocket) {
  const now = performance.now(), at = Math.max(now, free);
  navigator.vibrate?.(25); tell([pocket]);
  if (choice === 'own' || at - now > 1000) return;
  free = at + 120; setTimeout(() => play('good'), at - now);
}
