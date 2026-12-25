// The auto scanner: watches the camera's picture and captures every card on the table once, whichever way it lies.
//
//   const scan = startAuto({ video, ask, see, take, doubt, trouble, area })      it runs until scan.stop()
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
// readTable({ picture, ask, progress }) reads all cards of one photo instead, see below.
//
// Which cards count, and why none counts twice, is in table.js. The heavy work is done in two workers: autoworker.js finds and follows the cards, worker.js reads them.

const start = () => new Worker(new URL('./autoworker.js', import.meta.url), { type: 'module' }), LOST = 'The auto scanner stopped. Reload the app.';

export function startAuto({ video, ask, see, take, doubt, trouble, area }) {
  const worker = start(); let on = true, failed = 0;
  const stop = () => { on = false; worker.terminate(); }, fail = m => { if (on) { stop(); trouble?.(m); } };
  const now = () => new Promise(ok => { let done = false; const go = () => { if (!done) { done = true; ok(); } }; if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(go); setTimeout(go, video.requestVideoFrameCallback ? 250 : 30); });      // when there is a new picture

  async function next() {
    while (on) {
      await now(); if (!on) return;
      if (document.hidden || video.readyState < 2 || !video.videoWidth) { await new Promise(ok => setTimeout(ok, 100)); continue; }
      try { const picture = await createImageBitmap(video); if (!on) return picture.close(); worker.postMessage({ picture, time: performance.now(), area: area?.() ?? null }, [picture]); return; } catch { await new Promise(ok => setTimeout(ok, 100)); }
    }
  }
  async function read({ id, ...card }) {
    let answer = null;
    try { answer = await ask({ card }, [card.pixels]); failed = 0; } catch (e) { if (++failed > 3) return fail(e.message); }
    if (on) worker.postMessage({ id, answer });
  }
  worker.onerror = e => { e.preventDefault?.(); fail(LOST); };
  worker.onmessage = ({ data: m }) => {
    if (!on) return;
    if (m.trouble) return fail(m.trouble);
    if (m.ready) return void next();
    if (m.cards) { m.reads.forEach(read); next(); see?.(m.cards); }
    if (m.take) take?.(m.take);
    if (m.doubt) doubt?.(m.doubt);
  };
  return { stop };
}

// One photo, for instance from the gallery, with any number of cards that lie any way round. picture: an ImageBitmap or a canvas, in full size; it stays as it is.
// progress(done, all): optional. Gives a promise of [{ sure, result, photo, map, width, height }], from the top left, row by row, the last five as for `take` above.
// There is no second picture to confirm a card, so it is only sure if several versions of this one agree. Not sure: it is a card, but which one is a guess.
export async function readTable({ picture, ask, progress }) {
  const copy = await createImageBitmap(picture), worker = start();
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
