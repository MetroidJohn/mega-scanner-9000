// The auto scanner: watches the camera's picture and captures every card on the table once, whichever way it lies.
//
//   const scan = startAuto({ video, ask, see, take, doubt, trouble, area, drift })      it runs until scan.stop()
//
// video: the running <video>. ask(message, transfer): sends a message to js/worker.js, which has the library open, and gives a promise of its answer.
// see(cards): after every picture, some times a second: [{ key, corners, state, name }], what is on the table now. corners: four [x, y] in the video's own pixels,
//   clockwise from the card's top left. state: 'new' (found), 'check' (it was read, but not for sure; it goes on trying) or 'done' (captured).
// take({ key, result, photo, map, width, height }): once for every card on the table, as soon as it is sure. result: as told() of worker.js gives it. photo: a JPEG of
//   this card alone, straightened. map: from the mm of a page with one pocket to the photo's pixels.
// doubt(...): the same, at most once for a card that is certainly there but could not be read for sure in two seconds. It may still be taken later, with the same key.
// trouble(message): it cannot go on.
// area(): optional, [x, y, width, height] in the video's pixels: only cards whose middle is in there are captured. The rest still helps to keep track of the view.
//
// drift(move): optional, for every picture of the camera: how it has moved since the one that the last `see` was about, because by then the phone is somewhere else already.
//   Nine numbers in the video's pixels: a point (x, y) of the outlines is now at ((m0 x + m1 y + m2) / z, (m3 x + m4 y + m5) / z) with z = m6 x + m7 y + m8. null: not known.
//
// readTable({ picture, ask, progress }) reads all cards of one photo instead, see below.
//
// Which cards count, and why none counts twice, is in table.js. The heavy work is done in workers: autoworker.js finds and follows the cards, worker.js reads them,
// driftworker.js sees how the picture moves meanwhile, and photoworker.js makes the photos.

const start = file => new Worker(new URL(file, import.meta.url), { type: 'module' }), LOST = 'The auto scanner stopped. Reload the app.';

export function startAuto({ video, ask, see, take, doubt, trouble, area, drift }) {
  const worker = start('./autoworker.js'), photos = start('./photoworker.js'); let on = true, failed = 0, free = false, id = 0;           // free: the finder waits for a picture; id: number of the camera's picture
  const stop = () => { on = false; worker.terminate(); photos.terminate(); follow?.stop(); }, fail = m => { if (on) { stop(); trouble?.(m); } };
  const follow = drift && globalThis.VideoFrame ? follower(drift, see) : null, show = (cards, id) => follow?.on() ? follow.show(cards, id) : see?.(cards);

  // For every picture of the camera; every quarter of a second if the browser does not say when there is one.
  function wait() { let done = false; const go = () => { if (!done) { done = true; clearTimeout(timer); tick(); } }, timer = setTimeout(go, video.requestVideoFrameCallback ? 250 : 33); video.requestVideoFrameCallback?.(go); }
  function tick() {
    if (!on) return;
    wait(); if (document.hidden || video.readyState < 2 || !video.videoWidth) return;
    id++; follow?.feed(video, id, free);
    if (free) { const n = id, time = performance.now(); free = false; createImageBitmap(video).then(picture => { if (on) worker.postMessage({ picture, time, id: n, area: area?.() ?? null }, [picture]); else picture.close(); }, () => { free = true; }); }
  }
  async function read({ id, ...card }) {
    let answer = null;
    try { answer = await ask({ card }, [card.pixels]); failed = 0; } catch (e) { if (++failed > 3) return fail(e.message); }
    if (on) worker.postMessage({ id, answer });
  }
  worker.onerror = photos.onerror = e => { e.preventDefault?.(); fail(LOST); };
  photos.onmessage = ({ data: m }) => { if (m.trouble) fail(m.trouble); else if (on) (m.what === 'take' ? take : doubt)?.({ key: m.key, ...m.card }); };
  worker.onmessage = ({ data: m }) => {
    if (!on) return;
    if (m.trouble) return fail(m.trouble);
    if (m.ready) { free = true; return wait(); }
    if (m.cards) { free = true; show(m.cards, m.id); }
    m.reads?.forEach(read);
    if (m.what) photos.postMessage(m, [m.extra.data.buffer]);
  };
  return { stop };
}

// The movement of the picture. What the finder saw is shown together with how far the picture has moved since. If that does not make the outlines fit better, because this
// phone hands its pictures over turned round for instance, it is left out.
export function follower(drift, see) {
  let worker = start('./driftworker.js'), busy = 0, rest = 0, next = null, last = null, better = 0;
  const on = () => !!worker, stop = () => { worker?.terminate(); worker = null; }, quit = () => { if (!worker) return; stop(); drift(null); if (next) see(next.cards); next = null; };
  const worth = before => { const was = new Map(last?.cards.map(c => [c.key, c.corners])), off = [0, 0]; for (const { key, corners } of next.cards) was.get(key)?.forEach((p, i) => { off[0] += Math.hypot(p[0] - corners[i][0], p[1] - corners[i][1]); const [x, y] = through(before, p); off[1] += Math.hypot(x - corners[i][0], y - corners[i][1]); }); return off; };
  worker.onerror = e => { e.preventDefault?.(); quit(); };
  worker.onmessage = ({ data: m }) => {
    if (!worker) return;
    if (m.trouble) return quit();
    if (m.ms != null) { busy--; rest = performance.now() + 2 * m.ms; return; }                            // it may take a third of one core
    if (next && m.base === next.id) {
      if (m.before && last) { const [still, moved] = worth(m.before), n = next.cards.length * 4; if (still > 12 * n) { better = Math.max(-6, Math.min(6, better + (moved < .8 * still ? 1 : -1))); if (better < -4) return quit(); } }
      see(next.cards); last = next; next = null;
    }
    if (last && m.base === last.id) drift(m.move);
  };
  return {
    on, stop,
    feed(video, id, must) { if (worker && (must || (!busy && performance.now() > rest))) try { const frame = new VideoFrame(video); busy++; worker.postMessage({ frame, id }, [frame]); } catch { quit(); } },
    show(cards, id) { next = { cards, id }; worker.postMessage({ base: id }); },
  };
}
export const through = (m, [x, y]) => { const z = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / z, (m[3] * x + m[4] * y + m[5]) / z]; };

// One photo, for instance from the gallery, with any number of cards that lie any way round. picture: an ImageBitmap or a canvas, in full size; it stays as it is.
// progress(done, all): optional. Gives a promise of [{ sure, result, photo, map, width, height }], from the top left, row by row, the last five as for `take` above.
// There is no second picture to confirm a card, so it is only sure if several versions of this one agree. Not sure: it is a card, but which one is a guess.
export async function readTable({ picture, ask, progress }) {
  const copy = await createImageBitmap(picture), worker = start('./autoworker.js');
  try {
    return await new Promise((ok, no) => {
      worker.onerror = e => { e.preventDefault?.(); no(new Error(LOST)); };
      worker.onmessage = async ({ data: m }) => {
        if (m.trouble) return no(new Error(m.trouble));
        if (m.ready) return worker.postMessage({ table: copy }, [copy]);
        if (m.progress) return void progress?.(...m.progress);
        if (m.found) return ok(m.found);
        for (const { id, ...card } of m.reads || []) try { worker.postMessage({ id, answer: await ask({ card }, [card.pixels]) }); } catch (e) { no(e); }
      };
    });
  } finally { worker.terminate(); }
}
