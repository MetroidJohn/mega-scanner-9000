// Keeps one complete version of the app on the phone, so that it starts at once, also without internet. When a new version is out, all of
// its files are fetched and checked, and only if every one is right can it take over: for some minutes after an update, GitHub may still
// hand out old files, and an app made of both would not work. js/update.js decides when to switch.
// The list is written by tools/version.mjs.
const FILES = {
  'index.html': '9ce10abfe7469094',
  'manifest.webmanifest': 'e42379dec079acb2',
  'icon.svg': '5e23bb1bf51e741b',
  'icon.png': 'cf13a2118db68a7a',
  'icon-192.png': '3586a2cebe36a3a2',
  'css/style.css': 'd0617c6b7ee296db',
  'js/anypage.js': '420f5b668ea7c68e',
  'js/anyset.js': 'bbc7b5504b17ba51',
  'js/app.js': 'd2079bd4a6974ff7',
  'js/backup.js': 'e6ceb2101cbba1e8',
  'js/boxshops.js': 'aa57fe67180d1610',
  'js/byset.js': '645ae912b17718e0',
  'js/camera.js': '4b8069c952a78365',
  'js/catalog.js': '5ab7459f0687c4c7',
  'js/edges.js': 'da4974c00ac1a88f',
  'js/facetoface.js': 'b89e62de2311fbe4',
  'js/facts.js': 'f14b9329880e45ce',
  'js/finder.js': 'b79f11906d24989c',
  'js/folders.js': 'd2c51540aa502569',
  'js/graph.js': '211a0a1987b1a94d',
  'js/history.js': '6fa9f3865e67ae31',
  'js/layout.js': 'd43dad69160d66b6',
  'js/light.js': '35252ad25f898e93',
  'js/pace.js': '10f4e002b0502f4b',
  'js/page.js': '7424304aee244e53',
  'js/pages.js': '1aeefadafc67c599',
  'js/pockets.bin': '7d2c955f3a3e898a',
  'js/pockets.js': 'aedb1a1e0e84fe0f',
  'js/query.js': '1ed8841cfcde8b8f',
  'js/recognize.js': 'e48e517e7c6b15a6',
  'js/scryfall.js': '6ad60c8b89d157b6',
  'js/search.js': '0c745db271b8b51c',
  'js/signal.js': '3f781cffd464287c',
  'js/single.bin': 'b21c5872cdbe97a5',
  'js/single.js': '04dad80531707714',
  'js/store.js': '6c4ecab989163da3',
  'js/terms-mana.js': '0a7dccba9ee3d589',
  'js/terms-rest.js': '599dff01477d25eb',
  'js/terms-text.js': '8953ba7538b1fde4',
  'js/texts.js': 'e93cd0878d9f37ea',
  'js/update.js': '77c6dc883a41d333',
  'js/version.js': '00b4ca03d6f85cde',
  'js/which.js': '33bec928c9dc9721',
  'js/worker.js': '907baaf1daaf6679',
  'js/xlsx.js': '7b57baaf21af2695',
  'js/zip.js': '6746cbeb90be022e',
  'sounds/own.wav': '36ccb8eb6aa61c58',
};
const HOME = new URL('./', location), PRE = 'mega-files-', CACHE = PRE + Object.values(FILES).map(h => h.slice(0, 3)).join('').slice(0, 24) + Object.keys(FILES).length;
const sum = async r => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await r.arrayBuffer()))].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);

self.addEventListener('install', e => e.waitUntil((async () => {
  const to = await caches.open(CACHE), old = await Promise.all((await caches.keys()).filter(k => k.startsWith(PRE) && k !== CACHE).map(k => caches.open(k)));
  await Promise.all(Object.entries(FILES).map(async ([name, hash]) => {
    const url = new URL(name, HOME).href, right = async r => r?.ok && await sum(r.clone()) === hash ? r : null;
    // What has not changed is here already. The hash in the address is for servers in between, which would answer with an older file.
    let r = await right(await to.match(url));
    for (const c of old) r ||= await right(await c.match(url));
    r ||= await right(await fetch(`${url}?${hash}`, { cache: 'no-store' }));
    if (!r) throw new Error(`${name} is not there yet`); // the browser tries again when the app is opened the next time
    await to.put(url, r);
  }));
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k === 'mega-1' || (k.startsWith(PRE) && k !== CACHE)) await caches.delete(k);
  await clients.claim();
})()));
self.addEventListener('message', e => { if (e.data === 'switch') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), name = u.pathname.slice(HOME.pathname.length) || 'index.html';
  if (e.request.method !== 'GET' || u.origin !== HOME.origin || !u.pathname.startsWith(HOME.pathname) || !(name in FILES)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(new URL(name, HOME).href)).then(r => r || fetch(e.request)));
});
