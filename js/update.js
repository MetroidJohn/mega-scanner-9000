// Keeps the app up to date without anyone having to close it. sw.js gets a new version ready in the background. This lets it take over at a
// moment when nothing is lost by starting anew: right after the app was opened, or when nobody has looked at it for a minute.
//
//   keepFresh(calm)   once, when the app has started. calm() says whether nothing is going on that a new start would interrupt
export async function keepFresh(calm) {
  const sw = navigator.serviceWorker, had = sw?.controller, began = performance.now();
  if (!sw) return;
  let looked = Date.now(), going = false;
  // On the first visit there is nothing to switch from.
  sw.addEventListener('controllerchange', () => { if (had && going) location.reload(); });
  const reg = await sw.register('sw.js');
  if (!reg) return; // some browsers have it switched off
  const turn = () => {
    if (!reg.waiting || !had || going || !calm() || (!document.hidden && performance.now() - began > 2e4)) return;
    going = true; reg.waiting.postMessage('switch');
  };
  const soon = setInterval(() => { turn(); if (performance.now() - began > 2e4) clearInterval(soon); }, 500);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setTimeout(turn, 6e4);
    else if (Date.now() - looked > 6e5) { looked = Date.now(); reg.update().catch(() => {}); }
  });
}
